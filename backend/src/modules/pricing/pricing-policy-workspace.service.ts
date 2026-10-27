// CARETAKE_PRICING_BACKBONE_V2_1
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PricingPolicyStatus,
  ServiceType,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';

type ServicePolicyInput = {
  minimumDurationMinutes?: number | null;
  durationIncrementMinutes?: number | null;
  minimumActivities?: number | null;
  maximumActivities?: number | null;
  maximumChargeableActivities?: number | null;
  additionalRecipientMode?: 'NONE' | 'FIXED' | 'PERCENT';
  additionalRecipientValue?: number | null;
  active?: boolean;
};

type FactorOptionInput = {
  code: string;
  label: string;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  priceAdjustment?: number | null;
  estimatedMinutes?: number | null;
  active?: boolean;
  sortOrder?: number;
};

type FactorInput = {
  serviceType: ServiceType;
  code: string;
  serviceItemCode?: string | null;
  displayName: string;
  description?: string | null;
  factorType:
    | 'ACTIVITY'
    | 'TASK'
    | 'RECIPIENT'
    | 'SUPPORT'
    | 'SCHEDULE'
    | 'SUPPLY'
    | 'ADDON';
  pricingMethod:
    | 'INCLUDED'
    | 'FIXED'
    | 'PER_UNIT'
    | 'PER_RECIPIENT'
    | 'PER_HOUR'
    | 'PER_OCCURRENCE'
    | 'PERCENT';
  amount?: number | null;
  estimatedMinutes?: number | null;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  active?: boolean;
  sortOrder?: number;
  options?: FactorOptionInput[];
};

type ContractDurationInput = {
  code: string;
  label: string;
  months: number;
  discountType?: 'PERCENT' | 'FIXED' | null;
  discountValue?: number | null;
  active?: boolean;
  sortOrder?: number;
};

type DiscountInput = {
  name: string;
  description?: string | null;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  startsAt?: string | null;
  endsAt?: string | null;
  serviceTypes?: ServiceType[] | null;
  weekdays?: number[] | null;
  contractDurationCodes?: string[] | null;
  pricingFactorCodes?: string[] | null;
  minimumActivities?: number | null;
  appliesToActivitySubtotal?: boolean;
  firstBookingOnly?: boolean;
  stackable?: boolean;
  priority?: number;
  active?: boolean;
};

@Injectable()
export class PricingPolicyWorkspaceService {
  constructor(private readonly prisma: PrismaService) {}

  private async policy(policyId: string) {
    const policy = await this.prisma.pricingPolicy.findUnique({
      where: { id: policyId },
    });

    if (!policy) {
      throw new NotFoundException('Pricing policy not found');
    }

    return policy;
  }

  private async draft(policyId: string) {
    const policy = await this.policy(policyId);

    if (policy.status !== PricingPolicyStatus.DRAFT) {
      throw new BadRequestException(
        'Published pricing policies are read-only. Create a draft version before making changes.',
      );
    }

    return policy;
  }

  private validateFactor(input: FactorInput) {
    if (!input.code?.trim() || !input.displayName?.trim()) {
      throw new BadRequestException(
        'Each pricing item needs a name and internal code.',
      );
    }

    if (
      input.minimumQuantity != null &&
      input.maximumQuantity != null &&
      input.minimumQuantity > input.maximumQuantity
    ) {
      throw new BadRequestException(
        'Minimum quantity cannot be greater than maximum quantity.',
      );
    }

    for (const option of input.options ?? []) {
      if (!option.code?.trim() || !option.label?.trim()) {
        throw new BadRequestException(
          'Each quantity option needs a code and label.',
        );
      }

      if (
        option.minimumQuantity != null &&
        option.maximumQuantity != null &&
        option.minimumQuantity > option.maximumQuantity
      ) {
        throw new BadRequestException(
          `Invalid quantity range for ${option.label}.`,
        );
      }
    }
  }

