const {
  PrismaClient,
} = require('@prisma/client');

const prisma =
  new PrismaClient();

async function main() {
  const policy =
    await prisma.pricingPolicy.findFirst({
      where: {
        status: 'ACTIVE',
      },

      orderBy: {
        version: 'desc',
      },

      select: {
        id: true,
        version: true,
        status: true,
        currency: true,

        standardHourlyRate: true,
        minimumBookingMinutes: true,

        threeDayWeeklyRate: true,
        fiveDayWeeklyRate: true,

        contractMinimumDailyMinutes:
          true,

        normalPaidDailyMinutes:
          true,

        freeDailyThresholdMinutes:
          true,

        contractOvertimeHourlyRate:
          true,

        commissionPercent: true,

        contractPricingRules: true,

        financeSettlementRules: true,

        effectiveFrom: true,
        effectiveUntil: true,
      },
    });

  console.log('');
  console.log(
    '========================================',
  );
  console.log(
    ' ACTIVE CARETAKE PRICING POLICY',
  );
  console.log(
    '========================================',
  );
  console.log('');

  if (!policy) {
    console.log(
      'NO ACTIVE PRICING POLICY FOUND',
    );

    return;
  }

  console.dir(
    {
      ...policy,

      commissionPercent:
        policy.commissionPercent
          ?.toString() ??
        null,
    },
    {
      depth: null,
      colors: true,
    },
  );

  console.log('');
  console.log(
    '========================================',
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });