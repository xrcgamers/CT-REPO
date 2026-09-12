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

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Time changes are only available for an active contract',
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
        `Time change is not available from ${row.status}`,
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
        'Requested start time is invalid',
      );
    }

    if (
      requestedStartAt.getTime() <=
      Date.now()
    ) {
      throw new BadRequestException(
        'Requested start time must be in the future',
      );
    }

    /*
     * IMPORTANT:
     *
     * The ContractSession serviceDate is the Uganda calendar
     * date key.
     *
     * Comparing UTC dates directly is incorrect for Uganda
     * evening/morning boundary cases.
     */
    const requestedUgandaDate =
      this.ugandaDateKey(
        requestedStartAt,
      );

    if (
      requestedUgandaDate.getTime() !==
      row.serviceDate.getTime()
    ) {
      throw new BadRequestException(
        'A contract time change must remain on the same service date',
      );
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

          status:
            ContractSessionStatus.TIME_CHANGE_REQUESTED,
        },
      });

    return {
      success: true,

      message:
        'Time change requested for this service date',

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

    if (
      row.status !==
        ContractSessionStatus.TIME_CHANGE_REQUESTED ||
      !row.requestedStartAt
    ) {
      throw new BadRequestException(
        'There is no time change awaiting acceptance',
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

    const durationMs =
      row.scheduledEndAt.getTime() -
      row.scheduledStartAt.getTime();

    const newStartAt =
      row.requestedStartAt;

    /*
     * Protect the occurrence calendar date at acceptance time
     * as well.
     */
    const requestedUgandaDate =
      this.ugandaDateKey(
        newStartAt,
      );

    if (
      requestedUgandaDate.getTime() !==
      row.serviceDate.getTime()
    ) {
      throw new BadRequestException(
        'The requested time is no longer valid for this service date',
      );
    }

    const newEndAt =
      new Date(
        newStartAt.getTime() +
          durationMs,
      );

    if (
      row.assignedCaretakerId
    ) {
      /*
       * Availability can change between request and acceptance,
       * so this check is intentionally repeated.
       */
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

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },

        data: {
          scheduledStartAt:
            newStartAt,

          scheduledEndAt:
            newEndAt,

          requestedStartAt:
            null,

          timeChangeAcceptedAt:
            new Date(),

          status:
            ContractSessionStatus.CONFIRMED,
        },
      });

    return {
      success: true,

      message:
        'Time change accepted',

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

    return {
      success: true,

      message:
        'Relief requested. Caretake will look for a replacement caretaker.',

      data: {
        ...updated,

        /*
         * RequestReliefDto currently supplies an optional reason.
         *
         * Until a dedicated persisted ContractSession reason field
         * is confirmed in Prisma, do not write it into an unrelated
         * column.
         */
        reliefReason:
          dto.reason?.trim() ||
          null,
      },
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
          availabilityRules: {
            where: {
              active:
                true,
            },
          },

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
       * Willingness gate:
       *
       * recurring availability rules must cover every requested
       * contract schedule window.
       */
      const coversSchedule =
        input.scheduleDays.every(
          (scheduleDay) =>
            candidate.availabilityRules.some(
              (rule) =>
                rule.dayOfWeek ===
                  scheduleDay.dayOfWeek &&
                this.timeWithinRule(
                  scheduleDay.startTime,
                  scheduleDay.durationMinutes,
                  rule.startTime,
                  rule.endTime,
                ),
            ),
        );

      if (
        !coversSchedule
      ) {
        continue;
      }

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
      ) =>
        right.score -
        left.score,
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