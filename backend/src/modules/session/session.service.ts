import { RequestSessionFinishDto } from './dto/request-session-finish.dto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  AvailabilityStatus,
  BookingStatus,
  LocationPrecision,
  LocationPurpose,
  Role,
  SessionActivityStatus,
  SessionCompletionMethod,
  SessionEventType,
  SessionExtensionStatus,
  SessionStartMethod,
  SessionStatus,
} from '@prisma/client';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomInt,
} from 'crypto';
import * as bcrypt from 'bcrypt';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  ContractSessionPayoutService,
} from '../finance/contract-session-payout.service';
import {
  AddSessionActivityDto,
} from './dto/add-session-activity.dto';
import {
  RemoveSessionActivityDto,
} from './dto/remove-session-activity.dto';
import { CareCircleAuthorizationService } from '../care-circle/care-circle-authorization.service';
import { CareCircleNotificationService } from '../care-circle/care-circle-notification.service';
import {
  ActivityPolicyService,
} from '../activities/activity-policy.service';
import {
  NotificationService,
} from '../communications/notification.service';
import {
  ArriveSessionDto,
} from './dto/arrive-session.dto';
import {
  FlagSessionActivityDto,
} from './dto/flag-session-activity.dto';
import {
  RequestSessionExtensionDto,
} from './dto/request-session-extension.dto';
import {
  SESSION_AUTO_COMPLETE_MINUTES,
} from './session.constants';
import {
  SessionQueueService,
} from './session-queue.service';
import { calculateActualBookingCharge } from '../finance/actual-booking-charge';

@Injectable()
export class SessionService {
  private readonly logger = new Logger('SessionService');
  constructor(

    private readonly prisma:
      PrismaService,
    private readonly sessionQueue:
      SessionQueueService,
    private readonly activityPolicyService:
      ActivityPolicyService,
    private readonly notificationService:
      NotificationService,
    private readonly careCircleAuthorization:
      CareCircleAuthorizationService,
    private readonly careCircleNotifications:
      CareCircleNotificationService,

    private readonly contractSessionPayout:
      ContractSessionPayoutService,
  ) {}

  async getSession(
    userId: string,
    role: Role,
    sessionId: string,
  ) {
    const session =
      await this.prisma.session.findUnique({
        where: {
          id: sessionId,
        },
        include: {
          booking: {
  include: {
    serviceLocation: true,
    pricingSnapshot: true,
  },
},
          activities: {
            orderBy: {
              createdAt: 'asc',
            },
          },
          events: {
            orderBy: {
              occurredAt: 'asc',
            },
            select: {
              id: true,
              type: true,
              occurredAt: true,
              metadata: true,
            },
          },
          caretaker: {
            select: {
              id: true,
              publicCode: true,
              userId: true,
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

    if (!session) {
      throw new NotFoundException(
        'Session not found',
      );
    }

    if (role === Role.CLIENT) {
      await this.careCircleAuthorization.requireSessionAccess(
        userId,
        sessionId,
      );
    } else {
      this.assertSessionParticipant(
        session,
        userId,
        role,
      );
    }

    const pricingSnapshot =
  session.booking
    .pricingSnapshot;

const charge = pricingSnapshot
  ? calculateActualBookingCharge(
      pricingSnapshot,
      session.actualWorkedSeconds,
    )
  : null;

const billing = pricingSnapshot && charge
  ? {
      currency: pricingSnapshot.currency,
      requestedMinutes: charge.requestedMinutes,
      workedMinutes: charge.workedMinutes,
      estimatedAmount: charge.estimatedTotalAmount,
      estimatedCareAmount: charge.estimatedCareAmount,
      actualCareAmount: charge.actualCareAmount,
      clientTransportAmount: charge.clientTransportAmount,
      expectedAmount: charge.finalAmount,
    }
  : null;

    return {
  success: true,

  data: {
    ...session,
    billing,
  },
};
  }

  async markEnRoute(
    userId: string,
    role: Role,
    sessionId: string,
  ) {
    this.assertCaretakerRole(role);

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    if (
      session.status ===
      SessionStatus.CT_EN_ROUTE
    ) {
      return {
        success: true,
        message:
          'Session is already marked en route',
        data: session,
      };
    }

    if (
      session.status !==
      SessionStatus.UPCOMING
    ) {
      throw new BadRequestException(
        `Session cannot be marked en route from ${session.status}`,
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.session.findUnique({
              where: {
                id: session.id,
              },
            });

          if (!current) {
            throw new NotFoundException(
              'Session not found',
            );
          }

          if (
            current.status !==
            SessionStatus.UPCOMING
          ) {
            throw new BadRequestException(
              `Session cannot be marked en route from ${current.status}`,
            );
          }

          const changed =
            await tx.session.update({
              where: {
                id: session.id,
              },
              data: {
                status:
                  SessionStatus.CT_EN_ROUTE,
                enRouteAt: now,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.CT_EN_ROUTE,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                source:
                  'caretaker-mobile',
              },
            },
          });

          return changed;
        },
      );

    // CARE_CIRCLE_EVENT_EN_ROUTE
    await this.careCircleNotifications.notifyBooking(
      session.bookingId,
      {
        title: 'Caretaker is on the way',
        body: 'The Caretaker is travelling to the confirmed care location.',
        referenceType: 'Session',
        referenceId: session.id,
      },
    );

    return {
      success: true,
      message:
        'Caretaker marked en route',
      data: updated,
    };
  }

  async markArrived(
    userId: string,
    role: Role,
    sessionId: string,
    dto: ArriveSessionDto,
  ) {
    this.assertCaretakerRole(role);

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    if (
      session.status ===
      SessionStatus.CT_ARRIVED
    ) {
      return {
        success: true,
        message:
          'Caretaker is already marked arrived',
        data: session,
      };
    }

    if (
      session.status !==
        SessionStatus.CT_EN_ROUTE &&
      session.status !==
        SessionStatus.UPCOMING
    ) {
      throw new BadRequestException(
        `Session cannot be marked arrived from ${session.status}`,
      );
    }

    if (
      dto.accuracyMeters !== undefined &&
      dto.accuracyMeters > 1000
    ) {
      throw new BadRequestException(
        'Location accuracy is too low to record arrival',
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.session.findUnique({
              where: {
                id: session.id,
              },
            });

          if (!current) {
            throw new NotFoundException(
              'Session not found',
            );
          }

          if (
            current.status !==
              SessionStatus.CT_EN_ROUTE &&
            current.status !==
              SessionStatus.UPCOMING
          ) {
            throw new BadRequestException(
              `Session cannot be marked arrived from ${current.status}`,
            );
          }

          const changed =
            await tx.session.update({
              where: {
                id: session.id,
              },
              data: {
                status:
                  SessionStatus.CT_ARRIVED,
                arrivedAt: now,
                enRouteAt:
                  current.enRouteAt ??
                  now,
              },
            });

          await tx.locationEvent.create({
            data: {
              userId,
              bookingId:
                session.bookingId,
              sessionId:
                session.id,
              latitude:
                dto.latitude,
              longitude:
                dto.longitude,
              accuracyMeters:
                dto.accuracyMeters,
              purpose:
                LocationPurpose.ARRIVAL_CHECK,
              precision:
                LocationPrecision.EXACT,
              capturedAt:
                now,
            },
          });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.CT_ARRIVED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                accuracyMeters:
                  dto.accuracyMeters ??
                  null,
              },
            },
          });

          return changed;
        },
      );

    // CARE_CIRCLE_EVENT_ARRIVED
    await this.careCircleNotifications.notifyBooking(
      session.bookingId,
      {
        title: 'Caretaker has arrived',
        body: 'The Caretaker has arrived at the confirmed care location.',
        referenceType: 'Session',
        referenceId: session.id,
      },
    );

    return {
      success: true,
      message:
        'Caretaker arrival recorded',
      data: updated,
    };
  }

  async issueStartPin(
    userId: string,
    role: Role,
    sessionId: string,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException({
        code: 'START_PIN_CLIENT_ONLY',
        message: 'Only the client can request the session verification code.',
      });
    }

    const session =
      await this.getClientSession(
        userId,
        sessionId,
      );

    if (
      session.status !==
      SessionStatus.CT_ARRIVED
    ) {
      throw new BadRequestException({
        code: 'CARETAKER_NOT_ARRIVED',
        message: 'The verification code is available after the caretaker confirms arrival.',
      });
    }

    const existingPin = await this.prisma.sessionPin.findUnique({
      where: { sessionId: session.id },
    });

    if (
      existingPin &&
      !existingPin.consumedAt &&
      existingPin.expiresAt > new Date()
    ) {
      if (!existingPin.encryptedPin) {
        throw new ConflictException({
          code: 'START_PIN_RECOVERY_UNAVAILABLE',
          message: 'The existing verification code cannot be recovered. Wait for it to expire, then generate a new code.',
        });
      }

      return {
        success: true,
        idempotent: true,
        message: 'Your active verification code is ready.',
        data: {
          sessionId: session.id,
          pin: this.decryptStartPin(existingPin.encryptedPin),
          expiresAt: existingPin.expiresAt,
        },
      };
    }

    const pin =
      randomInt(
        0,
        10000,
      )
        .toString()
        .padStart(
          4,
          '0',
        );

    const pinHash =
      await bcrypt.hash(
        pin,
        10,
      );
    const encryptedPin =
      this.encryptStartPin(pin);

    const expiresAt =
      new Date(
        Date.now() +
          10 * 60 * 1000,
      );

    await this.prisma.sessionPin.upsert({
      where: {
        sessionId:
          session.id,
      },
      create: {
        sessionId:
          session.id,
        pinHash,
        encryptedPin,
        expiresAt,
        attemptCount: 0,
        maxAttempts: 5,
        lockedUntil: null,
        consumedAt: null,
      },
      update: {
        pinHash,
        encryptedPin,
        expiresAt,
        attemptCount: 0,
        maxAttempts: 5,
        lockedUntil: null,
        consumedAt: null,
      },
    });

