// CARETAKE_PRICING_V2_RESEED_RETIRED_SAFE_V1
// CARETAKE_PRICING_BACKBONE_V2_1
import {
  PrismaClient,
  PricingPolicyStatus,
  ServiceType,
} from '@prisma/client';

const prisma = new PrismaClient();

const HIGH = 3500;
const STANDARD = 2000;
const BASIC = 1000;

function tierFor(name: string) {
  const value = name.toLocaleLowerCase();

  if (
    /(bath|toilet|diaper|meal prep|pickup|drop-off|drop off|laundry|iron|bathroom|kitchen)/.test(value)
  ) {
    return HIGH;
  }

  if (
    /(feed|homework|bed|linen|organis|dish|food prep|medication)/.test(value)
  ) {
    return STANDARD;
  }

  return BASIC;
}

const requiredBabyCare = [
  ['BABY_SUPERVISION', 'Supervision'],
  ['BABY_FEEDING', 'Feeding'],
  ['BABY_MEAL_PREP', 'Meal preparation'],
  ['BABY_DIAPER_CHANGE', 'Diaper changing'],
  ['BABY_TOILETING', 'Toileting'],
  ['BABY_BATHING', 'Bathing'],
  ['BABY_BEDTIME', 'Bedtime routine'],
  ['BABY_HOMEWORK', 'Homework support'],
  ['BABY_READING', 'Reading'],
  ['BABY_INDOOR_PLAY', 'Indoor play'],
  ['BABY_OUTDOOR_PLAY', 'Outdoor play'],
  ['BABY_PICKUP_DROPOFF', 'Pickup / drop-off'],
] as const;

const requiredHomeCare = [
  ['HOME_BEDROOM_CLEANING', 'Bedroom cleaning'],
  ['HOME_LIVING_ROOM_CLEANING', 'Living room cleaning'],
  ['HOME_BATHROOM_CLEANING', 'Bathroom cleaning'],
  ['HOME_KITCHEN_CLEANING', 'Kitchen cleaning'],
  ['HOME_LAUNDRY', 'Laundry'],
  ['HOME_IRONING', 'Ironing'],
  ['HOME_BEDS_LINEN', 'Beds & linen'],
  ['HOME_ORGANISING', 'Organising'],
  ['HOME_DISHES', 'Dishes'],
  ['HOME_LIGHT_FOOD_PREP', 'Light household food preparation'],
] as const;

