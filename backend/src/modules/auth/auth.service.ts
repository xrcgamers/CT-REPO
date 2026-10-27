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
  StartClientRegistrationDto,
  VerifyClientRegistrationDto,
  StartPasswordRecoveryDto,
  VerifyPasswordRecoveryDto,
  ResetPasswordDto,
  ChangePasswordDto,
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
    _dto: RegisterDto,
  ) {
    throw new BadRequestException(
      'Direct client registration is disabled. Use /auth/client-registration/start.',
    );
  }

  async startClientRegistration(
    dto: StartClientRegistrationDto,
  ) {
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();
    const email = dto.email.trim().toLowerCase();
    const phone = this.normalizeUgandanPhone(dto.phone);

    if (!firstName || !lastName) {
      throw new BadRequestException('First and last name are required');
    }

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { phone }],
      },
      select: { email: true, phone: true },
    });

    if (existing?.email === email) {
      throw new ConflictException('An account with this email already exists');
    }

    if (existing?.phone === phone) {
      throw new ConflictException('An account with this phone number already exists');
    }

    const latest = await this.prisma.pendingClientRegistration.findFirst({
      where: {
        phone,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      latest &&
      Date.now() - latest.createdAt.getTime() < this.phoneOtpResendMs
    ) {
      const waitSeconds = Math.ceil(
        (this.phoneOtpResendMs - (Date.now() - latest.createdAt.getTime())) / 1000,
      );

      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting another code`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = randomInt(100000, 1000000).toString();
    const [passwordHash, codeHash] = await Promise.all([
      bcrypt.hash(dto.password, 12),
      bcrypt.hash(code, 12),
    ]);

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    const pending = await this.prisma.$transaction(async (tx) => {
      await tx.pendingClientRegistration.updateMany({
        where: {
          OR: [{ email }, { phone }],
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      return tx.pendingClientRegistration.create({
        data: {
          firstName,
          lastName,
          email,
          phone,
          passwordHash,
          codeHash,
          expiresAt,
          maxAttempts: 5,
        },
        select: {
          id: true,
          phone: true,
          expiresAt: true,
          createdAt: true,
        },
      });
    });

    let delivery:
      'SENT' |
      'DEVELOPMENT_CODE' =
        'SENT';

    let developmentCode:
      string |
      undefined;

    try {
      await this.smsService.sendSms(
        phone,
        `Your Caretake verification code is ${code}. It expires in 10 minutes.`,
      );
    } catch (error) {
      if (
        process.env.NODE_ENV ===
        'production'
      ) {
        await this.prisma.pendingClientRegistration.update({
          where: {
            id:
              pending.id,
          },
          data: {
            consumedAt:
              new Date(),
          },
        });

        throw error;
      }

      delivery =
        'DEVELOPMENT_CODE';

      developmentCode =
        code;
    }

    return {
      success: true,
      message:
        delivery === 'SENT'
          ? 'Verification code sent'
          : 'SMS is not configured. Development verification code generated for local testing.',
      data: {
        registrationId:
          pending.id,
        destination:
          this.maskPhone(
            phone,
          ),
        codeExpiresInSeconds:
          600,
        registrationExpiresAt:
          expiresAt,
        resendAfterSeconds:
          60,
        delivery,
        ...(developmentCode
          ? {
              developmentCode,
            }
          : {}),
      },
    };
  }

  async verifyClientRegistration(
    dto: VerifyClientRegistrationDto,
  ) {
    const pending = await this.prisma.pendingClientRegistration.findUnique({
      where: { id: dto.registrationId },
    });

    if (!pending || pending.consumedAt) {
      throw new BadRequestException(
        'Registration is no longer active. Start registration again.',
      );
    }

    const now = new Date();

    if (pending.expiresAt.getTime() <= now.getTime()) {
      await this.prisma.pendingClientRegistration.update({
        where: { id: pending.id },
        data: { consumedAt: now },
      });
      throw new BadRequestException(
        'Registration has expired. Start registration again.',
      );
    }

    if (pending.attempts >= pending.maxAttempts) {
      throw new HttpException(
        'Too many incorrect attempts. Start registration again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid = await bcrypt.compare(dto.code.trim(), pending.codeHash);

    if (!valid) {
      const nextAttempts = pending.attempts + 1;
      const exhausted = nextAttempts >= pending.maxAttempts;

      await this.prisma.pendingClientRegistration.update({
        where: { id: pending.id },
        data: {
          attempts: nextAttempts,
          ...(exhausted ? { consumedAt: now } : {}),
        },
      });

      if (exhausted) {
        throw new HttpException(
          'Too many incorrect attempts. Start registration again.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new BadRequestException(
        `Incorrect verification code. ${pending.maxAttempts - nextAttempts} attempts remaining.`,
      );
    }

    const user = await this.prisma.$transaction(async (tx) => {
      // Recheck inside the creation transaction to close the registration race.
      const owner = await tx.user.findFirst({
        where: {
          OR: [{ email: pending.email }, { phone: pending.phone }],
        },
        select: { id: true },
      });

      if (owner) {
        throw new ConflictException(
          'An account with this email or phone number already exists',
        );
      }

      const createdUser = await tx.user.create({
        data: {
          email: pending.email,
          phone: pending.phone,
          firstName: pending.firstName,
          lastName: pending.lastName,
          passwordHash: pending.passwordHash,
          role: Role.CLIENT,
          status: UserStatus.ACTIVE,
          authProviders: [AuthProvider.EMAIL, AuthProvider.PHONE],
          phoneVerified: true,
        },
      });

      await tx.clientProfile.create({
        data: { userId: createdUser.id },
      });

      await tx.pendingClientRegistration.update({
        where: { id: pending.id },
        data: { consumedAt: now },
      });

      return createdUser;
    });

    const tokens = await this.createAuthSession(user.id, user.role);

    return {
      success: true,
      message: 'Registration successful',
      data: {
        user: this.sanitizeUser(user),
        ...tokens,
      },
    };
  }


  async startPasswordRecovery(dto: StartPasswordRecoveryDto) {
    const identifier = dto.identifier.trim();
    const email = identifier.toLowerCase();
    const phone = this.tryNormalizeUgandanPhone(identifier);

    const user = await this.prisma.user.findFirst({
      where: phone ? { OR: [{ phone }, { email }] } : { email },
      select: {
        id: true,
        phone: true,
        phoneVerified: true,
        status: true,
      },
    });

    // Deliberately do not reveal whether an account exists.
    if (!user || !user.phone || !user.phoneVerified || user.status !== UserStatus.ACTIVE) {
      return {
        success: true,
        message: 'If an eligible account exists, a security code has been sent.',
        data: { resendAfterSeconds: 60 },
      };
    }

    const latest = await this.prisma.oTP.findFirst({
      where: {
        userId: user.id,
        type: OTPType.RESET_PASSWORD,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (latest && Date.now() - latest.createdAt.getTime() < this.phoneOtpResendMs) {
      return {
        success: true,
        message: 'If an eligible account exists, a security code has been sent.',
        data: { resendAfterSeconds: 60 },
      };
    }

    const code = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, 12);
    const expiresAt = new Date(Date.now() + this.phoneOtpTtlMs);

    const otp = await this.prisma.$transaction(async (tx) => {
      await tx.oTP.updateMany({
        where: {
          userId: user.id,
          type: OTPType.RESET_PASSWORD,
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      await tx.passwordAuthorization.updateMany({
        where: {
          userId: user.id,
          purpose: 'RESET_PASSWORD',
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      return tx.oTP.create({
        data: {
          userId: user.id,
          destination: user.phone!,
          codeHash,
          type: OTPType.RESET_PASSWORD,
          expiresAt,
          maxAttempts: 5,
        },
        select: { id: true },
      });
    });

    try {
      await this.smsService.sendSms(
        user.phone,
        `Your Caretake password reset code is ${code}. It expires in 10 minutes.`,
      );
    } catch (error) {
      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() },
      });
      throw error;
    }

    return {
      success: true,
      message: 'If an eligible account exists, a security code has been sent.',
      data: {
        recoveryId: otp.id,
        destination: this.maskPhone(user.phone),
        expiresInSeconds: 600,
        resendAfterSeconds: 60,
      },
    };
  }

  async verifyPasswordRecovery(dto: VerifyPasswordRecoveryDto) {
    const otp = await this.prisma.oTP.findUnique({
      where: { id: dto.recoveryId },
    });

    if (!otp || otp.type !== OTPType.RESET_PASSWORD || !otp.userId || otp.consumedAt) {
      throw new BadRequestException('Recovery request is no longer active. Request a new code.');
    }

    await this.assertValidOtpOrRecordFailure(otp, dto.code, 'recovery');

    const rawToken = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.oTP.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() },
      });

      await tx.passwordAuthorization.updateMany({
        where: {
          userId: otp.userId!,
          purpose: 'RESET_PASSWORD',
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      await tx.passwordAuthorization.create({
        data: {
          userId: otp.userId!,
          tokenHash,
          purpose: 'RESET_PASSWORD',
          expiresAt,
        },
      });
    });

    return {
      success: true,
      message: 'Security code verified',
      data: {
        resetToken: rawToken,
        expiresInSeconds: 600,
      },
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.resetToken);
    const authorization = await this.prisma.passwordAuthorization.findUnique({
      where: { tokenHash },
    });

    if (
      !authorization ||
      authorization.purpose !== 'RESET_PASSWORD' ||
      authorization.consumedAt ||
      authorization.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Password reset authorization is invalid or expired.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: authorization.userId },
        data: {
          passwordHash,
          loginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.authSession.updateMany({
        where: {
          userId: authorization.userId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.oTP.updateMany({
        where: {
          userId: authorization.userId,
          type: OTPType.RESET_PASSWORD,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.passwordAuthorization.updateMany({
        where: {
          userId: authorization.userId,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
    });

    return {
      success: true,
      message: 'Password reset successfully. Sign in with your new password.',
    };
  }

  async sendPasswordChangeCode(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        phoneVerified: true,
        status: true,
      },
    });

    if (!user) throw new UnauthorizedException('User not found');
    this.assertAccountCanLogin(user.status);

    if (!user.phone || !user.phoneVerified) {
      throw new BadRequestException('A verified phone number is required to change your password.');
    }

    const latest = await this.prisma.oTP.findFirst({
      where: {
        userId,
        type: OTPType.ACCOUNT_RECOVERY,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (latest && Date.now() - latest.createdAt.getTime() < this.phoneOtpResendMs) {
      const waitSeconds = Math.ceil(
        (this.phoneOtpResendMs - (Date.now() - latest.createdAt.getTime())) / 1000,
      );
      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting another code`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, 12);
    const expiresAt = new Date(Date.now() + this.phoneOtpTtlMs);

    const otp = await this.prisma.$transaction(async (tx) => {
      await tx.oTP.updateMany({
        where: {
          userId,
          type: OTPType.ACCOUNT_RECOVERY,
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      await tx.passwordAuthorization.updateMany({
        where: {
          userId,
          purpose: 'CHANGE_PASSWORD',
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      return tx.oTP.create({
        data: {
          userId,
          destination: user.phone!,
          codeHash,
          type: OTPType.ACCOUNT_RECOVERY,
          expiresAt,
          maxAttempts: 5,
        },
        select: { id: true },
      });
    });

    try {
      await this.smsService.sendSms(
        user.phone,
        `Your Caretake security code is ${code}. It expires in 10 minutes.`,
      );
    } catch (error) {
      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() },
      });
      throw error;
    }

    return {
      success: true,
      message: 'Security code sent',
      data: {
        destination: this.maskPhone(user.phone),
        expiresInSeconds: 600,
        resendAfterSeconds: 60,
      },
    };
  }

  async verifyPasswordChangeCode(userId: string, code: string) {
    const otp = await this.prisma.oTP.findFirst({
      where: {
        userId,
        type: OTPType.ACCOUNT_RECOVERY,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) {
      throw new BadRequestException('No active security code was found. Request a new code.');
    }

    await this.assertValidOtpOrRecordFailure(otp, code, 'security');

    const rawToken = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.oTP.update({
        where: { id: otp.id },
        data: { consumedAt: new Date() },
      });

      await tx.passwordAuthorization.updateMany({
        where: {
          userId,
          purpose: 'CHANGE_PASSWORD',
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      await tx.passwordAuthorization.create({
        data: {
          userId,
          tokenHash,
          purpose: 'CHANGE_PASSWORD',
          expiresAt,
        },
      });
    });

    return {
      success: true,
      message: 'Security code verified',
      data: {
        changeToken: rawToken,
        expiresInSeconds: 600,
      },
    };
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: ChangePasswordDto,
  ) {
    const tokenHash = this.hashToken(dto.changeToken);
    const authorization = await this.prisma.passwordAuthorization.findUnique({
      where: { tokenHash },
    });

    if (
      !authorization ||
      authorization.userId !== userId ||
      authorization.purpose !== 'CHANGE_PASSWORD' ||
      authorization.consumedAt ||
      authorization.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Password change authorization is invalid or expired.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          loginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.authSession.updateMany({
        where: {
          userId,
          id: { not: currentSessionId },
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.passwordAuthorization.updateMany({
        where: {
          userId,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.oTP.updateMany({
        where: {
          userId,
          type: OTPType.ACCOUNT_RECOVERY,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
    });

    return {
      success: true,
      message: 'Password changed successfully',
    };
  }

  private async assertValidOtpOrRecordFailure(
    otp: {
      id: string;
      codeHash: string;
      expiresAt: Date;
      attempts: number;
      maxAttempts: number;
      consumedAt: Date | null;
    },
    code: string,
    label: string,
  ): Promise<void> {
    const now = new Date();

    if (otp.consumedAt || otp.expiresAt.getTime() <= now.getTime()) {
      if (!otp.consumedAt) {
        await this.prisma.oTP.update({
          where: { id: otp.id },
          data: { consumedAt: now },
        });
      }
      throw new BadRequestException(`${label === 'recovery' ? 'Recovery' : 'Security'} code has expired. Request a new code.`);
    }

    if (otp.attempts >= otp.maxAttempts) {
      throw new HttpException(
        `Too many incorrect attempts. Request a new ${label} code.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid = await bcrypt.compare(code.trim(), otp.codeHash);
    if (valid) return;

    const nextAttempts = otp.attempts + 1;
    const exhausted = nextAttempts >= otp.maxAttempts;

    await this.prisma.oTP.update({
      where: { id: otp.id },
      data: {
        attempts: nextAttempts,
        ...(exhausted ? { consumedAt: now } : {}),
      },
    });

    if (exhausted) {
      throw new HttpException(
        `Too many incorrect attempts. Request a new ${label} code.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    throw new BadRequestException(
      `Incorrect ${label} code. ${otp.maxAttempts - nextAttempts} attempts remaining.`,
    );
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

        select: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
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

    const changed =
      (
        firstName !== undefined &&
        firstName !== existing.firstName
      ) ||
      (
        lastName !== undefined &&
        lastName !== existing.lastName
      );

    const user =
      await this.prisma.$transaction(
        async tx => {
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
              },
            });

          if (changed) {
            await tx.auditLog.create({
              data: {
                actorId: userId,
                actorRole: existing.role,

                action:
                  'PROFILE_NAME_UPDATED',

                entityType:
                  'User',

                entityId:
                  userId,

                beforeValues: {
                  firstName:
                    existing.firstName,
                  lastName:
                    existing.lastName,
                },

                afterValues: {
                  firstName:
                    updated.firstName,
                  lastName:
                    updated.lastName,
                },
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
              user.phone!,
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
            user.phone!,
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

    const otp = await this.prisma.$transaction(
      async (tx) => {
        await tx.oTP.updateMany({
          where: {
          userId,
          type:
            OTPType.VERIFY_PHONE,
          destination:
            user.phone!,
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
            destination:
              user.phone!,
            codeHash,
            type:
              OTPType.VERIFY_PHONE,
            expiresAt,
            maxAttempts: 5,
          },
          select: {
            id: true,
          },
        });
      },
    );

    try {
      await this.smsService.sendSms(
        user.phone,
        `Your Caretake verification code is ${code}. It expires in 10 minutes.`,
      );
    } catch (error) {
      await this.prisma.oTP.update({
        where: {
          id: otp.id,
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
      return '***';
    }

    return `${phone.slice(
      0,
      4,
    )}***${phone.slice(-3)}`;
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
