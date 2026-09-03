import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OTPType,
  Role,
  StaffPermission,
  StaffProfileStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { StaffMfaMailerService } from '../staff-auth/mail/staff-mfa-mailer.service';
import { ActivateStaffInviteDto } from './dto/activate-staff-invite.dto';
import { InviteStaffDto } from './dto/invite-staff.dto';
import { StaffStatusActionDto } from './dto/staff-status-action.dto';
import { UpdateStaffPermissionsDto } from './dto/update-staff-permissions.dto';

type Actor = {
  id: string;
  role: Role;
};

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

const MANAGER_PERMISSIONS = new Set<StaffPermission>([
  StaffPermission.CT_REGISTER,
  StaffPermission.CT_EDIT,
  StaffPermission.CT_SUSPEND,
  StaffPermission.BOOKING_OVERRIDE,
  StaffPermission.MATCHING_MANAGE,
  StaffPermission.INCIDENT_REVIEW,
  StaffPermission.COMPLAINT_MANAGE,
  StaffPermission.CONTRACT_MANAGE,
  StaffPermission.PAYMENT_DISPUTE_MANAGE,
  StaffPermission.COMPENSATION_MANAGE,
]);

@Injectable()
export class StaffManagementService {
  private readonly inviteTtlHours: number;
  private readonly inviteMaxAttempts = 5;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mailer: StaffMfaMailerService,
  ) {
    const configured = Number(
      this.config.get<string>('STAFF_INVITE_TTL_HOURS') ?? '24',
    );

    this.inviteTtlHours =
      Number.isFinite(configured) && configured > 0
        ? configured
        : 24;
  }

  async list(actor: Actor) {
    this.assertStaffManagementActor(actor);

    const staff = await this.prisma.user.findMany({
      where: {
        role: {
          in: [
            Role.MANAGER,
            Role.ADMIN,
            Role.SUPER_ADMIN,
          ],
        },
        deletedAt: null,
      },
      orderBy: [
        { role: 'asc' },
        { firstName: 'asc' },
        { lastName: 'asc' },
      ],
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

    return {
      success: true,
      data: staff.map((user) => ({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        userStatus: user.status,
        emailVerified: user.emailVerified,
        lastLoginAt: user.lastLoginAt,
        staffProfile: user.staffProfile
          ? {
              id: user.staffProfile.id,
              status: user.staffProfile.status,
              jobTitle: user.staffProfile.jobTitle,
              requiresMfa: user.staffProfile.requiresMfa,
              permissions:
                user.staffProfile.permissions.map(
                  (item) => item.permission,
                ),
            }
          : null,
      })),
    };
  }

  async getOne(actor: Actor, userId: string) {
    this.assertStaffManagementActor(actor);

    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        staffProfile: {
          include: {
            permissions: {
              orderBy: {
                grantedAt: 'asc',
              },
            },
          },
        },
      },
    });

    if (
      !user ||
      !this.isStaffRole(user.role) ||
      !user.staffProfile
    ) {
      throw new NotFoundException(
        'Staff member not found',
      );
    }

    return {
      success: true,
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        userStatus: user.status,
        emailVerified: user.emailVerified,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        staffProfile: {
          id: user.staffProfile.id,
          status: user.staffProfile.status,
          jobTitle: user.staffProfile.jobTitle,
          requiresMfa:
            user.staffProfile.requiresMfa,
          mfaEnabledAt:
            user.staffProfile.mfaEnabledAt,
          permissions: user.staffProfile.permissions
            .filter((item) => item.revokedAt === null)
            .map((item) => item.permission),
        },
      },
    };
  }

  async invite(
    actor: Actor,
    dto: InviteStaffDto,
    metadata: RequestMetadata,
  ) {
    this.assertStaffManagementActor(actor);
    this.assertCanCreateRole(actor.role, dto.role);

    const email = dto.email.trim().toLowerCase();

    this.assertAllowedDomain(email);
    this.assertPermissionsForRole(
      dto.role,
      dto.permissions,
    );

    const existing =
      await this.prisma.user.findUnique({
        where: {
          email,
        },
        select: {
          id: true,
        },
      });

    if (existing) {
      throw new ConflictException(
        'A user with this email already exists',
      );
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() +
        this.inviteTtlHours *
          60 *
          60 *
          1000,
    );

    const inviteCode = randomBytes(32).toString(
      'base64url',
    );

    const codeHash = await bcrypt.hash(
      inviteCode,
      10,
    );

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const user = await tx.user.create({
            data: {
              email,
              firstName: dto.firstName.trim(),
              lastName: dto.lastName.trim(),
              role: dto.role,
              status: UserStatus.DEACTIVATED,
              emailVerified: false,
              passwordHash: null,
            },
          });

          const staff =
            await tx.staffProfile.create({
              data: {
                userId: user.id,
                status:
                  StaffProfileStatus.DEACTIVATED,
                jobTitle:
                  dto.jobTitle?.trim() || null,
                requiresMfa: true,
                createdById: actor.id,
              },
            });

          for (const permission of dto.permissions) {
            await tx.staffPermissionAssignment.create({
              data: {
                staffProfileId: staff.id,
                permission,
                grantedById: actor.id,
              },
            });
          }

          const otp = await tx.oTP.create({
            data: {
              userId: user.id,
              destination: email,
              codeHash,
              type: OTPType.STAFF_INVITE,
              expiresAt,
              maxAttempts:
                this.inviteMaxAttempts,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
            },
          });

          await tx.auditLog.create({
            data: {
              actorId: actor.id,
              actorRole: actor.role,
              action:
                'STAFF_INVITE_CREATED',
              entityType: 'User',
              entityId: user.id,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
              afterValues: {
                email,
                role: dto.role,
                staffStatus:
                  StaffProfileStatus.DEACTIVATED,
                permissions:
                  dto.permissions,
              },
              metadata: {
                inviteId: otp.id,
                inviteExpiresAt:
                  expiresAt.toISOString(),
              },
            },
          });

          return {
            user,
            otp,
          };
        },
      );

    try {
      await this.mailer.sendStaffInvite(
        email,
        inviteCode,
        dto.role as 'MANAGER' | 'ADMIN',
      );
    } catch (error) {
      await this.prisma.oTP.update({
        where: {
          id: result.otp.id,
        },
        data: {
          consumedAt: new Date(),
        },
      });

      throw error;
    }

    return {
      success: true,
      data: {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        status: result.user.status,
        inviteExpiresAt:
          result.otp.expiresAt,
      },
      message:
        'Staff invitation sent successfully',
    };
  }

  async resendInvite(
    actor: Actor,
    userId: string,
    metadata: RequestMetadata,
  ) {
    this.assertStaffManagementActor(actor);

    const target =
      await this.getTargetForManagement(
        actor,
        userId,
      );

    if (
      target.status === UserStatus.ACTIVE ||
      target.staffProfile.status ===
        StaffProfileStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Active staff accounts do not require an invitation',
      );
    }

    if (target.emailVerified) {
      throw new BadRequestException(
        'This staff email is already verified',
      );
    }

    if (!target.email) {
      throw new BadRequestException(
        'Staff email is required',
      );
    }

    const now = new Date();

    await this.prisma.oTP.updateMany({
      where: {
        userId: target.id,
        type: OTPType.STAFF_INVITE,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    const inviteCode =
      randomBytes(32).toString('base64url');

    const codeHash = await bcrypt.hash(
      inviteCode,
      10,
    );

    const expiresAt = new Date(
      now.getTime() +
        this.inviteTtlHours *
          60 *
          60 *
          1000,
    );

    const otp = await this.prisma.oTP.create({
      data: {
        userId: target.id,
        destination: target.email,
        codeHash,
        type: OTPType.STAFF_INVITE,
        expiresAt,
        maxAttempts:
          this.inviteMaxAttempts,
        ipAddress:
          metadata.ipAddress,
        userAgent:
          metadata.userAgent,
      },
    });

    try {
      await this.mailer.sendStaffInvite(
        target.email,
        inviteCode,
        target.role as
          | 'MANAGER'
          | 'ADMIN',
      );
    } catch (error) {
      await this.prisma.oTP.update({
        where: {
          id: otp.id,
        },
        data: {
          consumedAt: new Date(),
        },
      });

      throw error;
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: actor.id,
        actorRole: actor.role,
        action:
          'STAFF_INVITE_RESENT',
        entityType: 'User',
        entityId: target.id,
        ipAddress:
          metadata.ipAddress,
        userAgent:
          metadata.userAgent,
        metadata: {
          inviteId: otp.id,
          inviteExpiresAt:
            expiresAt.toISOString(),
        },
      },
    });

    return {
      success: true,
      data: {
        id: target.id,
        email: target.email,
        inviteExpiresAt: expiresAt,
      },
      message:
        'Staff invitation resent successfully',
    };
  }

  async activateInvite(
    dto: ActivateStaffInviteDto,
    metadata: RequestMetadata,
  ) {
    const email = dto.email.trim().toLowerCase();

    this.assertAllowedDomain(email);

    if (
      Buffer.byteLength(
        dto.password,
        'utf8',
      ) > 72
    ) {
      throw new BadRequestException(
        'Password is too long for the current password hashing configuration',
      );
    }

    const user =
      await this.prisma.user.findUnique({
        where: {
          email,
        },
        include: {
          staffProfile: true,
        },
      });

    if (
      !user ||
      !this.isStaffRole(user.role) ||
      user.role === Role.SUPER_ADMIN ||
      !user.staffProfile
    ) {
      throw new UnauthorizedException(
        'Invalid staff invitation',
      );
    }

    if (
      user.status === UserStatus.ACTIVE ||
      user.staffProfile.status ===
        StaffProfileStatus.ACTIVE ||
      user.emailVerified
    ) {
      throw new BadRequestException(
        'Staff account is already activated',
      );
    }

    const otp =
      await this.prisma.oTP.findFirst({
        where: {
          userId: user.id,
          destination: email,
          type: OTPType.STAFF_INVITE,
          consumedAt: null,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    if (!otp) {
      throw new UnauthorizedException(
        'Invalid or expired staff invitation',
      );
    }

    const now = new Date();

    if (otp.expiresAt <= now) {
      await this.prisma.oTP.update({
        where: {
          id: otp.id,
        },
        data: {
          consumedAt: now,
        },
      });

      throw new UnauthorizedException(
        'Staff invitation has expired',
      );
    }

    if (
      otp.lockedUntil &&
      otp.lockedUntil > now
    ) {
      throw new UnauthorizedException(
        'Staff invitation is temporarily locked',
      );
    }

    if (
      otp.attempts >= otp.maxAttempts
    ) {
      throw new UnauthorizedException(
        'Maximum invitation attempts exceeded',
      );
    }

    const valid = await bcrypt.compare(
      dto.code,
      otp.codeHash,
    );

    if (!valid) {
      const attempts =
        otp.attempts + 1;

      await this.prisma.oTP.update({
        where: {
          id: otp.id,
        },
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
        'Invalid staff invitation',
      );
    }

    const passwordHash =
      await bcrypt.hash(
        dto.password,
        12,
      );

    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: {
            id: user.id,
          },
          data: {
            passwordHash,
            emailVerified: true,
            status: UserStatus.ACTIVE,
            loginAttempts: 0,
            lockedUntil: null,
          },
        });

        await tx.staffProfile.update({
          where: {
            userId: user.id,
          },
          data: {
            status:
              StaffProfileStatus.ACTIVE,
            requiresMfa: true,
          },
        });

        await tx.oTP.update({
          where: {
            id: otp.id,
          },
          data: {
            consumedAt: now,
          },
        });

        await tx.oTP.updateMany({
          where: {
            userId: user.id,
            type: OTPType.STAFF_INVITE,
            id: {
              not: otp.id,
            },
            consumedAt: null,
          },
          data: {
            consumedAt: now,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            actorRole: user.role,
            action:
              'STAFF_INVITE_ACCEPTED',
            entityType: 'User',
            entityId: user.id,
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            afterValues: {
              status:
                UserStatus.ACTIVE,
              staffStatus:
                StaffProfileStatus.ACTIVE,
              emailVerified: true,
            },
          },
        });
      },
    );

    return {
      success: true,
      message:
        'Staff account activated successfully',
    };
  }

  async updatePermissions(
    actor: Actor,
    userId: string,
    dto: UpdateStaffPermissionsDto,
    metadata: RequestMetadata,
  ) {
    this.assertStaffManagementActor(actor);

    const target =
      await this.getTargetForManagement(
        actor,
        userId,
      );

    this.assertPermissionsForRole(
      target.role,
      dto.permissions,
    );

    const currentlyActive =
      target.staffProfile.permissions
        .filter(
          (item) =>
            item.revokedAt === null,
        )
        .map(
          (item) => item.permission,
        );

    const before =
      [...currentlyActive].sort();

    const desired =
      [...new Set(dto.permissions)].sort();

    const desiredSet =
      new Set(desired);

    const now = new Date();

    await this.prisma.$transaction(
      async (tx) => {
        for (const assignment of
          target.staffProfile.permissions) {
          if (
            assignment.revokedAt === null &&
            !desiredSet.has(
              assignment.permission,
            )
          ) {
            await tx.staffPermissionAssignment.update({
              where: {
                id: assignment.id,
              },
              data: {
                revokedAt: now,
              },
            });
          }
        }

        for (const permission of desired) {
          await tx.staffPermissionAssignment.upsert({
            where: {
              staffProfileId_permission: {
                staffProfileId:
                  target.staffProfile.id,
                permission,
              },
            },
            create: {
              staffProfileId:
                target.staffProfile.id,
              permission,
              grantedById: actor.id,
            },
            update: {
              grantedById: actor.id,
              grantedAt: now,
              revokedAt: null,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            actorRole: actor.role,
            action:
              'STAFF_PERMISSIONS_UPDATED',
            entityType:
              'StaffProfile',
            entityId:
              target.staffProfile.id,
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              permissions: before,
            },
            afterValues: {
              permissions: desired,
            },
          },
        });
      },
    );

    return {
      success: true,
      data: {
        userId: target.id,
        permissions: desired,
      },
      message:
        'Staff permissions updated',
    };
  }

  async suspend(
    actor: Actor,
    userId: string,
    dto: StaffStatusActionDto,
    metadata: RequestMetadata,
  ) {
    this.assertStaffManagementActor(actor);

    const target =
      await this.getTargetForManagement(
        actor,
        userId,
      );

    if (
      target.status ===
        UserStatus.SUSPENDED &&
      target.staffProfile.status ===
        StaffProfileStatus.SUSPENDED
    ) {
      throw new BadRequestException(
        'Staff account is already suspended',
      );
    }

    const now = new Date();

    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: {
            id: target.id,
          },
          data: {
            status:
              UserStatus.SUSPENDED,
          },
        });

        await tx.staffProfile.update({
          where: {
            id: target.staffProfile.id,
          },
          data: {
            status:
              StaffProfileStatus.SUSPENDED,
          },
        });

        await tx.authSession.updateMany({
          where: {
            userId: target.id,
            revokedAt: null,
          },
          data: {
            revokedAt: now,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            actorRole: actor.role,
            action:
              'STAFF_SUSPENDED',
            entityType: 'User',
            entityId: target.id,
            reason: dto.reason.trim(),
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              userStatus:
                target.status,
              staffStatus:
                target.staffProfile.status,
            },
            afterValues: {
              userStatus:
                UserStatus.SUSPENDED,
              staffStatus:
                StaffProfileStatus.SUSPENDED,
            },
          },
        });
      },
    );

    return {
      success: true,
      message:
        'Staff account suspended',
    };
  }

  async reactivate(
    actor: Actor,
    userId: string,
    dto: StaffStatusActionDto,
    metadata: RequestMetadata,
  ) {
    this.assertStaffManagementActor(actor);

    const target =
      await this.getTargetForManagement(
        actor,
        userId,
      );

    if (
      !target.emailVerified ||
      !target.passwordHash
    ) {
      throw new BadRequestException(
        'Unactivated staff must complete their invitation instead',
      );
    }

    if (
      target.status === UserStatus.ACTIVE &&
      target.staffProfile.status ===
        StaffProfileStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Staff account is already active',
      );
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: {
            id: target.id,
          },
          data: {
            status: UserStatus.ACTIVE,
            loginAttempts: 0,
            lockedUntil: null,
          },
        });

        await tx.staffProfile.update({
          where: {
            id: target.staffProfile.id,
          },
          data: {
            status:
              StaffProfileStatus.ACTIVE,
            requiresMfa: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            actorRole: actor.role,
            action:
              'STAFF_REACTIVATED',
            entityType: 'User',
            entityId: target.id,
            reason: dto.reason.trim(),
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              userStatus:
                target.status,
              staffStatus:
                target.staffProfile.status,
            },
            afterValues: {
              userStatus:
                UserStatus.ACTIVE,
              staffStatus:
                StaffProfileStatus.ACTIVE,
            },
          },
        });
      },
    );

    return {
      success: true,
      message:
        'Staff account reactivated',
    };
  }

  private assertStaffManagementActor(
    actor: Actor,
  ) {
    if (
      actor.role !== Role.ADMIN &&
      actor.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Staff management requires administrator access',
      );
    }
  }

  private assertCanCreateRole(
    actorRole: Role,
    targetRole: Role,
  ) {
    if (targetRole === Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Super Administrator accounts cannot be created through Staff Management',
      );
    }

    if (
      targetRole !== Role.ADMIN &&
      targetRole !== Role.MANAGER
    ) {
      throw new BadRequestException(
        'Only Administrator or Manager staff accounts can be invited',
      );
    }

    if (
      actorRole === Role.ADMIN &&
      targetRole !== Role.MANAGER
    ) {
      throw new ForbiddenException(
        'Administrators can only invite Managers',
      );
    }

    if (
      actorRole !== Role.ADMIN &&
      actorRole !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'You cannot create staff accounts',
      );
    }
  }

  private async getTargetForManagement(
  actor: Actor,
  userId: string,
) {
  if (actor.id === userId) {
    throw new ForbiddenException(
      'You cannot modify your own staff account',
    );
  }

  const target =
    await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        staffProfile: {
          include: {
            permissions: true,
          },
        },
      },
    });

  if (
    !target ||
    !this.isStaffRole(target.role)
  ) {
    throw new NotFoundException(
      'Staff member not found',
    );
  }

  const staffProfile =
    target.staffProfile;

  if (!staffProfile) {
    throw new NotFoundException(
      'Staff member not found',
    );
  }

  if (
    target.role === Role.SUPER_ADMIN
  ) {
    throw new ForbiddenException(
      'Super Administrator accounts cannot be modified through Staff Management',
    );
  }

  if (
    actor.role === Role.ADMIN &&
    target.role !== Role.MANAGER
  ) {
    throw new ForbiddenException(
      'Administrators can only manage Managers',
    );
  }

  if (
    actor.role !== Role.ADMIN &&
    actor.role !== Role.SUPER_ADMIN
  ) {
    throw new ForbiddenException(
      'You cannot manage this staff account',
    );
  }

  /*
   * Returning a new object with the already-validated
   * staffProfile gives TypeScript a non-null relation type.
   */
  return {
    ...target,
    staffProfile,
  };
}

  private assertPermissionsForRole(
    role: Role,
    permissions: StaffPermission[],
  ) {
    if (role === Role.MANAGER) {
      const invalid =
        permissions.filter(
          (permission) =>
            !MANAGER_PERMISSIONS.has(
              permission,
            ),
        );

      if (invalid.length > 0) {
        throw new ForbiddenException(
          `Managers cannot receive these permissions: ${invalid.join(', ')}`,
        );
      }

      return;
    }

    if (role === Role.ADMIN) {
      return;
    }

    throw new BadRequestException(
      'Permissions can only be assigned to Manager or Administrator accounts',
    );
  }

  private isStaffRole(
    role: Role,
  ): boolean {
    return (
      role === Role.MANAGER ||
      role === Role.ADMIN ||
      role === Role.SUPER_ADMIN
    );
  }

  private assertAllowedDomain(
    email: string,
  ) {
    const configured =
      this.config.get<string>(
        'STAFF_ALLOWED_EMAIL_DOMAINS',
      );

    if (!configured?.trim()) {
      throw new ForbiddenException(
        'Staff email domain allowlist is not configured',
      );
    }

    const domain =
      email.split('@')[1]?.toLowerCase();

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