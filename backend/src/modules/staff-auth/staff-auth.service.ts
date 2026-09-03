import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OTPType,
  Role,
  StaffProfileStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  createHash,
  randomBytes,
  randomInt,
} from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { StaffLoginDto } from './dto/staff-login.dto';
import { VerifyStaffMfaDto } from './dto/verify-staff-mfa.dto';
import { StaffMfaMailerService } from './mail/staff-mfa-mailer.service';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class StaffAuthService {
  private readonly otpTtlMinutes = 10;
  private readonly maxAttempts = 5;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mailer: StaffMfaMailerService,
  ) {}

  async login(dto: StaffLoginDto, metadata: RequestMetadata) {
    const email = dto.email.trim().toLowerCase();

    this.assertAllowedDomain(email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { staffProfile: true },
    });

    if (
      !user ||
      !this.isStaffRole(user.role) ||
      !user.passwordHash
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (
      user.status === UserStatus.SUSPENDED ||
      user.staffProfile?.status === StaffProfileStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Your staff account has been suspended. Please contact Caretake for assistance.',
      );
    }

    if (
      user.status !== UserStatus.ACTIVE ||
      user.deletedAt
    ) {
      throw new UnauthorizedException(
        'Your staff account is not active. Please contact Caretake for assistance.',
      );
    }

    if (
      user.lockedUntil &&
      user.lockedUntil > new Date()
    ) {
      throw new UnauthorizedException(
        'Account is temporarily locked',
      );
    }

    if (
      !user.staffProfile ||
      user.staffProfile.status !==
        StaffProfileStatus.ACTIVE
    ) {
      throw new ForbiddenException(
        'Your staff account is not active. Please contact Caretake for assistance.',
      );
    }

    if (!user.emailVerified) {
      throw new ForbiddenException(
        'Staff email must be verified',
      );
    }

    const valid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!valid) {
      await this.recordFailedLogin(user.id);

      throw new UnauthorizedException(
        'Invalid credentials',
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        loginAttempts: 0,
        lockedUntil: null,
      },
    });

    if (!user.staffProfile.requiresMfa) {
      throw new ForbiddenException(
        'Staff MFA cannot be disabled for Caretake staff accounts',
      );
    }

    await this.prisma.oTP.updateMany({
      where: {
        userId: user.id,
        type: OTPType.STAFF_MFA,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    const code = String(
      randomInt(100000, 1000000),
    );

    const codeHash = await bcrypt.hash(code, 10);

    const otp = await this.prisma.oTP.create({
      data: {
        userId: user.id,
        destination: email,
        codeHash,
        type: OTPType.STAFF_MFA,
        expiresAt: new Date(
          Date.now() +
            this.otpTtlMinutes * 60 * 1000,
        ),
        maxAttempts: this.maxAttempts,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
      },
    });

    try {
      await this.mailer.sendCode(email, code);
    } catch (error) {
      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: {
          consumedAt: new Date(),
        },
      });

      throw error;
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        actorRole: user.role,
        action: 'STAFF_MFA_CHALLENGE_CREATED',
        entityType: 'AuthSession',
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        metadata: {
          challengeId: otp.id,
        },
      },
    });

    return {
      success: true,
      mfaRequired: true,
      challengeId: otp.id,
      expiresAt: otp.expiresAt,
      message:
        'Verification code sent to your staff email',
    };
  }

  async verifyMfa(
    dto: VerifyStaffMfaDto,
    metadata: RequestMetadata,
  ) {
    const otp = await this.prisma.oTP.findUnique({
      where: {
        id: dto.challengeId,
      },
    });

    if (
      !otp ||
      otp.type !== OTPType.STAFF_MFA ||
      !otp.userId ||
      otp.consumedAt
    ) {
      throw new UnauthorizedException(
        'Invalid or expired MFA challenge',
      );
    }

    const now = new Date();

    if (otp.expiresAt <= now) {
      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: {
          consumedAt: now,
        },
      });

      throw new UnauthorizedException(
        'MFA code has expired',
      );
    }

    if (
      otp.lockedUntil &&
      otp.lockedUntil > now
    ) {
      throw new HttpException(
        'MFA challenge is locked',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (otp.attempts >= otp.maxAttempts) {
      throw new HttpException(
        'Maximum MFA attempts exceeded',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid = await bcrypt.compare(
      dto.code,
      otp.codeHash,
    );

    if (!valid) {
      const attempts = otp.attempts + 1;

      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: {
          attempts,
          lockedUntil:
            attempts >= otp.maxAttempts
              ? new Date(
                  now.getTime() +
                    15 * 60 * 1000,
                )
              : null,
        },
      });

      throw new UnauthorizedException(
        'Invalid MFA code',
      );
    }

    const user =
      await this.prisma.user.findUnique({
        where: {
          id: otp.userId,
        },
        include: {
          staffProfile: {
            include: {
              permissions: {
                where: {
                  revokedAt: null,
                },
                select: {
                  permission: true,
                },
              },
            },
          },
        },
      });

    if (
      user &&
      this.isStaffRole(user.role) &&
      (
        user.status === UserStatus.SUSPENDED ||
        user.staffProfile?.status === StaffProfileStatus.SUSPENDED
      )
    ) {
      throw new ForbiddenException(
        'Your staff account has been suspended. Please contact Caretake for assistance.',
      );
    }

    if (
      !user ||
      !this.isStaffRole(user.role) ||
      user.status !== UserStatus.ACTIVE ||
      !user.staffProfile ||
      user.staffProfile.status !==
        StaffProfileStatus.ACTIVE
    ) {
      throw new UnauthorizedException(
        'Your staff account is not active. Please contact Caretake for assistance.',
      );
    }

    const refreshToken = randomBytes(64).toString(
      'hex',
    );

    const refreshTokenHash =
      this.hashToken(refreshToken);

    const refreshDays =
      Number(
        this.config.get<string>(
          'REFRESH_TOKEN_DAYS',
        ) ?? '30',
      ) || 30;

    const session =
      await this.prisma.$transaction(
        async (tx) => {
          await tx.oTP.update({
            where: {
              id: otp.id,
            },
            data: {
              consumedAt: now,
            },
          });

          const created =
            await tx.authSession.create({
              data: {
                userId: user.id,
                refreshTokenHash,
                expiresAt: new Date(
                  now.getTime() +
                    refreshDays *
                      24 *
                      60 *
                      60 *
                      1000,
                ),
                ipAddress:
                  metadata.ipAddress,
                userAgent:
                  metadata.userAgent,
                lastUsedAt: now,
              },
            });

          await tx.user.update({
            where: {
              id: user.id,
            },
            data: {
              lastLoginAt: now,
              lastLoginMethod:
                'STAFF_EMAIL_MFA',
              loginAttempts: 0,
              lockedUntil: null,
            },
          });

          await tx.auditLog.create({
            data: {
              actorId: user.id,
              actorRole: user.role,
              action:
                'STAFF_LOGIN_MFA_SUCCESS',
              entityType:
                'AuthSession',
              entityId: created.id,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
            },
          });

          return created;
        },
      );

    const accessToken =
      await this.jwt.signAsync(
        {
          sub: user.id,
          role: user.role,
          sessionId: session.id,
        },
        {
          secret:
            this.config.get<string>(
              'JWT_SECRET',
            ),
          expiresIn:
            this.config.get<string>(
              'JWT_EXPIRES_IN',
            ) ?? '15m',
        },
      );

    return {
      success: true,
      mfaRequired: false,
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          jobTitle:
            user.staffProfile.jobTitle,
          permissions:
            user.staffProfile.permissions.map(
              (item) => item.permission,
            ),
        },
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: 900,
        sessionId: session.id,
      },
    };
  }

  private isStaffRole(role: Role): boolean {
    return (
      role === Role.MANAGER ||
      role === Role.ADMIN ||
      role === Role.SUPER_ADMIN
    );
  }

  private hashToken(token: string): string {
    return createHash('sha256')
      .update(token)
      .digest('hex');
  }

  private async recordFailedLogin(
    userId: string,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          loginAttempts: true,
        },
      });

    if (!user) {
      return;
    }

    const attempts =
      user.loginAttempts + 1;

    await this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        loginAttempts: attempts,
        lockedUntil:
          attempts >= 5
            ? new Date(
                Date.now() +
                  15 * 60 * 1000,
              )
            : null,
      },
    });
  }

  private assertAllowedDomain(
    email: string,
  ) {
    const domain =
      email.split('@')[1]?.toLowerCase();

    const configured =
      this.config.get<string>(
        'STAFF_ALLOWED_EMAIL_DOMAINS',
      );

    if (!configured?.trim()) {
      throw new ForbiddenException(
        'Staff email domain allowlist is not configured',
      );
    }

    const allowed = configured
      .split(',')
      .map((item) =>
        item.trim().toLowerCase(),
      )
      .filter(Boolean);

    if (
      !domain ||
      !allowed.includes(domain)
    ) {
      throw new ForbiddenException(
        'This email provider is not approved for staff access',
      );
    }
  }
}
