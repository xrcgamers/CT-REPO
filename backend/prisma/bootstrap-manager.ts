import 'dotenv/config';
import {
  AuthProvider,
  PrismaClient,
  Role,
  StaffPermission,
  StaffProfileStatus,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const MANAGER_PERMISSIONS: StaffPermission[] = [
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
];

async function main() {
  const email = (
    process.env.BOOTSTRAP_MANAGER_EMAIL ??
    'manager.test@caretake.local'
  )
    .trim()
    .toLowerCase();

  const password = process.env.BOOTSTRAP_MANAGER_PASSWORD;

  if (!password) {
    throw new Error(
      'BOOTSTRAP_MANAGER_PASSWORD environment variable is required.',
    );
  }

  if (password.length < 15 || password.length > 128) {
    throw new Error(
      'BOOTSTRAP_MANAGER_PASSWORD must be between 15 and 128 characters.',
    );
  }

  const admin = await prisma.user.findFirst({
    where: {
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      deletedAt: null,
      staffProfile: {
        is: {
          status: StaffProfileStatus.ACTIVE,
        },
      },
    },
    orderBy: {
      createdAt: 'asc',
    },
    select: {
      id: true,
      email: true,
    },
  });

  if (!admin) {
    throw new Error(
      'No active Admin account exists. Bootstrap the Admin first.',
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
    include: {
      staffProfile: true,
    },
  });

  if (existingUser && existingUser.role !== Role.MANAGER) {
    throw new Error(
      `A non-Manager account already exists with email ${email}.`,
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const result = await prisma.$transaction(async (tx) => {
    let manager;

    if (existingUser) {
      manager = await tx.user.update({
        where: {
          id: existingUser.id,
        },
        data: {
          firstName: 'Test',
          lastName: 'Manager',
          passwordHash,
          role: Role.MANAGER,
          status: UserStatus.ACTIVE,
          emailVerified: true,
          authProviders: {
            set: [AuthProvider.EMAIL],
          },
          loginAttempts: 0,
          lockedUntil: null,
          deletedAt: null,
        },
      });
    } else {
      manager = await tx.user.create({
        data: {
          email,
          firstName: 'Test',
          lastName: 'Manager',
          passwordHash,
          authProviders: [AuthProvider.EMAIL],
          emailVerified: true,
          role: Role.MANAGER,
          status: UserStatus.ACTIVE,
        },
      });
    }

    const staffProfile = await tx.staffProfile.upsert({
      where: {
        userId: manager.id,
      },
      update: {
        status: StaffProfileStatus.ACTIVE,
        jobTitle: 'Operations Manager',
        requiresMfa: true,
      },
      create: {
        userId: manager.id,
        status: StaffProfileStatus.ACTIVE,
        jobTitle: 'Operations Manager',
        requiresMfa: true,
        createdById: admin.id,
      },
    });

    // Revoke permissions that this test Manager should not possess.
    await tx.staffPermissionAssignment.updateMany({
      where: {
        staffProfileId: staffProfile.id,
        permission: {
          notIn: MANAGER_PERMISSIONS,
        },
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    // Grant/reactivate the intended Manager permissions.
    for (const permission of MANAGER_PERMISSIONS) {
      await tx.staffPermissionAssignment.upsert({
        where: {
          staffProfileId_permission: {
            staffProfileId: staffProfile.id,
            permission,
          },
        },
        update: {
          revokedAt: null,
          grantedById: admin.id,
          grantedAt: new Date(),
        },
        create: {
          staffProfileId: staffProfile.id,
          permission,
          grantedById: admin.id,
        },
      });
    }

    return {
      manager,
      staffProfile,
    };
  });

  console.log('');
  console.log('Manager bootstrap complete');
  console.log('--------------------------');
  console.log(`Email:      ${result.manager.email}`);
  console.log(`Role:       ${result.manager.role}`);
  console.log(`Job title:  ${result.staffProfile.jobTitle}`);
  console.log(`MFA:        ${result.staffProfile.requiresMfa ? 'required' : 'disabled'}`);
  console.log('');
  console.log('Permissions:');

  for (const permission of MANAGER_PERMISSIONS) {
    console.log(` - ${permission}`);
  }

  console.log('');
  console.log('Admin-only permissions intentionally NOT granted:');
  console.log(` - ${StaffPermission.PRICING_MANAGE}`);
  console.log(` - ${StaffPermission.STAFF_MANAGE}`);
  console.log(` - ${StaffPermission.SERVICE_REGION_MANAGE}`);
  console.log(` - ${StaffPermission.SYSTEM_CONFIG_MANAGE}`);
  console.log(` - ${StaffPermission.AUDIT_VIEW}`);
}

main()
  .catch((error) => {
    console.error('');
    console.error('Manager bootstrap failed:');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });