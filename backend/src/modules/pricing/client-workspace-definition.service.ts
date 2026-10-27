// CARETAKE_PRICING_BACKBONE_V2_1
// CARETAKE_MINIMAL_MAP_PHASES_V1
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PricingPolicyStatus,
  ServiceDefinitionStatus,
  ServiceType,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

@Injectable()
export class ClientWorkspaceDefinitionService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async get(
    serviceType: ServiceType,
  ) {
    const [
      definition,
      policy,
    ] = await Promise.all([
      this.prisma.serviceDefinition.findFirst({
        where: {
          serviceType,
          status:
            ServiceDefinitionStatus.ACTIVE,
        },
        orderBy: {
          version: 'desc',
        },
        include: {
          categories: {
            where: {
              active: true,
            },
            orderBy: {
              sortOrder: 'asc',
            },
            include: {
              items: {
                where: {
                  active: true,
                },
                orderBy: {
                  sortOrder: 'asc',
                },
                include: {
                  questions: {
                    where: {
                      active: true,
                    },
                    orderBy: {
                      sortOrder: 'asc',
                    },
                    include: {
                      options: {
                        where: {
                          active: true,
                        },
                        orderBy: {
                          sortOrder:
                            'asc',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),

      this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,
        },
        orderBy: [
          {
            effectiveFrom:
              'desc',
          },
          {
            version: 'desc',
          },
        ],
        include: {
          servicePolicies: {
            where: {
              serviceType,
              active: true,
            },
          },
          factors: {
            where: {
              serviceType,
              active: true,
            },
            include: {
              options: {
                where: {
                  active: true,
                },
                orderBy: {
                  sortOrder:
                    'asc',
                },
              },
            },
            orderBy: {
              sortOrder: 'asc',
            },
          },
          contractDurations: {
            where: {
              active: true,
            },
            orderBy: {
              sortOrder: 'asc',
            },
          },
          discountRules: {
            where: {
              active: true,
            },
            orderBy: {
              priority: 'desc',
            },
          },
        },
      }),
    ]);

    if (!policy) {
      throw new NotFoundException({
        code:
          'PRICING_POLICY_NOT_AVAILABLE',
        message:
          'We could not load current care pricing. Please try again shortly.',
      });
    }

    /*
     * CARETAKE_MINIMAL_MAP_PHASES_V1
     *
     * Published service definitions remain the preferred source.
     * If one has not been published yet, the ACTIVE pricing policy
     * still contains the Admin-managed service factors. Project those
     * factors into a minimal client workspace so the backbone remains
     * usable instead of returning a 404.
     */
    const fallbackServiceNames = {
      BABY_CARE: 'Baby Care',
      ELDERLY_CARE: 'Elderly Care',
      SPECIAL_NEEDS_CARE: 'Special Needs Care',
      HOME_CARE: 'Home Care',
    } as const;

    const fallbackDefinition = {
      id:
        `pricing-policy:${policy.id}:${serviceType}`,
      version:
        policy.version,
      serviceType,
      displayName:
        fallbackServiceNames[serviceType],
      shortDescription: null,
      clientIntroText: null,
      recipientMode:
        serviceType === ServiceType.HOME_CARE
          ? 'NONE'
          : 'SINGLE',
      durationMode:
        serviceType === ServiceType.HOME_CARE
          ? 'CALCULATED_FROM_WORKLOAD'
          : 'CLIENT_CHOOSES',
      supportsRecurring:
        true,
      supportsCombinedCare:
        false,
      categories: [
        {
          code:
            'ACTIVE_PRICING_FACTORS',
          displayName:
            serviceType === ServiceType.HOME_CARE
              ? 'Home tasks'
              : 'Care options',
          description:
            null,
          items:
            policy.factors
              .filter(
                factor =>
                  factor.serviceItemCode,
              )
              .map(
                (
                  factor,
                  index,
                ) => ({
                  code:
                    factor.serviceItemCode ??
                    factor.code,
                  displayName:
                    factor.displayName,
                  description:
                    factor.description,
                  itemKind:
                    factor.factorType === 'TASK'
                      ? 'TASK'
                      : factor.factorType === 'SUPPORT'
                        ? 'SUPPORT_NEED'
                        : 'ACTIVITY',
                  recipientScope:
                    serviceType === ServiceType.HOME_CARE
                      ? 'SHARED'
                      : 'EITHER',
                  quantityMode:
                    factor.minimumQuantity != null ||
                    factor.maximumQuantity != null
                      ? 'NUMBER'
                      : 'NONE',
                  minimumQuantity:
                    factor.minimumQuantity,
                  maximumQuantity:
                    factor.maximumQuantity,
                  allowsCustomAddon:
                    false,
                  requiresNotes:
                    false,
                  sortOrder:
                    index,
                  questions:
                    [],
                }),
              ),
        },
      ],
    };

    const effectiveDefinition =
      definition ??
      fallbackDefinition;

    const servicePolicy =
      policy.servicePolicies[0] ??
      null;

    const pricingFactors =
      policy.factors.map(
        (factor) => ({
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
            factor.pricingMethod,
          amount:
            factor.amount,
          estimatedMinutes:
            factor.estimatedMinutes,
          minimumQuantity:
            factor.minimumQuantity,
          maximumQuantity:
            factor.maximumQuantity,
          options:
            factor.options.map(
              (option) => ({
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
              }),
            ),
        }),
      );

    return {
      success: true,
      data: {
        service: {
          serviceType:
            effectiveDefinition.serviceType,
          definitionId:
            effectiveDefinition.id,
          version:
            effectiveDefinition.version,
          displayName:
            effectiveDefinition.displayName,
          shortDescription:
            effectiveDefinition.shortDescription,
          clientIntroText:
            effectiveDefinition.clientIntroText,
          recipientMode:
            effectiveDefinition.recipientMode,
          durationMode:
            effectiveDefinition.durationMode,
          supportsRecurring:
            effectiveDefinition.supportsRecurring,
          supportsCombinedCare:
            effectiveDefinition.supportsCombinedCare,
          categories:
            effectiveDefinition.categories.map(
              (category) => ({
                code:
                  category.code,
                displayName:
                  category.displayName,
                description:
                  category.description,
                items:
                  category.items.map(
                    (item) => ({
                      code:
                        item.code,
                      displayName:
                        item.displayName,
                      description:
                        item.description,
                      itemKind:
                        item.itemKind,
                      recipientScope:
                        item.recipientScope,
                      quantityMode:
                        item.quantityMode,
                      minimumQuantity:
                        item.minimumQuantity,
                      maximumQuantity:
                        item.maximumQuantity,
                      allowsCustomAddon:
                        item.allowsCustomAddon,
                      requiresNotes:
                        item.requiresNotes,
                      questions:
                        item.questions.map(
                          (
                            question,
                          ) => ({
                            code:
                              question.code,
                            prompt:
                              question.prompt,
                            helpText:
                              question.helpText,
                            answerType:
                              question.answerType,
                            required:
                              question.required,
                            minimumValue:
                              question.minimumValue,
                            maximumValue:
                              question.maximumValue,
                            options:
                              question.options.map(
                                (
                                  option,
                                ) => ({
                                  code:
                                    option.code,
                                  label:
                                    option.label,
                                  description:
                                    option.description,
                                }),
                              ),
                          }),
                        ),
                    }),
                  ),
              }),
            ),
        },

        pricing: {
          policyId:
            policy.id,
          version:
            policy.version,
          currency:
            policy.currency,
          servicePolicy:
            servicePolicy
              ? {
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
                }
              : null,
          factors:
            pricingFactors,
          recurringDurations:
            policy.contractDurations.map(
              (duration) => ({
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
              }),
            ),
          activeSavings:
            policy.discountRules.map(
              (discount) => ({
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
                  discount.serviceTypes,
                weekdays:
                  discount.weekdays,
                contractDurationCodes:
                  discount.contractDurationCodes,
                pricingFactorCodes:
                  discount.pricingFactorCodes,
                firstBookingOnly:
                  discount.firstBookingOnly,
                stackable:
                  discount.stackable,
              }),
            ),
        },
      },
    };
  }
}