async function main() {
  const active =
    await prisma.pricingPolicy.findFirst({
      where: {
        status:
          PricingPolicyStatus.ACTIVE,
      },
      include: {
        servicePolicies: true,
        factors: {
          include: {
            options: true,
          },
        },
        discountRules: true,
        contractDurations: true,
      },
      orderBy: {
        version: 'desc',
      },
    });

  if (!active) {
    throw new Error(
      'No ACTIVE pricing policy exists to version.',
    );
  }

  const existingActive =
    await prisma.pricingPolicy.findFirst({
      where: {
        name:
          'CareTake determinant pricing v2',
        status:
          PricingPolicyStatus.ACTIVE,
      },
    });

  /*
   * Historical determinant-pricing versions may be RETIRED.
   * They must not block creation of a new ACTIVE version.
   */
  if (existingActive) {
    console.log(
      'SKIP: an ACTIVE CareTake determinant pricing v2 policy already exists.',
    );
    return;
  }

  const latest =
    await prisma.pricingPolicy.findFirst({
      orderBy: {
        version: 'desc',
      },
      select: {
        version: true,
      },
    });

  const nextVersion =
    (latest?.version ?? 0) + 1;

  await prisma.$transaction(
    async (tx) => {
      const policy =
        await tx.pricingPolicy.create({
          data: {
            version:
              nextVersion,
            status:
              PricingPolicyStatus.ACTIVE,
            name:
              'CareTake determinant pricing v2',
            copiedFromPolicyId:
              active.id,
            publishedAt:
              new Date(),
            publishedByStaffId:
              active.publishedByStaffId,
            maximumCombinedDiscountPercent:
              active.maximumCombinedDiscountPercent ??
              15,
            currency:
              active.currency,
            standardHourlyRate:
              active.standardHourlyRate,
            minimumBookingMinutes:
              active.minimumBookingMinutes,
            shortSessionRules:
              active.shortSessionRules as any,
            transportPricingRules: {
              ...(
                (active.transportPricingRules ??
                  {}) as Record<string, unknown>
              ),
              PUBLIC_TAXI: {
                enabled: true,
                fareBands: [
                  {
                    maxDistanceKm: 3,
                    fare: 0,
                  },
                  {
                    maxDistanceKm: 6,
                    fare: 5000,
                  },
                  {
                    maxDistanceKm: 10,
                    fare: 8000,
                  },
                  {
                    maxDistanceKm: 15,
                    fare: 10000,
                  },
                ],
              },
            } as any,
            contractPricingRules:
              active.contractPricingRules as any,
            threeDayWeeklyRate:
              active.threeDayWeeklyRate,
            fiveDayWeeklyRate:
              active.fiveDayWeeklyRate,
            contractMinimumDailyMinutes:
              active.contractMinimumDailyMinutes,
            normalPaidDailyMinutes:
              active.normalPaidDailyMinutes,
            freeDailyThresholdMinutes:
              active.freeDailyThresholdMinutes,
            contractOvertimeHourlyRate:
              active.contractOvertimeHourlyRate,
            commissionPercent:
              active.commissionPercent,
            financeSettlementRules:
              active.financeSettlementRules as any,
            effectiveFrom:
              new Date(),
            effectiveUntil:
              null,
            notes:
              'Duration + activity determinant pricing. Timing premiums are seeded disabled.',
            createdById:
              active.createdById,
          },
        });

      for (
        const servicePolicy of
          active.servicePolicies
      ) {
        await tx.pricingServicePolicy.create({
          data: {
            pricingPolicyId:
              policy.id,
            serviceType:
              servicePolicy.serviceType,
            minimumDurationMinutes:
              servicePolicy.minimumDurationMinutes,
            durationIncrementMinutes:
              servicePolicy.durationIncrementMinutes,
            minimumActivities:
              servicePolicy.minimumActivities,
            maximumActivities:
              servicePolicy.maximumActivities,
            maximumChargeableActivities:
              servicePolicy.maximumChargeableActivities,
            additionalRecipientMode:
              servicePolicy.additionalRecipientMode,
            additionalRecipientValue:
              servicePolicy.additionalRecipientValue,
            active:
              servicePolicy.active,
          },
        });
      }

      for (const factor of active.factors) {
        const shouldCharge =
          [
            'ACTIVITY',
            'TASK',
            'SUPPORT',
          ].includes(
            String(factor.factorType),
          );

        const created =
          await tx.pricingFactor.create({
            data: {
              pricingPolicyId:
                policy.id,
              serviceType:
                factor.serviceType,
              code:
                factor.code,
              serviceItemCode:
                factor.serviceItemCode,
              displayName:
                factor.displayName,
              description:
                factor.description,
              factorType:
                factor.factorType,
              pricingMethod:
                shouldCharge
                  ? 'FIXED'
                  : factor.pricingMethod,
              amount:
                shouldCharge
                  ? tierFor(
                      factor.displayName,
                    )
                  : factor.amount,
              estimatedMinutes:
                factor.estimatedMinutes,
              minimumQuantity:
                factor.minimumQuantity,
              maximumQuantity:
                factor.maximumQuantity,
              active:
                factor.active,
              sortOrder:
                factor.sortOrder,
            },
          });

        if (factor.options.length) {
          await tx.pricingFactorOption.createMany({
            data:
              factor.options.map(
                (option) => ({
                  pricingFactorId:
                    created.id,
                  code:
                    option.code,
                  label:
                    option.label,
                  minimumQuantity:
                    option.minimumQuantity,
                  maximumQuantity:
                    option.maximumQuantity,
                  priceAdjustment:
                    option.priceAdjustment,
                  estimatedMinutes:
                    option.estimatedMinutes,
                  active:
                    option.active,
                  sortOrder:
                    option.sortOrder,
                }),
              ),
          });
        }
      }

      async function ensureFactors(
        serviceType: ServiceType,
        rows: readonly (readonly [string, string])[],
        factorType: 'ACTIVITY' | 'TASK',
      ) {
        for (
          let index = 0;
          index < rows.length;
          index += 1
        ) {
          const [code, displayName] =
            rows[index];

          const exists =
            await tx.pricingFactor.findFirst({
              where: {
                pricingPolicyId:
                  policy.id,
                serviceType,
                OR: [
                  { code },
                  {
                    serviceItemCode:
                      code,
                  },
                  {
                    displayName,
                  },
                ],
              },
            });

          if (exists) {
            continue;
          }

          await tx.pricingFactor.create({
            data: {
              pricingPolicyId:
                policy.id,
              serviceType,
              code,
              serviceItemCode:
                code,
              displayName,
              factorType,
              pricingMethod:
                'FIXED',
              amount:
                tierFor(displayName),
              active:
                true,
              sortOrder:
                index,
            },
          });
        }
      }

      await ensureFactors(
        ServiceType.BABY_CARE,
        requiredBabyCare,
        'ACTIVITY',
      );

      await ensureFactors(
        ServiceType.HOME_CARE,
        requiredHomeCare,
        'TASK',
      );

      for (
        const serviceType of
          Object.values(ServiceType)
      ) {
        const scheduleFactors = [
          [
            'SCHEDULE_URGENT',
            'Urgent / soon booking',
          ],
          [
            'SCHEDULE_NIGHT',
            'Night care',
          ],
          [
            'SCHEDULE_WEEKEND',
            'Weekend care',
          ],
          [
            'SCHEDULE_PUBLIC_HOLIDAY',
            'Public holiday',
          ],
        ] as const;

        for (
          let index = 0;
          index <
          scheduleFactors.length;
          index += 1
        ) {
          const [code, displayName] =
            scheduleFactors[index];

          const exists =
            await tx.pricingFactor.findFirst({
              where: {
                pricingPolicyId:
                  policy.id,
                serviceType,
                code,
              },
            });

          if (!exists) {
            await tx.pricingFactor.create({
              data: {
                pricingPolicyId:
                  policy.id,
                serviceType,
                code,
                displayName,
                factorType:
                  'SCHEDULE',
                pricingMethod:
                  'PERCENT',
                amount:
                  0,
                active:
                  false,
                sortOrder:
                  900 + index,
              },
            });
          }
        }
      }

      for (
        const duration of
          active.contractDurations
      ) {
        await tx.pricingContractDuration.create({
          data: {
            pricingPolicyId:
              policy.id,
            code:
              duration.code,
            label:
              duration.label,
            months:
              duration.months,
            discountType:
              duration.discountType,
            discountValue:
              duration.discountValue,
            active:
              duration.active,
            sortOrder:
              duration.sortOrder,
          },
        });
      }

      for (
        const discount of
          active.discountRules
      ) {
        await tx.pricingDiscountRule.create({
          data: {
            pricingPolicyId:
              policy.id,
            name:
              discount.name,
            description:
              discount.description,
            discountType:
              discount.discountType,
            value:
              discount.value,
            startsAt:
              discount.startsAt,
            endsAt:
              discount.endsAt,
            serviceTypes:
              discount.serviceTypes as any,
            weekdays:
              discount.weekdays as any,
            contractDurationCodes:
              discount.contractDurationCodes as any,
            pricingFactorCodes:
              discount.pricingFactorCodes as any,
            minimumActivities:
              discount.minimumActivities,
            appliesToActivitySubtotal:
              discount.appliesToActivitySubtotal,
            firstBookingOnly:
              discount.firstBookingOnly,
            stackable:
              discount.stackable,
            priority:
              discount.priority,
            active:
              discount.active,
          },
        });
      }

      await tx.pricingPolicy.updateMany({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,
          id: {
            not:
              policy.id,
          },
        },
        data: {
          status:
            PricingPolicyStatus.RETIRED,
          effectiveUntil:
            new Date(),
        },
      });
    },
  );

  console.log(
    'PASS: seeded and activated pricing policy v' +
      nextVersion,
  );

  console.log(
    'Activity tiers: BASIC=UGX 1,000, STANDARD=UGX 2,000, HIGH=UGX 3,500.',
  );

  console.log(
    'Timing premiums are present but disabled at 0 until Admin enables them.',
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
