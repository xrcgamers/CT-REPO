import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  Role,
  StaffPermission,
  StaffProfileStatus,
} from '@prisma/client';

import { PrismaService } from '../../../database/prisma.service';
import {
  STAFF_PERMISSIONS_KEY,
} from '../decorators/staff-permissions.decorator';

interface AuthenticatedStaffUser {
  id: string;
  role: Role;
  sessionId: string;
}

@Injectable()
export class StaffPermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const user = request.user as
      | AuthenticatedStaffUser
      | undefined;

    if (
  !user ||
  !(
    user.role === Role.MANAGER ||
    user.role === Role.ADMIN ||
    user.role === Role.SUPER_ADMIN
  )
) {
      throw new ForbiddenException(
        'Staff access required',
      );
    }

    const staff =
      await this.prisma.staffProfile.findUnique({
        where: {
          userId: user.id,
        },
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
      });

    if (
      !staff ||
      staff.status !== StaffProfileStatus.ACTIVE
    ) {
      throw new ForbiddenException(
        'Active staff profile required',
      );
    }

    const required =
      this.reflector.getAllAndOverride<
        StaffPermission[]
      >(
        STAFF_PERMISSIONS_KEY,
        [
          context.getHandler(),
          context.getClass(),
        ],
      ) ?? [];

    if (required.length === 0) {
      request.staff = staff;
      return true;
    }

    const granted = new Set(
      staff.permissions.map(
        (item) => item.permission,
      ),
    );

    const missing = required.filter(
      (permission) =>
        !granted.has(permission),
    );

    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing staff permission: ${missing.join(', ')}`,
      );
    }

    request.staff = staff;

    return true;
  }
}