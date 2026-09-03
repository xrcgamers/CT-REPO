import {
  PrismaClient,
  Role,
  StaffPermission,
  StaffProfileStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const firstName = process.env.BOOTSTRAP_ADMIN_FIRST_NAME || 'System';
  const lastName = process.env.BOOTSTRAP_ADMIN_LAST_NAME || 'Admin';

  if (!email || !password) {
    throw new Error(
      'BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are required',
    );
  }

  if (password.length < 12) {
    throw new Error(
      'BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters',
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const permissions = Object.values(StaffPermission);

  await prisma.$transaction(async (tx) => {
    let user = await tx.user.findUnique({
      where: { email },
    });

    if (
      user &&
      user.role !== Role.ADMIN &&
      user.role !== Role.SUPER_ADMIN
    ) {
      throw new Error(
        `Refusing to promote existing ${user.role} account ${email} to SUPER_ADMIN`,
      );
    }

    if (!user) {
      user = await tx.user.create({
        data: {
          firstName,
          lastName,
          email,
          passwordHash,
          role: Role.SUPER_ADMIN,
          status: 'ACTIVE',
          emailVerified: true,
        },
      });
    } else {
      user = await tx.user.update({
        where: { id: user.id },
        data: {
          firstName,
          lastName,
          passwordHash,
          role: Role.SUPER_ADMIN,
          status: 'ACTIVE',
          emailVerified: true,
        },
      });
    }

    const staffProfile = await tx.staffProfile.upsert({
      where: {
        userId: user.id,
      },
      update: {
        status: StaffProfileStatus.ACTIVE,
        requiresMfa: true,
        jobTitle: 'Super Administrator',
      },
      create: {
        userId: user.id,
        status: StaffProfileStatus.ACTIVE,
        requiresMfa: true,
        jobTitle: 'Super Administrator',
        createdById: user.id,
      },
    });

    for (const permission of permissions) {
      await tx.staffPermissionAssignment.upsert({
        where: {
          staffProfileId_permission: {
            staffProfileId: staffProfile.id,
            permission,
          },
        },
        update: {
          grantedById: user.id,
          revokedAt: null,
        },
        create: {
          staffProfileId: staffProfile.id,
          permission,
          grantedById: user.id,
        },
      });
    }

    console.log(`Bootstrap super admin ready: ${email}`);
    console.log(`Role: ${Role.SUPER_ADMIN}`);
    console.log(`Permissions assigned: ${permissions.length}`);
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });