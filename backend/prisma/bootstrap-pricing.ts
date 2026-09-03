import { Role } from '@prisma/client';

import { PrismaService } from '../src/database/prisma.service';
import { PricingService } from '../src/modules/pricing/pricing.service';

const prisma = new PrismaService();

async function main() {
  await prisma.$connect();

  const existing = await prisma.pricingPolicy.findFirst({
    where: {
      status: 'ACTIVE',
    },
  });

  if (existing) {
    console.log(
      `Active pricing policy already exists: version ${existing.version}`,
    );
    return;
  }

  const admin = await prisma.user.findFirst({
    where: {
      role: Role.ADMIN,
      email: 'admin@caretake.local',
    },
  });

  if (!admin) {
    throw new Error('Bootstrap admin not found.');
  }

  const pricingService = new PricingService(prisma);

  const policy = await pricingService.createInitialPolicy(
    admin.id,
  );

  console.log('Pricing policy created successfully:');
  console.log({
    id: policy.id,
    version: policy.version,
    status: policy.status,
    currency: policy.currency,
    standardHourlyRate: policy.standardHourlyRate,
    minimumBookingMinutes: policy.minimumBookingMinutes,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });