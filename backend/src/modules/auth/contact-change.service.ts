import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

import {
  AuthProvider,
  OTPType,
  Prisma,
  Role,
  UserStatus,
} from '@prisma/client';

import * as bcrypt from 'bcrypt';

import {
  randomInt,
} from 'crypto';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  SmsService,
} from '../sms/sms.service';

import {
  EmailService,
} from '../email/email.service';

import {
  StartContactChangeDto,
  VerifyContactChangeDto,
} from './dto/contact-change.dto';

@Injectable()
export class ContactChangeService {
  private readonly ttlMs =
    10 * 60 * 1000;

  private readonly resendMs =
    60 * 1000;

  constructor(
    private readonly prisma:
      PrismaService,

    private readonly sms:
      SmsService,

    private readonly email:
      EmailService,
  ) {}

  private normalizePhone(
    value: string,
  ) {
    const clean =
      value.replace(
        /[\s()-]/g,
        '',
      );

    if (
      /^07\d{8}$/.test(
        clean,
      )
    ) {
      return (
        '+256' +
        clean.slice(1)
      );
    }

    if (
      /^2567\d{8}$/.test(
        clean,
      )
    ) {
      return '+' + clean;
    }

    if (
      /^\+2567\d{8}$/.test(
        clean,
      )
    ) {
      return clean;
    }

    throw new BadRequestException(
      'Enter a valid Ugandan phone number.',
    );
  }

