// CARETAKE_HOME_CARE_QUANTITY_V1
import {
  PrismaClient,
  PricingPolicyStatus,
  ServicePricingMethod,
  ServiceType,
} from '@prisma/client';

const prisma = new PrismaClient();

const HOME_CARE = [
  ['HOME_BEDROOM_CLEANING', 2000, 30],
  ['HOME_LIVING_ROOM_CLEANING', 1500, 30],
  ['HOME_BATHROOM_CLEANING', 3500, 30],
  ['HOME_KITCHEN_CLEANING', 3500, 45],
  ['HOME_LAUNDRY', 3500, 45],
  ['HOME_IRONING', 3500, 45],
  ['HOME_BEDS_LINEN', 2000, 20],
  ['HOME_BED_LINEN', 2000, 20],
  ['HOME_ORGANISING', 2000, 30],
  ['HOME_DISHES', 2000, 20],
  ['HOME_LIGHT_FOOD_PREP', 2000, 30],
] as const;

async function main() {
  const active =
    await prisma.pricingPolicy.findFirst({
      where: {
        status:
          PricingPolicyStatus.ACTIVE,
      },
      orderBy: {
        version: 'desc',
      },
      select: {
        id: true,
        version: true,
      },
    });

  if (!active) {
    throw new Error(
      'No ACTIVE pricing policy found.',
    );
  }

  let updated = 0;

  for (
    const [code, amount, estimatedMinutes]
    of HOME_CARE
  ) {
    const result =
      await prisma.pricingFactor.updateMany({
        where: {
          pricingPolicyId:
            active.id,
          serviceType:
            ServiceType.HOME_CARE,
          OR: [
            {
              code,
            },
            {
              serviceItemCode:
                code,
            },
          ],
        },
        data: {
          pricingMethod:
            ServicePricingMethod.PER_UNIT,
          amount,
          estimatedMinutes,
          minimumQuantity: 1,
          maximumQuantity: 20,
          active: true,
        },
      });

    if (result.count > 0) {
      updated += result.count;
    }
  }

  if (updated < 10) {
    throw new Error(
      `Expected at least 10 Home Care pricing factors, updated ${updated}. Check service item codes before continuing.`,
    );
  }

  console.log(
    `PASS Home Care quantity pricing seeded on ACTIVE pricing v${active.version}.`,
  );
  console.log(
    `UPDATED ${updated} Home Care pricing factor row(s).`,
  );
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
