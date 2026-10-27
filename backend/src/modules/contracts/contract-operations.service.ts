import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AssignmentStatus,
  AssignmentType,
  AvailabilityStatus,
  BookingMode,
  BookingStatus,
  CaretakerStatus,
  ContractSessionStatus,
  ContractStatus,
  MatchingPreference,
  ReservationStatus,
  Role,
  SessionStatus,
  UserStatus,
  NotificationType,
} from '@prisma/client';

import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { CaretakerScheduleService } from '../scheduling/caretaker-schedule.service';

import { CancelContractSessionDto } from './dto/cancel-contract-session.dto';
import { RequestContractTimeChangeDto } from './dto/request-contract-time-change.dto';
import { RequestReliefDto } from './dto/request-relief.dto';
import { NotificationService } from '../communications/notification.service';
import {
  ContractAutomationQueueService,
} from './contract-automation.queue.service';
import {
  canClientCancelContractSession,
  contractSessionCancellationCutoffAt,
  CONTRACT_SESSION_CANCELLATION_LOCKED_CODE,
  CONTRACT_SESSION_CANCELLATION_LOCKED_MESSAGE,
} from './contract-session-policy';

/*
 * MVP1 contract schedules are Uganda-local wall-clock schedules.
 *
 * PostgreSQL DateTime values are UTC instants.
 *
 * Example:
 *
 * Contract schedule: 08:00 Uganda
 * Stored instant:    05:00 UTC
 *
 * Keep this convention identical to ContractService.
 */
const UGANDA_UTC_OFFSET_HOURS = 3;

const UGANDA_UTC_OFFSET_MS =
  UGANDA_UTC_OFFSET_HOURS *
  60 *
  60 *
  1000;

@Injectable()
export class ContractOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly caretakerSchedule: CaretakerScheduleService,

    private readonly notifications:
  NotificationService,
    private readonly contractAutomationQueue:
  ContractAutomationQueueService,
  ) {}

  // ===========================================================================
  // PRIMARY CONTRACT CARETAKER MATCHING
  // ===========================================================================

  async matchPrimaryCaretakerAutomatically(
  contractId: string,
) {
  const contract =
  await this.prisma.contract.findUnique({
    where: {
      id:
        contractId,
    },

    include: {
      scheduleDays: {
        where: {
          active:
            true,
        },
      },

      /*
       * Needed so we can notify the selected caretaker's
       * actual User account after assignment.
       */
      primaryCaretaker: {
        select: {
          id:
            true,

          userId:
            true,
        },
      },
    },
  });

  if (!contract) {
    throw new NotFoundException({
      code:
        'CONTRACT_NOT_FOUND',

      message:
        'We could not find this contract.',
    });
  }

  /*
   * Automatic primary matching is only meaningful while the
   * contract is waiting for caretaker confirmation.
   *
   * Treat other states as an idempotent no-op because this
   * method may be called by maintenance/retry processing.
   */
  if (
    contract.status !==
    ContractStatus.PENDING_CT_CONFIRMATION
  ) {
    return {
      success: true,
      skipped: true,
      reason:
        'CONTRACT_NOT_PENDING_CT_CONFIRMATION',
    };
  }

  if (!contract.clientAcceptedAt) {
    return {
      success: false,
      skipped: true,
      reason:
        'CONTRACT_CLIENT_ACCEPTANCE_REQUIRED',
    };
  }

  /*
   * Another worker/request may already have selected a
   * caretaker.
   */
  if (contract.primaryCaretakerId) {
    return {
      success: true,
      skipped: true,
      reason:
        'PRIMARY_CARETAKER_ALREADY_SELECTED',

      data: {
        caretakerId:
          contract.primaryCaretakerId,
      },
    };
  }

  if (
    contract.scheduleDays.length ===
    0
  ) {
    return {
      success: false,
      skipped: true,
      reason:
        'CONTRACT_SCHEDULE_EMPTY',
    };
  }

  /*
   * Never re-offer this contract to a caretaker who has
   * already declined it.
   */
  const previousDeclines =
    await this.prisma.contractCaretakerDecline.findMany({
      where: {
        contractId:
          contract.id,
      },

      select: {
        caretakerId:
          true,
      },
    });

  const excludedCaretakerIds =
    previousDeclines.map(
      (decline) =>
        decline.caretakerId,
    );

  const candidates =
    await this.findContractCandidates({
      serviceType:
        contract.serviceType,

      scheduleDays:
        contract.scheduleDays,

      startDate:
        contract.startDate,

      endDate:
        contract.endDate,

      excludeCaretakerIds:
        excludedCaretakerIds,

      preferredCaretakerId:
        contract.preferredCaretakerId,
    });

  if (
    candidates.length ===
    0
  ) {
    return {
      success: false,

      reason:
        'NO_ELIGIBLE_PRIMARY_CARETAKER',

      message:
        'No eligible caretaker currently covers the full contract schedule. Manager intervention is required.',
    };
  }

  /*
   * Candidate discovery and assignment are separate database
   * operations, so re-check the selected caretaker's complete
   * recurring schedule immediately before assignment.
   */
  for (
    const selected of
      candidates
  ) {
    const occurrences =
      this.expandContractOccurrences(
        contract.scheduleDays,
        contract.startDate,
        contract.endDate,
      );

    try {
      for (
        const occurrence of
          occurrences
      ) {
        await this.caretakerSchedule.assertAvailable(
          selected.id,
          occurrence.startAt,
          occurrence.endAt,
          {
            includeReservations:
              true,
          },
        );
      }
    } catch {
      /*
       * This candidate became unavailable between discovery
       * and assignment. Try the next eligible candidate.
       */
      continue;
    }

    /*
     * Conditional update prevents two automatic matching
     * workers from assigning different caretakers.
     */
    const changed =
      await this.prisma.contract.updateMany({
        where: {
          id:
            contract.id,

          status:
            ContractStatus.PENDING_CT_CONFIRMATION,

          primaryCaretakerId:
            null,
        },

        data: {
          primaryCaretakerId:
            selected.id,

          caretakerAcceptedAt:
            null,
        },
      });

    if (
      changed.count !==
      1
    ) {
      const latest =
        await this.prisma.contract.findUnique({
          where: {
            id:
              contract.id,
          },

          select: {
            status:
              true,

            primaryCaretakerId:
              true,
          },
        });

        /*
 * The selected candidate is a CaretakerProfile. Notifications
 * belong to User records, so resolve its userId before sending
 * the contract action notification.
 */
const selectedCaretaker =
  await this.prisma.caretakerProfile.findUnique({
    where: {
      id:
        selected.id,
    },

    select: {
      userId:
        true,
    },
  });

if (
  selectedCaretaker?.userId
) {
  /*
   * Notification failure must not undo a successful contract
   * assignment. The contract remains visible in the
   * caretaker's Care Contracts screen even if push delivery
   * fails.
   */
  try {
    await this.notifications.create({
      userId:
        selectedCaretaker.userId,

      type:
        NotificationType.CONTRACT_ACTION_REQUIRED,

      title:
        'New care contract',

      body:
        'You have been selected for a recurring care contract. Open Caretake to review and accept or decline it.',

      data: {
        contractId:
          contract.id,

        publicCode:
          contract.publicCode,

        route:
          '/(caretaker)/contracts',

        action:
          'REVIEW_CONTRACT',
      },

      referenceType:
        'CONTRACT',

      referenceId:
        contract.id,

      actionRequired:
        true,

      /*
       * Existing NotificationService sends Expo push when this
       * is true. It also persists the IN_APP notification.
       */
      sendPush:
        true,
    });
  } catch {
    /*
     * Matching succeeded already.
     *
     * Do not release the caretaker merely because notification
     * persistence/push delivery failed.
     */
  }
}

      return {
        success: true,
        skipped: true,
        reason:
          'CONTRACT_CHANGED_DURING_MATCHING',

        data: {
          caretakerId:
            latest?.primaryCaretakerId ??
            null,
        },
      };
    }

    return {
      success: true,
      skipped: false,

      message:
        'A primary caretaker was selected and is waiting to confirm the contract.',

      data: {
        contractId:
          contract.id,

        caretakerId:
          selected.id,

        matchingScore:
          selected.score,
      },
    };
  }

  return {
    success: false,

    reason:
      'NO_ELIGIBLE_PRIMARY_CARETAKER',

    message:
      'No eligible caretaker currently covers the full contract schedule. Manager intervention is required.',
  };
}


  async matchPrimaryCaretaker(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    if (role !== Role.CLIENT) {
      throw new ForbiddenException(
        'Only the client can request automatic primary-caretaker matching',
      );
    }

    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id: contractId,
          clientId: userId,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      contract.status !==
      ContractStatus.PENDING_CT_CONFIRMATION
    ) {
      throw new BadRequestException(
        `Primary matching is not available from ${contract.status}`,
      );
    }

    if (!contract.clientAcceptedAt) {
      throw new BadRequestException(
        'Client must accept the contract before matching',
      );
    }

    if (contract.primaryCaretakerId) {
      return {
        success: true,

        message:
          'A primary caretaker is already selected and is waiting to confirm the contract',

        data: {
          caretakerId:
            contract.primaryCaretakerId,
        },
      };
    }

    if (
      contract.scheduleDays.length ===
      0
    ) {
      throw new BadRequestException(
        'The contract has no active schedule days',
      );
    }

    /*
 * A caretaker who has already declined this contract must not
 * receive the same primary-contract request again.
 */
const previousDeclines =
  await this.prisma.contractCaretakerDecline.findMany({
    where: {
      contractId:
        contract.id,
    },

    select: {
      caretakerId:
        true,
    },
  });

const excludedCaretakerIds =
  previousDeclines.map(
    (decline) =>
      decline.caretakerId,
  );

const candidates =
  await this.findContractCandidates({
    serviceType:
      contract.serviceType,

    scheduleDays:
      contract.scheduleDays,

    startDate:
      contract.startDate,

    endDate:
      contract.endDate,

    excludeCaretakerIds:
      excludedCaretakerIds,

    preferredCaretakerId:
      contract.preferredCaretakerId,
  });

    if (
      candidates.length ===
      0
    ) {
      return {
        success: false,

        reason:
          'NO_ELIGIBLE_PRIMARY_CARETAKER',

        message:
          'No eligible caretaker currently covers the full contract schedule. Manager intervention is required.',
      };
    }

    const selected =
      candidates[0];

    /*
     * Re-check every concrete occurrence immediately before
     * committing the primary caretaker.
     *
     * This uses the same Uganda -> UTC conversion as
     * ContractService.generateRollingSessions().
     */
    const occurrences =
      this.expandContractOccurrences(
        contract.scheduleDays,
        contract.startDate,
        contract.endDate,
      );

    for (
      const occurrence of
        occurrences
    ) {
      await this.caretakerSchedule.assertAvailable(
        selected.id,
        occurrence.startAt,
        occurrence.endAt,
        {
          includeReservations:
            true,
        },
      );
    }

    const updated =
      await this.prisma.contract.update({
        where: {
          id:
            contract.id,
        },

        data: {
          primaryCaretakerId:
            selected.id,
        },

        include: {
          primaryCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
      });

    return {
      success: true,

      message:
        'A primary caretaker was selected. The caretaker must confirm before the contract becomes active.',

      data: {
        contract:
          updated,

        matchingScore:
          selected.score,
      },
    };
  }

    // ===========================================================================
  // CARETAKER PRIMARY CONTRACT RESPONSE
  // ===========================================================================

  async caretakerAcceptContract(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException({
        code:
          'CONTRACT_CARETAKER_ONLY',

        message:
          'Only the selected caretaker can accept this contract.',
      });
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },

        select: {
          id: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException({
        code:
          'CARETAKER_PROFILE_NOT_FOUND',

        message:
          'We could not find your caretaker profile.',
      });
    }

    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id:
            contractId,

          primaryCaretakerId:
            caretaker.id,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_AVAILABLE',

        message:
          'This contract is not available to your caretaker account.',
      });
    }

    /*
     * Idempotency.
     */
    if (
      contract.status ===
        ContractStatus.ACTIVE &&
      contract.caretakerAcceptedAt
    ) {
      return {
        success: true,

        idempotent: true,

        message:
          'You have already accepted this contract.',

        data:
          contract,
      };
    }

    if (
      contract.status !==
      ContractStatus.PENDING_CT_CONFIRMATION
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_ACCEPTANCE_LOCKED',

        message:
          'This contract can no longer be accepted from its current status.',
      });
    }

    if (
      !contract.clientAcceptedAt
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_CLIENT_ACCEPTANCE_REQUIRED',

        message:
          'The client must accept this contract before caretaker confirmation.',
      });
    }

    if (
      contract.scheduleDays.length ===
      0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SCHEDULE_EMPTY',

        message:
          'This contract has no active care schedule.',
      });
    }

    /*
     * Re-check every concrete occurrence immediately before
     * acceptance.
     *
     * The ContractSession reservation does not yet exist for the
     * full contract horizon, therefore we validate the recurring
     * schedule directly against the shared schedule authority.
     */
    const occurrences =
      this.expandContractOccurrences(
        contract.scheduleDays,
        contract.startDate,
        contract.endDate,
      );

    for (
      const occurrence of
        occurrences
    ) {
      await this.caretakerSchedule.assertAvailable(
        caretaker.id,
        occurrence.startAt,
        occurrence.endAt,
        {
          includeReservations:
            true,
        },
      );
    }

    const now =
      new Date();

    /*
     * The update is conditional so two accept requests cannot
     * independently activate the same pending contract.
     */
    const changed =
      await this.prisma.contract.updateMany({
        where: {
          id:
            contract.id,

          primaryCaretakerId:
            caretaker.id,

          status:
            ContractStatus.PENDING_CT_CONFIRMATION,
        },

        data: {
          caretakerAcceptedAt:
            now,

          activatedAt:
            now,

          status:
            ContractStatus.ACTIVE,
        },
      });

    if (
      changed.count ===
      0
    ) {
      const latest =
        await this.prisma.contract.findUnique({
          where: {
            id:
              contract.id,
          },
        });

      if (
        latest?.status ===
          ContractStatus.ACTIVE &&
        latest.caretakerAcceptedAt
      ) {
        return {
          success: true,

          idempotent: true,

          message:
            'You have already accepted this contract.',

          data:
            latest,
        };
      }

      throw new BadRequestException({
        code:
          'CONTRACT_ACCEPTANCE_LOCKED',

        message:
          'This contract changed before your acceptance could be completed. Refresh and try again.',
      });
    }

    /*
 * Contract activation has committed successfully.
 *
 * Rolling ContractSession generation remains owned by contract
 * automation. Trigger maintenance immediately so this newly
 * ACTIVE contract does not have to wait for the recurring
 * maintenance interval.
 *
 * Queue failure must not undo caretaker acceptance. Periodic
 * maintenance remains the recovery mechanism.
 */
try {
  await this.contractAutomationQueue.enqueueMaintenance(
    `contract-activated:${contract.id}`,
  );
} catch {
  /*
   * The contract is already ACTIVE.
   *
   * Do not turn a successful caretaker acceptance into an API
   * failure because Redis/BullMQ is temporarily unavailable.
   */
}

    const updated =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contract.id,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },

          primaryCaretaker: {
            select: {
              id: true,
              publicCode: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
      });

    return {
      success: true,

      idempotent: false,

      message:
        'Contract accepted.',

      data:
        updated,
    };
  }

  async caretakerDeclineContract(
    userId: string,
    role: Role,
    contractId: string,
    reason?: string,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException({
        code:
          'CONTRACT_CARETAKER_ONLY',

        message:
          'Only the selected caretaker can decline this contract.',
      });
    }

    const cleanReason =
      reason?.trim();

    if (
      !cleanReason ||
      cleanReason.length < 3
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DECLINE_REASON_REQUIRED',

        message:
          'Enter a reason before declining this contract.',
      });
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },

        select: {
          id: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException({
        code:
          'CARETAKER_PROFILE_NOT_FOUND',

        message:
          'We could not find your caretaker profile.',
      });
    }

    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },

        select: {
          id: true,
          status: true,
          primaryCaretakerId:
            true,
          caretakerAcceptedAt:
            true,
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',

        message:
          'We could not find this contract.',
      });
    }

    if (
      contract.primaryCaretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException({
        code:
          'CONTRACT_NOT_ASSIGNED_TO_CARETAKER',

        message:
          'You are not the selected caretaker for this contract.',
      });
    }

    if (
      contract.status !==
      ContractStatus.PENDING_CT_CONFIRMATION
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DECLINE_LOCKED',

        message:
          'This contract can no longer be declined from its current status.',
      });
    }

    /*
     * Important:
     *
     * This declines the caretaker selection only.
     *
     * It does NOT cancel the client's Contract.
     *
     * The contract remains in PENDING_CT_CONFIRMATION so another
     * eligible primary caretaker can be matched.
     */
    const now =
  new Date();

await this.prisma.$transaction(
  async (tx) => {
    /*
     * Release this caretaker only if they are still the
     * selected primary caretaker and the contract is still
     * waiting for caretaker confirmation.
     */
    const changed =
      await tx.contract.updateMany({
        where: {
          id:
            contract.id,

          primaryCaretakerId:
            caretaker.id,

          status:
            ContractStatus.PENDING_CT_CONFIRMATION,
        },

        data: {
          primaryCaretakerId:
            null,

          caretakerAcceptedAt:
            null,
        },
      });

    if (
      changed.count !==
      1
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DECLINE_LOCKED',

        message:
          'This contract changed before your response could be completed. Refresh and try again.',
      });
    }

    /*
     * Remember this decline permanently so automatic
     * matching does not offer this same contract to this
     * caretaker again.
     */
    await tx.contractCaretakerDecline.upsert({
      where: {
        contractId_caretakerId: {
          contractId:
            contract.id,

          caretakerId:
            caretaker.id,
        },
      },

      create: {
        contractId:
          contract.id,

        caretakerId:
          caretaker.id,

        reason:
          cleanReason,

        declinedAt:
          now,
      },

      update: {
        reason:
          cleanReason,

        declinedAt:
          now,
      },
    });
  },
);

/*
 * Immediately attempt to select another primary caretaker.
 *
 * The decline transaction has already:
 * - persisted this caretaker's decline;
 * - cleared primaryCaretakerId;
 * - kept the contract in PENDING_CT_CONFIRMATION.
 *
 * The automatic matcher therefore sees this contract as
 * eligible and excludes all caretakers who previously
 * declined it.
 *
 * Failure to find another caretaker must NOT roll back the
 * decline. The contract remains pending for later automation
 * or staff intervention.
 */
let rematch:
  | {
      attempted: true;
      matched: boolean;
      caretakerId: string | null;
    }
  | {
      attempted: true;
      matched: false;
      caretakerId: null;
    };

try {
  const result =
    await this.matchPrimaryCaretakerAutomatically(
      contract.id,
    );

  rematch = {
    attempted:
      true,

    matched:
      Boolean(
        result.success &&
        !result.skipped &&
        result.data?.caretakerId,
      ),

    caretakerId:
      result.data?.caretakerId ??
      null,
  };
} catch {
  /*
   * The caretaker's decline has already committed.
   *
   * Do not turn a successful decline into an API failure
   * merely because immediate rematching failed. Contract
   * maintenance can retry it later.
   */
  rematch = {
    attempted:
      true,

    matched:
      false,

    caretakerId:
      null,
  };
}

    return {
  success: true,

  message:
    rematch.matched
      ? 'Contract declined. Another eligible caretaker has been selected for confirmation.'
      : 'Contract declined. Caretake will continue looking for another eligible caretaker.',

  data: {
    contractId:
      contract.id,

    declined:
      true,

    status:
      ContractStatus.PENDING_CT_CONFIRMATION,

    reason:
      cleanReason,

    rematch,
  },
};
  }

  // ===========================================================================
  // CLIENT CANCELS ONE CONTRACT OCCURRENCE
  // ===========================================================================

  async cancelContractSession(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
    dto: CancelContractSessionDto,
  ) {
    if (role !== Role.CLIENT) {
      throw new ForbiddenException(
        'Only the client can remove a contract service date',
      );
    }

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,

          contract: {
            clientId:
              userId,
          },
        },

        include: {
          contract: true,

          booking: {
            include: {
              assignments: true,
              session: true,
            },
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.status ===
      ContractSessionStatus.CANCELLED_BY_CLIENT
    ) {
      return {
        success: true,
        idempotent: true,

        message:
          'This contract service date was already removed',

        data:
          row,
      };
    }

    if (
      row.status ===
        ContractSessionStatus.COMPLETED ||
      row.status ===
        ContractSessionStatus.SERVICE_FAILURE
    ) {
      throw new BadRequestException(
        `This service date cannot be removed from ${row.status}`,
      );
    }

    const now =
  new Date();

/*
 * Shared contract-session policy is authoritative.
 *
 * Exact five hours before scheduledStartAt remains allowed.
 * Anything strictly inside the five-hour window is locked.
 */
if (
  !canClientCancelContractSession(
    row,
    now,
  )
) {
  throw new BadRequestException({
    code:
      CONTRACT_SESSION_CANCELLATION_LOCKED_CODE,

    message:
      CONTRACT_SESSION_CANCELLATION_LOCKED_MESSAGE,
  });
}

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          /*
           * ContractSession remains the source of truth.
           *
           * If the occurrence has already been materialized,
           * cancel/release the corresponding operational
           * artifacts instead of deleting historical rows.
           */
          if (row.booking) {
            await tx.caretakerReservation.updateMany({
              where: {
                bookingId:
                  row.booking.id,

                status:
                  ReservationStatus.ACTIVE,
              },

              data: {
                status:
                  ReservationStatus.RELEASED,
              },
            });

            await tx.caretakerAssignment.updateMany({
              where: {
                bookingId:
                  row.booking.id,

                status:
                  AssignmentStatus.ACTIVE,
              },

              data: {
                status:
                  AssignmentStatus.CANCELLED,
              },
            });

            if (
              row.booking.session
            ) {
              await tx.session.update({
                where: {
                  id:
                    row.booking.session.id,
                },

                data: {
                  status:
                    SessionStatus.CANCELLED,
                },
              });
            }

            await tx.booking.update({
              where: {
                id:
                  row.booking.id,
              },

              data: {
                status:
                  BookingStatus.CANCELLED,
              },
            });
          }

          return tx.contractSession.update({
            where: {
              id:
                row.id,
            },

            data: {
              status:
                ContractSessionStatus.CANCELLED_BY_CLIENT,

              clientCancelledAt:
                now,

              clientCancellationReason:
                dto.reason.trim(),

              requestedStartAt:
                null,

              timeChangeRequestedAt:
                null,

              proposedReliefCaretakerId:
                null,

              reliefApprovedAt:
                null,
            },

            include: {
              booking: {
                include: {
                  assignments: true,
                  session: true,
                },
              },
            },
          });
        },
      );

    return {
      success: true,
      idempotent: false,

      message:
        'Contract service date removed',

      data:
        result,
    };
  }

  // ===========================================================================
  // ONE-OCCURRENCE TIME CHANGE
  // ===========================================================================

  async requestTimeChange(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
    dto: RequestContractTimeChangeDto,
  ) {
    if (role !== Role.CLIENT) {
      throw new ForbiddenException(
        'Only the client can request a contract session schedule change',
      );
    }

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,

          contract: {
            clientId:
              userId,
          },
        },

        include: {
          contract: true,
          booking: true,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Schedule changes are only available for an active contract',
      );
    }

    if (
      row.status ===
        ContractSessionStatus.CANCELLED_BY_CLIENT ||
      row.status ===
        ContractSessionStatus.SERVICE_FAILURE ||
      row.status ===
        ContractSessionStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `Schedule change is not available from ${row.status}`,
      );
    }

    if (
      row.status ===
        ContractSessionStatus.RELIEF_REQUESTED ||
      row.status ===
        ContractSessionStatus.RELIEF_MATCHING
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_RELIEF_IN_PROGRESS',

        message:
          'Finish the relief process before requesting another schedule change.',
      });
    }

    if (row.booking) {
      throw new BadRequestException({
        code:
          'SCHEDULE_EDIT_LOCKED',

        message:
          'The operational booking has already been created for this service date.',
      });
    }

    const requestedStartAt =
      new Date(
        dto.requestedStartAt,
      );

    if (
      Number.isNaN(
        requestedStartAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Requested start date and time is invalid',
      );
    }

    if (
      requestedStartAt.getTime() <=
      Date.now()
    ) {
      throw new BadRequestException(
        'Requested start date and time must be in the future',
      );
    }

    const requestedUgandaDate =
      this.ugandaDateKey(
        requestedStartAt,
      );

    const contractStartDate =
      this.ugandaDateKey(
        row.contract.startDate,
      );

    const contractEndDate =
      this.ugandaDateKey(
        row.contract.endDate,
      );

    if (
      requestedUgandaDate.getTime() <
        contractStartDate.getTime() ||
      requestedUgandaDate.getTime() >
        contractEndDate.getTime()
    ) {
      throw new BadRequestException(
        'The requested care date must remain inside the active contract period',
      );
    }

    const existingOnRequestedDate =
      await this.prisma.contractSession.findFirst({
        where: {
          contractId,

          serviceDate:
            requestedUgandaDate,

          id: {
            not:
              row.id,
          },
        },

        select: {
          id: true,
          status: true,
        },
      });

    if (
      existingOnRequestedDate
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SESSION_DATE_CONFLICT',

        message:
          'Another contract session already exists on the requested care date.',
      });
    }

    const durationMs =
      row.scheduledEndAt.getTime() -
      row.scheduledStartAt.getTime();

    const requestedEndAt =
      new Date(
        requestedStartAt.getTime() +
          durationMs,
      );

    if (
      row.assignedCaretakerId
    ) {
      await this.caretakerSchedule.assertAvailable(
        row.assignedCaretakerId,
        requestedStartAt,
        requestedEndAt,
        {
          excludeContractSessionId:
            row.id,

          includeReservations:
            true,
        },
      );
    }

    const previousStatus =
      row.status ===
      ContractSessionStatus.TIME_CHANGE_REQUESTED
        ? row.timeChangePreviousStatus ??
          ContractSessionStatus.SCHEDULED
        : row.status;

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          requestedStartAt,

          timeChangeRequestedAt:
            new Date(),

          timeChangeAcceptedAt:
            null,

          timeChangeRejectedAt:
            null,

          timeChangeRejectionReason:
            null,

          timeChangePreviousStatus:
            previousStatus,

          status:
            ContractSessionStatus.TIME_CHANGE_REQUESTED,
        },
      });


    /*
     * A schedule-change request is an explicit caretaker
     * decision. Persist an in-app notification and attempt
     * Expo push delivery after the authoritative session
     * mutation has succeeded.
     */
    if (
      row.assignedCaretakerId
    ) {
      try {
        const caretaker =
          await this.prisma.caretakerProfile.findUnique({
            where: {
              id:
                row.assignedCaretakerId,
            },

            select: {
              userId:
                true,
            },
          });

        if (
          caretaker?.userId
        ) {
          await this.notifications.create({
            userId:
              caretaker.userId,

            type:
              NotificationType.CONTRACT_ACTION_REQUIRED,

            title:
              'Contract schedule change requested',

            body:
              `A client requested a new date or time for contract ${row.contract.publicCode}. Review and accept the change or keep the original schedule.`,

            referenceType:
              'CONTRACT_SESSION',

            referenceId:
              row.id,

            actionRequired:
              true,

            data: {
              contractId:
                row.contractId,

              contractSessionId:
                row.id,

              action:
                'REVIEW_TIME_CHANGE',

              scheduledStartAt:
                row.scheduledStartAt.toISOString(),

              scheduledEndAt:
                row.scheduledEndAt.toISOString(),

              proposedStartAt:
                updated.requestedStartAt
                  ?.toISOString() ??
                dto.requestedStartAt,
            },

            sendPush:
              true,
          });
        }
      } catch {
        /*
         * Notification delivery must never roll back an
         * already-persisted schedule-change request.
         */
      }
    }

    return {
      success: true,

      message:
        'Schedule change requested for this care session',

      data:
        updated,
    };
  }

  async acceptTimeChange(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    if (role !== Role.CARETAKER) {
      throw new ForbiddenException(
        'Only the assigned caretaker can accept a contract session schedule change',
      );
    }

    await this.assertContractParticipant(
      userId,
      role,
      contractId,
    );

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,
        },

        include: {
          contract: true,
          booking: true,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    // TIME_CHANGE_EXACT_SESSION_OWNER_ACCEPT_V1
    await this.assertCaretakerOwnsContractSession(
      userId,
      contractId,
      contractSessionId,
    );

    if (
      row.status !==
        ContractSessionStatus.TIME_CHANGE_REQUESTED ||
      !row.requestedStartAt
    ) {
      throw new BadRequestException(
        'There is no schedule change awaiting acceptance',
      );
    }

    if (row.booking) {
      throw new BadRequestException({
        code:
          'SCHEDULE_EDIT_LOCKED',

        message:
          'The operational booking has already been created for this service date.',
      });
    }

    const newStartAt =
      row.requestedStartAt;

    const requestedUgandaDate =
      this.ugandaDateKey(
        newStartAt,
      );

    const contractStartDate =
      this.ugandaDateKey(
        row.contract.startDate,
      );

    const contractEndDate =
      this.ugandaDateKey(
        row.contract.endDate,
      );

    if (
      requestedUgandaDate.getTime() <
        contractStartDate.getTime() ||
      requestedUgandaDate.getTime() >
        contractEndDate.getTime()
    ) {
      throw new BadRequestException(
        'The requested care date is outside the active contract period',
      );
    }

    const conflictingSession =
      await this.prisma.contractSession.findFirst({
        where: {
          contractId,

          serviceDate:
            requestedUgandaDate,

          id: {
            not:
              row.id,
          },
        },

        select: {
          id: true,
        },
      });

    if (
      conflictingSession
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SESSION_DATE_CONFLICT',

        message:
          'Another contract session already exists on the requested care date.',
      });
    }

    const durationMs =
      row.scheduledEndAt.getTime() -
      row.scheduledStartAt.getTime();

    const newEndAt =
      new Date(
        newStartAt.getTime() +
          durationMs,
      );

    if (
      row.assignedCaretakerId
    ) {
      await this.caretakerSchedule.assertAvailable(
        row.assignedCaretakerId,
        newStartAt,
        newEndAt,
        {
          excludeContractSessionId:
            row.id,

          includeReservations:
            true,
        },
      );
    }

    const restoredStatus =
      row.timeChangePreviousStatus ??
      ContractSessionStatus.SCHEDULED;

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          serviceDate:
            requestedUgandaDate,

          scheduledStartAt:
            newStartAt,

          scheduledEndAt:
            newEndAt,

          requestedStartAt:
            null,

          timeChangeAcceptedAt:
            new Date(),

          timeChangeRejectedAt:
            null,

          timeChangeRejectionReason:
            null,

          timeChangePreviousStatus:
            null,

          status:
            restoredStatus,
        },
      });


    // TIME_CHANGE_ACCEPTED_NOTIFICATION_RESOLUTION
    try {
      await this.prisma.notification.updateMany({
        where: {
          userId,

          referenceType:
            'CONTRACT_SESSION',

          type:
            NotificationType.CONTRACT_ACTION_REQUIRED,

          referenceId:
            row.id,

          actionRequired:
            true,
        },

        data: {
          actionRequired:
            false,

          readAt:
            new Date(),
        },
      });
    } catch {
      // Session mutation remains authoritative.
    }


    // TIME_CHANGE_ACCEPTED_CLIENT_NOTIFICATION
    try {
      await this.notifications.create({
        userId:
          row.contract.clientId,

        type:
          NotificationType.CONTRACT_ACTION_REQUIRED,

        title:
          'Schedule change accepted',

        body:
          `Your caretaker accepted the new schedule for contract ${row.contract.publicCode}.`,

        referenceType:
          'CONTRACT_SESSION',

        referenceId:
          row.id,

        actionRequired:
          false,

        data: {
          contractId:
            row.contractId,

          contractSessionId:
            row.id,

          action:
            'TIME_CHANGE_ACCEPTED',

          scheduledStartAt:
            updated.scheduledStartAt,

          scheduledEndAt:
            updated.scheduledEndAt,
        },

        sendPush:
          true,
      });
    } catch {
      /*
       * The schedule change has already been accepted.
       * Notification failure must not roll back the operation.
       */
    }


    // TIME_CHANGE_REQUEST_NOTIFICATION_RESOLVED_ACCEPT
    try {
      /*
       * The caretaker has now completed the action that the
       * CONTRACT_SESSION notification requested.
       *
       * Resolve only this user's still-actionable notification
       * for this exact contract session.
       */
      await this.prisma.notification.updateMany({
        where: {
          userId,

          referenceType:
            'CONTRACT_SESSION',

          referenceId:
            row.id,

          actionRequired:
            true,
        },

        data: {
          actionRequired:
            false,

          /*
           * The caretaker necessarily saw/acted on the request,
           * so it should no longer count as unread either.
           */
          readAt:
            new Date(),
        },
      });
    } catch {
      /*
       * The authoritative schedule decision already succeeded.
       * Notification-state cleanup must never undo it.
       */
    }

    return {
      success: true,

      message:
        'Schedule change accepted',

      data:
        updated,
    };
  }

  async declineTimeChange(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
    reason?: string,
  ) {
    if (role !== Role.CARETAKER) {
      throw new ForbiddenException(
        'Only the assigned caretaker can decline a contract session schedule change',
      );
    }

    await this.assertContractParticipant(
      userId,
      role,
      contractId,
    );

    // TIME_CHANGE_EXACT_SESSION_OWNER_DECLINE_V1
    await this.assertCaretakerOwnsContractSession(
      userId,
      contractId,
      contractSessionId,
    );

    const cleanReason =
      reason?.trim();

    if (!cleanReason) {
      throw new BadRequestException({
        code:
          'TIME_CHANGE_DECLINE_REASON_REQUIRED',

        message:
          'Tell the client why you need to keep the original schedule.',
      });
    }

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,
        },

        include: {
          contract: true,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.status !==
        ContractSessionStatus.TIME_CHANGE_REQUESTED ||
      !row.requestedStartAt
    ) {
      throw new BadRequestException(
        'There is no schedule change awaiting a response',
      );
    }

    const restoredStatus =
      row.timeChangePreviousStatus ??
      ContractSessionStatus.SCHEDULED;

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          requestedStartAt:
            null,

          timeChangeRequestedAt:
            null,

          timeChangeAcceptedAt:
            null,

          timeChangeRejectedAt:
            new Date(),

          timeChangeRejectionReason:
            reason?.trim() ||
            null,

          timeChangePreviousStatus:
            null,

          status:
            restoredStatus,
        },
      });


    // TIME_CHANGE_DECLINED_NOTIFICATION_RESOLUTION
    try {
      await this.prisma.notification.updateMany({
        where: {
          userId,

          referenceType:
            'CONTRACT_SESSION',

          type:
            NotificationType.CONTRACT_ACTION_REQUIRED,

          referenceId:
            row.id,

          actionRequired:
            true,
        },

        data: {
          actionRequired:
            false,

          readAt:
            new Date(),
        },
      });
    } catch {
      // Session mutation remains authoritative.
    }


    // TIME_CHANGE_DECLINED_CLIENT_NOTIFICATION
    try {
      await this.notifications.create({
        userId:
          row.contract.clientId,

        type:
          NotificationType.CONTRACT_ACTION_REQUIRED,

        title:
          'Schedule change declined',

        body:
          `Your caretaker kept the original schedule for contract ${row.contract.publicCode}. Reason: ${cleanReason}`,

        referenceType:
          'CONTRACT_SESSION',

        referenceId:
          row.id,

        actionRequired:
          false,

        data: {
          contractId:
            row.contractId,

          contractSessionId:
            row.id,

          action:
            'TIME_CHANGE_DECLINED',

          reason:
            cleanReason,
        },

        sendPush:
          true,
      });
    } catch {
      /*
       * The response remains authoritative even if notification
       * persistence or push delivery fails.
       */
    }


    // TIME_CHANGE_REQUEST_NOTIFICATION_RESOLVED_DECLINE
    try {
      /*
       * The caretaker has now completed the action that the
       * CONTRACT_SESSION notification requested.
       *
       * Resolve only this user's still-actionable notification
       * for this exact contract session.
       */
      await this.prisma.notification.updateMany({
        where: {
          userId,

          referenceType:
            'CONTRACT_SESSION',

          referenceId:
            row.id,

          actionRequired:
            true,
        },

        data: {
          actionRequired:
            false,

          /*
           * The caretaker necessarily saw/acted on the request,
           * so it should no longer count as unread either.
           */
          readAt:
            new Date(),
        },
      });
    } catch {
      /*
       * The authoritative schedule decision already succeeded.
       * Notification-state cleanup must never undo it.
       */
    }

    return {
      success: true,

      message:
        'The original session schedule has been kept',

      data:
        updated,
    };
  }

  // ===========================================================================
  // CARETAKER RELIEF REQUEST
  // ===========================================================================

  async requestRelief(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
    dto: RequestReliefDto,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the assigned caretaker can request relief',
      );
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },

        select: {
          id: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,

          assignedCaretakerId:
            caretaker.id,
        },

        include: {
          contract: true,
          booking: true,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Relief can only be requested for an active contract',
      );
    }

    if (
      row.status ===
        ContractSessionStatus.CANCELLED_BY_CLIENT ||
      row.status ===
        ContractSessionStatus.SERVICE_FAILURE ||
      row.status ===
        ContractSessionStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `Relief cannot be requested from ${row.status}`,
      );
    }

    if (
      row.status ===
        ContractSessionStatus.RELIEF_REQUESTED ||
      row.status ===
        ContractSessionStatus.RELIEF_MATCHING
    ) {
      return {
        success: true,
        idempotent: true,

        message:
          'Relief is already being arranged for this service date',

        data:
          row,
      };
    }

    if (
      row.status ===
      ContractSessionStatus.TIME_CHANGE_REQUESTED
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_TIME_CHANGE_IN_PROGRESS',

        message:
          'The pending schedule change must be resolved before relief can be requested.',
      });
    }

    /*
     * MVP1 relief is resolved before operational materialization.
     *
     * Once Booking/Session exist, changing caretaker requires
     * operational reassignment rather than this pre-materialization
     * contract relief flow.
     */
    if (row.booking) {
      throw new BadRequestException({
        code:
          'SCHEDULE_EDIT_LOCKED',

        message:
          'Relief must be arranged before the operational booking is created.',
      });
    }

    /*
     * assignedCaretakerId intentionally remains unchanged.
     *
     * Therefore the current caretaker continues reserving the
     * occurrence while relief is unresolved.
     */
    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          reliefRequestedAt:
            new Date(),

          reliefRequestReason:
            dto.reason?.trim() ||
            null,

          reliefApprovedAt:
            null,

          proposedReliefCaretakerId:
            null,

          isReliefCaretaker:
            false,

          status:
            ContractSessionStatus.RELIEF_REQUESTED,
        },
      });

    // RELIEF_REQUEST_CLIENT_NOTIFICATION_V1
    try {
      const notificationSession =
        await this.prisma.contractSession.findUnique({
          where: {
            id:
              contractSessionId,
          },

          select: {
            id:
              true,

            contractId:
              true,

            scheduledStartAt:
              true,

            contract: {
              select: {
                clientId:
                  true,

                publicCode:
                  true,
              },
            },
          },
        });

      if (
        notificationSession
      ) {
        await this.notifications.create({
          userId:
            notificationSession
              .contract
              .clientId,

          type:
            NotificationType.SYSTEM,

          title:
            'Caretaker requested relief',

          body:
            `Your caretaker requested a replacement for one session in contract ${notificationSession.contract.publicCode}. Caretake is looking for an eligible caretaker.`,

          data: {
            contractId:
              notificationSession
                .contractId,

            contractSessionId:
              notificationSession
                .id,

            publicCode:
              notificationSession
                .contract
                .publicCode,

            scheduledStartAt:
              notificationSession
                .scheduledStartAt,

            action:
              'RELIEF_SEARCHING',
          },

          referenceType:
            'CONTRACT_SESSION',

          referenceId:
            notificationSession.id,

          actionRequired:
            false,

          sendPush:
            true,
        });
      }
    } catch {
      /*
       * Relief persistence already succeeded.
       * Notification delivery must never undo it.
       */
    }

    return {
      success: true,

      message:
        'Relief requested. Caretake will look for a replacement caretaker.',

      data:
        updated,
    };
  }

  // ===========================================================================
  // RELIEF MATCHING
  // ===========================================================================

  async matchReliefCaretaker(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    await this.assertContractParticipant(
      userId,
      role,
      contractId,
    );

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,
        },

        include: {
          contract: true,

          proposedReliefCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    // RELIEF_EXACT_SESSION_OWNER_MATCH_V1
    if (
      role ===
      Role.CARETAKER
    ) {
      await this.assertCaretakerOwnsContractSession(
        userId,
        contractId,
        contractSessionId,
      );
    }

    if (
      row.status !==
        ContractSessionStatus.RELIEF_REQUESTED &&
      row.status !==
        ContractSessionStatus.RELIEF_MATCHING
    ) {
      throw new BadRequestException(
        `Relief matching is not available from ${row.status}`,
      );
    }

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Relief matching is only available for an active contract',
      );
    }

    /*
     * Do not replace an already proposed relief caretaker while
     * client approval is outstanding.
     */
    if (
      row.status ===
        ContractSessionStatus.RELIEF_MATCHING &&
      row.proposedReliefCaretakerId
    ) {
      return {
        success: true,
        idempotent: true,

        message:
          role === Role.CLIENT
            ? 'A relief caretaker is already awaiting your approval.'
            : 'A relief caretaker is already awaiting client approval.',

        data: {
          contractSession:
            row,
        },
      };
    }

    const exclude = [
      row.contract.primaryCaretakerId,
      row.assignedCaretakerId,
      row.proposedReliefCaretakerId,
    ].filter(
      (
        value,
      ): value is string =>
        Boolean(value),
    );

    const candidates =
      await this.findSingleDateCandidates({
        serviceType:
          row.contract.serviceType,

        startAt:
          row.scheduledStartAt,

        endAt:
          row.scheduledEndAt,

        excludeCaretakerIds:
          exclude,
      });

    if (
      candidates.length ===
      0
    ) {
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          proposedReliefCaretakerId:
            null,

          status:
            ContractSessionStatus.RELIEF_MATCHING,
        },
      });

      // RELIEF_NO_MATCH_ESCALATION_V2
      try {
        const escalationSession =
          await this.prisma.contractSession.findUnique({
            where: {
              id:
                contractSessionId,
            },

            select: {
              id:
                true,

              contractId:
                true,

              scheduledStartAt:
                true,

              status:
                true,

              contract: {
                select: {
                  clientId:
                    true,

                  publicCode:
                    true,
                },
              },
            },
          });

        if (
          escalationSession
        ) {
          /*
           * Notify the client that automatic matching has
           * not succeeded yet.
           */
          const existingClientAlert =
            await this.prisma.notification.findFirst({
              where: {
                userId:
                  escalationSession
                    .contract
                    .clientId,

                referenceType:
                  'CONTRACT_SESSION',

                referenceId:
                  escalationSession.id,

                type:
                  NotificationType.CONTRACT_RELIEF_REQUIRED,

                data: {
                  path: [
                    'action',
                  ],

                  equals:
                    'RELIEF_ESCALATED',
                },
              },

              select: {
                id:
                  true,
              },
            });

          if (
            !existingClientAlert
          ) {
            await this.notifications.create({
              userId:
                escalationSession
                  .contract
                  .clientId,

              type:
                NotificationType.CONTRACT_RELIEF_REQUIRED,

              title:
                'Replacement still being arranged',

              body:
                `Caretake has not yet found an eligible replacement for one session in contract ${escalationSession.contract.publicCode}. Our team has been alerted and is reviewing the session.`,

              data: {
                contractId:
                  escalationSession
                    .contractId,

                contractSessionId:
                  escalationSession
                    .id,

                publicCode:
                  escalationSession
                    .contract
                    .publicCode,

                scheduledStartAt:
                  escalationSession
                    .scheduledStartAt,

                action:
                  'RELIEF_ESCALATED',
              },

              referenceType:
                'CONTRACT_SESSION',

              referenceId:
                escalationSession.id,

              actionRequired:
                false,

              sendPush:
                true,
            });
          }

          /*
           * Alert operational staff capable of managing
           * contracts or matching.
           */
          const staff =
            await this.prisma.staffProfile.findMany({
              where: {
                status:
                  'ACTIVE',

                permissions: {
                  some: {
                    revokedAt:
                      null,

                    permission: {
                      in: [
                        'CONTRACT_MANAGE',
                        'MATCHING_MANAGE',
                      ],
                    },
                  },
                },
              },

              select: {
                userId:
                  true,
              },
            });

          for (
            const staffMember of staff
          ) {
            const existingStaffAlert =
              await this.prisma.notification.findFirst({
                where: {
                  userId:
                    staffMember.userId,

                  referenceType:
                    'CONTRACT_SESSION',

                  referenceId:
                    escalationSession.id,

                  actionRequired:
                    true,

                  data: {
                    path: [
                      'action',
                    ],

                    equals:
                      'MANAGE_RELIEF_MATCHING',
                  },
                },

                select: {
                  id:
                    true,
                },
              });

            if (
              existingStaffAlert
            ) {
              continue;
            }

            await this.notifications.create({
              userId:
                staffMember.userId,

              type:
                NotificationType.CONTRACT_ACTION_REQUIRED,

              title:
                'Relief matching needs attention',

              body:
                `No eligible replacement caretaker was found for a session in contract ${escalationSession.contract.publicCode}. Manual review is required.`,

              data: {
                contractId:
                  escalationSession
                    .contractId,

                contractSessionId:
                  escalationSession
                    .id,

                publicCode:
                  escalationSession
                    .contract
                    .publicCode,

                scheduledStartAt:
                  escalationSession
                    .scheduledStartAt,

                action:
                  'MANAGE_RELIEF_MATCHING',
              },

              referenceType:
                'CONTRACT_SESSION',

              referenceId:
                escalationSession.id,

              actionRequired:
                true,

              sendPush:
                true,
            });
          }
        }
      } catch {
        /*
         * Matching result remains authoritative.
         * Escalation delivery is secondary.
         */
      }

      return {
        success: false,

        reason:
          'NO_ELIGIBLE_RELIEF_CARETAKER',

        message:
          'No eligible relief caretaker is currently available. Manager intervention is required.',
      };
    }

    const selected =
      candidates[0];

    /*
     * The proposal itself is not a reservation.
     *
     * The currently assigned caretaker continues to reserve this
     * occurrence until the client approves the replacement.
     */
    await this.caretakerSchedule.assertAvailable(
      selected.id,
      row.scheduledStartAt,
      row.scheduledEndAt,
      {
        includeReservations:
          true,
      },
    );

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          proposedReliefCaretakerId:
            selected.id,

          isReliefCaretaker:
            false,

          reliefApprovedAt:
            null,

          status:
            ContractSessionStatus.RELIEF_MATCHING,
        },

        include: {
          assignedCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },

          proposedReliefCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
      });

    // RELIEF_PROPOSAL_CLIENT_NOTIFICATION_V1
    try {
      const notificationSession =
        await this.prisma.contractSession.findUnique({
          where: {
            id:
              contractSessionId,
          },

          select: {
            id:
              true,

            contractId:
              true,

            status:
              true,

            scheduledStartAt:
              true,

            proposedReliefCaretakerId:
              true,

            proposedReliefCaretaker: {
              select: {
                id:
                  true,

                publicCode:
                  true,

                user: {
                  select: {
                    firstName:
                      true,

                    lastName:
                      true,
                  },
                },
              },
            },

            contract: {
              select: {
                clientId:
                  true,

                publicCode:
                  true,
              },
            },
          },
        });

      if (
        notificationSession &&
        notificationSession.status ===
          ContractSessionStatus.RELIEF_MATCHING &&
        notificationSession
          .proposedReliefCaretakerId
      ) {
        const existing =
          await this.prisma.notification.findFirst({
            where: {
              userId:
                notificationSession
                  .contract
                  .clientId,

              type:
                NotificationType.CONTRACT_RELIEF_REQUIRED,

              referenceType:
                'CONTRACT_SESSION',

              referenceId:
                notificationSession.id,

              actionRequired:
                true,
            },

            select: {
              id:
                true,
            },
          });

        if (
          !existing
        ) {
          const proposedName =
            [
              notificationSession
                .proposedReliefCaretaker
                ?.user
                .firstName,

              notificationSession
                .proposedReliefCaretaker
                ?.user
                .lastName,
            ]
              .filter(
                Boolean,
              )
              .join(' ');

          await this.notifications.create({
            userId:
              notificationSession
                .contract
                .clientId,

            type:
              NotificationType.CONTRACT_RELIEF_REQUIRED,

            title:
              'Replacement caretaker ready',

            body:
              proposedName
                ? `${proposedName} is available to replace your caretaker for one session in contract ${notificationSession.contract.publicCode}. Review and approve the replacement.`
                : `A replacement caretaker is available for one session in contract ${notificationSession.contract.publicCode}. Review and approve the replacement.`,

            data: {
              contractId:
                notificationSession
                  .contractId,

              contractSessionId:
                notificationSession
                  .id,

              publicCode:
                notificationSession
                  .contract
                  .publicCode,

              proposedReliefCaretakerId:
                notificationSession
                  .proposedReliefCaretakerId,

              proposedReliefCaretakerPublicCode:
                notificationSession
                  .proposedReliefCaretaker
                  ?.publicCode ??
                null,

              scheduledStartAt:
                notificationSession
                  .scheduledStartAt,

              action:
                'REVIEW_RELIEF_CARETAKER',
            },

            referenceType:
              'CONTRACT_SESSION',

            referenceId:
              notificationSession.id,

            actionRequired:
              true,

            sendPush:
              true,
          });
        }
      }
    } catch {
      /*
       * Matching is authoritative.
       * Push/in-app notification failure must not undo it.
       */
    }

    return {
      success: true,
      idempotent: false,

      message:
        role === Role.CLIENT
          ? 'Relief caretaker found. Review and approve the replacement.'
          : 'Relief caretaker found. Client approval is required.',

      data: {
        contractSession:
          updated,

        matchingScore:
          selected.score,
      },
    };
  }

  // ===========================================================================
  // CLIENT RELIEF APPROVAL
  // ===========================================================================

  async approveReliefCaretaker(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    if (
      role !==
      Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can approve a relief caretaker',
      );
    }

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,

          contract: {
            clientId:
              userId,
          },
        },

        include: {
          contract: true,

          assignedCaretaker: {
            select: {
              id: true,
              publicCode: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },

          proposedReliefCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },

          booking: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.status !==
        ContractSessionStatus.RELIEF_MATCHING ||
      !row.proposedReliefCaretakerId ||
      !row.proposedReliefCaretaker
    ) {
      throw new BadRequestException(
        'There is no relief caretaker awaiting approval',
      );
    }

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Relief approval is only available for an active contract',
      );
    }

    if (row.booking) {
      throw new BadRequestException({
        code:
          'SCHEDULE_EDIT_LOCKED',

        message:
          'The operational booking has already been created for this service date.',
      });
    }

    /*
     * The proposed caretaker has not yet reserved this interval.
     * Re-check immediately before transferring the reservation.
     */
    await this.caretakerSchedule.assertAvailable(
      row.proposedReliefCaretakerId,
      row.scheduledStartAt,
      row.scheduledEndAt,
      {
        includeReservations:
          true,
      },
    );

    const now =
      new Date();

    const reliefCaretakerId =
      row.proposedReliefCaretakerId;

    /*
     * Reservation transfer:
     *
     * BEFORE:
     * assignedCaretakerId = current/primary caretaker
     *
     * AFTER:
     * assignedCaretakerId = approved relief caretaker
     *
     * CaretakerScheduleService therefore releases the original
     * caretaker and reserves the relief caretaker automatically.
     */
    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          assignedCaretakerId:
            reliefCaretakerId,

          proposedReliefCaretakerId:
            null,

          isReliefCaretaker:
            true,

          reliefApprovedAt:
            now,

          status:
            ContractSessionStatus.CONFIRMED,
        },

        include: {
          assignedCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,

              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
      });

    // RELIEF_APPROVAL_NOTIFICATIONS_V1
    try {
      /*
       * Client has completed the relief-review action.
       */
      await this.prisma.notification.updateMany({
        where: {
          userId,

          type:
            NotificationType.CONTRACT_RELIEF_REQUIRED,

          referenceType:
            'CONTRACT_SESSION',

          referenceId:
            contractSessionId,

          actionRequired:
            true,
        },

        data: {
          actionRequired:
            false,

          readAt:
            new Date(),
        },
      });

      const finalSession =
        await this.prisma.contractSession.findUnique({
          where: {
            id:
              contractSessionId,
          },

          select: {
            id:
              true,

            contractId:
              true,

            scheduledStartAt:
              true,

            scheduledEndAt:
              true,

            assignedCaretakerId:
              true,

            assignedCaretaker: {
              select: {
                userId:
                  true,

                publicCode:
                  true,
              },
            },

            contract: {
              select: {
                publicCode:
                  true,
              },
            },
          },
        });

      /*
       * row is the pre-approval session loaded by this method.
       * Its assignedCaretakerId is therefore the original
       * caretaker who requested relief.
       */
      const originalCaretaker =
        row.assignedCaretakerId
          ? await this.prisma.caretakerProfile.findUnique({
              where: {
                id:
                  row.assignedCaretakerId,
              },

              select: {
                userId:
                  true,
              },
            })
          : null;

      if (
        finalSession &&
        originalCaretaker?.userId
      ) {
        await this.notifications.create({
          userId:
            originalCaretaker.userId,

          type:
            NotificationType.SYSTEM,

          title:
            'Relief approved',

          body:
            `Your relief request for contract ${finalSession.contract.publicCode} was approved. You are no longer responsible for this care session.`,

          data: {
            contractId:
              finalSession.contractId,

            contractSessionId:
              finalSession.id,

            publicCode:
              finalSession
                .contract
                .publicCode,

            action:
              'RELIEF_APPROVED_ORIGINAL_CARETAKER',
          },

          referenceType:
            'CONTRACT_SESSION',

          referenceId:
            finalSession.id,

          actionRequired:
            false,

          sendPush:
            true,
        });
      }

      if (
        finalSession
          ?.assignedCaretaker
          ?.userId
      ) {
        /*
         * Avoid accidentally notifying the same caretaker twice
         * if a future workflow ever reuses the same profile.
         */
        if (
          finalSession
            .assignedCaretaker
            .userId !==
          originalCaretaker?.userId
        ) {
          await this.notifications.create({
            userId:
              finalSession
                .assignedCaretaker
                .userId,

            type:
              NotificationType.SYSTEM,

            title:
              'Relief care confirmed',

            body:
              `You are confirmed to provide care for one session in contract ${finalSession.contract.publicCode}.`,

            data: {
              contractId:
                finalSession.contractId,

              contractSessionId:
                finalSession.id,

              publicCode:
                finalSession
                  .contract
                  .publicCode,

              scheduledStartAt:
                finalSession
                  .scheduledStartAt,

              scheduledEndAt:
                finalSession
                  .scheduledEndAt,

              action:
                'RELIEF_ASSIGNMENT_CONFIRMED',
            },

            referenceType:
              'CONTRACT_SESSION',

            referenceId:
              finalSession.id,

            actionRequired:
              false,

            sendPush:
              true,
          });
        }
      }
    } catch {
      /*
       * Relief approval has already committed.
       * Notification cleanup/delivery is secondary.
       */
    }

    return {
      success: true,

      message:
        'Relief caretaker approved for this service date',

      data:
        updated,
    };
  }

  // ===========================================================================
  // CONTRACT SESSION -> BOOKING -> SESSION
  // ===========================================================================

  async materializeContractSession(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    await this.assertContractParticipant(
      userId,
      role,
      contractId,
    );

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,
        },

        include: {
          contract: true,

          booking: {
            include: {
              assignments: true,
              session: true,
            },
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (row.booking) {
      return {
        success: true,
        idempotent: true,

        message:
          'Contract service date is already materialized',

        data:
          row.booking,
      };
    }

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Only active contracts can create bookings',
      );
    }

    if (
      row.status ===
        ContractSessionStatus.CANCELLED_BY_CLIENT ||
      row.status ===
        ContractSessionStatus.SERVICE_FAILURE ||
      row.status ===
        ContractSessionStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `This service date cannot be materialized from ${row.status}`,
      );
    }

    if (
      row.status ===
        ContractSessionStatus.RELIEF_REQUESTED ||
      row.status ===
        ContractSessionStatus.RELIEF_MATCHING
    ) {
      throw new BadRequestException(
        'Relief must be resolved before this service date can be materialized',
      );
    }

    if (
      row.status ===
      ContractSessionStatus.TIME_CHANGE_REQUESTED
    ) {
      throw new BadRequestException({
        code:
          'SCHEDULE_EDIT_LOCKED',

        message:
          'The pending time change must be resolved before this service date can be prepared.',
      });
    }

    if (
      !row.assignedCaretakerId
    ) {
      throw new BadRequestException(
        'A caretaker must be assigned before creating the booking',
      );
    }

    if (
      row.isReliefCaretaker &&
      !row.reliefApprovedAt
    ) {
      throw new BadRequestException(
        'Client must approve the relief caretaker before the booking is created',
      );
    }

    /*
     * This ContractSession itself is already the authoritative
     * schedule reservation. Exclude it while checking all other
     * schedule authorities.
     */
    await this.caretakerSchedule.assertAvailable(
      row.assignedCaretakerId,
      row.scheduledStartAt,
      row.scheduledEndAt,
      {
        excludeContractSessionId:
          row.id,

        includeReservations:
          true,
      },
    );

    const bookingPublicCode =
      this.generateCode(
        'BK',
      );

    const sessionPublicCode =
      this.generateCode(
        'SS',
      );

    const now =
      new Date();

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          /*
           * Booking.contractSessionId is unique.
           *
           * This makes materialization idempotent.
           */
          const alreadyCreated =
            await tx.booking.findUnique({
              where: {
                contractSessionId:
                  row.id,
              },

              include: {
                assignments: true,
                session: true,
              },
            });

          if (
            alreadyCreated
          ) {
            return {
              booking:
                alreadyCreated,

              idempotent:
                true,
            };
          }

          const booking =
            await tx.booking.create({
              data: {
                publicCode:
                  bookingPublicCode,

                clientId:
                  row.contract.clientId,

                serviceType:
                  row.contract.serviceType,

                bookingMode:
                  BookingMode.SCHEDULED,

                matchingPreference:
                  MatchingPreference.SPECIFIC_CT,

                preferredCaretakerId:
                  row.assignedCaretakerId,

                requestedStartAt:
                  row.scheduledStartAt,

                requestedDurationMinutes:
                  Math.max(
                    1,
                    Math.round(
                      (
                        row.scheduledEndAt.getTime() -
                        row.scheduledStartAt.getTime()
                      ) /
                        60_000,
                    ),
                  ),

                serviceLocationId:
                  row.contract.serviceLocationId,

                specialInstructions:
                  row.contract.specialInstructions,

                status:
                  BookingStatus.CONFIRMED,

                contractId:
                  row.contract.id,

                contractSessionId:
                  row.id,

                confirmedAt:
                  now,
              },
            });

          const assignment =
            await tx.caretakerAssignment.create({
              data: {
                bookingId:
                  booking.id,

                caretakerId:
                  row.assignedCaretakerId!,

                type:
                  row.isReliefCaretaker
                    ? AssignmentType.RELIEF
                    : AssignmentType.PRIMARY_CONTRACT,

                status:
                  AssignmentStatus.ACTIVE,

                scheduledStartAt:
                  row.scheduledStartAt,

                scheduledEndAt:
                  row.scheduledEndAt,

                notes:
                  row.isReliefCaretaker
                    ? 'Approved contract relief assignment'
                    : 'Primary contract assignment',
              },
            });

          const session =
            await tx.session.create({
              data: {
                publicCode:
                  sessionPublicCode,

                bookingId:
                  booking.id,

                clientId:
                  row.contract.clientId,

                caretakerId:
                  row.assignedCaretakerId!,

                status:
                  SessionStatus.UPCOMING,

                scheduledStartAt:
                  row.scheduledStartAt,

                scheduledEndAt:
                  row.scheduledEndAt,
              },
            });

          if (
            row.status !==
            ContractSessionStatus.CONFIRMED
          ) {
            await tx.contractSession.update({
              where: {
                id:
                  row.id,
              },

              data: {
                status:
                  ContractSessionStatus.CONFIRMED,
              },
            });
          }

          return {
            booking: {
              ...booking,

              assignments: [
                assignment,
              ],

              session,
            },

            idempotent:
              false,
          };
        },
      );

    return {
      success: true,

      idempotent:
        result.idempotent,

      message:
        'Contract service date is ready for the normal Caretake session workflow',

      data:
        result.booking,
    };
  }

  // ===========================================================================
  // PRIMARY CONTRACT CANDIDATES
  // ===========================================================================

  private async findContractCandidates(
    input: {
      serviceType: any;

      scheduleDays: Array<{
        dayOfWeek: any;
        startTime: string;
        durationMinutes: number;
      }>;

      startDate: Date;
      endDate: Date;

      excludeCaretakerIds:
        string[];

      preferredCaretakerId?:
        string | null;
    },
  ) {
    const candidates =
      await this.prisma.caretakerProfile.findMany({
        where: {
          operationalStatus:
            CaretakerStatus.ACTIVE,

          /*
           * Contract work is future scheduled work.
           *
           * OFFLINE means the caretaker is not broadcasting
           * live availability right now; it does not by itself
           * prohibit future contract work.
           */
          availabilityStatus: {
            in: [
              AvailabilityStatus.AVAILABLE,
              AvailabilityStatus.OFFLINE,
            ],
          },

          user: {
            status:
              UserStatus.ACTIVE,

            deletedAt:
              null,
          },

          services: {
            some: {
              serviceType:
                input.serviceType,

              active:
                true,
            },
          },

          ...(input.excludeCaretakerIds.length
            ? {
                id: {
                  notIn:
                    input.excludeCaretakerIds,
                },
              }
            : {}),
        },

        include: {
          _count: {
            select: {
              primaryContracts:
                true,

              assignments:
                true,
            },
          },
        },

        take: 100,
      });

    const occurrences =
      this.expandContractOccurrences(
        input.scheduleDays,
        input.startDate,
        input.endDate,
      );

    if (
      occurrences.length ===
      0
    ) {
      return [];
    }

    const eligible:
      Array<{
        id: string;
        score: number;
      }> = [];

    for (
      const candidate of
        candidates
    ) {
      /*
       * Caretaker availability model:
       *
       * Caretakers do not maintain recurring working-hour windows.
       *
       * Candidate willingness is represented by the caretaker's
       * operational/availability state above. Actual availability
       * for this contract is determined by checking every concrete
       * contract occurrence against the shared schedule authority.
       */
/*
       * Schedule authority:
       *
       * Check each real occurrence using the shared exact
       * half-open overlap logic.
       */
      let hasConflict =
        false;

      for (
        const occurrence of
          occurrences
      ) {
        const conflict =
          await this.caretakerSchedule.hasConflict(
            candidate.id,
            occurrence.startAt,
            occurrence.endAt,
            {
              includeReservations:
                true,
            },
          );

        if (conflict) {
          hasConflict =
            true;
          break;
        }
      }

      if (hasConflict) {
        continue;
      }

      const ratingScore =
        Math.max(
          0,
          Math.min(
            5,
            candidate.rating,
          ),
        ) *
        10;

      const reliabilityScore =
        Math.max(
          0,
          Math.min(
            100,
            candidate.completionRate,
          ),
        ) *
        0.35;

      const workloadPenalty =
        candidate._count.primaryContracts *
          7 +
        candidate._count.assignments *
          0.1;

      eligible.push({
        id:
          candidate.id,

        score:
          ratingScore +
          reliabilityScore -
          workloadPenalty,
      });
    }

    return eligible.sort(
      (
        left,
        right,
      ) => {
        const leftPreferred =
          Boolean(
            input.preferredCaretakerId &&
            left.id ===
              input.preferredCaretakerId,
          );

        const rightPreferred =
          Boolean(
            input.preferredCaretakerId &&
            right.id ===
              input.preferredCaretakerId,
          );

        if (
          leftPreferred !==
          rightPreferred
        ) {
          return leftPreferred
            ? -1
            : 1;
        }

        return (
          right.score -
          left.score
        );
      },
    );
  }

  // ===========================================================================
  // SINGLE-DATE RELIEF CANDIDATES
  // ===========================================================================

  private async findSingleDateCandidates(
    input: {
      serviceType: any;
      startAt: Date;
      endAt: Date;

      excludeCaretakerIds:
        string[];
    },
  ) {
    const candidates =
      await this.prisma.caretakerProfile.findMany({
        where: {
          operationalStatus:
            CaretakerStatus.ACTIVE,

          availabilityStatus: {
            in: [
              AvailabilityStatus.AVAILABLE,
              AvailabilityStatus.OFFLINE,
            ],
          },

          user: {
            status:
              UserStatus.ACTIVE,

            deletedAt:
              null,
          },

          services: {
            some: {
              serviceType:
                input.serviceType,

              active:
                true,
            },
          },

          ...(input.excludeCaretakerIds.length
            ? {
                id: {
                  notIn:
                    input.excludeCaretakerIds,
                },
              }
            : {}),
        },

        select: {
          id: true,
          rating: true,
          completionRate: true,
          totalJobs: true,
        },

        take: 100,
      });

    const eligible:
      Array<{
        id: string;
        score: number;
      }> = [];

    for (
      const candidate of
        candidates
    ) {
      const conflict =
        await this.caretakerSchedule.hasConflict(
          candidate.id,
          input.startAt,
          input.endAt,
          {
            includeReservations:
              true,
          },
        );

      if (conflict) {
        continue;
      }

      const score =
        Math.max(
          0,
          Math.min(
            5,
            candidate.rating,
          ),
        ) *
          10 +
        Math.max(
          0,
          Math.min(
            100,
            candidate.completionRate,
          ),
        ) *
          0.4 -
        Math.min(
          20,
          candidate.totalJobs *
            0.02,
        );

      eligible.push({
        id:
          candidate.id,

        score,
      });
    }

    return eligible.sort(
      (
        left,
        right,
      ) =>
        right.score -
        left.score,
    );
  }

  // ===========================================================================
  // CONTRACT OCCURRENCE EXPANSION
  // ===========================================================================

  private expandContractOccurrences(
    scheduleDays: Array<{
      dayOfWeek: any;
      startTime: string;
      durationMinutes: number;
    }>,
    startDate: Date,
    endDate: Date,
  ): Array<{
    startAt: Date;
    endAt: Date;
  }> {
    const result:
      Array<{
        startAt: Date;
        endAt: Date;
      }> = [];

    /*
     * Contract startDate/endDate are UTC-midnight DATE KEYS
     * representing Uganda calendar dates.
     */
    const cursor =
      new Date(
        Date.UTC(
          startDate.getUTCFullYear(),
          startDate.getUTCMonth(),
          startDate.getUTCDate(),
          0,
          0,
          0,
          0,
        ),
      );

    const finalDate =
      new Date(
        Date.UTC(
          endDate.getUTCFullYear(),
          endDate.getUTCMonth(),
          endDate.getUTCDate(),
          0,
          0,
          0,
          0,
        ),
      );

    while (
      cursor.getTime() <=
      finalDate.getTime()
    ) {
      const dayOfWeek =
        this.prismaDayOfWeek(
          cursor.getUTCDay(),
        );

      const matchingDays =
        scheduleDays.filter(
          (scheduleDay) =>
            scheduleDay.dayOfWeek ===
            dayOfWeek,
        );

      for (
        const scheduleDay of
          matchingDays
      ) {
        const [
          hour,
          minute,
        ] =
          scheduleDay.startTime
            .split(':')
            .map(Number);

        if (
          !Number.isInteger(
            hour,
          ) ||
          !Number.isInteger(
            minute,
          ) ||
          hour < 0 ||
          hour > 23 ||
          minute < 0 ||
          minute > 59
        ) {
          continue;
        }

        /*
         * startTime is a Uganda-local wall-clock value.
         *
         * Convert the wall clock into its physical UTC instant:
         *
         * 08:00 Uganda
         * -> Date.UTC(...08:00) - 3h
         * -> 05:00 UTC
         *
         * This MUST stay identical to ContractService's
         * expandSessions() conversion.
         */
        const ugandaWallClockAsUtc =
          Date.UTC(
            cursor.getUTCFullYear(),
            cursor.getUTCMonth(),
            cursor.getUTCDate(),
            hour,
            minute,
            0,
            0,
          );

        const startAt =
          new Date(
            ugandaWallClockAsUtc -
              UGANDA_UTC_OFFSET_MS,
          );

        const endAt =
          new Date(
            startAt.getTime() +
              scheduleDay.durationMinutes *
                60_000,
          );

        result.push({
          startAt,
          endAt,
        });
      }

      cursor.setUTCDate(
        cursor.getUTCDate() +
          1,
      );
    }

    return result.sort(
      (
        left,
        right,
      ) =>
        left.startAt.getTime() -
        right.startAt.getTime(),
    );
  }

  /**
   * Convert a physical UTC instant to our Uganda calendar
   * DATE KEY representation.
   *
   * Example:
   *
   * 2026-09-05T22:30:00Z
   * = 2026-09-06 01:30 Uganda
   *
   * returns:
   * 2026-09-06T00:00:00Z
   */
  private ugandaDateKey(
    instant: Date,
  ) {
    const ugandaClock =
      new Date(
        instant.getTime() +
          UGANDA_UTC_OFFSET_MS,
      );

    return new Date(
      Date.UTC(
        ugandaClock.getUTCFullYear(),
        ugandaClock.getUTCMonth(),
        ugandaClock.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
    );
  }

  private prismaDayOfWeek(
    utcDay: number,
  ) {
    switch (utcDay) {
      case 0:
        return 'SUNDAY';

      case 1:
        return 'MONDAY';

      case 2:
        return 'TUESDAY';

      case 3:
        return 'WEDNESDAY';

      case 4:
        return 'THURSDAY';

      case 5:
        return 'FRIDAY';

      case 6:
        return 'SATURDAY';

      default:
        throw new Error(
          'Invalid weekday',
        );
    }
  }

  // ===========================================================================
  // EXACT CARETAKER / CONTRACT SESSION ACCESS
  // ===========================================================================

  private async assertCaretakerOwnsContractSession(
    userId: string,
    contractId: string,
    contractSessionId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },

        select: {
          id:
            true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    const session =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,

          contractId,

          assignedCaretakerId:
            caretaker.id,
        },

        select: {
          id:
            true,
        },
      });

    if (!session) {
      throw new ForbiddenException(
        'You are not the caretaker assigned to this care session',
      );
    }

    return caretaker;
  }

  // ===========================================================================
  // CONTRACT ACCESS
  // ===========================================================================

  private async assertContractParticipant(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },

        select: {
          id: true,
          clientId: true,
          primaryCaretakerId:
            true,
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      role ===
      Role.CLIENT
    ) {
      if (
        contract.clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'You do not have access to this contract',
        );
      }

      return;
    }

    if (
      role ===
      Role.CARETAKER
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            userId,
          },

          select: {
            id: true,
          },
        });

      if (!caretaker) {
        throw new NotFoundException(
          'Caretaker profile not found',
        );
      }

      /*
       * A caretaker participates if they are:
       *
       * 1. the contract primary caretaker;
       * 2. assigned to an occurrence; or
       * 3. proposed as relief for an occurrence.
       */
      const sessionParticipation =
        await this.prisma.contractSession.findFirst({
          where: {
            contractId,

            OR: [
              {
                assignedCaretakerId:
                  caretaker.id,
              },

              {
                proposedReliefCaretakerId:
                  caretaker.id,
              },
            ],
          },

          select: {
            id: true,
          },
        });

      if (
        contract.primaryCaretakerId !==
          caretaker.id &&
        !sessionParticipation
      ) {
        throw new ForbiddenException(
          'You do not participate in this contract',
        );
      }

      return;
    }

    throw new ForbiddenException(
      'Unsupported role',
    );
  }

  // ===========================================================================
  // AVAILABILITY HELPERS
  // ===========================================================================

  private timeWithinRule(
    requestedStart: string,
    durationMinutes: number,
    ruleStart: string,
    ruleEnd: string,
  ) {
    const start =
      this.timeToMinutes(
        requestedStart,
      );

    const end =
      start +
      durationMinutes;

    return (
      start >=
        this.timeToMinutes(
          ruleStart,
        ) &&
      end <=
        this.timeToMinutes(
          ruleEnd,
        )
    );
  }

  private timeToMinutes(
    value: string,
  ) {
    const [
      hour,
      minute,
    ] =
      value
        .split(':')
        .map(Number);

    return (
      hour *
        60 +
      minute
    );
  }

  // ===========================================================================
  // PUBLIC CODE
  // ===========================================================================

  private generateCode(
    prefix: string,
  ) {
    return `${prefix}-${randomBytes(
      4,
    )
      .toString('hex')
      .toUpperCase()}`;
  }
}