    return {
      success: true,
      message:
        'Session start PIN issued',
      data: {
        sessionId:
          session.id,
        pin,
        expiresAt,
      },
    };
  }

  private getStartPinEncryptionKey() {
    const encoded = process.env.START_PIN_ENCRYPTION_KEY?.trim();
    if (!encoded) {
      throw new Error('START_PIN_ENCRYPTION_KEY is not configured');
    }
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) {
      throw new Error('START_PIN_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
    }
    return key;
  }

  private encryptStartPin(pin: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.getStartPinEncryptionKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(pin, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
  }

  private decryptStartPin(value: string) {
    try {
      const [version, ivText, tagText, ciphertextText] = value.split('.');
      if (version !== 'v1' || !ivText || !tagText || !ciphertextText) throw new Error('invalid');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.getStartPinEncryptionKey(),
        Buffer.from(ivText, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
      return Buffer.concat([
        decipher.update(Buffer.from(ciphertextText, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new ConflictException({
        code: 'START_PIN_RECOVERY_UNAVAILABLE',
        message: 'The active verification code could not be recovered. Wait for it to expire, then generate a new code.',
      });
    }
  }

  async verifyStartPin(
    userId: string,
    role: Role,
    sessionId: string,
    suppliedPin: string,
  ) {
    this.assertCaretakerRole(role);

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    if (
      session.status ===
      SessionStatus.IN_PROGRESS
    ) {
      return {
        success: true,
        message:
          'Session is already in progress',
        data: session,
      };
    }

    if (
      session.status !==
      SessionStatus.CT_ARRIVED
    ) {
      throw new BadRequestException({
        code: 'START_PIN_NOT_AVAILABLE',
        message: 'The verification code can only be used after the caretaker has arrived and before the session starts.',
      });
    }

    const pinRecord =
      await this.prisma.sessionPin.findUnique({
        where: {
          sessionId:
            session.id,
        },
      });

    if (!pinRecord) {
      throw new BadRequestException({
        code: 'START_PIN_NOT_ISSUED',
        message: 'The client has not generated a verification code yet. Ask the client to show the code.',
      });
    }

    const now = new Date();

    if (
      pinRecord.consumedAt
    ) {
      throw new BadRequestException({
        code: 'START_PIN_ALREADY_USED',
        message: 'This verification code has already been used.',
      });
    }

    if (
      pinRecord.lockedUntil &&
      pinRecord.lockedUntil >
        now
    ) {
      throw new HttpException(
        {
          code: 'START_PIN_ATTEMPTS_EXCEEDED',
          message: 'Too many incorrect verification attempts. Please wait 5 minutes before trying again.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (
      pinRecord.expiresAt <=
      now
    ) {
      throw new BadRequestException({
        code: 'START_PIN_EXPIRED',
        message: 'This verification code has expired. Ask the client to generate a new code.',
      });
    }

    const valid =
      await bcrypt.compare(
        suppliedPin,
        pinRecord.pinHash,
      );

    if (!valid) {
      const nextAttemptCount =
        pinRecord.attemptCount +
        1;

      const shouldLock =
        nextAttemptCount >=
        pinRecord.maxAttempts;

      await this.prisma.sessionPin.update({
        where: {
          id:
            pinRecord.id,
        },
        data: {
          attemptCount:
            nextAttemptCount,
          lockedUntil:
            shouldLock
              ? new Date(
                  Date.now() +
                    5 * 60 * 1000,
                )
              : null,
        },
      });

      if (shouldLock) {
        throw new HttpException(
          {
            code: 'START_PIN_ATTEMPTS_EXCEEDED',
            message: 'Too many incorrect verification attempts. Please wait 5 minutes before trying again.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new BadRequestException({
        code: 'START_PIN_INCORRECT',
        message: 'That verification code is incorrect. Check the 4-digit code with the client and try again.',
      });
    }

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.session.findUnique({
              where: {
                id: session.id,
              },
            });

          if (!current) {
            throw new NotFoundException(
              'Session not found',
            );
          }

          if (
            current.status ===
            SessionStatus.IN_PROGRESS
          ) {
            return current;
          }

          if (
            current.status !==
            SessionStatus.CT_ARRIVED
          ) {
            throw new BadRequestException({
              code: 'START_PIN_NOT_AVAILABLE',
              message: 'This session can no longer be started with a verification code.',
            });
          }

          const currentPin =
            await tx.sessionPin.findUnique({
              where: {
                sessionId:
                  session.id,
              },
            });

          if (
            !currentPin ||
            currentPin.consumedAt
          ) {
            throw new BadRequestException({
              code: 'START_PIN_ALREADY_USED',
              message: 'This verification code is no longer available. Refresh the session before trying again.',
            });
          }

          const startedAt =
            new Date();

          await tx.sessionPin.update({
            where: {
              id:
                currentPin.id,
            },
            data: {
              consumedAt:
                startedAt,
              lockedUntil:
                null,
            },
          });

          const started =
            await tx.session.update({
              where: {
                id:
                  session.id,
              },
              data: {
                status:
                  SessionStatus.IN_PROGRESS,
                startedAt,
                startMethod:
                  SessionStartMethod.PIN,
              },
            });

          await tx.booking.update({
            where: {
              id:
                session.bookingId,
            },
            data: {
              status:
                BookingStatus.IN_PROGRESS,
            },
          });

          await tx.caretakerProfile.update({
            where: {
              id:
                session.caretakerId,
            },
            data: {
              availabilityStatus:
                AvailabilityStatus.ON_JOB,
            },
          });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.PIN_VERIFIED,
              actorId:
                userId,
              occurredAt:
                startedAt,
            },
          });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.SESSION_STARTED,
              actorId:
                userId,
              occurredAt:
                startedAt,
              metadata: {
                startMethod:
                  SessionStartMethod.PIN,
              },
            },
          });

          return started;
        },
      );

    // CARE_CIRCLE_EVENT_SESSION_STARTED
    await this.careCircleNotifications.notifyBooking(
      session.bookingId,
      {
        title: 'Care has started',
        body: 'The Caretaker verified the start code and care is now in progress.',
        referenceType: 'Session',
        referenceId: session.id,
      },
    );

    return {
      success: true,
      message:
        'Session started successfully',
      data: result,
    };
  }

  async addActivity(
    userId: string,
    role: Role,
    sessionId: string,
    dto: AddSessionActivityDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can add activities during a session',
      );
    }

    const session =
      await this.getClientSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: session.bookingId,
        },
        select: {
          serviceType: true,
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    const [validated] =
      await this.activityPolicyService
        .validateBookingActivities(
          booking.serviceType,
          [dto.title],
        );

    if (!validated) {
      throw new BadRequestException(
        'Activity title is required',
      );
    }

    const duplicate =
      await this.prisma.sessionActivity
        .findFirst({
          where: {
            sessionId:
              session.id,
            removedAt: null,
            title: {
              equals:
                String(validated.title),
              mode:
                'insensitive',
            },
          },
          select: {
            id: true,
          },
        });

    if (duplicate) {
      throw new BadRequestException(
        'This activity is already on the active session checklist',
      );
    }

    const now =
      new Date();

    const activity =
      await this.prisma.$transaction(
        async (tx) => {
          const created =
            await tx.sessionActivity.create({
              data: {
                sessionId:
                  session.id,
                title:
                  String(validated.title),
                description:
                  dto.description?.trim() ||
                  null,
                createdById:
                  userId,
                status:
                  SessionActivityStatus.REQUIRES_REVIEW,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.ACTIVITY_ADDED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                activityId:
                  created.id,
                title:
                  created.title,
                source:
                  validated.source,
                approvalRequired:
                  true,
                notificationAudience:
                  'CARETAKER',
              },
            },
          });

          return created;
        },
      );

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: { id: session.caretakerId },
        select: { userId: true },
      });
    if (caretaker) {
      await this.safeNotify({
        userId: caretaker.userId,
        type: 'SYSTEM',
        title: 'Session activity added',
        body: `${activity.title} was added to the active care session.`,
        referenceType: 'Session',
        referenceId: session.id,
        actionRequired: false,
      });
    }
    return {
      success: true,
      message: 'Activity added successfully.',
      data: {
        ...activity,
        approvalRequired:
          true,
      },
    };
  }

  async removeActivity(
    userId: string,
    role: Role,
    sessionId: string,
    activityId: string,
    dto: RemoveSessionActivityDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can remove activities during a session',
      );
    }

    const session =
      await this.getClientSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const activity =
      await this.getSessionActivity(
        session.id,
        activityId,
      );

    if (
      activity.status ===
        SessionActivityStatus.COMPLETED
    ) {
      throw new BadRequestException(
        'A completed activity cannot be removed',
      );
    }

    if (
      activity.status ===
        SessionActivityStatus.REMOVED
    ) {
      return {
        success: true,
        message:
          'Activity is already removed',
        data: activity,
      };
    }

    const now =
      new Date();
    const reason =
      dto.reason?.trim() ||
      'Removed by client during active session';

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.sessionActivity.findUnique({
              where: {
                id:
                  activity.id,
              },
            });

          if (
            !current ||
            current.sessionId !==
              session.id
          ) {
            throw new NotFoundException(
              'Session activity not found',
            );
          }

          if (
            current.status ===
              SessionActivityStatus.COMPLETED
          ) {
            throw new BadRequestException(
              'A completed activity cannot be removed',
            );
          }

          const changed =
            await tx.sessionActivity.update({
              where: {
                id:
                  current.id,
              },
              data: {
                status:
                  SessionActivityStatus.REMOVED,
                removedAt:
                  now,
                removedById:
                  userId,
                removalReason:
                  reason,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.ACTIVITY_REMOVED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                activityId:
                  changed.id,
                title:
                  changed.title,
                previousStatus:
                  current.status,
                reason,
                notificationAudience:
                  'CARETAKER',
              },
            },
          });

          return changed;
        },
      );

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: { id: session.caretakerId },
        select: { userId: true },
      });
    if (caretaker) {
      await this.safeNotify({
        userId: caretaker.userId,
        type: 'SYSTEM',
        title: 'Session activity removed',
        body: `${updated.title} was removed from the active care session.`,
        referenceType: 'Session',
        referenceId: session.id,
      });
    }
    return {
      success: true,
      message: 'Activity removed successfully.',
      data: updated,
    };
  }

  async startActivity(
    userId: string,
    role: Role,
    sessionId: string,
    activityId: string,
  ) {
    this.assertCaretakerRole(
      role,
    );

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const activity =
      await this.getSessionActivity(
        session.id,
        activityId,
      );

    if (
      activity.status ===
      SessionActivityStatus.IN_PROGRESS
    ) {
      return {
        success: true,
        message:
          'Activity is already in progress',
        data: activity,
      };
    }

    const canStart =
      activity.status ===
        SessionActivityStatus.PENDING ||
      activity.status ===
        SessionActivityStatus.REQUIRES_REVIEW;

    if (!canStart) {
      throw new BadRequestException({
        code: 'ACTIVITY_CANNOT_BE_STARTED',
        message:
          'This activity cannot be started in its current state. Refresh Active Care and try again.',
      });
    }

    const now =
      new Date();

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.sessionActivity.findUnique({
              where: {
                id:
                  activity.id,
              },
            });

          if (
            !current ||
            current.sessionId !==
              session.id
          ) {
            throw new NotFoundException(
              'Session activity not found',
            );
          }

          const changed =
            await tx.sessionActivity.update({
              where: {
                id:
                  current.id,
              },
              data: {
                status:
                  SessionActivityStatus.IN_PROGRESS,
                startedAt:
                  now,
                flaggedAt:
                  null,
                flaggedById:
                  null,
                flagReason:
                  null,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.ACTIVITY_STARTED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                activityId:
                  changed.id,
                acceptedClientChange:
                  activity.status ===
                  SessionActivityStatus.REQUIRES_REVIEW,
                previousStatus:
                  activity.status,
              },
            },
          });

          return changed;
        },
      );

    return {
      success: true,
      message:
        'Activity started',
      data: updated,
    };
  }

  async completeActivity(
    userId: string,
    role: Role,
    sessionId: string,
    activityId: string,
  ) {
    this.assertCaretakerRole(
      role,
    );

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const activity =
      await this.getSessionActivity(
        session.id,
        activityId,
      );

    if (
      activity.status ===
      SessionActivityStatus.COMPLETED
    ) {
      return {
        success: true,
        message:
          'Activity is already completed',
        data: activity,
      };
    }

    if (
      activity.status !==
        SessionActivityStatus.PENDING &&
      activity.status !==
        SessionActivityStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(
        `Activity cannot be completed from ${activity.status}`,
      );
    }

    const now =
      new Date();

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.sessionActivity.findUnique({
              where: {
                id:
                  activity.id,
              },
            });

          if (
            !current ||
            current.sessionId !==
              session.id
          ) {
            throw new NotFoundException(
              'Session activity not found',
            );
          }

          const changed =
            await tx.sessionActivity.update({
              where: {
                id:
                  current.id,
              },
              data: {
                status:
                  SessionActivityStatus.COMPLETED,
                startedAt:
                  current.startedAt ??
                  now,
                completedAt:
                  now,
                flaggedAt:
                  null,
                flaggedById:
                  null,
                flagReason:
                  null,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.ACTIVITY_COMPLETED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                activityId:
                  changed.id,
              },
            },
          });

          return changed;
        },
      );

    return {
      success: true,
      message:
        'Activity completed',
      data: updated,
    };
  }

  async flagActivity(
    userId: string,
    role: Role,
    sessionId: string,
    activityId: string,
    dto: FlagSessionActivityDto,
  ) {
    this.assertCaretakerRole(
      role,
    );

    if (
      dto.status !==
        SessionActivityStatus.CANNOT_PERFORM &&
      dto.status !==
        SessionActivityStatus.REQUIRES_REVIEW
    ) {
      throw new BadRequestException(
        'Flag status must be CANNOT_PERFORM or REQUIRES_REVIEW',
      );
    }

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const activity =
      await this.getSessionActivity(
        session.id,
        activityId,
      );

    if (
      activity.status ===
        SessionActivityStatus.COMPLETED ||
      activity.status ===
        SessionActivityStatus.REMOVED
    ) {
      throw new BadRequestException(
        `Activity cannot be flagged from ${activity.status}`,
      );
    }

    const now =
      new Date();

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.sessionActivity.findUnique({
              where: {
                id:
                  activity.id,
              },
            });

          if (
            !current ||
            current.sessionId !==
              session.id
          ) {
            throw new NotFoundException(
              'Session activity not found',
            );
          }

          const changed =
            await tx.sessionActivity.update({
              where: {
                id:
                  current.id,
              },
              data: {
                status:
                  dto.status,
                flaggedAt:
                  now,
                flaggedById:
                  userId,
                flagReason:
                  dto.reason.trim(),
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.ACTIVITY_FLAGGED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                activityId:
                  changed.id,
                status:
                  dto.status,
                reason:
                  dto.reason.trim(),
              },
            },
          });

          return changed;
        },
      );

    return {
      success: true,
      message:
        dto.status ===
        SessionActivityStatus.CANNOT_PERFORM
          ? 'Activity marked as cannot perform'
          : 'Activity marked for review',
      data: updated,
    };
  }


  // =========================================================
  // SESSION EXTENSIONS
  // =========================================================

  async requestExtension(
    userId: string,
    role: Role,
    sessionId: string,
    dto: RequestSessionExtensionDto,
  ) {
    if (role !== Role.CLIENT) {
      throw new ForbiddenException(
        'Only the client can request a session extension',
      );
    }

    const session =
      await this.getClientSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    if (
      dto.requestedMinutes % 15 !==
      0
    ) {
      throw new BadRequestException(
        'Extension time must be in 15-minute increments',
      );
    }

    const existingRequest =
      await this.prisma.sessionExtension.findFirst({
        where: {
          sessionId:
            session.id,
          status:
            SessionExtensionStatus.REQUESTED,
        },
        select: {
          id: true,
        },
      });

    if (existingRequest) {
      throw new BadRequestException(
        'This session already has a pending extension request',
      );
    }

    const now =
      new Date();

    const extension =
      await this.prisma.$transaction(
        async (tx) => {
          const created =
            await tx.sessionExtension.create({
              data: {
                sessionId:
                  session.id,
                requestedById:
                  userId,
                requestedMinutes:
                  dto.requestedMinutes,
                proposedAdditionalAmount:
                  null,
                status:
                  SessionExtensionStatus.REQUESTED,
                reason:
                  dto.reason?.trim(),
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.EXTENSION_REQUESTED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                extensionId:
                  created.id,
                requestedMinutes:
                  created.requestedMinutes,
                proposedAdditionalAmount:
                  null,
              },
            },
          });

          return created;
        },
      );

    return {
      success: true,
      message:
        'Session extension requested',
      data: extension,
    };
  }

  async acceptExtension(
    userId: string,
    role: Role,
    sessionId: string,
    extensionId: string,
  ) {
    this.assertCaretakerRole(
      role,
    );

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const extension =
      await this.prisma.sessionExtension.findFirst({
        where: {
          id:
            extensionId,
          sessionId:
            session.id,
        },
      });

    if (!extension) {
      throw new NotFoundException(
        'Session extension request not found',
      );
    }

    if (
      extension.status ===
      SessionExtensionStatus.ACCEPTED
    ) {
      return {
        success: true,
        message:
          'Extension is already accepted',
        data: extension,
      };
    }

    if (
      extension.status !==
      SessionExtensionStatus.REQUESTED
    ) {
      throw new BadRequestException(
        `Extension cannot be accepted from ${extension.status}`,
      );
    }

    const extendedEndAt =
      new Date(
        session.scheduledEndAt.getTime() +
          extension.requestedMinutes *
            60 *
            1000,
      );

    /*
     * Extending the current job must not overlap
     * the caretaker's next confirmed assignment.
     */
    const conflict =
      await this.prisma.caretakerAssignment.findFirst({
        where: {
          caretakerId:
            session.caretakerId,
          status:
            AssignmentStatus.ACTIVE,
          bookingId: {
            not:
              session.bookingId,
          },
          scheduledStartAt: {
            lt:
              extendedEndAt,
          },
          scheduledEndAt: {
            gt:
              session.scheduledEndAt,
          },
        },
        select: {
          id: true,
          bookingId: true,
          scheduledStartAt: true,
          scheduledEndAt: true,
        },
      });

    if (conflict) {
      throw new BadRequestException(
        'Extension conflicts with another caretaker assignment',
      );
    }

    const now =
      new Date();

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const currentSession =
            await tx.session.findUnique({
              where: {
                id:
                  session.id,
              },
            });

          if (!currentSession) {
            throw new NotFoundException(
              'Session not found',
            );
          }

          if (
            currentSession.status !==
            SessionStatus.IN_PROGRESS
          ) {
            throw new BadRequestException(
              `Session cannot be extended from ${currentSession.status}`,
            );
          }

          const currentExtension =
            await tx.sessionExtension.findUnique({
              where: {
                id:
                  extension.id,
              },
            });

          if (
            !currentExtension ||
            currentExtension.status !==
              SessionExtensionStatus.REQUESTED
          ) {
            throw new BadRequestException(
              'Extension request is no longer pending',
            );
          }

          const previousEndAt =
            currentSession.scheduledEndAt;

          const newEndAt =
            new Date(
              previousEndAt.getTime() +
                currentExtension.requestedMinutes *
                  60 *
                  1000,
            );

          const accepted =
            await tx.sessionExtension.update({
              where: {
                id:
                  currentExtension.id,
              },
              data: {
                status:
                  SessionExtensionStatus.ACCEPTED,
                respondedById:
                  userId,
                respondedAt:
                  now,
              },
            });

          const updatedSession =
            await tx.session.update({
              where: {
                id:
                  currentSession.id,
              },
              data: {
                scheduledEndAt:
                  newEndAt,
                overtimeStartedAt:
                  currentSession.overtimeStartedAt ??
                  previousEndAt,
              },
            });

          await tx.caretakerAssignment.updateMany({
            where: {
              bookingId:
                currentSession.bookingId,
              caretakerId:
                currentSession.caretakerId,
              status:
                AssignmentStatus.ACTIVE,
            },
            data: {
              scheduledEndAt:
                newEndAt,
            },
          });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                currentSession.id,
              type:
                SessionEventType.EXTENSION_ACCEPTED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                extensionId:
                  accepted.id,
                requestedMinutes:
                  accepted.requestedMinutes,
                previousScheduledEndAt:
                  previousEndAt.toISOString(),
                newScheduledEndAt:
                  newEndAt.toISOString(),
                proposedAdditionalAmount:
                  accepted.proposedAdditionalAmount,
              },
            },
          });

          if (
            !currentSession.overtimeStartedAt
          ) {
            await tx.sessionEvent.create({
              data: {
                sessionId:
                  currentSession.id,
                type:
                  SessionEventType.OVERTIME_STARTED,
                actorId:
                  userId,
                occurredAt:
                  now,
                metadata: {
                  overtimeStartsAt:
                    previousEndAt.toISOString(),
                },
              },
            });
          }

          return {
            extension:
              accepted,
            session:
              updatedSession,
          };
        },
      );

    return {
      success: true,
      message:
        'Session extension accepted',
      data: result,
    };
  }

  async declineExtension(
    userId: string,
    role: Role,
    sessionId: string,
    extensionId: string,
  ) {
    this.assertCaretakerRole(
      role,
    );

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    this.assertSessionInProgress(
      session.status,
    );

    const extension =
      await this.prisma.sessionExtension.findFirst({
        where: {
          id:
            extensionId,
          sessionId:
            session.id,
        },
      });

    if (!extension) {
      throw new NotFoundException(
        'Session extension request not found',
      );
    }

    if (
      extension.status !==
      SessionExtensionStatus.REQUESTED
    ) {
      throw new BadRequestException(
        `Extension cannot be declined from ${extension.status}`,
      );
    }

    const now =
      new Date();

    const declined =
      await this.prisma.$transaction(
        async (tx) => {
          const changed =
            await tx.sessionExtension.update({
              where: {
                id:
                  extension.id,
              },
              data: {
                status:
                  SessionExtensionStatus.DECLINED,
                respondedById:
                  userId,
                respondedAt:
                  now,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                session.id,
              type:
                SessionEventType.EXTENSION_DECLINED,
              actorId:
                userId,
              occurredAt:
                now,
              metadata: {
                extensionId:
                  changed.id,
                requestedMinutes:
                  changed.requestedMinutes,
              },
            },
          });

          return changed;
        },
      );

    return {
      success: true,
      message:
        'Session extension declined',
      data: declined,
    };
  }

  // =========================================================
  // COMPLETION
  // =========================================================

  async requestFinish(
    userId: string,
    role: Role,
    sessionId: string,
    dto: RequestSessionFinishDto = {},
  ) {
    this.assertCaretakerRole(
      role,
    );

    const session =
      await this.getCaretakerSession(
        userId,
        sessionId,
      );

    const reportActivities = session.activities ?? [];
    const unresolvedActivities = reportActivities.filter(
      (activity) =>
        ![
          SessionActivityStatus.COMPLETED,
          SessionActivityStatus.CANNOT_PERFORM,
          SessionActivityStatus.REMOVED,
        ].some(status => status === activity.status),
    );
    if (unresolvedActivities.length > 0) {
      throw new BadRequestException({
        code: 'ACTIVITY_REPORT_INCOMPLETE',
        message: 'Complete each care activity or mark it as unable to be completed before requesting session completion.',
      });
    }
    const reportNotes = dto.notes?.trim() || undefined;

    if (
      session.status ===
      SessionStatus.COMPLETION_REQUESTED &&
      session.finishRequestedAt
    ) {
      return {
        success: true,
        message:
          'Completion has already been requested',
        data: {
          session,
          autoCompleteAt:
            new Date(
              session.finishRequestedAt.getTime() +
                SESSION_AUTO_COMPLETE_MINUTES *
                  60 *
                  1000,
            ),
        },
      };
    }

    if (
      session.status !==
      SessionStatus.IN_PROGRESS
    ) {
      throw new BadRequestException({
        code: 'COMPLETION_NOT_AVAILABLE',
        message: 'Completion can only be requested while the care session is in progress.',
      });
    }

    if (
      !session.startedAt
    ) {
      throw new BadRequestException(
        'Session does not have a valid start time',
      );
    }

    /*
     * finishRequestedAt is the authoritative timer
     * freeze point. Client confirmation may happen later.
     */
    const finishRequestedAt =
      new Date();

    const actualWorkedSeconds =
      this.calculateWorkedSeconds(
        session.startedAt,
        finishRequestedAt,
      );

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.session.findUnique({
              where: {
                id:
                  session.id,
              },
            });

          if (!current) {
            throw new NotFoundException(
              'Session not found',
            );
          }

          if (
            current.status !==
            SessionStatus.IN_PROGRESS
          ) {
            throw new BadRequestException(
              `Session cannot request completion from ${current.status}`,
            );
          }

          if (
            !current.startedAt
          ) {
            throw new BadRequestException(
              'Session does not have a valid start time',
            );
          }

          const frozenWorkedSeconds =
            this.calculateWorkedSeconds(
              current.startedAt,
              finishRequestedAt,
            );

          const changed =
            await tx.session.update({
              where: {
                id:
                  current.id,
              },
              data: {
                status:
                  SessionStatus.COMPLETION_REQUESTED,
                finishRequestedAt,
                actualWorkedSeconds:
                  frozenWorkedSeconds,
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                current.id,
              type:
                SessionEventType.FINISH_REQUESTED,
              actorId:
                userId,
              occurredAt:
                finishRequestedAt,
              metadata: {
                actualWorkedSeconds:
                  frozenWorkedSeconds,
                autoCompleteAfterMinutes:
                  SESSION_AUTO_COMPLETE_MINUTES,
                caretakerReport: {
                  notes: reportNotes,
                  activities: reportActivities.map((activity) => ({
                    activityId: activity.id,
                    title: activity.title,
                    status: activity.status,
                    completedAt: activity.completedAt,
                    skippedReason: activity.removalReason ?? activity.flagReason ?? null,
                  })),
                },
              },
            },
          });

          return changed;
        },
      );

    const scheduled =
      await this.sessionQueue
        .scheduleAutoCompletion(
          updated.id,
          finishRequestedAt,
          SESSION_AUTO_COMPLETE_MINUTES,
        );

    // CARE_CIRCLE_EVENT_COMPLETION_REQUESTED
    await this.careCircleNotifications.notifyBooking(
      session.bookingId,
      {
        title: 'Care completion requested',
        body: 'The Caretaker has requested confirmation that this care session is complete.',
        referenceType: 'Session',
        referenceId: session.id,
        actionRequired: true,
      },
    );

    return {
      success: true,
      message:
        'Completion requested from client',
      data: {
        session: updated,
        actualWorkedSeconds,
        autoCompleteAt:
          scheduled.runAt,
      },
    };
  }

  async confirmCompletion(
    userId: string,
    role: Role,
    sessionId: string,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can confirm session completion',
      );
    }

    const session =
      await this.getClientSession(
        userId,
        sessionId,
      );

    if (
      session.status === SessionStatus.COMPLETION_CONFIRMED ||
      session.status === SessionStatus.COMPLETED
    ) {
      return {
        success: true,
        message:
          'Session is already completed',
        data: session,
      };
    }

    if (
      session.status !==
      SessionStatus.COMPLETION_REQUESTED
    ) {
      throw new BadRequestException(
        'Completion has not been requested for this session',
      );
    }

    const completed =
      await this.completeSession(
        session.id,
        SessionStatus.COMPLETED,
        SessionCompletionMethod.CLIENT_CONFIRMED,
        SessionEventType.CLIENT_CONFIRMED_COMPLETION,
        userId,
      );

    // CARE_CIRCLE_EVENT_SESSION_COMPLETED
    await this.careCircleNotifications.notifyBooking(
      session.bookingId,
      {
        title: 'Care completed',
        body: 'This Care Circle session has been confirmed complete.',
        referenceType: 'Session',
        referenceId: session.id,
        excludeUserIds: [userId],
      },
    );

    // CONTRACT_PAYOUT_MANUAL_COMPLETION_HOOK_V1
    if (
      completed?.bookingId
    ) {
      await this.reconcileContractPayoutForBooking(
        completed.bookingId,
      );
    }

    return {
      success: true,
      message:
        'Session completion confirmed',
      data: completed,
    };
  }

  async handleAutoCompletion(
    sessionId: string,
    expectedFinishRequestedAtIso:
      string,
  ) {
    const session =
      await this.prisma.session.findUnique({
        where: {
          id: sessionId,
        },
        include: {
          activities: {
            orderBy: { createdAt: 'asc' },
          },
          pin: true,
        },
      });

    if (!session) {
      return {
        success: true,
        ignored: true,
        reason:
          'SESSION_NOT_FOUND',
      };
    }

    if (
      session.status !==
      SessionStatus.COMPLETION_REQUESTED
    ) {
      return {
        success: true,
        ignored: true,
        reason:
          'SESSION_NOT_WAITING_FOR_COMPLETION',
      };
    }

    if (
      !session.finishRequestedAt
    ) {
      return {
        success: true,
        ignored: true,
        reason:
          'FINISH_REQUEST_TIMESTAMP_MISSING',
      };
    }

    const expected =
      new Date(
        expectedFinishRequestedAtIso,
      );

    /*
     * Ignore stale delayed jobs if a later finish
     * request replaced an earlier one.
     */
    if (
      session.finishRequestedAt.getTime() !==
      expected.getTime()
    ) {
      return {
        success: true,
        ignored: true,
        reason:
          'STALE_AUTO_COMPLETE_JOB',
      };
    }

    const autoCompleteAt =
      new Date(
        session.finishRequestedAt.getTime() +
          SESSION_AUTO_COMPLETE_MINUTES *
            60 *
            1000,
      );

    if (
      autoCompleteAt.getTime() >
      Date.now()
    ) {
      await this.sessionQueue
        .scheduleAutoCompletion(
          session.id,
          session.finishRequestedAt,
          SESSION_AUTO_COMPLETE_MINUTES,
        );

      return {
        success: true,
        rescheduled: true,
        autoCompleteAt,
      };
    }

    const unresolvedProblem = await this.prisma.complaint.findFirst({
      where: {
        sessionId: session.id,
        status: { in: ['OPEN', 'UNDER_REVIEW', 'AWAITING_CLIENT', 'AWAITING_CARETAKER'] },
      },
      select: { id: true },
    });

    if (unresolvedProblem) {
      return {
        success: true,
        paused: true,
        reason: 'COMPLETION_BLOCKED_BY_REPORTED_PROBLEM',
      };
    }

    const completed =
      await this.completeSession(
        session.id,
        SessionStatus.COMPLETION_CONFIRMED,
        SessionCompletionMethod.AUTO_CONFIRMED,
        SessionEventType.SESSION_AUTO_COMPLETED,
        null,
      );

    return {
      success: true,
      autoCompleted: true,
      data: completed,
    };
  }

  /*
   * Reconciliation safety net if Redis was unavailable
   * when a finish request was created or a delayed job
   * was lost. Can later be called by a periodic worker.
   */
  async processOverdueCompletionRequests() {
    const cutoff =
      new Date(
        Date.now() -
          SESSION_AUTO_COMPLETE_MINUTES *
            60 *
            1000,
      );

    const sessions =
      await this.prisma.session.findMany({
        where: {
          status:
            SessionStatus.COMPLETION_REQUESTED,
          finishRequestedAt: {
            lte:
              cutoff,
          },
        },
        select: {
          id: true,
          finishRequestedAt: true,
        },
        take: 100,
        orderBy: {
          finishRequestedAt:
            'asc',
        },
      });

    const completedIds:
      string[] = [];

    for (
      const session of sessions
    ) {
      if (
        !session.finishRequestedAt
      ) {
        continue;
      }

      await this.completeSession(
        session.id,
        SessionStatus.COMPLETION_CONFIRMED,
        SessionCompletionMethod.AUTO_CONFIRMED,
        SessionEventType.SESSION_AUTO_COMPLETED,
        null,
      );

      completedIds.push(
        session.id,
      );
    }

    return {
      success: true,
      completedCount:
        completedIds.length,
      completedIds,
    };
  }

  private async completeSession(
    sessionId: string,
    _legacyFinalStatus: SessionStatus,
    completionMethod: SessionCompletionMethod,
    eventType: SessionEventType,
    actorId: string | null,
  ) {
    const confirmedAt = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.session.findUnique({ where: { id: sessionId } });
      if (!current) throw new NotFoundException('Session not found');

      if (current.status === SessionStatus.COMPLETION_CONFIRMED) {
        await tx.booking.updateMany({
          where: { id: current.bookingId, status: { not: 'COMPLETED' } },
          data: { status: 'COMPLETED' },
        });
        await tx.contractSession.updateMany({
          where: { booking: { id: current.bookingId }, status: { not: 'COMPLETED' } },
          data: { status: 'COMPLETED' },
        });
        const completedAssignments = await tx.caretakerAssignment.updateMany({
          where: {
            bookingId: current.bookingId,
            caretakerId: current.caretakerId,
            status: 'ACTIVE',
          },
          data: { status: 'COMPLETED' },
        });
        if (completedAssignments.count > 0) {
          await tx.caretakerProfile.update({
            where: { id: current.caretakerId },
            data: {
              availabilityStatus: 'AVAILABLE',
              totalJobs: { increment: 1 },
            },
          });
        }
        return current;
      }
      if (current.status !== SessionStatus.COMPLETION_REQUESTED) {
        throw new BadRequestException(
          `Session cannot confirm completion from ${current.status}`,
        );
      }
      if (!current.startedAt || !current.finishRequestedAt) {
        throw new BadRequestException('Session timing information is incomplete');
      }

      const unresolvedProblem = await tx.complaint.findFirst({
        where: {
          sessionId: current.id,
          status: { in: ['OPEN','UNDER_REVIEW','AWAITING_CLIENT','AWAITING_CARETAKER'] },
        },
        select: { id: true },
      });
      if (unresolvedProblem) {
        throw new BadRequestException({
          code: 'COMPLETION_BLOCKED_BY_REPORTED_PROBLEM',
          message: 'Completion is paused while the reported problem is being reviewed. Payment cannot be completed until it is resolved.',
        });
      }

      const actualWorkedSeconds = this.calculateWorkedSeconds(
        current.startedAt, current.finishRequestedAt,
      );
      const changed = await tx.session.update({
        where: { id: current.id },
        data: {
          status: SessionStatus.COMPLETION_CONFIRMED,
          completionMethod,
          completionConfirmedAt: confirmedAt,
          completedAt: confirmedAt,
          actualWorkedSeconds,
        },
      });

      // Care completion is authoritative here. Payment/commission settlement is
      // a separate finance concern and must not keep completed care "active".
      await tx.booking.update({
        where: { id: current.bookingId },
        data: { status: 'COMPLETED' },
      });
      await tx.contractSession.updateMany({
        where: { booking: { id: current.bookingId } },
        data: { status: 'COMPLETED' },
      });
      const completedAssignments = await tx.caretakerAssignment.updateMany({
        where: {
          bookingId: current.bookingId,
          caretakerId: current.caretakerId,
          status: 'ACTIVE',
        },
        data: { status: 'COMPLETED' },
      });
      if (completedAssignments.count > 0) {
        await tx.caretakerProfile.update({
          where: { id: current.caretakerId },
          data: {
            availabilityStatus: 'AVAILABLE',
            totalJobs: { increment: 1 },
          },
        });
      }

      await tx.sessionEvent.create({
        data: {
          sessionId: current.id,
          type: eventType,
          actorId: actorId ?? undefined,
          occurredAt: confirmedAt,
          metadata: {
            completionMethod,
            actualWorkedSeconds,
            finishRequestedAt: current.finishRequestedAt.toISOString(),
            careLifecycleCompleted: true,
          },
        },
      });
      return changed;
    });

    const caretaker = await this.prisma.caretakerProfile.findUnique({
      where: { id: result.caretakerId },
      select: { userId: true },
    });
    if (caretaker) {
      await this.safeNotify({
        userId: caretaker.userId,
        type: 'SESSION_COMPLETED',
        title: 'Care completion confirmed',
        body: 'This care session is complete. You can review it in Activity.',
        referenceType: 'Session',
        referenceId: result.id,
        actionRequired: true,
      });
    }
    // CONTRACT_PAYOUT_AUTO_COMPLETION_HOOK_V1
    if (
      result?.bookingId
    ) {
      await this.reconcileContractPayoutForBooking(
        result.bookingId,
      );
    }

    return result;
  }

  private async reconcileContractPayoutForBooking(
    bookingId: string,
  ) {
    try {
      const contractSession =
        await this.prisma.contractSession.findFirst({
          where: {
            booking: {
              is: {
                id:
                  bookingId,
              },
            },
          },

          select: {
            id: true,
          },
        });

      /*
       * Ordinary one-off bookings have no ContractSession.
       * Nothing financial changes for those bookings.
       */
      if (!contractSession) {
        return;
      }

      await this.contractSessionPayout.reconcile(
        contractSession.id,
      );
    } catch (error) {
      /*
       * Operational care completion has already committed.
       *
       * A payout-calculation problem must NEVER undo successful
       * care completion.
       *
       * ContractSessionPayoutService is idempotent, therefore this
       * finance reconciliation can safely be retried.
       */
      const message =
        error instanceof Error
          ? error.message
          : String(error);

      this.logger.warn(
        `Contract payout reconciliation failed for booking ${bookingId}: ${message}`,
      );
    }
  }

  private async safeNotify(input: Parameters<NotificationService['create']>[0]) {
    try {
      await this.notificationService.create(input);
    } catch {
      // The authoritative session mutation has already committed and must remain successful.
      this.logger.warn('A sessionservice notification could not be created after the transaction committed.');
    }
  }

  // =========================================================
  // HELPERS
  // =========================================================

  private async getCaretakerSession(
    userId: string,
    sessionId: string,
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

    const session =
      await this.prisma.session.findUnique({
        where: {
          id: sessionId,
        },
        include: {
          activities: {
            orderBy: { createdAt: 'asc' },
          },
          pin: true,
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Session not found',
      );
    }

    if (
      session.caretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException(
        'This session is not assigned to you',
      );
    }

    return session;
  }

  private async getClientSession(
    userId: string,
    sessionId: string,
  ) {
    const session =
      await this.prisma.session.findUnique({
        where: {
          id: sessionId,
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Session not found',
      );
    }

    await this.careCircleAuthorization.requireSessionAccess(
      userId,
      sessionId,
    );

    return session;
  }

  private async getSessionActivity(
    sessionId: string,
    activityId: string,
  ) {
    const activity =
      await this.prisma.sessionActivity.findFirst({
        where: {
          id:
            activityId,
          sessionId,
        },
      });

    if (!activity) {
      throw new NotFoundException(
        'Session activity not found',
      );
    }

    return activity;
  }

  private assertCaretakerRole(
    role: Role,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the assigned caretaker can perform this action',
      );
    }
  }

  private assertSessionInProgress(
    status:
      SessionStatus,
  ) {
    if (
      status !==
      SessionStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(
        'This action is only available while the session is in progress',
      );
    }
  }

  private assertSessionParticipant(
    session: {
      clientId: string;
      caretaker: {
        userId: string;
      };
    },
    userId: string,
    role: Role,
  ) {
    if (
      role === Role.CLIENT &&
      session.clientId ===
        userId
    ) {
      return;
    }

    if (
      role === Role.CARETAKER &&
      session.caretaker.userId ===
        userId
    ) {
      return;
    }

    throw new ForbiddenException(
      'You do not have access to this session',
    );
  }

  private calculateWorkedSeconds(
    startedAt: Date,
    finishRequestedAt: Date,
  ) {
    return Math.max(
      0,
      Math.floor(
        (
          finishRequestedAt.getTime() -
          startedAt.getTime()
        ) /
          1000,
      ),
    );
  }
  async resumeCompletionAfterProblemResolution(sessionId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        status: true,
        finishRequestedAt: true,
      },
    });

    if (
      !session ||
      session.status !== SessionStatus.COMPLETION_REQUESTED ||
      !session.finishRequestedAt
    ) {
      return { success: true, resumed: false };
    }

    const unresolved = await this.prisma.complaint.findFirst({
      where: {
        sessionId,
        status: { in: ['OPEN', 'UNDER_REVIEW', 'AWAITING_CLIENT', 'AWAITING_CARETAKER'] },
      },
      select: { id: true },
    });
    if (unresolved) {
      return { success: true, resumed: false };
    }

    const dueAt = new Date(
      session.finishRequestedAt.getTime() +
        SESSION_AUTO_COMPLETE_MINUTES * 60 * 1000,
    );

    if (dueAt.getTime() <= Date.now()) {
      return this.handleAutoCompletion(
        sessionId,
        session.finishRequestedAt.toISOString(),
      );
    }

    await this.sessionQueue.scheduleAutoCompletion(
      sessionId,
      session.finishRequestedAt,
      SESSION_AUTO_COMPLETE_MINUTES,
    );

    return {
      success: true,
      resumed: true,
      autoCompletionAt: dueAt.toISOString(),
    };
  }

}