  private normalizeEmail(
    value: string,
  ) {
    const clean =
      value
        .trim()
        .toLowerCase();

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        clean,
      )
    ) {
      throw new BadRequestException(
        'Enter a valid email address.',
      );
    }

    return clean;
  }

  private maskPhone(
    value?: string | null,
  ) {
    if (!value) {
      return null;
    }

    return (
      value.slice(0, 4) +
      '***' +
      value.slice(-3)
    );
  }

  private maskEmail(
    value?: string | null,
  ) {
    if (!value) {
      return null;
    }

    const at =
      value.indexOf('@');

    if (at < 1) {
      return '***';
    }

    return (
      value.slice(0, 1) +
      '***' +
      value.slice(at)
    );
  }

  async start(
    userId: string,
    role: Role,
    dto: StartContactChangeDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only client accounts can change contact details here.',
      );
    }

    const user =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },

        select: {
          id: true,
          status: true,
          phone: true,
          email: true,
        },
      });

    if (!user) {
      throw new UnauthorizedException(
        'User not found',
      );
    }

    if (
      user.status !==
      UserStatus.ACTIVE
    ) {
      throw new ForbiddenException(
        'This account cannot be changed right now.',
      );
    }

    const isPhone =
      dto.channel ===
      'PHONE';

    if (
      !isPhone &&
      !this.email.isConfigured()
    ) {
      throw new ServiceUnavailableException(
        'Email verification is temporarily unavailable. Please try again later.',
      );
    }

    const destination =
      isPhone
        ? this.normalizePhone(
            dto.value,
          )
        : this.normalizeEmail(
            dto.value,
          );

    if (
      (
        isPhone &&
        destination ===
          user.phone
      ) ||
      (
        !isPhone &&
        destination ===
          user.email
      )
    ) {
      throw new BadRequestException(
        'Enter a different contact value.',
      );
    }

    const owner =
      await this.prisma.user.findFirst({
        where:
          isPhone
            ? {
                phone:
                  destination,

                id: {
                  not:
                    userId,
                },
              }
            : {
                email:
                  destination,

                id: {
                  not:
                    userId,
                },
              },

        select: {
          id: true,
        },
      });

    if (owner) {
      throw new ConflictException(
        isPhone
          ? 'That phone number is already in use.'
          : 'That email address is already in use.',
      );
    }

    const type =
      isPhone
        ? OTPType.VERIFY_PHONE
        : OTPType.VERIFY_EMAIL;

    const latest =
      await this.prisma.oTP.findFirst({
        where: {
          userId,
          type,
          destination,
          consumedAt:
            null,
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    if (
      latest &&
      Date.now() -
        latest.createdAt.getTime() <
        this.resendMs
    ) {
      const wait =
        Math.ceil(
          (
            this.resendMs -
            (
              Date.now() -
              latest.createdAt.getTime()
            )
          ) /
          1000,
        );

      throw new HttpException(
        `Please wait ${wait} seconds before requesting another code.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code =
      randomInt(
        100000,
        1000000,
      ).toString();

    const codeHash =
      await bcrypt.hash(
        code,
        12,
      );

    const expiresAt =
      new Date(
        Date.now() +
        this.ttlMs,
      );

    const otp =
      await this.prisma.$transaction(
        async tx => {
          /*
           * Consume only older challenges for THIS destination.
           * Do not destroy ordinary phone-verification OTPs
           * for the current phone number.
           */
          await tx.oTP.updateMany({
            where: {
              userId,
              type,
              destination,
              consumedAt:
                null,
            },

            data: {
              consumedAt:
                new Date(),
            },
          });

          return tx.oTP.create({
            data: {
              userId,
              destination,
              codeHash,
              type,
              expiresAt,
              maxAttempts:
                5,
            },

            select: {
              id: true,
            },
          });
        },
      );

    try {
      if (isPhone) {
        await this.sms.sendSms(
          destination,
          `Your Caretake verification code is ${code}. It expires in 10 minutes.`,
        );
      } else {
        await this.email.sendOTPEmail(
          destination,
          code,
          'email change',
        );
      }
    } catch (error) {
      /*
       * A challenge whose delivery failed must never remain
       * usable.
       */
      await this.prisma.oTP.updateMany({
        where: {
          id:
            otp.id,
          consumedAt:
            null,
        },

        data: {
          consumedAt:
            new Date(),
        },
      });

      throw error;
    }

    return {
      success: true,

      message:
        isPhone
          ? 'Verification code sent to the new phone number.'
          : 'Verification code sent to the new email address.',

      data: {
        challengeId:
          otp.id,

        expiresAt,

        resendAfterSeconds:
          60,
      },
    };
  }

  async verify(
    userId: string,
    role: Role,
    currentSessionId: string,
    dto: VerifyContactChangeDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only client accounts can change contact details here.',
      );
    }

    if (!currentSessionId) {
      throw new UnauthorizedException(
        'Authenticated session context is unavailable.',
      );
    }

    const otp =
      await this.prisma.oTP.findUnique({
        where: {
          id:
            dto.challengeId,
        },
      });

    if (
      !otp ||
      otp.userId !==
        userId ||
      otp.consumedAt ||
      !(
        otp.type ===
          OTPType.VERIFY_PHONE ||
        otp.type ===
          OTPType.VERIFY_EMAIL
      )
    ) {
      throw new BadRequestException(
        'This verification request is no longer valid.',
      );
    }

    const now =
      new Date();

    if (
      otp.expiresAt <=
      now
    ) {
      await this.prisma.oTP.updateMany({
        where: {
          id:
            otp.id,
          consumedAt:
            null,
        },

        data: {
          consumedAt:
            now,
        },
      });

      throw new BadRequestException(
        'Verification code has expired. Request a new code.',
      );
    }

    if (
      otp.attempts >=
      otp.maxAttempts
    ) {
      throw new BadRequestException(
        'Too many incorrect attempts. Request a new code.',
      );
    }

    const valid =
      await bcrypt.compare(
        dto.code.trim(),
        otp.codeHash,
      );

    if (!valid) {
      const nextAttempts =
        otp.attempts + 1;

      const exhausted =
        nextAttempts >=
        otp.maxAttempts;

      const recorded =
        await this.prisma.oTP.updateMany({
          where: {
            id:
              otp.id,

            consumedAt:
              null,

            attempts:
              otp.attempts,
          },

          data: {
            attempts: {
              increment:
                1,
            },

            ...(exhausted
              ? {
                  consumedAt:
                    now,
                }
              : {}),
          },
        });

      if (
        recorded.count !==
        1
      ) {
        throw new BadRequestException(
          'This verification request changed while being verified. Try again.',
        );
      }

      if (exhausted) {
        throw new BadRequestException(
          'Too many incorrect attempts. Request a new code.',
        );
      }

      throw new BadRequestException(
        'The verification code is incorrect.',
      );
    }

    const isPhone =
      otp.type ===
      OTPType.VERIFY_PHONE;

    try {
      const updated =
        await this.prisma.$transaction(
          async tx => {
            /*
             * Atomic OTP claim.
             *
             * Only one concurrent verification can consume
             * the challenge.
             */
            const consumed =
              await tx.oTP.updateMany({
                where: {
                  id:
                    otp.id,

                  userId,

                  consumedAt:
                    null,

                  expiresAt: {
                    gt:
                      now,
                  },

                  attempts: {
                    lt:
                      otp.maxAttempts,
                  },
                },

                data: {
                  consumedAt:
                    now,
                },
              });

            if (
              consumed.count !==
              1
            ) {
              throw new BadRequestException(
                'This verification request is no longer valid.',
              );
            }

            const user =
              await tx.user.findUnique({
                where: {
                  id:
                    userId,
                },

                select: {
                  id: true,
                  status: true,
                  phone: true,
                  email: true,
                  authProviders:
                    true,
                },
              });

            if (!user) {
              throw new UnauthorizedException(
                'User not found',
              );
            }

            if (
              user.status !==
              UserStatus.ACTIVE
            ) {
              throw new ForbiddenException(
                'This account cannot be changed right now.',
              );
            }

            /*
             * Re-check uniqueness inside the commit transaction.
             */
            const owner =
              await tx.user.findFirst({
                where:
                  isPhone
                    ? {
                        phone:
                          otp.destination,

                        id: {
                          not:
                            userId,
                        },
                      }
                    : {
                        email:
                          otp.destination,

                        id: {
                          not:
                            userId,
                        },
                      },

                select: {
                  id: true,
                },
              });

            if (owner) {
              throw new ConflictException(
                isPhone
                  ? 'That phone number is already in use.'
                  : 'That email address is already in use.',
              );
            }

            const provider =
              isPhone
                ? AuthProvider.PHONE
                : AuthProvider.EMAIL;

            const result =
              await tx.user.update({
                where: {
                  id:
                    userId,
                },

                data:
                  isPhone
                    ? {
                        phone:
                          otp.destination,

                        phoneVerified:
                          true,

                        authProviders: {
                          set:
                            Array.from(
                              new Set([
                                ...user.authProviders,
                                provider,
                              ]),
                            ),
                        },
                      }
                    : {
                        email:
                          otp.destination,

                        emailVerified:
                          true,

                        authProviders: {
                          set:
                            Array.from(
                              new Set([
                                ...user.authProviders,
                                provider,
                              ]),
                            ),
                        },
                      },

                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  phone: true,
                  phoneVerified:
                    true,
                  email: true,
                  emailVerified:
                    true,
                  profilePhoto:
                    true,
                  role: true,
                },
              });

            /*
             * A phone/email change changes a login identifier.
             * Keep this verified device active and revoke every
             * other session.
             */
            const revoked =
              await tx.authSession.updateMany({
                where: {
                  userId,

                  id: {
                    not:
                      currentSessionId,
                  },

                  revokedAt:
                    null,
                },

                data: {
                  revokedAt:
                    now,
                },
              });

            await tx.auditLog.create({
              data: {
                actorId:
                  userId,

                actorRole:
                  role,

                action:
                  isPhone
                    ? 'CLIENT_PHONE_CHANGED'
                    : 'CLIENT_EMAIL_CHANGED',

                entityType:
                  'User',

                entityId:
                  userId,

                beforeValues:
                  isPhone
                    ? {
                        phone:
                          this.maskPhone(
                            user.phone,
                          ),
                      }
                    : {
                        email:
                          this.maskEmail(
                            user.email,
                          ),
                      },

                afterValues:
                  isPhone
                    ? {
                        phone:
                          this.maskPhone(
                            otp.destination,
                          ),
                      }
                    : {
                        email:
                          this.maskEmail(
                            otp.destination,
                          ),
                      },

                metadata: {
                  verification:
                    'OTP',

                  challengeId:
                    otp.id,

                  revokedOtherSessions:
                    revoked.count,
                },
              },
            });

            return result;
          },
        );

      return {
        success: true,

        message:
          isPhone
            ? 'Phone number changed and verified.'
            : 'Email address changed and verified.',

        data:
          updated,
      };
    } catch (error) {
      /*
       * Database unique constraints remain the final authority
       * if two accounts race for the same destination.
       */
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code ===
          'P2002'
      ) {
        throw new ConflictException(
          isPhone
            ? 'That phone number is already in use.'
            : 'That email address is already in use.',
        );
      }

      throw error;
    }
  }
}
