import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompanyAgreementStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { PrivateStorageService } from '../private-storage/private-storage.service';
import { CompleteCompanyAgreementUploadDto } from './dto/complete-company-agreement-upload.dto';
import { RequestCompanyAgreementUploadDto } from './dto/request-company-agreement-upload.dto';
import { VerifyCompanyAgreementDto } from './dto/verify-company-agreement.dto';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class CompanyAgreementService {
  private readonly namespace = 'caretaker-company-agreements';

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  async requestUpload(
    staffUserId: string,
    candidateId: string,
    dto: RequestCompanyAgreementUploadDto,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);

    this.assertAgreementMime(dto.mimeType);

    const current = await this.prisma.companyAgreement.findFirst({
      where: {
        candidateId,
        status: {
          in: [
            CompanyAgreementStatus.MATCHED,
            CompanyAgreementStatus.VERIFIED,
            CompanyAgreementStatus.ACTIVE,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (current) {
      throw new BadRequestException(
        'This candidate already has a current company agreement',
      );
    }

    const storageKey = this.storage.createStorageKey(
      this.namespace,
      candidateId,
      dto.mimeType,
    );

    const upload = await this.storage.createUploadUrl(
      storageKey,
      dto.mimeType,
    );

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_COMPANY_AGREEMENT_UPLOAD_REQUESTED',
        entityType: 'CaretakerCandidate',
        entityId: candidateId,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        metadata: {
          interviewReference: candidate.interviewReference,
          agreementVersion: dto.agreementVersion,
          signedAt: dto.signedAt,
          fileName: dto.fileName,
          mimeType: dto.mimeType,
          fileSize: dto.fileSize,
          storageKey,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      success: true,
      data: {
        candidateId,
        interviewReference: candidate.interviewReference,
        agreementVersion: dto.agreementVersion,
        signedAt: dto.signedAt,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        fileSize: dto.fileSize,
        notes: dto.notes,
        ...upload,
      },
    };
  }

  async completeUpload(
    staffUserId: string,
    candidateId: string,
    request: RequestCompanyAgreementUploadDto,
    dto: CompleteCompanyAgreementUploadDto,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);

    this.assertAgreementMime(dto.mimeType);

    if (request.mimeType !== dto.mimeType) {
      throw new BadRequestException(
        'Completed upload MIME type does not match the requested upload',
      );
    }

    if (request.fileSize !== dto.fileSize) {
      throw new BadRequestException(
        'Completed upload file size does not match the requested upload',
      );
    }

    this.storage.assertNamespace(
      dto.storageKey,
      this.namespace,
      candidateId,
    );

    await this.storage.verifyUploadedObject(
      dto.storageKey,
      dto.mimeType,
      dto.fileSize,
    );

    const existing = await this.prisma.companyAgreement.findFirst({
      where: { storageKey: dto.storageKey },
    });

    if (existing) {
      return { success: true, data: existing };
    }

    const agreement = await this.prisma.companyAgreement.create({
      data: {
        candidateId,
        caretakerId: candidate.convertedCaretakerId ?? undefined,
        interviewReference: candidate.interviewReference,
        agreementType: 'CARETAKER_AGREEMENT',
        agreementVersion: request.agreementVersion.trim(),
        status: CompanyAgreementStatus.MATCHED,
        signedAt: new Date(request.signedAt),
        storageKey: dto.storageKey,
        fileName: request.fileName.trim(),
        mimeType: dto.mimeType,
        fileSize: dto.fileSize,
        uploadedById: staffUserId,
        notes: request.notes?.trim(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_COMPANY_AGREEMENT_UPLOADED',
        entityType: 'CompanyAgreement',
        entityId: agreement.id,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        afterValues: {
          candidateId,
          interviewReference: candidate.interviewReference,
          agreementVersion: agreement.agreementVersion,
          signedAt: agreement.signedAt.toISOString(),
          storageKey: agreement.storageKey,
          status: agreement.status,
        } as Prisma.InputJsonValue,
      },
    });

    return { success: true, data: agreement };
  }

  async listCandidateAgreements(candidateId: string) {
    await this.requireCandidate(candidateId);

    return {
      success: true,
      data: await this.prisma.companyAgreement.findMany({
        where: { candidateId },
        orderBy: [
          { signedAt: 'desc' },
          { createdAt: 'desc' },
        ],
      }),
    };
  }

  async verifyAgreement(
    staffUserId: string,
    candidateId: string,
    agreementId: string,
    dto: VerifyCompanyAgreementDto,
    metadata: RequestMetadata,
  ) {
    const agreement = await this.prisma.companyAgreement.findFirst({
      where: {
        id: agreementId,
        candidateId,
      },
    });

    if (!agreement) {
      throw new NotFoundException('Company agreement not found');
    }

    if (
      agreement.status === CompanyAgreementStatus.SUPERSEDED ||
      agreement.status === CompanyAgreementStatus.TERMINATED
    ) {
      throw new BadRequestException(
        'A superseded or terminated agreement cannot be verified',
      );
    }

    if (
      agreement.status === CompanyAgreementStatus.VERIFIED ||
      agreement.status === CompanyAgreementStatus.ACTIVE
    ) {
      return { success: true, data: agreement };
    }

    await this.storage.verifyUploadedObject(
      agreement.storageKey,
      agreement.mimeType ?? undefined,
      agreement.fileSize ?? undefined,
    );

    const updated = await this.prisma.companyAgreement.update({
      where: { id: agreement.id },
      data: {
        status: CompanyAgreementStatus.VERIFIED,
        verifiedById: staffUserId,
        verifiedAt: new Date(),
        notes: dto.notes?.trim() || agreement.notes,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_COMPANY_AGREEMENT_VERIFIED',
        entityType: 'CompanyAgreement',
        entityId: agreement.id,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        beforeValues: {
          status: agreement.status,
          verifiedById: agreement.verifiedById,
          verifiedAt: agreement.verifiedAt?.toISOString() ?? null,
        } as Prisma.InputJsonValue,
        afterValues: {
          status: updated.status,
          verifiedById: updated.verifiedById,
          verifiedAt: updated.verifiedAt?.toISOString() ?? null,
        } as Prisma.InputJsonValue,
      },
    });

    return { success: true, data: updated };
  }

  async downloadAgreement(
    candidateId: string,
    agreementId: string,
  ) {
    const agreement = await this.prisma.companyAgreement.findFirst({
      where: {
        id: agreementId,
        candidateId,
      },
    });

    if (!agreement) {
      throw new NotFoundException('Company agreement not found');
    }

    return {
      success: true,
      data: {
        agreementId: agreement.id,
        fileName: agreement.fileName,
        ...(await this.storage.createDownloadUrl(agreement.storageKey)),
      },
    };
  }

  private async requireCandidate(candidateId: string) {
    const candidate = await this.prisma.caretakerCandidate.findUnique({
      where: { id: candidateId },
      select: {
        id: true,
        interviewReference: true,
        convertedCaretakerId: true,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Caretaker candidate not found');
    }

    return candidate;
  }

  private assertAgreementMime(mimeType: string) {
    if (mimeType.toLowerCase() !== 'application/pdf') {
      throw new BadRequestException(
        'Caretake company agreements must be uploaded as PDF files',
      );
    }
  }
}
