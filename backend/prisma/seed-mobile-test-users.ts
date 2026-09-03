import { PrismaClient, Role, UserStatus, CaretakerStatus, AvailabilityStatus, ServiceType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const CLIENT_EMAIL = 'client.test@caretake.local';
const CLIENT_PHONE = '+256700000101';
const CT_EMAIL = 'caretaker.test@caretake.local';
const CT_PHONE = '+256700000102';

const CLIENT_PASSWORD = 'Caretake Test Client 2026!';
const CT_PASSWORD = 'Caretake Test Caretaker 2026!';

const CLIENT_FIRST_NAME = 'Test';
const CLIENT_LAST_NAME = 'Client';
const CT_FIRST_NAME = 'Test';
const CT_LAST_NAME = 'Caretaker';

const CT_PUBLIC_CODE = 'CT-TEST-0001';

const KAMPALA = {
  latitude: 0.347596,
  longitude: 32.582520,
};

function assertDevelopmentOnly() {
  const env = (process.env.NODE_ENV || '').toLowerCase();

  if (env === 'production') {
    throw new Error(
      'Refusing to seed mobile test users because NODE_ENV=production.',
    );
  }

  if (process.env.ALLOW_MOBILE_TEST_SEED !== 'true') {
    throw new Error(
      'Set ALLOW_MOBILE_TEST_SEED=true to confirm this is a local/development test seed.',
    );
  }
}

async function findRegisteringStaff() {
  const staff = await prisma.user.findFirst({
    where: {
      role: { in: [Role.ADMIN, Role.MANAGER] },
      status: UserStatus.ACTIVE,
      deletedAt: null,
    },
    orderBy: {
      createdAt: 'asc',
    },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  if (!staff) {
    throw new Error(
      'No ACTIVE Admin or Manager exists. Create/bootstrap a staff user first, then rerun this seed.',
    );
  }

  return staff;
}

async function upsertClient(passwordHash: string) {
  const user = await prisma.user.upsert({
    where: {
      email: CLIENT_EMAIL,
    },
    update: {
      firstName: CLIENT_FIRST_NAME,
      lastName: CLIENT_LAST_NAME,
      phone: CLIENT_PHONE,
      passwordHash,
      role: Role.CLIENT,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
      deletedAt: null,
      deactivatedAt: null,
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      anonymizedAt: null,
      suspensionReason: null,
      banReason: null,
      loginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: CLIENT_EMAIL,
      phone: CLIENT_PHONE,
      firstName: CLIENT_FIRST_NAME,
      lastName: CLIENT_LAST_NAME,
      passwordHash,
      role: Role.CLIENT,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    },
  });

  await prisma.clientProfile.upsert({
    where: {
      userId: user.id,
    },
    update: {
      city: 'Kampala',
      district: 'Kampala',
      address: 'Kampala, Uganda',
    },
    create: {
      userId: user.id,
      city: 'Kampala',
      district: 'Kampala',
      address: 'Kampala, Uganda',
    },
  });

  const existingRecipient = await prisma.careRecipient.findFirst({
    where: {
      clientId: user.id,
      firstName: 'Sample',
      lastName: 'Recipient',
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  if (!existingRecipient) {
    await prisma.careRecipient.create({
      data: {
        clientId: user.id,
        firstName: 'Sample',
        lastName: 'Recipient',
        relationship: 'Family member',
        isActive: true,
      },
    });
  }

  const existingLocation = await prisma.serviceLocation.findFirst({
    where: {
      ownerId: user.id,
      label: 'Test Home',
    },
    select: {
      id: true,
    },
  });

  if (!existingLocation) {
    await prisma.serviceLocation.create({
      data: {
        ownerId: user.id,
        label: 'Test Home',
        addressText: 'Kampala, Uganda',
        city: 'Kampala',
        district: 'Kampala',
        region: 'Central',
        country: 'Uganda',
        latitude: KAMPALA.latitude,
        longitude: KAMPALA.longitude,
      },
    });
  }

  return user;
}

async function upsertCaretaker(
  passwordHash: string,
  staffId: string,
) {
  const user = await prisma.user.upsert({
    where: {
      email: CT_EMAIL,
    },
    update: {
      firstName: CT_FIRST_NAME,
      lastName: CT_LAST_NAME,
      phone: CT_PHONE,
      passwordHash,
      role: Role.CARETAKER,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
      deletedAt: null,
      deactivatedAt: null,
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      anonymizedAt: null,
      suspensionReason: null,
      banReason: null,
      loginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: CT_EMAIL,
      phone: CT_PHONE,
      firstName: CT_FIRST_NAME,
      lastName: CT_LAST_NAME,
      passwordHash,
      role: Role.CARETAKER,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    },
  });

  const profile = await prisma.caretakerProfile.upsert({
    where: {
      userId: user.id,
    },
    update: {
      publicCode: CT_PUBLIC_CODE,
      operationalStatus: CaretakerStatus.ACTIVE,
      availabilityStatus: AvailabilityStatus.AVAILABLE,
      currentLatitude: KAMPALA.latitude,
      currentLongitude: KAMPALA.longitude,
      currentLocationAccuracy: 10,
      currentLocationAt: new Date(),
      yearsOfExperience: 3,
      professionalBio: 'Development test caretaker account.',
      registeredById: staffId,
      activatedAt: new Date(),
    },
    create: {
      userId: user.id,
      publicCode: CT_PUBLIC_CODE,
      operationalStatus: CaretakerStatus.ACTIVE,
      availabilityStatus: AvailabilityStatus.AVAILABLE,
      currentLatitude: KAMPALA.latitude,
      currentLongitude: KAMPALA.longitude,
      currentLocationAccuracy: 10,
      currentLocationAt: new Date(),
      yearsOfExperience: 3,
      professionalBio: 'Development test caretaker account.',
      registeredById: staffId,
      activatedAt: new Date(),
    },
  });

  const services = [
    ServiceType.BABY_CARE,
    ServiceType.ELDERLY_CARE,
    ServiceType.SPECIAL_NEEDS_CARE,
    ServiceType.HOME_CARE,
  ];

  for (const serviceType of services) {
    await prisma.caretakerService.upsert({
      where: {
        caretakerId_serviceType: {
          caretakerId: profile.id,
          serviceType,
        },
      },
      update: {
        active: true,
        approvedById: staffId,
        approvedAt: new Date(),
        notes: 'Development test service approval.',
      },
      create: {
        caretakerId: profile.id,
        serviceType,
        active: true,
        approvedById: staffId,
        approvedAt: new Date(),
        notes: 'Development test service approval.',
      },
    });
  }

  return { user, profile };
}

async function main() {
  assertDevelopmentOnly();

  const staff = await findRegisteringStaff();

  const [clientPasswordHash, caretakerPasswordHash] =
    await Promise.all([
      bcrypt.hash(CLIENT_PASSWORD, 12),
      bcrypt.hash(CT_PASSWORD, 12),
    ]);

  const client = await upsertClient(clientPasswordHash);
  const caretaker = await upsertCaretaker(
    caretakerPasswordHash,
    staff.id,
  );

  console.log('');
  console.log('Caretake mobile test users are ready.');
  console.log('');
  console.log(`Registering staff: ${staff.email ?? staff.id} (${staff.role})`);
  console.log('');
  console.log('CLIENT');
  console.log(`  email:    ${CLIENT_EMAIL}`);
  console.log(`  phone:    ${CLIENT_PHONE}`);
  console.log(`  password: ${CLIENT_PASSWORD}`);
  console.log(`  userId:   ${client.id}`);
  console.log('');
  console.log('CARETAKER');
  console.log(`  email:    ${CT_EMAIL}`);
  console.log(`  phone:    ${CT_PHONE}`);
  console.log(`  password: ${CT_PASSWORD}`);
  console.log(`  userId:   ${caretaker.user.id}`);
  console.log(`  profile:  ${caretaker.profile.id}`);
  console.log(`  code:     ${caretaker.profile.publicCode}`);
  console.log('');
  console.log('NOTE: currentLocationAt is refreshed every time this seed runs.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
