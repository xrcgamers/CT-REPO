import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CaretakerStatus,
  DocumentType,
  NotificationChannel,
  NotificationType,
  Prisma,
  ServiceType,
  VerificationStatus,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { CreateCaretakerDocumentDto } from './dto/create-caretaker-document.dto';
import { RejectCaretakerDocumentDto } from './dto/reject-caretaker-document.dto';
import { UpdateCaretakerServiceDto } from './dto/update-caretaker-service.dto';
import { VerifyCaretakerDocumentDto } from './dto/verify-caretaker-document.dto';
import {
  DOCUMENT_EXPIRY_WARNING_DAYS,
  REQUIRED_DOCUMENTS_BY_SERVICE,
} from './document-policy';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class CaretakerDocumentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async listCaretakerDocuments(
    caretakerId: string,
  ) {
    await this.requireCaretaker(caretakerId);

    return {
      success: true,
      data:
        await this.prisma.caretakerDocument.findMany({
          where: {
            caretakerId,
          },
          orderBy: [
            {
              verificationStatus:
                'asc',
            },
            {
              expiresAt:
                'asc',
            },
            {
              createdAt:
                'desc',
            },
          ],
        }),
    };
  }

  async addDocument(
    staffUserId: string,
    caretakerId: string,
    dto: CreateCaretakerDocumentDto,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretaker(
        caretakerId,
      );

    this.validateDates(
      dto.issuedAt,
      dto.expiresAt,
    );

    const document =
      await this.prisma.caretakerDocument.create({
        data: {
          caretakerId,
          type:
            dto.type,
          storageKey:
            dto.storageKey.trim(),
          fileName:
            dto.fileName.trim(),
          mimeType:
            dto.mimeType?.trim(),
          fileSize:
            dto.fileSize,
          issuedAt:
            dto.issuedAt
              ? new Date(
                  dto.issuedAt,
                )
              : undefined,
          expiresAt:
            dto.expiresAt
              ? new Date(
                  dto.expiresAt,
                )
              : undefined,
          verificationStatus:
            VerificationStatus.PENDING,
        },
      });

    await this.audit(
      staffUserId,
      'CT_DOCUMENT_ADDED',
      'CaretakerDocument',
      document.id,
      metadata,
      undefined,
      {
        caretakerId,
        publicCode:
          caretaker.publicCode,
        type:
          document.type,
        verificationStatus:
          document.verificationStatus,
      },
    );

    return {
      success: true,
      data:
        document,
    };
  }

  async verifyDocument(
    staffUserId: string,
    documentId: string,
    dto: VerifyCaretakerDocumentDto,
    metadata: RequestMetadata,
  ) {
    const existing =
      await this.prisma.caretakerDocument.findUnique({
        where: {
          id:
            documentId,
        },
        include: {
          caretaker:
            true,
        },
      });

    if (!existing) {
      throw new NotFoundException(
        'Caretaker document not found',
      );
    }

    const issuedAt =
      dto.issuedAt
        ? new Date(
            dto.issuedAt,
          )
        : existing.issuedAt;

    const expiresAt =
      dto.expiresAt
        ? new Date(
            dto.expiresAt,
          )
        : existing.expiresAt;

    this.validateDateObjects(
      issuedAt,
      expiresAt,
    );

    if (
      expiresAt &&
      expiresAt <= new Date()
    ) {
      throw new BadRequestException(
        'An already-expired document cannot be verified as current',
      );
    }

    const updated =
      await this.prisma.caretakerDocument.update({
        where: {
          id:
            existing.id,
        },
        data: {
          verificationStatus:
            VerificationStatus.VERIFIED,
          verifiedById:
            staffUserId,
          verifiedAt:
            new Date(),
          verificationNotes:
            dto.notes?.trim(),
          issuedAt,
          expiresAt,
        },
      });

    await this.audit(
      staffUserId,
      'CT_DOCUMENT_VERIFIED',
      'CaretakerDocument',
      existing.id,
      metadata,
      {
        verificationStatus:
          existing.verificationStatus,
        expiresAt:
          existing.expiresAt?.toISOString() ??
          null,
      },
      {
        verificationStatus:
          updated.verificationStatus,
        expiresAt:
          updated.expiresAt?.toISOString() ??
          null,
      },
    );

    await this.recalculateServiceEligibility(
      existing.caretakerId,
      {
        allowReactivation:
          true,
        actorId:
          staffUserId,
        metadata,
      },
    );

    return {
      success: true,
      data:
        updated,
    };
  }

  async rejectDocument(
    staffUserId: string,
    documentId: string,
    dto: RejectCaretakerDocumentDto,
    metadata: RequestMetadata,
  ) {
    const existing =
      await this.prisma.caretakerDocument.findUnique({
        where: {
          id:
            documentId,
        },
      });

    if (!existing) {
      throw new NotFoundException(
        'Caretaker document not found',
      );
    }

    const updated =
      await this.prisma.caretakerDocument.update({
        where: {
          id:
            existing.id,
        },
        data: {
          verificationStatus:
            VerificationStatus.REJECTED,
          verifiedById:
            staffUserId,
          verifiedAt:
            new Date(),
          verificationNotes:
            dto.reason.trim(),
        },
      });

    await this.audit(
      staffUserId,
      'CT_DOCUMENT_REJECTED',
      'CaretakerDocument',
      existing.id,
      metadata,
      {
        verificationStatus:
          existing.verificationStatus,
      },
      {
        verificationStatus:
          updated.verificationStatus,
      },
      dto.reason,
    );

    await this.recalculateServiceEligibility(
      existing.caretakerId,
      {
        allowReactivation:
          false,
        actorId:
          staffUserId,
        metadata,
      },
    );

    return {
      success: true,
      data:
        updated,
    };
  }

  async setServiceActive(
    staffUserId: string,
    caretakerId: string,
    serviceType: ServiceType,
    dto: UpdateCaretakerServiceDto,
    metadata: RequestMetadata,
  ) {
    await this.requireCaretaker(
      caretakerId,
    );

    const existing =
      await this.prisma.caretakerService.findUnique({
        where: {
          caretakerId_serviceType: {
            caretakerId,
            serviceType,
          },
        },
      });

    /*
     * A service that has never been approved cannot be
     * "deactivated". Treat that as an explicit operator error
     * instead of creating a meaningless inactive approval row.
     */
    if (
      !existing &&
      !dto.active
    ) {
      throw new NotFoundException({
        code:
          'CARETAKER_SERVICE_APPROVAL_NOT_FOUND',
        message:
          'Caretaker service approval not found',
      });
    }

    /*
     * Activating an existing service or approving a service for
     * the first time must satisfy the same document rules.
     */
    if (
      dto.active
    ) {
      const missing =
        await this.missingRequiredDocuments(
          caretakerId,
          serviceType,
        );

      if (
        missing.length >
        0
      ) {
        throw new BadRequestException({
          code:
            'CARETAKER_SERVICE_DOCUMENTS_REQUIRED',
          message:
            `Service cannot be activated. Missing or invalid documents: ${missing.join(', ')}`,
          missingDocuments:
            missing,
        });
      }
    }

    const now =
      new Date();

    const updated =
      await this.prisma.caretakerService.upsert({
        where: {
          caretakerId_serviceType: {
            caretakerId,
            serviceType,
          },
        },
        create: {
          caretakerId,
          serviceType,
          active:
            dto.active,
          approvedById:
            staffUserId,
          approvedAt:
            now,
          notes:
            dto.notes?.trim() ??
            null,
        },
        update: {
          active:
            dto.active,
          /*
           * Re-activation is an approval decision. Record the
           * current approving Staff user/time so the row remains
           * operationally explainable.
           */
          ...(dto.active
            ? {
                approvedById:
                  staffUserId,
                approvedAt:
                  now,
              }
            : {}),
          notes:
            dto.notes?.trim() ??
            existing?.notes ??
            null,
        },
      });

    await this.audit(
      staffUserId,
      !existing
        ? 'CT_SERVICE_APPROVED'
        : dto.active
          ? 'CT_SERVICE_ACTIVATED'
          : 'CT_SERVICE_SUSPENDED',
      'CaretakerService',
      updated.id,
      metadata,
      existing
        ? {
            serviceType:
              existing.serviceType,
            active:
              existing.active,
            approvedById:
              existing.approvedById,
            approvedAt:
              existing.approvedAt.toISOString(),
          }
        : undefined,
      {
        serviceType:
          updated.serviceType,
        active:
          updated.active,
        approvedById:
          updated.approvedById,
        approvedAt:
          updated.approvedAt.toISOString(),
      },
      dto.notes,
    );

    return {
      success: true,
      data:
        updated,
    };
  }

  async runExpiryMaintenance() {
    const now =
      new Date();

    const warningUntil =
      new Date(
        now.getTime() +
          DOCUMENT_EXPIRY_WARNING_DAYS *
            24 *
            60 *
            60 *
            1000,
      );

    const expiring =
      await this.prisma.caretakerDocument.findMany({
        where: {
          verificationStatus:
            VerificationStatus.VERIFIED,
          expiresAt: {
            gt:
              now,
            lte:
              warningUntil,
          },
        },
        include: {
          caretaker: {
            include: {
              user:
                true,
            },
          },
        },
      });

    for (
      const document of
        expiring
    ) {
      await this.ensureNotification(
        document.caretaker.userId,
        NotificationType.DOCUMENT_EXPIRING,
        'Caretaker document expiring',
        `${document.type} expires on ${document.expiresAt!.toISOString().slice(0, 10)}.`,
        'CaretakerDocument',
        document.id,
      );
    }

    const expired =
      await this.prisma.caretakerDocument.findMany({
        where: {
          verificationStatus: {
            in: [
              VerificationStatus.VERIFIED,
              VerificationStatus.REQUIRES_RENEWAL,
            ],
          },
          expiresAt: {
            lte:
              now,
          },
        },
        include: {
          caretaker: {
            include: {
              user:
                true,
            },
          },
        },
      });

    const affectedCaretakers =
      new Set<string>();

    for (
      const document of
        expired
    ) {
      if (
        document.verificationStatus !==
        VerificationStatus.EXPIRED
      ) {
        await this.prisma.caretakerDocument.update({
          where: {
            id:
              document.id,
          },
          data: {
            verificationStatus:
              VerificationStatus.EXPIRED,
          },
        });
      }

      await this.ensureNotification(
        document.caretaker.userId,
        NotificationType.DOCUMENT_EXPIRED,
        'Caretaker document expired',
        `${document.type} has expired. Affected services may be unavailable until renewal is verified.`,
        'CaretakerDocument',
        document.id,
      );

      affectedCaretakers.add(
        document.caretakerId,
      );
    }

    for (
      const caretakerId of
        affectedCaretakers
    ) {
      await this.recalculateServiceEligibility(
        caretakerId,
        {
          allowReactivation:
            false,
        },
      );
    }

    return {
      success: true,
      expiringCount:
        expiring.length,
      expiredCount:
        expired.length,
      affectedCaretakers:
        affectedCaretakers.size,
    };
  }

  async getEligibility(
    caretakerId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id:
            caretakerId,
        },
        include: {
          services:
            true,
          documents: {
            orderBy: {
              createdAt:
                'desc',
            },
          },
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker not found',
      );
    }

    const result =
      await Promise.all(
        caretaker.services.map(
          async (
            service,
          ) => ({
            serviceType:
              service.serviceType,
            active:
              service.active,
            missingOrInvalidDocuments:
              await this.missingRequiredDocuments(
                caretakerId,
                service.serviceType,
              ),
          }),
        ),
      );

    return {
      success: true,
      data: {
        caretakerId:
          caretaker.id,
        publicCode:
          caretaker.publicCode,
        operationalStatus:
          caretaker.operationalStatus,
        services:
          result,
        documents:
          caretaker.documents,
      },
    };
  }

  private async recalculateServiceEligibility(
    caretakerId: string,
    options: {
      allowReactivation: boolean;
      actorId?: string;
      metadata?: RequestMetadata;
    },
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id:
            caretakerId,
        },
        include: {
          services:
            true,
        },
      });

    if (!caretaker) {
      return;
    }

    for (
      const service of
        caretaker.services
    ) {
      const missing =
        await this.missingRequiredDocuments(
          caretakerId,
          service.serviceType,
        );

      const shouldBeActive =
        missing.length ===
        0;

      if (
        service.active &&
        !shouldBeActive
      ) {
        await this.prisma.caretakerService.update({
          where: {
            id:
              service.id,
          },
          data: {
            active:
              false,
            notes:
              `Automatically suspended: invalid or missing required document(s): ${missing.join(', ')}`,
          },
        });

        if (
          options.actorId
        ) {
          await this.audit(
            options.actorId,
            'CT_SERVICE_AUTO_SUSPENDED',
            'CaretakerService',
            service.id,
            options.metadata ??
              {},
            {
              active:
                true,
            },
            {
              active:
                false,
              missing,
            },
          );
        }
      }

      if (
        !service.active &&
        shouldBeActive &&
        options.allowReactivation
      ) {
        await this.prisma.caretakerService.update({
          where: {
            id:
              service.id,
          },
          data: {
            active:
              true,
            notes:
              'Reactivated after required document verification',
          },
        });
      }
    }

    const activeServiceCount =
      await this.prisma.caretakerService.count({
        where: {
          caretakerId,
          active:
            true,
        },
      });

    if (
      activeServiceCount ===
        0 &&
      caretaker.operationalStatus ===
        CaretakerStatus.ACTIVE
    ) {
      await this.prisma.caretakerProfile.update({
        where: {
          id:
            caretakerId,
        },
        data: {
          operationalStatus:
            CaretakerStatus.SUSPENDED_FROM_ASSIGNMENTS,
        },
      });
    }

    if (
      activeServiceCount >
        0 &&
      caretaker.operationalStatus ===
        CaretakerStatus.SUSPENDED_FROM_ASSIGNMENTS &&
      options.allowReactivation
    ) {
      await this.prisma.caretakerProfile.update({
        where: {
          id:
            caretakerId,
        },
        data: {
          operationalStatus:
            CaretakerStatus.ACTIVE,
        },
      });
    }
  }

  private async missingRequiredDocuments(
    caretakerId: string,
    serviceType: ServiceType,
  ): Promise<DocumentType[]> {
    const required =
      REQUIRED_DOCUMENTS_BY_SERVICE[
        serviceType
      ] ??
      [];

    if (
      required.length ===
      0
    ) {
      return [];
    }

    const now =
      new Date();

    const documents =
      await this.prisma.caretakerDocument.findMany({
        where: {
          caretakerId,
          type: {
            in:
              required,
          },
          verificationStatus:
            VerificationStatus.VERIFIED,
          OR: [
            {
              expiresAt:
                null,
            },
            {
              expiresAt: {
                gt:
                  now,
              },
            },
          ],
        },
        select: {
          type:
            true,
        },
      });

    const validTypes =
      new Set(
        documents.map(
          (
            document,
          ) =>
            document.type,
        ),
      );

    return required.filter(
      (
        type,
      ) =>
        !validTypes.has(
          type,
        ),
    );
  }

  private async ensureNotification(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    referenceType: string,
    referenceId: string,
  ) {
    const recent =
      await this.prisma.notification.findFirst({
        where: {
          userId,
          type,
          referenceType,
          referenceId,
          createdAt: {
            gte:
              new Date(
                Date.now() -
                  20 *
                    60 *
                    60 *
                    1000,
              ),
          },
        },
        select: {
          id:
            true,
        },
      });

    if (recent) {
      return;
    }

    await this.prisma.notification.create({
      data: {
        userId,
        type,
        channel:
          NotificationChannel.IN_APP,
        title,
        body,
        referenceType,
        referenceId,
        actionRequired:
          true,
        deliveredAt:
          new Date(),
      },
    });
  }

  private validateDates(
    issuedAt?: string,
    expiresAt?: string,
  ) {
    this.validateDateObjects(
      issuedAt
        ? new Date(
            issuedAt,
          )
        : null,
      expiresAt
        ? new Date(
            expiresAt,
          )
        : null,
    );
  }

  private validateDateObjects(
    issuedAt: Date | null,
    expiresAt: Date | null,
  ) {
    if (
      issuedAt &&
      Number.isNaN(
        issuedAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid issuedAt',
      );
    }

    if (
      expiresAt &&
      Number.isNaN(
        expiresAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid expiresAt',
      );
    }

    if (
      issuedAt &&
      expiresAt &&
      expiresAt <=
        issuedAt
    ) {
      throw new BadRequestException(
        'expiresAt must be later than issuedAt',
      );
    }
  }

  private async requireCaretaker(
    caretakerId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id:
            caretakerId,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker not found',
      );
    }

    return caretaker;
  }

  private async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata: RequestMetadata,
    beforeValues?: unknown,
    afterValues?: unknown,
    reason?: string,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        reason,
        ipAddress:
          metadata.ipAddress,
        userAgent:
          metadata.userAgent,
        beforeValues:
          beforeValues
            ? (
                beforeValues as Prisma.InputJsonValue
              )
            : undefined,
        afterValues:
          afterValues
            ? (
                afterValues as Prisma.InputJsonValue
              )
            : undefined,
      },
    });
  }
}
