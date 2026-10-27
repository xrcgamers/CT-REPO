const { PrismaClient, PricingPolicyStatus, ServiceType } = require('@prisma/client');

const prisma = new PrismaClient();

const SERVICE_POLICIES = {
  BABY_CARE: {
    minimumDurationMinutes: 240,
    durationIncrementMinutes: 60,
    minimumActivities: 4,
    maximumActivities: 9,
    maximumChargeableActivities: 8,
    additionalRecipientMode: 'PERCENT',
    additionalRecipientValue: null,
    active: true,
  },
  ELDERLY_CARE: {
    minimumDurationMinutes: 240,
    durationIncrementMinutes: 60,
    minimumActivities: 1,
    maximumActivities: null,
    maximumChargeableActivities: null,
    additionalRecipientMode: 'PERCENT',
    additionalRecipientValue: null,
    active: true,
  },
  SPECIAL_NEEDS_CARE: {
    minimumDurationMinutes: 240,
    durationIncrementMinutes: 60,
    minimumActivities: 1,
    maximumActivities: null,
    maximumChargeableActivities: null,
    additionalRecipientMode: 'PERCENT',
    additionalRecipientValue: null,
    active: true,
  },
  HOME_CARE: {
    minimumDurationMinutes: null,
    durationIncrementMinutes: 30,
    minimumActivities: 1,
    maximumActivities: null,
    maximumChargeableActivities: null,
    additionalRecipientMode: 'NONE',
    additionalRecipientValue: null,
    active: true,
  },
};

const FACTORS = [
  ['BABY_CARE','BABY_SUPERVISION','Supervision','ACTIVITY'],
  ['BABY_CARE','BABY_FEEDING','Feeding','ACTIVITY'],
  ['BABY_CARE','BABY_MEAL_PREP','Child meal preparation','ACTIVITY'],
  ['BABY_CARE','BABY_DIAPER','Diaper changing','ACTIVITY'],
  ['BABY_CARE','BABY_TOILETING','Toileting support','ACTIVITY'],
  ['BABY_CARE','BABY_BATHING','Bathing','ACTIVITY'],
  ['BABY_CARE','BABY_NAP_BEDTIME','Nap / bedtime routine','ACTIVITY'],
  ['BABY_CARE','BABY_HOMEWORK','Homework support','ACTIVITY'],
  ['BABY_CARE','BABY_READING','Reading','ACTIVITY'],
  ['BABY_CARE','BABY_INDOOR_PLAY','Indoor play','ACTIVITY'],
  ['BABY_CARE','BABY_OUTDOOR_PLAY','Outdoor play','ACTIVITY'],
  ['BABY_CARE','BABY_PICKUP_DROPOFF','Pickup / drop-off','ACTIVITY'],

  ['ELDERLY_CARE','ELDERLY_COMPANIONSHIP','Companionship','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_MEALS','Meal support','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_MOBILITY','Mobility support','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_PERSONAL_CARE','Personal care','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_MED_REMINDER','Medication reminders','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_EXERCISE','Light exercise','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_ERRANDS','Errands','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_RECREATION','Recreation','ACTIVITY'],
  ['ELDERLY_CARE','ELDERLY_BEDTIME','Bedtime routine','ACTIVITY'],

  ['SPECIAL_NEEDS_CARE','SPECIAL_EVERYDAY_SUPPORT','Everyday support','SUPPORT'],
  ['SPECIAL_NEEDS_CARE','SPECIAL_COMMUNICATION','Communication & engagement','SUPPORT'],
  ['SPECIAL_NEEDS_CARE','SPECIAL_MOBILITY','Mobility support','SUPPORT'],
  ['SPECIAL_NEEDS_CARE','SPECIAL_COMFORT_REGULATION','Comfort & regulation','SUPPORT'],
  ['SPECIAL_NEEDS_CARE','SPECIAL_SUPERVISION','Supervision','SUPPORT'],

  ['HOME_CARE','HOME_BEDROOM_CLEANING','Bedroom cleaning','TASK'],
  ['HOME_CARE','HOME_LIVING_ROOM_CLEANING','Living room cleaning','TASK'],
  ['HOME_CARE','HOME_BATHROOM_CLEANING','Bathroom cleaning','TASK'],
  ['HOME_CARE','HOME_KITCHEN_CLEANING','Kitchen cleaning','TASK'],
  ['HOME_CARE','HOME_LAUNDRY','Laundry','TASK'],
  ['HOME_CARE','HOME_IRONING','Ironing','TASK'],
  ['HOME_CARE','HOME_BED_LINEN','Beds & linen','TASK'],
  ['HOME_CARE','HOME_ORGANISING','Organising','TASK'],
  ['HOME_CARE','HOME_DISHES','Dishes','TASK'],
  ['HOME_CARE','HOME_LIGHT_FOOD_PREP','Light household food preparation','TASK'],
];

const DURATIONS = [
  { code: '1_MONTH', label: '1 month', months: 1, sortOrder: 0 },
  { code: '2_MONTHS', label: '2 months', months: 2, sortOrder: 1 },
  { code: '3_MONTHS', label: '3 months', months: 3, sortOrder: 2 },
];

async function getOrCreateDraft() {
  const existingDraft = await prisma.pricingPolicy.findFirst({
    where: { status: PricingPolicyStatus.DRAFT },
    orderBy: { version: 'desc' },
  });

  if (existingDraft) return existingDraft;

  const active = await prisma.pricingPolicy.findFirst({
    where: { status: PricingPolicyStatus.ACTIVE },
    orderBy: { version: 'desc' },
  });

  if (!active) {
    throw new Error(
      'No ACTIVE or DRAFT PricingPolicy exists. Create the first base policy in Admin before running this seed.'
    );
  }

  const latest = await prisma.pricingPolicy.findFirst({
    orderBy: { version: 'desc' },
    select: { version: true },
  });

  const data = { ...active };
  delete data.id;
  delete data.version;
  delete data.status;
  delete data.createdAt;
  delete data.updatedAt;
  delete data.publishedAt;
  delete data.publishedByStaffId;
  delete data.copiedFromPolicyId;

  return prisma.pricingPolicy.create({
    data: {
      ...data,
      version: (latest?.version ?? active.version) + 1,
      status: PricingPolicyStatus.DRAFT,
      name: 'CareTake Standard Pricing – MVP',
      copiedFromPolicyId: active.id,
      publishedAt: null,
      publishedByStaffId: null,
      maximumCombinedDiscountPercent: 15,
    },
  });
}

async function ensureServicePolicy(policyId, serviceType, input) {
  const existing = await prisma.pricingServicePolicy.findFirst({
    where: { pricingPolicyId: policyId, serviceType },
  });

  if (existing) {
    return prisma.pricingServicePolicy.update({
      where: { id: existing.id },
      data: input,
    });
  }

  return prisma.pricingServicePolicy.create({
    data: {
      pricingPolicyId: policyId,
      serviceType,
      ...input,
    },
  });
}

async function ensureFactor(policyId, [serviceType, code, displayName, factorType], sortOrder) {
  const existing = await prisma.pricingFactor.findFirst({
    where: { pricingPolicyId: policyId, code },
  });

  const input = {
    serviceType,
    code,
    serviceItemCode: code,
    displayName,
    description: null,
    factorType,
    pricingMethod: 'INCLUDED',
    amount: null,
    estimatedMinutes: null,
    minimumQuantity: serviceType === 'HOME_CARE' ? 1 : null,
    maximumQuantity: null,
    active: true,
    sortOrder,
  };

  if (existing) {
    return prisma.pricingFactor.update({
      where: { id: existing.id },
      data: input,
    });
  }

  return prisma.pricingFactor.create({
    data: {
      pricingPolicyId: policyId,
      ...input,
    },
  });
}

async function ensureDuration(policyId, row) {
  const existing = await prisma.pricingContractDuration.findFirst({
    where: { pricingPolicyId: policyId, code: row.code },
  });

  const input = {
    label: row.label,
    months: row.months,
    discountType: null,
    discountValue: null,
    active: true,
    sortOrder: row.sortOrder,
  };

  if (existing) {
    return prisma.pricingContractDuration.update({
      where: { id: existing.id },
      data: input,
    });
  }

  return prisma.pricingContractDuration.create({
    data: {
      pricingPolicyId: policyId,
      code: row.code,
      ...input,
    },
  });
}

async function ensureWelcomeDiscount(policyId) {
  const existing = await prisma.pricingDiscountRule.findFirst({
    where: {
      pricingPolicyId: policyId,
      name: 'First Booking Welcome',
    },
  });

  const data = {
    description: 'Welcome saving for a client’s first CareTake booking.',
    discountType: 'PERCENT',
    value: 10,
    startsAt: null,
    endsAt: null,
    serviceTypes: [
      ServiceType.BABY_CARE,
      ServiceType.ELDERLY_CARE,
      ServiceType.SPECIAL_NEEDS_CARE,
      ServiceType.HOME_CARE,
    ],
    weekdays: undefined,
    contractDurationCodes: undefined,
    pricingFactorCodes: undefined,
    firstBookingOnly: true,
    stackable: false,
    priority: 100,
    active: true,
  };

  if (existing) {
    return prisma.pricingDiscountRule.update({
      where: { id: existing.id },
      data,
    });
  }

  return prisma.pricingDiscountRule.create({
    data: {
      pricingPolicyId: policyId,
      name: 'First Booking Welcome',
      ...data,
    },
  });
}

async function main() {
  const draft = await getOrCreateDraft();

  await prisma.pricingPolicy.update({
    where: { id: draft.id },
    data: {
      name: 'CareTake Standard Pricing – MVP',
      maximumCombinedDiscountPercent: 15,
      notes: 'Initial pricing policy for redesigned CareTake service workspaces.',
    },
  });

  for (const [serviceType, input] of Object.entries(SERVICE_POLICIES)) {
    await ensureServicePolicy(draft.id, serviceType, input);
  }

  for (let index = 0; index < FACTORS.length; index++) {
    await ensureFactor(draft.id, FACTORS[index], index);
  }

  for (const row of DURATIONS) {
    await ensureDuration(draft.id, row);
  }

  await ensureWelcomeDiscount(draft.id);

  console.log('');
  console.log('CareTake pricing seed complete.');
  console.log(`Draft policy: v${draft.version} (${draft.id})`);
  console.log('Seeded:');
  console.log('- 4 service pricing rules');
  console.log(`- ${FACTORS.length} activity/task pricing items`);
  console.log('- 3 recurring durations');
  console.log('- First Booking Welcome discount (10%)');
  console.log('- maximum combined discount = 15%');
  console.log('');
  console.log('No commercial task prices were invented.');
  console.log('Home Care task prices/estimated minutes remain blank for Admin to set.');
  console.log('Additional-recipient uplift remains blank for Admin to approve.');
  console.log('');
  console.log('Open Staff -> Pricing Policy and select the DRAFT version.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
