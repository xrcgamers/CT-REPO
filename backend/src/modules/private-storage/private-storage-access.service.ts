import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EvidencePolicy,
  EvidenceUploadStatus,
  Prisma,
  Role,
  SessionEventType,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  CompleteSafetyEvidenceDto,
} from './dto/complete-safety-evidence.dto';
import {
  CreateSessionEvidenceUploadDto,
} from './dto/create-session-evidence-upload.dto';
import {
  RequestUploadDto,
} from './dto/request-upload.dto';
import {
  PrivateStorageService,
} from './private-storage.service';

@Injectable()
export class PrivateStorageAccessService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly storage:
      PrivateStorageService,
  ) {}

  async createCaretakerDocumentUpload(
    caretakerId: string,
    dto: RequestUploadDto,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id:
            caretakerId,
        },
        select: {
          id:
            true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker not found',
      );
    }

    this.assertAllowedSensitiveMime(
      dto.mimeType,
    );

    const storageKey =
      this.storage.createStorageKey(
        'caretaker-documents',
        caretakerId,
        dto.mimeType,
      );

    return {
      success: true,
      data:
        await this.storage.createUploadUrl(
          storageKey,
          dto.mimeType,
        ),
    };
  }

  async caretakerDocumentDownload(
    caretakerId: string,
    documentId: string,
  ) {
    const document =
      await this.prisma.caretakerDocument.findFirst({
        where: {
          id:
            documentId,
          caretakerId,
        },
      });

    if (!document) {
      throw new NotFoundException(
        'Caretaker document not found',
      );
    }

    return {
      success: true,
      data:
        await this.storage.createDownloadUrl(
          document.storageKey,
        ),
    };
  }

  async createSessionEvidenceUpload(
    userId: string,
    role: Role,
    sessionId: string,
    dto: CreateSessionEvidenceUploadDto,
  ) {
    const session =
      await this.requireSessionParticipant(
        userId,
        role,
        sessionId,
      );

    if (
      dto.policy ===
      EvidencePolicy.PROHIBITED
    ) {
      throw new BadRequestException(
        'Evidence upload is prohibited for this activity',
      );
    }

    this.assertAllowedEvidenceMime(
      dto.mimeType,
    );

    if (
      dto.activityId
    ) {
      const activity =
        await this.prisma.sessionActivity.findFirst({
          where: {
            id:
              dto.activityId,
            sessionId,
          },
          select: {
            id:
              true,
          },
        });

      if (!activity) {
        throw new BadRequestException(
          'Activity does not belong to this session',
        );
      }
    }

    const storageKey =
      this.storage.createStorageKey(
        'session-evidence',
        sessionId,
        dto.mimeType,
      );

    const evidence =
      await this.prisma.evidence.create({
        data: {
          sessionId,
          activityId:
            dto.activityId,
          uploadedById:
            userId,
          type:
            dto.type,
          policy:
            dto.policy ??
            EvidencePolicy.OPTIONAL,
          uploadStatus:
            EvidenceUploadStatus.PENDING_UPLOAD,
          storageKey,
          mimeType:
            dto.mimeType,
          fileSize:
            dto.fileSize,
          capturedAt:
            dto.capturedAt
              ? new Date(
                  dto.capturedAt,
                )
              : undefined,
        },
      });

    return {
      success: true,
      data: {
        evidenceId:
          evidence.id,
        ...(
          await this.storage.createUploadUrl(
            storageKey,
            dto.mimeType,
          )
        ),
      },
    };
  }

  async completeSessionEvidence(
    userId: string,
    role: Role,
    evidenceId: string,
  ) {
    const evidence =
      await this.prisma.evidence.findUnique({
        where: {
          id:
            evidenceId,
        },
      });

    if (
      !evidence ||
      !evidence.storageKey
    ) {
      throw new NotFoundException(
        'Evidence upload not found',
      );
    }

    await this.requireSessionParticipant(
      userId,
      role,
      evidence.sessionId,
    );

    if (
      evidence.uploadedById !==
      userId
    ) {
      throw new ForbiddenException(
        'Only the uploader can complete this evidence upload',
      );
    }

    if (
      evidence.uploadStatus ===
      EvidenceUploadStatus.UPLOADED
    ) {
      return {
        success: true,
        data:
          evidence,
      };
    }

    await this.storage.verifyUploadedObject(
      evidence.storageKey,
      evidence.mimeType ??
        undefined,
      evidence.fileSize ??
        undefined,
    );

    const updated =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          const row =
            await tx.evidence.update({
              where: {
                id:
                  evidence.id,
              },
              data: {
                uploadStatus:
                  EvidenceUploadStatus.UPLOADED,
                uploadedAt:
                  new Date(),
              },
            });

          await tx.sessionEvent.create({
            data: {
              sessionId:
                evidence.sessionId,
              type:
                SessionEventType.EVIDENCE_ATTACHED,
              actorId:
                userId,
              occurredAt:
                new Date(),
              metadata: {
                evidenceId:
                  evidence.id,
                activityId:
                  evidence.activityId,
              } as Prisma.InputJsonValue,
            },
          });

          return row;
        },
      );

    return {
      success: true,
      data:
        updated,
    };
  }

  async sessionEvidenceDownload(
    userId: string,
    role: Role,
    evidenceId: string,
  ) {
    const evidence =
      await this.prisma.evidence.findUnique({
        where: {
          id:
            evidenceId,
        },
      });

    if (
      !evidence ||
      !evidence.storageKey ||
      evidence.uploadStatus !==
        EvidenceUploadStatus.UPLOADED
    ) {
      throw new NotFoundException(
        'Evidence not found',
      );
    }

    await this.requireSessionParticipant(
      userId,
      role,
      evidence.sessionId,
    );

    return {
      success: true,
      data:
        await this.storage.createDownloadUrl(
          evidence.storageKey,
        ),
    };
  }

  async createComplaintEvidenceUpload(
    userId: string,
    role: Role,
    complaintId: string,
    dto: RequestUploadDto,
  ) {
    await this.requireComplaintParticipant(
      userId,
      role,
      complaintId,
    );

    this.assertAllowedEvidenceMime(
      dto.mimeType,
    );

    const storageKey =
      this.storage.createStorageKey(
        'complaint-evidence',
        complaintId,
        dto.mimeType,
      );

    return {
      success: true,
      data:
        await this.storage.createUploadUrl(
          storageKey,
          dto.mimeType,
        ),
    };
  }

  async completeComplaintEvidence(
    userId: string,
    role: Role,
    complaintId: string,
    dto: CompleteSafetyEvidenceDto,
  ) {
    await this.requireComplaintParticipant(
      userId,
      role,
      complaintId,
    );

    this.storage.assertNamespace(
      dto.storageKey,
      'complaint-evidence',
      complaintId,
    );

    await this.storage.verifyUploadedObject(
      dto.storageKey,
      dto.mimeType,
      dto.fileSize,
    );

    const evidence =
      await this.prisma.complaintEvidence.create({
        data: {
          complaintId,
          uploadedById:
            userId,
          storageKey:
            dto.storageKey,
          fileName:
            dto.fileName.trim(),
          mimeType:
            dto.mimeType,
          fileSize:
            dto.fileSize,
        },
      });

    return {
      success: true,
      data:
        evidence,
    };
  }

  async complaintEvidenceDownload(
    userId: string,
    role: Role,
    evidenceId: string,
  ) {
    const evidence =
      await this.prisma.complaintEvidence.findUnique({
        where: {
          id:
            evidenceId,
        },
      });

    if (!evidence) {
      throw new NotFoundException(
        'Complaint evidence not found',
      );
    }

    await this.requireComplaintParticipant(
      userId,
      role,
      evidence.complaintId,
    );

    return {
      success: true,
      data:
        await this.storage.createDownloadUrl(
          evidence.storageKey,
        ),
    };
  }

  async createIncidentEvidenceUpload(
    userId: string,
    role: Role,
    incidentId: string,
    dto: RequestUploadDto,
  ) {
    await this.requireIncidentParticipant(
      userId,
      role,
      incidentId,
    );

    this.assertAllowedEvidenceMime(
      dto.mimeType,
    );

    const storageKey =
      this.storage.createStorageKey(
        'incident-evidence',
        incidentId,
        dto.mimeType,
      );

    return {
      success: true,
      data:
        await this.storage.createUploadUrl(
          storageKey,
          dto.mimeType,
        ),
    };
  }

  async completeIncidentEvidence(
    userId: string,
    role: Role,
    incidentId: string,
    dto: CompleteSafetyEvidenceDto,
  ) {
    await this.requireIncidentParticipant(
      userId,
      role,
      incidentId,
    );

    this.storage.assertNamespace(
      dto.storageKey,
      'incident-evidence',
      incidentId,
    );

    await this.storage.verifyUploadedObject(
      dto.storageKey,
      dto.mimeType,
      dto.fileSize,
    );

    const evidence =
      await this.prisma.incidentEvidence.create({
        data: {
          incidentId,
          uploadedById:
            userId,
          storageKey:
            dto.storageKey,
          fileName:
            dto.fileName.trim(),
          mimeType:
            dto.mimeType,
          fileSize:
            dto.fileSize,
        },
      });

    return {
      success: true,
      data:
        evidence,
    };
  }

  async incidentEvidenceDownload(
    userId: string,
    role: Role,
    evidenceId: string,
  ) {
    const evidence =
      await this.prisma.incidentEvidence.findUnique({
        where: {
          id:
            evidenceId,
        },
      });

    if (!evidence) {
      throw new NotFoundException(
        'Incident evidence not found',
      );
    }

    await this.requireIncidentParticipant(
      userId,
      role,
      evidence.incidentId,
    );

    return {
      success: true,
      data:
        await this.storage.createDownloadUrl(
          evidence.storageKey,
        ),
    };
  }

  private async requireSessionParticipant(
    userId: string,
    role: Role,
    sessionId: string,
  ) {
    const session =
      await this.prisma.session.findUnique({
        where: {
          id:
            sessionId,
        },
        select: {
          id:
            true,
          clientId:
            true,
          caretakerId:
            true,
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Session not found',
      );
    }

    if (
      role ===
      Role.CLIENT
    ) {
      if (
        session.clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'Session access denied',
        );
      }

      return session;
    }

    if (
      role ===
      Role.CARETAKER
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            userId,
          },
          select: {
            id:
              true,
          },
        });

      if (
        !caretaker ||
        caretaker.id !==
          session.caretakerId
      ) {
        throw new ForbiddenException(
          'Session access denied',
        );
      }

      return session;
    }

    throw new ForbiddenException(
      'Mobile participant access required',
    );
  }

  private async requireComplaintParticipant(
    userId: string,
    role: Role,
    complaintId: string,
  ) {
    const complaint =
      await this.prisma.complaint.findUnique({
        where: {
          id:
            complaintId,
        },
        select: {
          id:
            true,
          complainantId:
            true,
          caretakerId:
            true,
        },
      });

    if (!complaint) {
      throw new NotFoundException(
        'Complaint not found',
      );
    }

    if (
      complaint.complainantId ===
      userId
    ) {
      return complaint;
    }

    if (
      role ===
        Role.CARETAKER &&
      complaint.caretakerId
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            userId,
          },
          select: {
            id:
              true,
          },
        });

      if (
        caretaker?.id ===
        complaint.caretakerId
      ) {
        return complaint;
      }
    }

    throw new ForbiddenException(
      'Complaint evidence access denied',
    );
  }

  private async requireIncidentParticipant(
    userId: string,
    role: Role,
    incidentId: string,
  ) {
    const incident =
      await this.prisma.incident.findUnique({
        where: {
          id:
            incidentId,
        },
        select: {
          id:
            true,
          reporterId:
            true,
          clientId:
            true,
          caretakerId:
            true,
        },
      });

    if (!incident) {
      throw new NotFoundException(
        'Incident not found',
      );
    }

    if (
      incident.reporterId ===
        userId ||
      incident.clientId ===
        userId
    ) {
      return incident;
    }

    if (
      role ===
        Role.CARETAKER &&
      incident.caretakerId
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            userId,
          },
          select: {
            id:
              true,
          },
        });

      if (
        caretaker?.id ===
        incident.caretakerId
      ) {
        return incident;
      }
    }

    throw new ForbiddenException(
      'Incident evidence access denied',
    );
  }

  private assertAllowedSensitiveMime(
    mimeType: string,
  ) {
    const allowed =
      new Set([
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
      ]);

    if (
      !allowed.has(
        mimeType.toLowerCase(),
      )
    ) {
      throw new BadRequestException(
        'Only JPEG, PNG, WEBP and PDF files are allowed',
      );
    }
  }

  private assertAllowedEvidenceMime(
    mimeType: string,
  ) {
    this.assertAllowedSensitiveMime(
      mimeType,
    );
  }
}
