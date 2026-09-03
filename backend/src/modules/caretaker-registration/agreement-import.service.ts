import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgreementImportRowStatus,
  AgreementImportStatus,
  CompanyAgreementStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { PrivateStorageService } from '../private-storage/private-storage.service';
import { CompleteAgreementImportDto } from './dto/complete-agreement-import.dto';
import { PrepareAgreementImportDto } from './dto/prepare-agreement-import.dto';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class AgreementImportService {
  private readonly namespace = 'caretaker-company-agreements';

  private readonly interviewReferenceRegex =
    /INT-\d{4}-\d{2}-\d{5}/i;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  async reconcileInterviewReference(
  interviewReference: string,
) {
  const normalized = interviewReference
    .trim()
    .toUpperCase();

  const candidate =
    await this.prisma.caretakerCandidate.findUnique({
      where: {
        interviewReference: normalized,
      },
      select: {
        id: true,
        convertedCaretakerId: true,
      },
    });

  if (!candidate) {
    return {
      matched: 0,
    };
  }

  const rows =
    await this.prisma.agreementImportRow.findMany({
      where: {
        interviewReference: normalized,
        status: AgreementImportRowStatus.UNMATCHED,
        storageKey: {
          not: null,
        },
      },
      include: {
        batch: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

  let matched = 0;

  for (const row of rows) {
    if (!row.storageKey) {
      continue;
    }

    const existingAgreement =
      await this.prisma.companyAgreement.findFirst({
        where: {
          interviewReference: normalized,
          status: {
            in: [
              CompanyAgreementStatus.MATCHED,
              CompanyAgreementStatus.VERIFIED,
              CompanyAgreementStatus.ACTIVE,
            ],
          },
        },
      });

    if (existingAgreement) {
      await this.prisma.agreementImportRow.update({
        where: {
          id: row.id,
        },
        data: {
          candidateId: candidate.id,
          agreementId: existingAgreement.id,
          status: AgreementImportRowStatus.DUPLICATE,
          errorCode: 'AGREEMENT_ALREADY_EXISTS',
          errorMessage:
            'Another current agreement is already matched to this interview reference.',
        },
      });

      await this.recalculateBatch(row.batchId);

      continue;
    }

    await this.storage.verifyUploadedObject(
      row.storageKey,
      row.mimeType ?? 'application/pdf',
      row.fileSize ?? undefined,
    );

    const agreement =
      await this.prisma.companyAgreement.create({
        data: {
          candidateId: candidate.id,

          caretakerId:
            candidate.convertedCaretakerId ??
            undefined,

          interviewReference: normalized,

          agreementType:
            'CARETAKER_AGREEMENT',

          agreementVersion:
            row.batch.agreementVersion,

          signedAt:
            row.batch.signedAt,

          status:
            CompanyAgreementStatus.MATCHED,

          storageKey:
            row.storageKey,

          fileName:
            row.originalFileName,

          mimeType:
            row.mimeType,

          fileSize:
            row.fileSize,

          uploadedById:
            row.batch.uploadedById,
        },
      });

    await this.prisma.agreementImportRow.update({
      where: {
        id: row.id,
      },
      data: {
        candidateId: candidate.id,
        agreementId: agreement.id,
        status: AgreementImportRowStatus.MATCHED,
        errorCode: null,
        errorMessage: null,
      },
    });

    await this.recalculateBatch(row.batchId);

    matched++;
  }

  return {
    matched,
  };
}

  async prepareBatch(
    staffUserId: string,
    dto: PrepareAgreementImportDto,
    metadata: RequestMetadata,
  ) {
    if (!dto.files.length) {
      throw new BadRequestException(
        'Select at least one signed agreement PDF',
      );
    }

    const signedAt = new Date(dto.signedAt);

if (Number.isNaN(signedAt.getTime())) {
  throw new BadRequestException(
    'Agreement signed date is invalid',
  );
}

if (signedAt > new Date()) {
  throw new BadRequestException(
    'Agreement signed date cannot be in the future',
  );
}

const agreementVersion = dto.agreementVersion.trim();

if (!agreementVersion) {
  throw new BadRequestException(
    'Agreement version is required',
  );
}

const batch =
  await this.prisma.agreementImportBatch.create({
    data: {
      uploadedById: staffUserId,
      totalFiles: dto.files.length,
      status: AgreementImportStatus.PROCESSING,

      agreementVersion,
      signedAt,
    },
  });

    const files = [];

    for (const file of dto.files) {
      const fileName = file.fileName.trim();
      const mimeType = file.mimeType
        .trim()
        .toLowerCase();

      const interviewReference =
        this.extractInterviewReference(fileName);

      if (
        mimeType !== 'application/pdf' ||
        !fileName.toLowerCase().endsWith('.pdf')
      ) {
        const row =
          await this.prisma.agreementImportRow.create({
            data: {
              batchId: batch.id,
              interviewReference,
              originalFileName: fileName,
              mimeType,
              fileSize: file.fileSize,
              status: AgreementImportRowStatus.INVALID,
              errorCode: 'INVALID_FILE_TYPE',
              errorMessage:
                'Company agreements must be PDF files.',
            },
          });

        files.push({
          rowId: row.id,
          fileName,
          interviewReference,
          status: row.status,
          error: row.errorMessage,
        });

        continue;
      }

      if (!interviewReference) {
        const row =
          await this.prisma.agreementImportRow.create({
            data: {
              batchId: batch.id,
              originalFileName: fileName,
              mimeType,
              fileSize: file.fileSize,
              status: AgreementImportRowStatus.INVALID,
              errorCode: 'INTERVIEW_REFERENCE_MISSING',
              errorMessage:
                'Filename must contain an interview reference such as INT-2026-08-01482.',
            },
          });

        files.push({
          rowId: row.id,
          fileName,
          interviewReference: null,
          status: row.status,
          error: row.errorMessage,
        });

        continue;
      }

      const existingAgreement =
        await this.prisma.companyAgreement.findFirst({
          where: {
            interviewReference,
            status: {
              in: [
                CompanyAgreementStatus.MATCHED,
                CompanyAgreementStatus.VERIFIED,
                CompanyAgreementStatus.ACTIVE,
              ],
            },
          },
          select: {
            id: true,
          },
        });

      if (existingAgreement) {
        const row =
          await this.prisma.agreementImportRow.create({
            data: {
              batchId: batch.id,
              interviewReference,
              originalFileName: fileName,
              mimeType,
              fileSize: file.fileSize,
              status: AgreementImportRowStatus.DUPLICATE,
              agreementId: existingAgreement.id,
              errorCode: 'AGREEMENT_ALREADY_EXISTS',
              errorMessage:
                'A current company agreement already exists for this interview reference.',
            },
          });

        files.push({
          rowId: row.id,
          fileName,
          interviewReference,
          status: row.status,
          error: row.errorMessage,
        });

        continue;
      }

      const storageKey =
        this.storage.createStorageKey(
          this.namespace,
          interviewReference,
          mimeType,
        );

      const upload =
        await this.storage.createUploadUrl(
          storageKey,
          mimeType,
        );

      const candidate =
        await this.prisma.caretakerCandidate.findUnique({
          where: {
            interviewReference,
          },
          select: {
            id: true,
          },
        });

      const row =
        await this.prisma.agreementImportRow.create({
          data: {
            batchId: batch.id,
            interviewReference,
            originalFileName: fileName,
            storageKey,
            mimeType,
            fileSize: file.fileSize,
            candidateId: candidate?.id,
            status: AgreementImportRowStatus.UPLOADED,
          },
        });

      files.push({
        rowId: row.id,
        fileName,
        interviewReference,
        status: row.status,
        ...upload,
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_COMPANY_AGREEMENT_IMPORT_PREPARED',
        entityType: 'AgreementImportBatch',
        entityId: batch.id,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        metadata: {
          totalFiles: dto.files.length,
          agreementVersion: dto.agreementVersion,
          signedAt: dto.signedAt,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      success: true,
      data: {
        batchId: batch.id,
        agreementVersion: dto.agreementVersion,
        signedAt: dto.signedAt,
        files,
      },
    };
  }

  async completeBatch(
    staffUserId: string,
    batchId: string,
    dto: CompleteAgreementImportDto,
    metadata: RequestMetadata,
  ) {
    const batch =
      await this.prisma.agreementImportBatch.findUnique({
        where: {
          id: batchId,
        },
        include: {
          rows: true,
        },
      });

    if (!batch) {
      throw new NotFoundException(
        'Agreement import batch not found',
      );
    }

    if (batch.uploadedById !== staffUserId) {
      throw new BadRequestException(
        'This import batch belongs to another staff account',
      );
    }

    for (const completedFile of dto.files) {
      const row = batch.rows.find(
        (item) => item.id === completedFile.rowId,
      );

      if (!row) {
        continue;
      }

      if (
        row.status === AgreementImportRowStatus.INVALID ||
        row.status === AgreementImportRowStatus.DUPLICATE ||
        row.status === AgreementImportRowStatus.MATCHED
      ) {
        continue;
      }

      try {
        if (!row.interviewReference || !row.storageKey) {
          await this.markInvalid(
            row.id,
            'INVALID_IMPORT_ROW',
            'Import row is missing required agreement information.',
          );

          continue;
        }

        if (
          completedFile.storageKey !== row.storageKey
        ) {
          await this.markInvalid(
            row.id,
            'STORAGE_KEY_MISMATCH',
            'Uploaded storage key does not match the prepared upload.',
          );

          continue;
        }

        this.storage.assertNamespace(
          row.storageKey,
          this.namespace,
          row.interviewReference,
        );

        await this.storage.verifyUploadedObject(
          row.storageKey,
          row.mimeType ?? 'application/pdf',
          row.fileSize ?? undefined,
        );

        const existingAgreement =
          await this.prisma.companyAgreement.findFirst({
            where: {
              interviewReference:
                row.interviewReference,
              status: {
                in: [
                  CompanyAgreementStatus.MATCHED,
                  CompanyAgreementStatus.VERIFIED,
                  CompanyAgreementStatus.ACTIVE,
                ],
              },
            },
          });

        if (existingAgreement) {
          await this.prisma.agreementImportRow.update({
            where: {
              id: row.id,
            },
            data: {
              status:
                AgreementImportRowStatus.DUPLICATE,
              agreementId: existingAgreement.id,
              errorCode:
                'AGREEMENT_ALREADY_EXISTS',
              errorMessage:
                'A current agreement already exists for this interview reference.',
            },
          });

          continue;
        }

        const candidate =
          await this.prisma.caretakerCandidate.findUnique({
            where: {
              interviewReference:
                row.interviewReference,
            },
            select: {
              id: true,
              convertedCaretakerId: true,
            },
          });

        if (!candidate) {
          await this.prisma.agreementImportRow.update({
            where: {
              id: row.id,
            },
            data: {
              status:
                AgreementImportRowStatus.UNMATCHED,
              candidateId: null,
              errorCode: 'CANDIDATE_NOT_FOUND',
              errorMessage:
                'Agreement is stored, but the matching candidate has not been entered yet.',
            },
          });

          continue;
        }

        const agreement =
          await this.prisma.companyAgreement.create({
            data: {
              candidateId: candidate.id,
              caretakerId:
                candidate.convertedCaretakerId ??
                undefined,
              interviewReference:
                row.interviewReference,
              agreementType:
                'CARETAKER_AGREEMENT',
              agreementVersion:
  batch.agreementVersion,

status:
  CompanyAgreementStatus.MATCHED,

signedAt:
  batch.signedAt,
              storageKey: row.storageKey,
              fileName: row.originalFileName,
              mimeType: row.mimeType,
              fileSize: row.fileSize,
              uploadedById: staffUserId,
            },
          });

        await this.prisma.agreementImportRow.update({
          where: {
            id: row.id,
          },
          data: {
            candidateId: candidate.id,
            agreementId: agreement.id,
            status:
              AgreementImportRowStatus.MATCHED,
            errorCode: null,
            errorMessage: null,
          },
        });
      } catch (error) {
        await this.prisma.agreementImportRow.update({
          where: {
            id: row.id,
          },
          data: {
            status:
              AgreementImportRowStatus.FAILED,
            errorCode: 'PROCESSING_FAILED',
            errorMessage:
              error instanceof Error
                ? error.message
                : 'Agreement processing failed',
          },
        });
      }
    }

    const result =
      await this.recalculateBatch(batchId);

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_COMPANY_AGREEMENT_IMPORT_COMPLETED',
        entityType: 'AgreementImportBatch',
        entityId: batch.id,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        afterValues: {
          status: result.status,
          matchedFiles: result.matchedFiles,
          unmatchedFiles: result.unmatchedFiles,
          invalidFiles: result.invalidFiles,
          duplicateFiles: result.duplicateFiles,
          failedFiles: result.failedFiles,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      success: true,
      data: result,
    };
  }

  async getBatch(batchId: string) {
    const batch =
      await this.prisma.agreementImportBatch.findUnique({
        where: {
          id: batchId,
        },
        include: {
          rows: {
            orderBy: {
              originalFileName: 'asc',
            },
          },
        },
      });

    if (!batch) {
      throw new NotFoundException(
        'Agreement import batch not found',
      );
    }

    return {
      success: true,
      data: batch,
    };
  }

  private extractInterviewReference(
    fileName: string,
  ) {
    const match = fileName
      .trim()
      .toUpperCase()
      .match(this.interviewReferenceRegex);

    return match?.[0] ?? null;
  }

  private async markInvalid(
    rowId: string,
    errorCode: string,
    errorMessage: string,
  ) {
    await this.prisma.agreementImportRow.update({
      where: {
        id: rowId,
      },
      data: {
        status: AgreementImportRowStatus.INVALID,
        errorCode,
        errorMessage,
      },
    });
  }

  private async recalculateBatch(
    batchId: string,
  ) {
    const rows =
      await this.prisma.agreementImportRow.findMany({
        where: {
          batchId,
        },
      });

    const matchedFiles = rows.filter(
      (row) =>
        row.status ===
        AgreementImportRowStatus.MATCHED,
    ).length;

    const unmatchedFiles = rows.filter(
      (row) =>
        row.status ===
        AgreementImportRowStatus.UNMATCHED,
    ).length;

    const invalidFiles = rows.filter(
      (row) =>
        row.status ===
        AgreementImportRowStatus.INVALID,
    ).length;

    const duplicateFiles = rows.filter(
      (row) =>
        row.status ===
        AgreementImportRowStatus.DUPLICATE,
    ).length;

    const failedFiles = rows.filter(
      (row) =>
        row.status ===
        AgreementImportRowStatus.FAILED,
    ).length;

    const hasExceptions =
      unmatchedFiles +
        invalidFiles +
        duplicateFiles +
        failedFiles >
      0;

    return this.prisma.agreementImportBatch.update({
      where: {
        id: batchId,
      },
      data: {
        matchedFiles,
        unmatchedFiles,
        invalidFiles,
        duplicateFiles,
        failedFiles,
        status: hasExceptions
          ? AgreementImportStatus.COMPLETED_WITH_EXCEPTIONS
          : AgreementImportStatus.COMPLETED,
        completedAt: new Date(),
      },
      include: {
        rows: {
          orderBy: {
            originalFileName: 'asc',
          },
        },
      },
    });
  }
}