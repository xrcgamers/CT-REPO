import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ServiceDefinitionStatus,
  ServiceDurationMode,
  ServiceItemKind,
  ServiceQuestionAnswerType,
  ServiceQuantityMode,
  ServiceRecipientMode,
  ServiceRecipientScope,
  ServiceType,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';

type CreateDefinitionInput = {
  serviceType: ServiceType;
  displayName: string;
  shortDescription?: string | null;
  clientIntroText?: string | null;
  recipientMode: ServiceRecipientMode;
  durationMode: ServiceDurationMode;
  supportsRecurring?: boolean;
  supportsCombinedCare?: boolean;
  copyFromId?: string | null;
};

type CategoryInput = {
  code: string;
  displayName: string;
  description?: string | null;
  active?: boolean;
  sortOrder?: number;
};

type ItemInput = {
  code: string;
  displayName: string;
  description?: string | null;
  itemKind: ServiceItemKind;
  recipientScope: ServiceRecipientScope;
  quantityMode: ServiceQuantityMode;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  allowsCustomAddon?: boolean;
  requiresNotes?: boolean;
  active?: boolean;
  sortOrder?: number;
};

type QuestionInput = {
  code: string;
  prompt: string;
  helpText?: string | null;
  answerType: ServiceQuestionAnswerType;
  required?: boolean;
  minimumValue?: number | null;
  maximumValue?: number | null;
  active?: boolean;
  sortOrder?: number;
};

type OptionInput = {
  code: string;
  label: string;
  description?: string | null;
  active?: boolean;
  sortOrder?: number;
};

type RecipientAttributeInput = {
  code: string;
  label: string;
  helpText?: string | null;
  answerType: ServiceQuestionAnswerType;
  required?: boolean;
  active?: boolean;
  sortOrder?: number;
};

@Injectable()
export class ServiceDefinitionAdminService {
  constructor(private readonly prisma: PrismaService) {}