  private validateDiscount(input: DiscountInput) {
    if (!input.name?.trim()) {
      throw new BadRequestException('Discount name is required.');
    }

    if (input.value < 0) {
      throw new BadRequestException('Discount value cannot be negative.');
    }

    if (
      input.minimumActivities != null &&
      (!Number.isInteger(input.minimumActivities) ||
        input.minimumActivities < 1)
    ) {
      throw new BadRequestException(
        'Minimum activities must be a positive whole number.',
      );
    }

    if (input.discountType === 'PERCENT' && input.value > 100) {
      throw new BadRequestException(
        'Percentage discount cannot exceed 100%.',
      );
    }

    if (
      input.startsAt &&
      input.endsAt &&
      new Date(input.startsAt).getTime() > new Date(input.endsAt).getTime()
    ) {
      throw new BadRequestException(
        'Discount end date cannot be before the start date.',
      );
    }
  }

  async get(policyId: string) {
    const policy = await this.policy(policyId);

    const [
      servicePolicies,
      factors,
      discounts,
      contractDurations,
    ] = await Promise.all([
      this.prisma.pricingServicePolicy.findMany({
        where: { pricingPolicyId: policyId },
        orderBy: { serviceType: 'asc' },
      }),
      this.prisma.pricingFactor.findMany({
        where: { pricingPolicyId: policyId },
        include: {
          options: {
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: [
          { serviceType: 'asc' },
          { sortOrder: 'asc' },
          { displayName: 'asc' },
        ],
      }),
      this.prisma.pricingDiscountRule.findMany({
        where: { pricingPolicyId: policyId },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'desc' },
        ],
      }),
      this.prisma.pricingContractDuration.findMany({
        where: { pricingPolicyId: policyId },
        orderBy: [
          { sortOrder: 'asc' },
          { months: 'asc' },
        ],
      }),
    ]);

    return {
      success: true,
      data: {
        policy,
        servicePolicies,
        factors,
        discounts,
        contractDurations,
      },
    };
  }

  async updateSettings(
    policyId: string,
    input: {
      name?: string | null;
      maximumCombinedDiscountPercent?: number | null;
    },
  ) {
    await this.draft(policyId);

    if (
      input.maximumCombinedDiscountPercent != null &&
      (input.maximumCombinedDiscountPercent < 0 ||
        input.maximumCombinedDiscountPercent > 100)
    ) {
      throw new BadRequestException(
        'Maximum combined discount must be between 0 and 100%.',
      );
    }

    const policy = await this.prisma.pricingPolicy.update({
      where: { id: policyId },
      data: {
        name:
          input.name === undefined
            ? undefined
            : input.name?.trim() || null,
        maximumCombinedDiscountPercent:
          input.maximumCombinedDiscountPercent === undefined
            ? undefined
            : input.maximumCombinedDiscountPercent,
      },
    });

    return { success: true, data: policy };
  }

  async upsertServicePolicy(
    policyId: string,
    serviceType: ServiceType,
    input: ServicePolicyInput,
  ) {
    await this.draft(policyId);

    if (
      input.minimumActivities != null &&
      input.maximumActivities != null &&
      input.minimumActivities > input.maximumActivities
    ) {
      throw new BadRequestException(
        'Minimum activities cannot be greater than maximum activities.',
      );
    }

    if (
      input.maximumChargeableActivities != null &&
      input.maximumActivities != null &&
      input.maximumChargeableActivities > input.maximumActivities
    ) {
      throw new BadRequestException(
        'Chargeable activities cannot exceed maximum activities.',
      );
    }

    const data = {
      minimumDurationMinutes: input.minimumDurationMinutes,
      durationIncrementMinutes: input.durationIncrementMinutes,
      minimumActivities: input.minimumActivities,
      maximumActivities: input.maximumActivities,
      maximumChargeableActivities:
        input.maximumChargeableActivities,
      additionalRecipientMode: input.additionalRecipientMode,
      additionalRecipientValue: input.additionalRecipientValue,
      active: input.active,
    };

    const row = await this.prisma.pricingServicePolicy.upsert({
      where: {
        pricingPolicyId_serviceType: {
          pricingPolicyId: policyId,
          serviceType,
        },
      },
      create: {
        pricingPolicyId: policyId,
        serviceType,
        ...data,
      },
      update: data,
    });

    return { success: true, data: row };
  }

  async createFactor(
    policyId: string,
    input: FactorInput,
  ) {
    await this.draft(policyId);
    this.validateFactor(input);

    const factor = await this.prisma.$transaction(async (tx) => {
      const created = await tx.pricingFactor.create({
        data: {
          pricingPolicyId: policyId,
          serviceType: input.serviceType,
          code: input.code.trim(),
          serviceItemCode:
            input.serviceItemCode?.trim() || null,
          displayName: input.displayName.trim(),
          description: input.description?.trim() || null,
          factorType: input.factorType,
          pricingMethod: input.pricingMethod,
          amount: input.amount ?? null,
          estimatedMinutes:
            input.estimatedMinutes ?? null,
          minimumQuantity:
            input.minimumQuantity ?? null,
          maximumQuantity:
            input.maximumQuantity ?? null,
          active: input.active ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
      });

      if ((input.options ?? []).length > 0) {
        await tx.pricingFactorOption.createMany({
          data: (input.options ?? []).map((option, index) => ({
            pricingFactorId: created.id,
            code: option.code.trim(),
            label: option.label.trim(),
            minimumQuantity:
              option.minimumQuantity ?? null,
            maximumQuantity:
              option.maximumQuantity ?? null,
            priceAdjustment:
              option.priceAdjustment ?? null,
            estimatedMinutes:
              option.estimatedMinutes ?? null,
            active: option.active ?? true,
            sortOrder: option.sortOrder ?? index,
          })),
        });
      }

      return tx.pricingFactor.findUnique({
        where: { id: created.id },
        include: {
          options: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      });
    });

    return { success: true, data: factor };
  }

  async updateFactor(
    policyId: string,
    factorId: string,
    input: FactorInput,
  ) {
    await this.draft(policyId);
    this.validateFactor(input);

    const existing = await this.prisma.pricingFactor.findFirst({
      where: {
        id: factorId,
        pricingPolicyId: policyId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Pricing item not found');
    }

    const factor = await this.prisma.$transaction(async (tx) => {
      await tx.pricingFactor.update({
        where: { id: factorId },
        data: {
          serviceType: input.serviceType,
          code: input.code.trim(),
          serviceItemCode:
            input.serviceItemCode?.trim() || null,
          displayName: input.displayName.trim(),
          description: input.description?.trim() || null,
          factorType: input.factorType,
          pricingMethod: input.pricingMethod,
          amount: input.amount ?? null,
          estimatedMinutes:
            input.estimatedMinutes ?? null,
          minimumQuantity:
            input.minimumQuantity ?? null,
          maximumQuantity:
            input.maximumQuantity ?? null,
          active: input.active ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
      });

      await tx.pricingFactorOption.deleteMany({
        where: { pricingFactorId: factorId },
      });

      if ((input.options ?? []).length > 0) {
        await tx.pricingFactorOption.createMany({
          data: (input.options ?? []).map((option, index) => ({
            pricingFactorId: factorId,
            code: option.code.trim(),
            label: option.label.trim(),
            minimumQuantity:
              option.minimumQuantity ?? null,
            maximumQuantity:
              option.maximumQuantity ?? null,
            priceAdjustment:
              option.priceAdjustment ?? null,
            estimatedMinutes:
              option.estimatedMinutes ?? null,
            active: option.active ?? true,
            sortOrder: option.sortOrder ?? index,
          })),
        });
      }

      return tx.pricingFactor.findUnique({
        where: { id: factorId },
        include: {
          options: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      });
    });

    return { success: true, data: factor };
  }

  async removeFactor(
    policyId: string,
    factorId: string,
  ) {
    await this.draft(policyId);

    const result = await this.prisma.pricingFactor.deleteMany({
      where: {
        id: factorId,
        pricingPolicyId: policyId,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Pricing item not found');
    }

    return {
      success: true,
      message: 'Pricing item removed from this draft.',
    };
  }

  async replaceContractDurations(
    policyId: string,
    rows: ContractDurationInput[],
  ) {
    await this.draft(policyId);

    if (
      rows.some(
        (row) =>
          !row.code.trim() ||
          !row.label.trim() ||
          row.months < 1,
      )
    ) {
      throw new BadRequestException(
        'Each duration needs a code, label and at least 1 month.',
      );
    }

    const uniqueCodes = new Set(
      rows.map((row) => row.code.trim()),
    );

    if (uniqueCodes.size !== rows.length) {
      throw new BadRequestException(
        'Contract duration codes must be unique.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.pricingContractDuration.deleteMany({
        where: { pricingPolicyId: policyId },
      });

      if (rows.length > 0) {
        await tx.pricingContractDuration.createMany({
          data: rows.map((row, index) => ({
            pricingPolicyId: policyId,
            code: row.code.trim(),
            label: row.label.trim(),
            months: row.months,
            discountType: row.discountType ?? null,
            discountValue: row.discountValue ?? null,
            active: row.active ?? true,
            sortOrder: row.sortOrder ?? index,
          })),
        });
      }
    });

    return this.get(policyId);
  }

  async createDiscount(
    policyId: string,
    input: DiscountInput,
  ) {
    await this.draft(policyId);
    this.validateDiscount(input);

    const row = await this.prisma.pricingDiscountRule.create({
      data: {
        pricingPolicyId: policyId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        discountType: input.discountType,
        value: input.value,
        startsAt:
          input.startsAt ? new Date(input.startsAt) : null,
        endsAt:
          input.endsAt ? new Date(input.endsAt) : null,
        serviceTypes: input.serviceTypes ?? undefined,
        weekdays: input.weekdays ?? undefined,
        contractDurationCodes:
          input.contractDurationCodes ?? undefined,
        pricingFactorCodes:
          input.pricingFactorCodes ?? undefined,
        minimumActivities:
          input.minimumActivities ?? null,
        appliesToActivitySubtotal:
          input.appliesToActivitySubtotal ?? false,
        firstBookingOnly:
          input.firstBookingOnly ?? false,
        stackable: input.stackable ?? false,
        priority: input.priority ?? 0,
        active: input.active ?? true,
      },
    });

    return { success: true, data: row };
  }

  async updateDiscount(
    policyId: string,
    discountId: string,
    input: DiscountInput,
  ) {
    await this.draft(policyId);
    this.validateDiscount(input);

    const result =
      await this.prisma.pricingDiscountRule.updateMany({
        where: {
          id: discountId,
          pricingPolicyId: policyId,
        },
        data: {
          name: input.name.trim(),
          description: input.description?.trim() || null,
          discountType: input.discountType,
          value: input.value,
          startsAt:
            input.startsAt ? new Date(input.startsAt) : null,
          endsAt:
            input.endsAt ? new Date(input.endsAt) : null,
          serviceTypes: input.serviceTypes ?? undefined,
          weekdays: input.weekdays ?? undefined,
          contractDurationCodes:
            input.contractDurationCodes ?? undefined,
          pricingFactorCodes:
          input.pricingFactorCodes ?? undefined,
        minimumActivities:
          input.minimumActivities ?? null,
        appliesToActivitySubtotal:
          input.appliesToActivitySubtotal ?? false,
        firstBookingOnly:
            input.firstBookingOnly ?? false,
          stackable: input.stackable ?? false,
          priority: input.priority ?? 0,
          active: input.active ?? true,
        },
      });

    if (result.count === 0) {
      throw new NotFoundException('Discount rule not found');
    }

    return {
      success: true,
      data: await this.prisma.pricingDiscountRule.findUnique({
        where: { id: discountId },
      }),
    };
  }

  async removeDiscount(
    policyId: string,
    discountId: string,
  ) {
    await this.draft(policyId);

    const result =
      await this.prisma.pricingDiscountRule.deleteMany({
        where: {
          id: discountId,
          pricingPolicyId: policyId,
        },
      });

    if (result.count === 0) {
      throw new NotFoundException('Discount rule not found');
    }

    return {
      success: true,
      message: 'Discount rule removed from this draft.',
    };
  }

  private stripKeys(
    row: Record<string, any>,
    keys: string[],
  ) {
    const copy = { ...row };

    for (const key of keys) {
      delete copy[key];
    }

    return copy;
  }

  async cloneCompletePolicy(
    sourcePolicyId: string,
    staffUserId: string,
  ) {
    const source =
      await this.prisma.pricingPolicy.findUnique({
        where: { id: sourcePolicyId },
      });

    if (!source) {
      throw new NotFoundException(
        'Pricing policy not found',
      );
    }

    if (source.status !== PricingPolicyStatus.ACTIVE) {
      throw new BadRequestException(
        'Only the current active pricing policy can be used to create the next version.',
      );
    }

    const existingDraft =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status: PricingPolicyStatus.DRAFT,
        },
        select: {
          id: true,
          version: true,
        },
      });

    if (existingDraft) {
      throw new BadRequestException(
        `An editable pricing draft already exists (v${existingDraft.version}). Open that draft instead of creating another branch.`,
      );
    }

    const [
      servicePolicies,
      factors,
      discounts,
      contractDurations,
      latest,
    ] = await Promise.all([
      this.prisma.pricingServicePolicy.findMany({
        where: {
          pricingPolicyId: sourcePolicyId,
        },
      }),
      this.prisma.pricingFactor.findMany({
        where: {
          pricingPolicyId: sourcePolicyId,
        },
        include: {
          options: true,
        },
      }),
      this.prisma.pricingDiscountRule.findMany({
        where: {
          pricingPolicyId: sourcePolicyId,
        },
      }),
      this.prisma.pricingContractDuration.findMany({
        where: {
          pricingPolicyId: sourcePolicyId,
        },
      }),
      this.prisma.pricingPolicy.findFirst({
        orderBy: {
          version: 'desc',
        },
        select: {
          version: true,
        },
      }),
    ]);

    const nextVersion =
      (latest?.version ?? 0) + 1;

    const sourceScalars =
      this.stripKeys(
        source as unknown as Record<string, any>,
        [
          'id',
          'version',
          'status',
          'createdAt',
          'updatedAt',
          'publishedAt',
          'publishedByStaffId',
          'copiedFromPolicyId',
        ],
      );

    const created =
      await this.prisma.$transaction(
        async (tx) => {
          const draft =
            await tx.pricingPolicy.create({
              data: {
                ...(sourceScalars as any),
                version: nextVersion,
                status:
                  PricingPolicyStatus.DRAFT,
                createdById:
                  staffUserId,
                copiedFromPolicyId:
                  source.id,
                publishedAt: null,
                publishedByStaffId:
                  null,
              } as any,
            });

          if (
            servicePolicies.length > 0
          ) {
            await tx.pricingServicePolicy.createMany({
              data:
                servicePolicies.map(
                  (row) => ({
                    ...(this.stripKeys(
                      row as unknown as Record<string, any>,
                      [
                        'id',
                        'pricingPolicyId',
                        'createdAt',
                        'updatedAt',
                      ],
                    ) as any),
                    pricingPolicyId:
                      draft.id,
                  }),
                ),
            });
          }

          for (const factor of factors) {
            const factorData =
              this.stripKeys(
                factor as unknown as Record<string, any>,
                [
                  'id',
                  'pricingPolicyId',
                  'createdAt',
                  'updatedAt',
                  'options',
                ],
              );

            const newFactor =
              await tx.pricingFactor.create({
                data: {
                  ...(factorData as any),
                  pricingPolicyId:
                    draft.id,
                } as any,
              });

            if (
              factor.options.length > 0
            ) {
              await tx.pricingFactorOption.createMany({
                data:
                  factor.options.map(
                    (option) => ({
                      ...(this.stripKeys(
                        option as unknown as Record<string, any>,
                        [
                          'id',
                          'pricingFactorId',
                          'createdAt',
                          'updatedAt',
                        ],
                      ) as any),
                      pricingFactorId:
                        newFactor.id,
                    }),
                  ),
              });
            }
          }

          if (discounts.length > 0) {
            await tx.pricingDiscountRule.createMany({
              data:
                discounts.map(
                  (row) => ({
                    ...(this.stripKeys(
                      row as unknown as Record<string, any>,
                      [
                        'id',
                        'pricingPolicyId',
                        'createdAt',
                        'updatedAt',
                      ],
                    ) as any),
                    pricingPolicyId:
                      draft.id,
                  }),
                ),
            });
          }

          if (
            contractDurations.length >
            0
          ) {
            await tx.pricingContractDuration.createMany({
              data:
                contractDurations.map(
                  (row) => ({
                    ...(this.stripKeys(
                      row as unknown as Record<string, any>,
                      [
                        'id',
                        'pricingPolicyId',
                        'createdAt',
                        'updatedAt',
                      ],
                    ) as any),
                    pricingPolicyId:
                      draft.id,
                  }),
                ),
            });
          }

          return draft;
        },
      );

    return this.get(created.id);
  }

  /*
   * CARETAKE_PRICING_REACTIVATION_V1
   * Historical published policies remain immutable.
   * Restoring a RETIRED policy always creates a brand-new ACTIVE version.
   */
  async reactivateRetiredPolicy(
    sourcePolicyId: string,
    staffUserId: string,
  ) {
    const source =
      await this.prisma.pricingPolicy.findUnique({
        where: {
          id: sourcePolicyId,
        },
      });

    if (!source) {
      throw new NotFoundException(
        'Pricing policy not found',
      );
    }

    if (
      source.status !==
      PricingPolicyStatus.RETIRED
    ) {
      throw new BadRequestException(
        'Only a retired pricing policy can be reactivated as a new version.',
      );
    }

    const existingDraft =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.DRAFT,
        },
        select: {
          version: true,
        },
      });

    if (existingDraft) {
      throw new BadRequestException(
        `Pricing draft v${existingDraft.version} already exists. Activate, edit or remove that draft before restoring an older policy.`,
      );
    }

    const [
      servicePolicies,
      factors,
      discounts,
      contractDurations,
      latest,
    ] = await Promise.all([
      this.prisma.pricingServicePolicy.findMany({
        where: {
          pricingPolicyId:
            sourcePolicyId,
        },
      }),
      this.prisma.pricingFactor.findMany({
        where: {
          pricingPolicyId:
            sourcePolicyId,
        },
        include: {
          options: true,
        },
      }),
      this.prisma.pricingDiscountRule.findMany({
        where: {
          pricingPolicyId:
            sourcePolicyId,
        },
      }),
      this.prisma.pricingContractDuration.findMany({
        where: {
          pricingPolicyId:
            sourcePolicyId,
        },
      }),
      this.prisma.pricingPolicy.findFirst({
        orderBy: {
          version: 'desc',
        },
        select: {
          version: true,
        },
      }),
    ]);

    if (servicePolicies.length === 0) {
      throw new BadRequestException(
        'This retired policy has no service pricing rules to restore.',
      );
    }

    if (factors.length === 0) {
      throw new BadRequestException(
        'This retired policy has no pricing items to restore.',
      );
    }

    const nextVersion =
      (latest?.version ?? 0) + 1;

    const now =
      new Date();

    const sourceScalars =
      this.stripKeys(
        source as unknown as
          Record<string, any>,
        [
          'id',
          'version',
          'status',
          'createdAt',
          'updatedAt',
          'publishedAt',
          'publishedByStaffId',
          'copiedFromPolicyId',
          'effectiveFrom',
          'effectiveUntil',
        ],
      );

    const created =
      await this.prisma.$transaction(
        async (tx) => {
          /*
           * Retire whatever is currently active first.
           * If any later copy step fails, the whole transaction rolls back.
           */
          await tx.pricingPolicy.updateMany({
            where: {
              status:
                PricingPolicyStatus.ACTIVE,
            },
            data: {
              status:
                PricingPolicyStatus.RETIRED,
              effectiveUntil:
                now,
            },
          });

          const restored =
            await tx.pricingPolicy.create({
              data: {
                ...(sourceScalars as any),
                version:
                  nextVersion,
                status:
                  PricingPolicyStatus.ACTIVE,
                createdById:
                  staffUserId,
                copiedFromPolicyId:
                  source.id,
                effectiveFrom:
                  now,
                effectiveUntil:
                  null,
                publishedAt:
                  now,
                publishedByStaffId:
                  staffUserId,
              } as any,
            });

          await tx.pricingServicePolicy.createMany({
            data:
              servicePolicies.map(
                (row) => ({
                  ...(this.stripKeys(
                    row as unknown as
                      Record<string, any>,
                    [
                      'id',
                      'pricingPolicyId',
                      'createdAt',
                      'updatedAt',
                    ],
                  ) as any),
                  pricingPolicyId:
                    restored.id,
                }),
              ),
          });

          for (const factor of factors) {
            const factorData =
              this.stripKeys(
                factor as unknown as
                  Record<string, any>,
                [
                  'id',
                  'pricingPolicyId',
                  'createdAt',
                  'updatedAt',
                  'options',
                ],
              );

            const newFactor =
              await tx.pricingFactor.create({
                data: {
                  ...(factorData as any),
                  pricingPolicyId:
                    restored.id,
                } as any,
              });

            if (
              factor.options.length > 0
            ) {
              await tx.pricingFactorOption.createMany({
                data:
                  factor.options.map(
                    (option) => ({
                      ...(this.stripKeys(
                        option as unknown as
                          Record<string, any>,
                        [
                          'id',
                          'pricingFactorId',
                          'createdAt',
                          'updatedAt',
                        ],
                      ) as any),
                      pricingFactorId:
                        newFactor.id,
                    }),
                  ),
              });
            }
          }

          if (discounts.length > 0) {
            await tx.pricingDiscountRule.createMany({
              data:
                discounts.map(
                  (row) => ({
                    ...(this.stripKeys(
                      row as unknown as
                        Record<string, any>,
                      [
                        'id',
                        'pricingPolicyId',
                        'createdAt',
                        'updatedAt',
                      ],
                    ) as any),
                    pricingPolicyId:
                      restored.id,
                  }),
                ),
            });
          }

          if (
            contractDurations.length > 0
          ) {
            await tx.pricingContractDuration.createMany({
              data:
                contractDurations.map(
                  (row) => ({
                    ...(this.stripKeys(
                      row as unknown as
                        Record<string, any>,
                      [
                        'id',
                        'pricingPolicyId',
                        'createdAt',
                        'updatedAt',
                      ],
                    ) as any),
                    pricingPolicyId:
                      restored.id,
                  }),
                ),
            });
          }

          return restored;
        },
      );

    return this.get(created.id);
  }


  async activateWorkspacePolicy(
    policyId: string,
    staffUserId: string,
  ) {
    const policy =
      await this.draft(policyId);

    const [
      servicePolicyCount,
      factorCount,
    ] = await Promise.all([
      this.prisma.pricingServicePolicy.count({
        where: {
          pricingPolicyId: policyId,
          active: true,
        },
      }),
      this.prisma.pricingFactor.count({
        where: {
          pricingPolicyId: policyId,
          active: true,
        },
      }),
    ]);

    if (servicePolicyCount === 0) {
      throw new BadRequestException(
        'Add at least one active service pricing rule before activation.',
      );
    }

    if (factorCount === 0) {
      throw new BadRequestException(
        'Add at least one active pricing item before activation.',
      );
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.pricingPolicy.updateMany({
          where: {
            status:
              PricingPolicyStatus.ACTIVE,
            id: {
              not: policyId,
            },
          },
          data: {
            status:
              PricingPolicyStatus.RETIRED,
          },
        });

        await tx.pricingPolicy.update({
          where: {
            id: policyId,
          },
          data: {
            status:
              PricingPolicyStatus.ACTIVE,
            publishedAt:
              new Date(),
            publishedByStaffId:
              staffUserId,
          },
        });
      },
    );

    return this.get(policyId);
  }


  async updateProductionControls(
    policyId: string,
    input: {
      currency?: string;
      standardHourlyRate?: number;
      minimumBookingMinutes?: number;
      threeDayWeeklyRate?: number;
      fiveDayWeeklyRate?: number;
      contractMinimumDailyMinutes?: number;
      normalPaidDailyMinutes?: number;
      freeDailyThresholdMinutes?: number;
      contractOvertimeHourlyRate?: number | null;
      commissionPercent?: number | null;
      effectiveFrom?: string | null;
      effectiveUntil?: string | null;
      notes?: string | null;
      transportPricingRules?: {
        BODA: {
          enabled: boolean;
          minimumFare: number | null;
          baseFare: number | null;
          perKm: number | null;
          perMinute: number | null;
        };
        OWN_TRANSPORT: {
          enabled: boolean;
          minimumFare: number | null;
          perKm: number | null;
        };
        PUBLIC_TAXI: {
          enabled: boolean;
          fareBands: Array<{
            maxDistanceKm: number;
            fare: number;
          }>;
        };
      } | null;
      financeSettlementRules?: {
        thresholdAmount: number;
        settlementDeadlineDays: number;
        gracePeriodDays: number;
        restrictMatchingWhenOverdue: boolean;
      } | null;
    },
  ) {
    await this.draft(policyId);

    const positiveFields: Array<
      [number | undefined, string]
    > = [
      [input.standardHourlyRate, 'Standard hourly rate'],
      [input.minimumBookingMinutes, 'Minimum booking minutes'],
      [input.threeDayWeeklyRate, 'Three-day weekly rate'],
      [input.fiveDayWeeklyRate, 'Five-day weekly rate'],
      [
        input.contractMinimumDailyMinutes,
        'Contract minimum daily minutes',
      ],
      [
        input.normalPaidDailyMinutes,
        'Normal paid daily minutes',
      ],
      [
        input.freeDailyThresholdMinutes,
        'Free daily threshold minutes',
      ],
    ];

    for (const [value, label] of positiveFields) {
      if (
        value !== undefined &&
        (!Number.isInteger(value) || value < 1)
      ) {
        throw new BadRequestException(
          `${label} must be a positive whole number.`,
        );
      }
    }

    if (
      input.contractMinimumDailyMinutes != null &&
      input.normalPaidDailyMinutes != null &&
      input.contractMinimumDailyMinutes >
        input.normalPaidDailyMinutes
    ) {
      throw new BadRequestException(
        'Contract minimum daily minutes cannot exceed normal paid daily minutes.',
      );
    }

    if (
      input.normalPaidDailyMinutes != null &&
      input.freeDailyThresholdMinutes != null &&
      input.normalPaidDailyMinutes >
        input.freeDailyThresholdMinutes
    ) {
      throw new BadRequestException(
        'Normal paid daily minutes cannot exceed the free daily threshold.',
      );
    }

    if (
      input.commissionPercent != null &&
      (input.commissionPercent < 0 ||
        input.commissionPercent > 100)
    ) {
      throw new BadRequestException(
        'Commission must be between 0 and 100%.',
      );
    }

    if (
      input.effectiveFrom &&
      input.effectiveUntil &&
      new Date(input.effectiveFrom).getTime() >
        new Date(input.effectiveUntil).getTime()
    ) {
      throw new BadRequestException(
        'Effective-until date cannot be before effective-from date.',
      );
    }

    if (input.financeSettlementRules) {
      const finance =
        input.financeSettlementRules;

      if (
        !Number.isInteger(
          finance.thresholdAmount,
        ) ||
        finance.thresholdAmount < 0
      ) {
        throw new BadRequestException(
          'Settlement threshold must be a non-negative whole amount.',
        );
      }

      if (
        !Number.isInteger(
          finance.settlementDeadlineDays,
        ) ||
        finance.settlementDeadlineDays < 1 ||
        finance.settlementDeadlineDays > 30
      ) {
        throw new BadRequestException(
          'Settlement deadline must be between 1 and 30 days.',
        );
      }

      if (
        !Number.isInteger(
          finance.gracePeriodDays,
        ) ||
        finance.gracePeriodDays < 0 ||
        finance.gracePeriodDays > 30
      ) {
        throw new BadRequestException(
          'Grace period must be between 0 and 30 days.',
        );
      }
    }

    const policy =
      await this.prisma.pricingPolicy.update({
        where: {
          id: policyId,
        },
        data: {
          currency:
            input.currency?.trim().toUpperCase(),
          standardHourlyRate:
            input.standardHourlyRate,
          minimumBookingMinutes:
            input.minimumBookingMinutes,
          threeDayWeeklyRate:
            input.threeDayWeeklyRate,
          fiveDayWeeklyRate:
            input.fiveDayWeeklyRate,
          contractMinimumDailyMinutes:
            input.contractMinimumDailyMinutes,
          normalPaidDailyMinutes:
            input.normalPaidDailyMinutes,
          freeDailyThresholdMinutes:
            input.freeDailyThresholdMinutes,
          contractOvertimeHourlyRate:
            input.contractOvertimeHourlyRate,
          commissionPercent:
            input.commissionPercent,
          effectiveFrom:
            input.effectiveFrom === undefined
              ? undefined
              : input.effectiveFrom
                ? new Date(input.effectiveFrom)
                : null,
          effectiveUntil:
            input.effectiveUntil === undefined
              ? undefined
              : input.effectiveUntil
                ? new Date(input.effectiveUntil)
                : null,
          notes:
            input.notes === undefined
              ? undefined
              : input.notes?.trim() || null,
          transportPricingRules:
            input.transportPricingRules === undefined
              ? undefined
              : input.transportPricingRules === null
                ? undefined
                : input.transportPricingRules,
          financeSettlementRules:
            input.financeSettlementRules === undefined
              ? undefined
              : input.financeSettlementRules === null
                ? undefined
                : input.financeSettlementRules,
        } as any,
      });

    return {
      success: true,
      data: policy,
    };
  }

}
