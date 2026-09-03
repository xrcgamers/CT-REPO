import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AuthProvider,
  OTPType,
  Role,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  createHash,
  randomBytes,
  randomInt,
} from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { SmsService } from '../sms/sms.service';
import {
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  private readonly phoneOtpTtlMs =
    10 * 60 * 1000;

  private readonly phoneOtpResendMs =
    60 * 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly smsService: SmsService,
  ) {}

  async register(
    dto: RegisterDto,
  ) {
    const firstName =
      dto.firstName.trim();

    const lastName =
      dto.lastName.trim();

    const email =
      dto.email
        .trim()
        .toLowerCase();

    const phone =
      dto.phone
        ? this.normalizeUgandanPhone(
            dto.phone,
          )
        : null;

    if (!firstName) {
      throw new BadRequestException(
        'First name is required',
      );
    }

    if (!lastName) {
      throw new BadRequestException(
        'Last name is required',
      );
    }

    if (
      dto.termsAccepted !== true
    ) {
      throw new BadRequestException(
        'You must accept the Terms of Service',
      );
    }

    if (
      dto.privacyAccepted !== true
    ) {
      throw new BadRequestException(
        'You must accept the Privacy Policy',
      );
    }

    const emailOwner =
      await this.prisma.user.findFirst({
        where: {
          email,
        },
        select: {
          id: true,
        },
      });

    if (emailOwner) {
      throw new ConflictException(
        'An account with this email already exists',
      );
    }

    if (phone) {
      const phoneOwner =
        await this.prisma.user.findFirst({
          where: {
            phone,
          },
          select: {
            id: true,
          },
        });

      if (phoneOwner) {
        throw new ConflictException(
          'An account with this phone number already exists',
        );
      }
    }

    if (
      dto.password.length < 15 ||
      dto.password.length > 128
    ) {
      throw new BadRequestException(
        'Password must be between 15 and 128 characters',
      );
    }

    const passwordHash =
      await bcrypt.hash(
        dto.password,
        12,
      );

    const user =
      await this.prisma.$transaction(
        async (tx) => {
          const authProviders =
            phone
              ? [
                  AuthProvider.EMAIL,
                  AuthProvider.PHONE,
                ]
              : [
                  AuthProvider.EMAIL,
                ];

          const createdUser =
            await tx.user.create({
              data: {
                email,
                phone,
                firstName,
                lastName,
                passwordHash,
                role: Role.CLIENT,
                status:
                  UserStatus.ACTIVE,
                authProviders,
                phoneVerified: false,
              },
            });

          await tx.clientProfile.create({
            data: {
              userId:
                createdUser.id,
            },
          });

          return createdUser;
        },
      );

    return {
      success: true,
      message: 'Registration successful',
      data: {
        user: this.sanitizeUser(user),
      },
    };
  }

  async login(
    dto: LoginDto,
  ) {
    const rawIdentifier =
      dto.identifier.trim();

    const isEmail =
      rawIdentifier.includes('@');

    let identifier =
      rawIdentifier;

    if (isEmail) {
      identifier =
        rawIdentifier.toLowerCase();
    } else {
      const normalizedPhone =
        this.tryNormalizeUgandanPhone(
          rawIdentifier,
        );

      if (!normalizedPhone) {
        throw new UnauthorizedException(
          'Invalid credentials',
        );
      }

      identifier =
        normalizedPhone;
    }

    const user =
      await this.prisma.user.findFirst({
        where: isEmail
          ? {
              email: identifier,
            }
          : {
              phone: identifier,
            },
      });

    if (
      !user ||
      !user.passwordHash
    ) {
      throw new UnauthorizedException(
        'Invalid credentials',
      );
    }

    if (
      user.lockedUntil &&
      user.lockedUntil.getTime() >
        Date.now()
    ) {
      throw new UnauthorizedException(
        'Account is temporarily locked',
      );
    }

    this.assertAccountCanLogin(
      user.status,
    );

    const passwordValid =
      await bcrypt.compare(
        dto.password,
        user.passwordHash,
      );

    if (!passwordValid) {
      await this.recordFailedLogin(
        user.id,
      );

      throw new UnauthorizedException(
        'Invalid credentials',
      );
    }

    if (
      user.role === Role.MANAGER ||
      user.role === Role.ADMIN ||
      user.role === Role.SUPER_ADMIN
    ) {
      throw new UnauthorizedException(
        'Staff login requires MFA',
      );
    }

    await this.prisma.user.update({
      where: {
        id: user.id,
      },
      data: {
        loginAttempts: 0,
        lockedUntil: null,
        lastLoginAt:
          new Date(),
        lastLoginMethod:
          isEmail
            ? 'EMAIL'
            : 'PHONE',
      },
    });

    const tokens =
      await this.createAuthSession(
        user.id,
        user.role,
      );

    return {
      success: true,
      message:
        'Login successful',
      data: {
        user:
          this.sanitizeUser(
            user,
          ),
        ...tokens,
      },
    };
  }

  async refreshToken(
    dto: RefreshTokenDto,
  ) {
    const refreshTokenHash =
      this.hashToken(
        dto.refreshToken,
      );

    const session =
      await this.prisma.authSession.findUnique({
        where: {
          refreshTokenHash,
        },
        include: {
          user: true,
        },
      });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <=
        Date.now()
    ) {
      throw new UnauthorizedException(
        'Invalid or expired refresh token',
      );
    }

    this.assertAccountCanLogin(
      session.user.status,
    );

    await this.prisma.authSession.update({
      where: {
        id: session.id,
      },
      data: {
        revokedAt:
          new Date(),
        lastUsedAt:
          new Date(),
      },
    });

    const tokens =
      await this.createAuthSession(
        session.user.id,
        session.user.role,
        {
          deviceId:
            session.deviceId ??
            undefined,
          deviceName:
            session.deviceName ??
            undefined,
          platform:
            session.platform ??
            undefined,
          ipAddress:
            session.ipAddress ??
            undefined,
          userAgent:
            session.userAgent ??
            undefined,
        },
      );

    return {
      success: true,
      data: tokens,
    };
  }

  async logout(
    userId: string,
    sessionId: string,
  ) {
    await this.prisma.authSession.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt:
          new Date(),
      },
    });

    return {
      success: true,
      message:
        'Logged out successfully',
    };
  }

  async logoutAll(
    userId: string,
  ) {
    await this.prisma.authSession.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt:
          new Date(),
      },
    });

    return {
      success: true,
      message:
        'Logged out from all devices',
    };
  }

  async getProfile(
    userId: string,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        include: {
          clientProfile: true,
          caretakerProfile: true,
          staffProfile: {
            include: {
              permissions: true,
            },
          },
        },
      });

    if (!user) {
      throw new UnauthorizedException(
        'User not found',
      );
    }

    return {
      success: true,
      data:
        this.sanitizeUser(
          user,
        ),
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ) {
    const existing =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
      });

    if (!existing) {
      throw new UnauthorizedException(
        'User not found',
      );
    }

    const firstName =
      dto.firstName !== undefined
        ? dto.firstName.trim()
        : undefined;

    const lastName =
      dto.lastName !== undefined
        ? dto.lastName.trim()
        : undefined;

    if (
      firstName !== undefined &&
      !firstName
    ) {
      throw new BadRequestException(
        'First name is required',
      );
    }

    if (
      lastName !== undefined &&
      !lastName
    ) {
      throw new BadRequestException(
        'Last name is required',
      );
    }

    const phone =
      dto.phone !== undefined
        ? this.normalizeUgandanPhone(
            dto.phone,
          )
        : undefined;

    const phoneChanged =
      phone !== undefined &&
      phone !== existing.phone;

    if (phoneChanged) {
      const phoneOwner =
        await this.prisma.user.findFirst({
          where: {
            phone,
            id: {
              not: userId,
            },
          },
          select: {
            id: true,
          },
        });

      if (phoneOwner) {
        throw new ConflictException(
          'An account with this phone number already exists',
        );
      }
    }

    const user =
      await this.prisma.$transaction(
        async (tx) => {
          const updated =
            await tx.user.update({
              where: {
                id: userId,
              },
              data: {
                ...(firstName !== undefined
                  ? { firstName }
                  : {}),

                ...(lastName !== undefined
                  ? { lastName }
                  : {}),

                ...(phone !== undefined
                  ? {
                      phone,
                      ...(phoneChanged
                        ? {
                            phoneVerified:
                              false,
                          }
                        : {}),
                      authProviders: {
                        set: Array.from(
                          new Set([
                            ...existing.authProviders,
                            AuthProvider.PHONE,
                          ]),
                        ),
                      },
                    }
                  : {}),
              },
            });

          if (phoneChanged) {
            await tx.oTP.updateMany({
              where: {
                userId,
                type:
                  OTPType.VERIFY_PHONE,
                consumedAt: null,
              },
              data: {
                consumedAt:
                  new Date(),
              },
            });
          }

          return updated;
        },
      );

    return {
      success: true,
      message:
        'Profile updated successfully',
      data:
        this.sanitizeUser(user),
    };
  }

  async sendPhoneVerification(
    userId: string,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          phone: true,
          phoneVerified: true,
          status: true,
        },
      });

    if (!user) {
      throw new UnauthorizedException(
        'User not found',
      );
    }

    this.assertAccountCanLogin(
      user.status,
    );

    if (!user.phone) {
      throw new BadRequestException(
        'Add a phone number before requesting verification',
      );
    }

    if (user.phoneVerified) {
      return {
        success: true,
        message:
          'Phone number is already verified',
        data: {
          phoneVerified: true,
          destination:
            this.maskPhone(
              user.phone,
            ),
        },
      };
    }

    const latest =
      await this.prisma.oTP.findFirst({
        where: {
          userId,
          type:
            OTPType.VERIFY_PHONE,
          destination:
            user.phone,
          consumedAt: null,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    if (
      latest &&
      Date.now() -
        latest.createdAt.getTime() <
        this.phoneOtpResendMs
    ) {
      const waitSeconds =
        Math.ceil(
          (
            this.phoneOtpResendMs -
            (
              Date.now() -
              latest.createdAt.getTime()
            )
          ) / 1000,
        );

      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting another code`,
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
          this.phoneOtpTtlMs,
      );

    await this.prisma.$transaction(
      async (tx) => {
        await tx.oTP.updateMany({
          where: {
            userId,
            type:
              OTPType.VERIFY_PHONE,
            consumedAt: null,
          },
          data: {
            consumedAt:
              new Date(),
          },
        });

        await tx.oTP.create({
          data: {
            userId,
            destination:
              user.phone!,
            codeHash,
            type:
              OTPType.VERIFY_PHONE,
            expiresAt,
            maxAttempts: 5,
          },
        });
      },
    );

    await this.smsService.sendSms(
      user.phone,
      `Your Caretake verification code is ${code}. It expires in 10 minutes.`,
    );

    return {
      success: true,
      message:
        'Verification code sent',
      data: {
        destination:
          this.maskPhone(
            user.phone,
          ),
        expiresAt,
        resendAfterSeconds: 60,
      },
    };
  }

  async verifyPhone(
    userId: string,
    code: string,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          phone: true,
          phoneVerified: true,
          status: true,
        },
      });

    if (!user) {
      throw new UnauthorizedException(
        'User not found',
      );
    }

    this.assertAccountCanLogin(
      user.status,
    );

    if (!user.phone) {
      throw new BadRequestException(
        'Add a phone number before verification',
      );
    }

    if (user.phoneVerified) {
      return {
        success: true,
        message:
          'Phone number is already verified',
        data: {
          phoneVerified: true,
        },
      };
    }

    const otp =
      await this.prisma.oTP.findFirst({
        where: {
          userId,
          destination:
            user.phone,
          type:
            OTPType.VERIFY_PHONE,
          consumedAt: null,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    if (!otp) {
      throw new BadRequestException(
        'No active phone verification code was found. Request a new code.',
      );
    }

    const now =
      new Date();

    if (
      otp.expiresAt.getTime() <=
      now.getTime()
    ) {
      await this.prisma.oTP.update({
        where: {
          id: otp.id,
        },
        data: {
          consumedAt: now,
        },
      });

      throw new BadRequestException(
        'Verification code has expired. Request a new code.',
      );
    }

    if (
      otp.lockedUntil &&
      otp.lockedUntil.getTime() >
        now.getTime()
    ) {
      throw new HttpException(
        'Too many incorrect attempts. Request a new verification code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (
      otp.attempts >=
      otp.maxAttempts
    ) {
      throw new HttpException(
        'Too many incorrect attempts. Request a new verification code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid =
      await bcrypt.compare(
        code.trim(),
        otp.codeHash,
      );

    if (!valid) {
      const nextAttempts =
        otp.attempts + 1;

      const exhausted =
        nextAttempts >=
        otp.maxAttempts;

      await this.prisma.oTP.update({
        where: {
          id: otp.id,
        },
        data: {
          attempts:
            nextAttempts,
          ...(exhausted
            ? {
                lockedUntil:
                  new Date(
                    Date.now() +
                      15 *
                        60 *
                        1000,
                  ),
              }
            : {}),
        },
      });

      if (exhausted) {
        throw new HttpException(
          'Too many incorrect attempts. Request a new verification code.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new BadRequestException(
        `Incorrect verification code. ${otp.maxAttempts - nextAttempts} attempts remaining.`,
      );
    }

    const updatedUser =
      await this.prisma.$transaction(
        async (tx) => {
          await tx.oTP.update({
            where: {
              id: otp.id,
            },
            data: {
              consumedAt:
                new Date(),
            },
          });

          return tx.user.update({
            where: {
              id: userId,
            },
            data: {
              phoneVerified:
                true,
            },
          });
        },
      );

    return {
      success: true,
      message:
        'Phone number verified successfully',
      data:
        this.sanitizeUser(
          updatedUser,
        ),
    };
  }

  private async createAuthSession(
    userId: string,
    role: Role,
    metadata?: {
      deviceId?: string;
      deviceName?: string;
      platform?: string;
      ipAddress?: string;
      userAgent?: string;
    },
  ) {
    const refreshToken =
      randomBytes(64)
        .toString('hex');

    const refreshTokenHash =
      this.hashToken(
        refreshToken,
      );

    const refreshDays =
      Number(
        this.configService.get<string>(
          'REFRESH_TOKEN_DAYS',
        ),
      ) || 30;

    const expiresAt =
      new Date();

    expiresAt.setDate(
      expiresAt.getDate() +
        refreshDays,
    );

    const session =
      await this.prisma.authSession.create({
        data: {
          userId,
          refreshTokenHash,
          deviceId:
            metadata?.deviceId,
          deviceName:
            metadata?.deviceName,
          platform:
            metadata?.platform,
          ipAddress:
            metadata?.ipAddress,
          userAgent:
            metadata?.userAgent,
          expiresAt,
          lastUsedAt:
            new Date(),
        },
      });

    const accessToken =
      await this.jwtService.signAsync({
        sub: userId,
        role,
        sessionId:
          session.id,
      });

    return {
      accessToken,
      refreshToken,
      tokenType:
        'Bearer',
      expiresIn: 900,
    };
  }

  private normalizeUgandanPhone(
    value: string,
  ): string {
    const phone =
      value
        .trim()
        .replace(
          /[\s()-]/g,
          '',
        );

    if (
      /^07\d{8}$/.test(
        phone,
      )
    ) {
      return `+256${phone.slice(1)}`;
    }

    if (
      /^\+2567\d{8}$/.test(
        phone,
      )
    ) {
      return phone;
    }

    throw new BadRequestException(
      'Phone number must be in 07XXXXXXXX or +2567XXXXXXXX format',
    );
  }

  private tryNormalizeUgandanPhone(
    value: string,
  ): string | null {
    const phone =
      value
        .trim()
        .replace(
          /[\s()-]/g,
          '',
        );

    if (
      /^07\d{8}$/.test(
        phone,
      )
    ) {
      return `+256${phone.slice(1)}`;
    }

    if (
      /^\+2567\d{8}$/.test(
        phone,
      )
    ) {
      return phone;
    }

    return null;
  }

  private maskPhone(
    phone: string,
  ): string {
    if (phone.length <= 6) {
      return phone;
    }

    return `${phone.slice(
      0,
      4,
    )}••••${phone.slice(-3)}`;
  }

  private hashToken(
    token: string,
  ): string {
    return createHash(
      'sha256',
    )
      .update(token)
      .digest('hex');
  }

  private assertAccountCanLogin(
    status: UserStatus,
  ): void {
    switch (status) {
      case UserStatus.ACTIVE:
        return;

      case UserStatus.DEACTIVATED:
        throw new UnauthorizedException(
          'Account is deactivated',
        );

      case UserStatus.PENDING_DELETION:
        throw new UnauthorizedException(
          'Account is pending deletion',
        );

      case UserStatus.SUSPENDED:
        throw new UnauthorizedException(
          'Account is suspended',
        );

      case UserStatus.BANNED:
        throw new UnauthorizedException(
          'Account is banned',
        );

      default:
        throw new UnauthorizedException(
          'Account is unavailable',
        );
    }
  }

  private async recordFailedLogin(
    userId: string,
  ): Promise<void> {
    const updated =
      await this.prisma.user.update({
        where: {
          id: userId,
        },
        data: {
          loginAttempts: {
            increment: 1,
          },
        },
        select: {
          loginAttempts: true,
        },
      });

    if (
      updated.loginAttempts >=
      5
    ) {
      await this.prisma.user.update({
        where: {
          id: userId,
        },
        data: {
          lockedUntil:
            new Date(
              Date.now() +
                15 *
                  60 *
                  1000,
            ),
          loginAttempts: 0,
        },
      });
    }
  }

  private sanitizeUser<
    T extends Record<
      string,
      any
    >,
  >(
    user: T,
  ) {
    const {
      passwordHash,
      ...safeUser
    } = user;

    return safeUser;
  }
}