  private includeTree() {
    return {
      categories: {
        orderBy: { sortOrder: 'asc' as const },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' as const },
            include: {
              questions: {
                orderBy: { sortOrder: 'asc' as const },
                include: {
                  options: {
                    orderBy: { sortOrder: 'asc' as const },
                  },
                },
              },
            },
          },
        },
      },
    };
  }

  private async requireDefinition(id: string) {
    const definition = await this.prisma.serviceDefinition.findUnique({
      where: { id },
      include: this.includeTree(),
    });

    if (!definition) {
      throw new NotFoundException('Service definition not found');
    }

    return definition;
  }

  private async requireDraft(id: string) {
    const definition = await this.requireDefinition(id);

    if (definition.status !== ServiceDefinitionStatus.DRAFT) {
      throw new BadRequestException(
        'Published service definitions are read-only. Create a new draft version before editing.',
      );
    }

    return definition;
  }

  async list() {
    const definitions = await this.prisma.serviceDefinition.findMany({
      orderBy: [
        { serviceType: 'asc' },
        { version: 'desc' },
      ],
      include: {
        _count: {
          select: { categories: true },
        },
      },
    });

    return {
      success: true,
      data: definitions,
    };
  }

  async detail(id: string) {
    const definition = await this.requireDefinition(id);

    const recipientAttributes =
      await this.prisma.recipientAttributeDefinition.findMany({
        where: {
          serviceType: definition.serviceType,
          active: true,
        },
        orderBy: { sortOrder: 'asc' },
      });

    return {
      success: true,
      data: {
        definition,
        recipientAttributes,
      },
    };
  }

  async createDraft(
    staffUserId: string,
    input: CreateDefinitionInput,
  ) {
    const latest = await this.prisma.serviceDefinition.findFirst({
      where: { serviceType: input.serviceType },
      orderBy: { version: 'desc' },
      select: { version: true },
    });

    const nextVersion = (latest?.version ?? 0) + 1;

    if (input.copyFromId) {
      const source = await this.requireDefinition(input.copyFromId);

      if (source.serviceType !== input.serviceType) {
        throw new BadRequestException(
          'A service definition can only be copied within the same service type.',
        );
      }

      const created = await this.prisma.$transaction(async (tx) => {
        const draft = await tx.serviceDefinition.create({
          data: {
            serviceType: source.serviceType,
            version: nextVersion,
            status: ServiceDefinitionStatus.DRAFT,
            displayName: input.displayName?.trim() || source.displayName,
            shortDescription:
              input.shortDescription === undefined
                ? source.shortDescription
                : input.shortDescription?.trim() || null,
            clientIntroText:
              input.clientIntroText === undefined
                ? source.clientIntroText
                : input.clientIntroText?.trim() || null,
            recipientMode: input.recipientMode ?? source.recipientMode,
            durationMode: input.durationMode ?? source.durationMode,
            supportsRecurring:
              input.supportsRecurring ?? source.supportsRecurring,
            supportsCombinedCare:
              input.supportsCombinedCare ?? source.supportsCombinedCare,
            copiedFromId: source.id,
            createdByStaffId: staffUserId,
          },
        });

        for (const category of source.categories) {
          const newCategory = await tx.serviceCategory.create({
            data: {
              serviceDefinitionId: draft.id,
              code: category.code,
              displayName: category.displayName,
              description: category.description,
              active: category.active,
              sortOrder: category.sortOrder,
            },
          });

          for (const item of category.items) {
            const newItem = await tx.serviceItem.create({
              data: {
                serviceCategoryId: newCategory.id,
                code: item.code,
                displayName: item.displayName,
                description: item.description,
                itemKind: item.itemKind,
                recipientScope: item.recipientScope,
                quantityMode: item.quantityMode,
                minimumQuantity: item.minimumQuantity,
                maximumQuantity: item.maximumQuantity,
                allowsCustomAddon: item.allowsCustomAddon,
                requiresNotes: item.requiresNotes,
                active: item.active,
                sortOrder: item.sortOrder,
              },
            });

            for (const question of item.questions) {
              const newQuestion = await tx.serviceItemQuestion.create({
                data: {
                  serviceItemId: newItem.id,
                  code: question.code,
                  prompt: question.prompt,
                  helpText: question.helpText,
                  answerType: question.answerType,
                  required: question.required,
                  minimumValue: question.minimumValue,
                  maximumValue: question.maximumValue,
                  active: question.active,
                  sortOrder: question.sortOrder,
                },
              });

              if (question.options.length > 0) {
                await tx.serviceQuestionOption.createMany({
                  data: question.options.map((option) => ({
                    questionId: newQuestion.id,
                    code: option.code,
                    label: option.label,
                    description: option.description,
                    active: option.active,
                    sortOrder: option.sortOrder,
                  })),
                });
              }
            }
          }
        }

        return draft;
      });

      return this.detail(created.id);
    }

    const created = await this.prisma.serviceDefinition.create({
      data: {
        serviceType: input.serviceType,
        version: nextVersion,
        status: ServiceDefinitionStatus.DRAFT,
        displayName: input.displayName.trim(),
        shortDescription: input.shortDescription?.trim() || null,
        clientIntroText: input.clientIntroText?.trim() || null,
        recipientMode: input.recipientMode,
        durationMode: input.durationMode,
        supportsRecurring: input.supportsRecurring ?? true,
        supportsCombinedCare: input.supportsCombinedCare ?? true,
        createdByStaffId: staffUserId,
      },
    });

    return this.detail(created.id);
  }

  async publish(id: string) {
    const draft = await this.requireDraft(id);

    if (draft.categories.length === 0) {
      throw new BadRequestException(
        'Add at least one category before publishing this service definition.',
      );
    }

    await this.prisma.$transaction([
      this.prisma.serviceDefinition.updateMany({
        where: {
          serviceType: draft.serviceType,
          status: ServiceDefinitionStatus.ACTIVE,
          id: { not: draft.id },
        },
        data: {
          status: ServiceDefinitionStatus.RETIRED,
        },
      }),
      this.prisma.serviceDefinition.update({
        where: { id: draft.id },
        data: {
          status: ServiceDefinitionStatus.ACTIVE,
          publishedAt: new Date(),
        },
      }),
    ]);

    return this.detail(id);
  }

  async updateDefinition(
    id: string,
    input: Partial<CreateDefinitionInput>,
  ) {
    await this.requireDraft(id);

    const updated = await this.prisma.serviceDefinition.update({
      where: { id },
      data: {
        displayName:
          input.displayName === undefined
            ? undefined
            : input.displayName.trim(),
        shortDescription:
          input.shortDescription === undefined
            ? undefined
            : input.shortDescription?.trim() || null,
        clientIntroText:
          input.clientIntroText === undefined
            ? undefined
            : input.clientIntroText?.trim() || null,
        recipientMode: input.recipientMode,
        durationMode: input.durationMode,
        supportsRecurring: input.supportsRecurring,
        supportsCombinedCare: input.supportsCombinedCare,
      },
    });

    return {
      success: true,
      data: updated,
    };
  }

  async addCategory(
    definitionId: string,
    input: CategoryInput,
  ) {
    await this.requireDraft(definitionId);

    const category = await this.prisma.serviceCategory.create({
      data: {
        serviceDefinitionId: definitionId,
        code: input.code.trim().toUpperCase(),
        displayName: input.displayName.trim(),
        description: input.description?.trim() || null,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    return {
      success: true,
      data: category,
    };
  }

  async updateCategory(
    definitionId: string,
    categoryId: string,
    input: CategoryInput,
  ) {
    await this.requireDraft(definitionId);

    const result = await this.prisma.serviceCategory.updateMany({
      where: {
        id: categoryId,
        serviceDefinitionId: definitionId,
      },
      data: {
        code: input.code.trim().toUpperCase(),
        displayName: input.displayName.trim(),
        description: input.description?.trim() || null,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Service category not found');
    }

    return {
      success: true,
      data: await this.prisma.serviceCategory.findUnique({
        where: { id: categoryId },
      }),
    };
  }

  async removeCategory(
    definitionId: string,
    categoryId: string,
  ) {
    await this.requireDraft(definitionId);

    const result = await this.prisma.serviceCategory.deleteMany({
      where: {
        id: categoryId,
        serviceDefinitionId: definitionId,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Service category not found');
    }

    return {
      success: true,
      message: 'Category removed from this draft.',
    };
  }

  async addItem(
    definitionId: string,
    categoryId: string,
    input: ItemInput,
  ) {
    await this.requireDraft(definitionId);

    const category = await this.prisma.serviceCategory.findFirst({
      where: {
        id: categoryId,
        serviceDefinitionId: definitionId,
      },
      select: { id: true },
    });

    if (!category) {
      throw new NotFoundException('Service category not found');
    }

    if (
      input.minimumQuantity != null &&
      input.maximumQuantity != null &&
      input.minimumQuantity > input.maximumQuantity
    ) {
      throw new BadRequestException(
        'Minimum quantity cannot exceed maximum quantity.',
      );
    }

    const item = await this.prisma.serviceItem.create({
      data: {
        serviceCategoryId: categoryId,
        code: input.code.trim().toUpperCase(),
        displayName: input.displayName.trim(),
        description: input.description?.trim() || null,
        itemKind: input.itemKind,
        recipientScope: input.recipientScope,
        quantityMode: input.quantityMode,
        minimumQuantity: input.minimumQuantity ?? null,
        maximumQuantity: input.maximumQuantity ?? null,
        allowsCustomAddon: input.allowsCustomAddon ?? false,
        requiresNotes: input.requiresNotes ?? false,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    return {
      success: true,
      data: item,
    };
  }

  async updateItem(
    definitionId: string,
    itemId: string,
    input: ItemInput,
  ) {
    await this.requireDraft(definitionId);

    const existing = await this.prisma.serviceItem.findFirst({
      where: {
        id: itemId,
        category: {
          serviceDefinitionId: definitionId,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Service item not found');
    }

    const item = await this.prisma.serviceItem.update({
      where: { id: itemId },
      data: {
        code: input.code.trim().toUpperCase(),
        displayName: input.displayName.trim(),
        description: input.description?.trim() || null,
        itemKind: input.itemKind,
        recipientScope: input.recipientScope,
        quantityMode: input.quantityMode,
        minimumQuantity: input.minimumQuantity ?? null,
        maximumQuantity: input.maximumQuantity ?? null,
        allowsCustomAddon: input.allowsCustomAddon ?? false,
        requiresNotes: input.requiresNotes ?? false,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    return {
      success: true,
      data: item,
    };
  }

  async removeItem(
    definitionId: string,
    itemId: string,
  ) {
    await this.requireDraft(definitionId);

    const existing = await this.prisma.serviceItem.findFirst({
      where: {
        id: itemId,
        category: {
          serviceDefinitionId: definitionId,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Service item not found');
    }

    await this.prisma.serviceItem.delete({
      where: { id: itemId },
    });

    return {
      success: true,
      message: 'Item removed from this draft.',
    };
  }

  async addQuestion(
    definitionId: string,
    itemId: string,
    input: QuestionInput,
  ) {
    await this.requireDraft(definitionId);

    const item = await this.prisma.serviceItem.findFirst({
      where: {
        id: itemId,
        category: {
          serviceDefinitionId: definitionId,
        },
      },
      select: { id: true },
    });

    if (!item) {
      throw new NotFoundException('Service item not found');
    }

    const question = await this.prisma.serviceItemQuestion.create({
      data: {
        serviceItemId: itemId,
        code: input.code.trim().toUpperCase(),
        prompt: input.prompt.trim(),
        helpText: input.helpText?.trim() || null,
        answerType: input.answerType,
        required: input.required ?? false,
        minimumValue: input.minimumValue ?? null,
        maximumValue: input.maximumValue ?? null,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    return {
      success: true,
      data: question,
    };
  }

  async removeQuestion(
    definitionId: string,
    questionId: string,
  ) {
    await this.requireDraft(definitionId);

    const question = await this.prisma.serviceItemQuestion.findFirst({
      where: {
        id: questionId,
        serviceItem: {
          category: {
            serviceDefinitionId: definitionId,
          },
        },
      },
      select: { id: true },
    });

    if (!question) {
      throw new NotFoundException('Service question not found');
    }

    await this.prisma.serviceItemQuestion.delete({
      where: { id: questionId },
    });

    return {
      success: true,
      message: 'Question removed from this draft.',
    };
  }

  async addOption(
    definitionId: string,
    questionId: string,
    input: OptionInput,
  ) {
    await this.requireDraft(definitionId);

    const question = await this.prisma.serviceItemQuestion.findFirst({
      where: {
        id: questionId,
        serviceItem: {
          category: {
            serviceDefinitionId: definitionId,
          },
        },
      },
      select: { id: true },
    });

    if (!question) {
      throw new NotFoundException('Service question not found');
    }

    const option = await this.prisma.serviceQuestionOption.create({
      data: {
        questionId,
        code: input.code.trim().toUpperCase(),
        label: input.label.trim(),
        description: input.description?.trim() || null,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    return {
      success: true,
      data: option,
    };
  }

  async removeOption(
    definitionId: string,
    optionId: string,
  ) {
    await this.requireDraft(definitionId);

    const option = await this.prisma.serviceQuestionOption.findFirst({
      where: {
        id: optionId,
        question: {
          serviceItem: {
            category: {
              serviceDefinitionId: definitionId,
            },
          },
        },
      },
      select: { id: true },
    });

    if (!option) {
      throw new NotFoundException('Question option not found');
    }

    await this.prisma.serviceQuestionOption.delete({
      where: { id: optionId },
    });

    return {
      success: true,
      message: 'Option removed from this draft.',
    };
  }

  async addRecipientAttribute(
    definitionId: string,
    input: RecipientAttributeInput,
  ) {
    const definition = await this.requireDraft(definitionId);

    const attribute =
      await this.prisma.recipientAttributeDefinition.upsert({
        where: {
          serviceType_code: {
            serviceType: definition.serviceType,
            code: input.code.trim().toUpperCase(),
          },
        },
        create: {
          serviceType: definition.serviceType,
          code: input.code.trim().toUpperCase(),
          label: input.label.trim(),
          helpText: input.helpText?.trim() || null,
          answerType: input.answerType,
          required: input.required ?? false,
          active: input.active ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
        update: {
          label: input.label.trim(),
          helpText: input.helpText?.trim() || null,
          answerType: input.answerType,
          required: input.required ?? false,
          active: input.active ?? true,
          sortOrder: input.sortOrder ?? 0,
        },
      });

    return {
      success: true,
      data: attribute,
    };
  }

  async deactivateRecipientAttribute(
    definitionId: string,
    attributeId: string,
  ) {
    const definition = await this.requireDraft(definitionId);

    const result =
      await this.prisma.recipientAttributeDefinition.updateMany({
        where: {
          id: attributeId,
          serviceType: definition.serviceType,
        },
        data: {
          active: false,
        },
      });

    if (result.count === 0) {
      throw new NotFoundException('Recipient field not found');
    }

    return {
      success: true,
      message: 'Recipient field hidden from new profiles.',
    };
  }
}
