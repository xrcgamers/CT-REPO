import 'dotenv/config';

import {
  PrismaClient,
  Role,
  StaffPermission,
  StaffProfileStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const email =
    process.env.BOOTSTRAP_ADMIN_EMAIL
      ?.trim()
      .toLowerCase();

  const password =
    process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!email) {
    throw new Error(
      'BOOTSTRAP_ADMIN_EMAIL is required',
    );
  }

  if (!password) {
    throw new Error(
      'BOOTSTRAP_ADMIN_PASSWORD is required',
    );
  }

  if (password.length < 12) {
    throw new Error(
      'BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters',
    );
  }

  console.log(
    `Bootstrapping Caretake Admin: ${email}`,
  );

  const passwordHash =
    await bcrypt.hash(password, 12);

  /*
   * Upsert the bootstrap Admin.
   *
   * Re-running this seed intentionally resets the
   * bootstrap Admin password to the current .env value.
   */
  const admin =
    await prisma.user.upsert({
      where: {
        email,
      },

      update: {
        passwordHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        deletedAt: null,
        loginAttempts: 0,
        lockedUntil: null,
      },

      create: {
        email,
        passwordHash,

        firstName:
          process.env
            .BOOTSTRAP_ADMIN_FIRST_NAME ??
          'System',

        lastName:
          process.env
            .BOOTSTRAP_ADMIN_LAST_NAME ??
          'Administrator',

        role: Role.ADMIN,
        status: UserStatus.ACTIVE,

        emailVerified: true,
        phoneVerified: false,

        loginAttempts: 0,
      },
    });

  const staffProfile =
    await prisma.staffProfile.upsert({
      where: {
        userId: admin.id,
      },

      update: {
        status:
          StaffProfileStatus.ACTIVE,

        requiresMfa: true,

        jobTitle:
          'System Administrator',
      },

      create: {
        userId: admin.id,

        status:
          StaffProfileStatus.ACTIVE,

        requiresMfa: true,

        jobTitle:
          'System Administrator',

        createdById: admin.id,
      },
    });

  /*
   * Bootstrap Admin receives every currently defined
   * StaffPermission enum value.
   *
   * Delete/recreate avoids old revoked/stale bootstrap
   * permission rows.
   */
  await prisma.staffPermissionAssignment.deleteMany({
    where: {
      staffProfileId:
        staffProfile.id,
    },
  });

  const permissions =
    Object.values(
      StaffPermission,
    );

  await prisma.staffPermissionAssignment.createMany({
    data: permissions.map(
      (permission) => ({
        staffProfileId:
          staffProfile.id,

        permission,

        grantedById:
          admin.id,
      }),
    ),
  });

  await prisma.auditLog.create({
    data: {
      actorId:
        admin.id,

      actorRole:
        Role.ADMIN,

      action:
        'BOOTSTRAP_ADMIN_CONFIGURED',

      entityType:
        'StaffProfile',

      entityId:
        staffProfile.id,

      reason:
        'Bootstrap administrator initialization',

      metadata: {
        email:
          admin.email,

        permissionCount:
          permissions.length,
      },
    },
  });

  console.log(
    'Bootstrap Admin ready.',
  );

  console.log(
    `Permissions granted: ${permissions.length}`,
  );

  console.log(
    'Staff MFA remains mandatory.',
  );
}

main()
  .catch((error) => {
    console.error(
      'Bootstrap failed:',
      error,
    );

    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });