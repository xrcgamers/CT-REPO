import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  CaretakerStatus,
  Prisma,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  PrivateStorageService,
} from '../private-storage/private-storage.service';

import {
  CompleteCaretakerProfilePhotoUploadDto,
  RequestCaretakerProfilePhotoUploadDto,
} from './dto/caretaker-profile-photo.dto';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class CaretakerProfilePhotoService {
  private readonly namespace =
    'caretaker-profile-photos';

  private readonly allowedMimeTypes =
    new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
    ]);

  private readonly maxFileSize =
    5 * 1024 * 1024;

  constructor(
    private readonly prisma:
      PrismaService,
    private readonly storage:
      PrivateStorageService,
  ) {}

  async get(caretakerId: string) {
    const caretaker =
      await this.requireCaretaker(caretakerId);

    const stored =
      caretaker.user.profilePhoto?.trim() ?? '';

    let profilePhoto: string | null = null;

    if (stored) {
      if (/^https?:\/\//i.test(stored)) {
        profilePhoto = stored;
      } else {
        try {
          this.storage.assertNamespace(
            stored,
            this.namespace,
            caretaker.userId,
          );

          profilePhoto =
            (
              await this.storage.createDownloadUrl(
                stored,
              )
            ).downloadUrl;
        } catch {
          profilePhoto = null;
        }
      }
    }

    return {
      success: true,
      data: {
        caretakerId,
        hasPhoto: Boolean(stored),
        profilePhoto,
        operationalStatus:
          caretaker.operationalStatus,
        activationReady:
          Boolean(stored),
      },
    };
  }

  async requestUpload(
    staffUserId: string,
    caretakerId: string,
    dto: RequestCaretakerProfilePhotoUploadDto,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretaker(caretakerId);

    this.assertUpload(dto.mimeType, dto.fileSize);

    const storageKey =
      this.storage.createStorageKey(
        this.namespace,
        caretaker.userId,
        dto.mimeType,
      );

    const upload =
      await this.storage.createUploadUrl(
        storageKey,
        dto.mimeType,
      );

    await this.audit(
      staffUserId,
      'CT_PROFILE_PHOTO_UPLOAD_REQUESTED',
      caretaker.id,
      metadata,
      undefined,
      {
        storageKey,
        mimeType: dto.mimeType,
        fileSize: dto.fileSize,
      },
    );

    return {
      success: true,
      data: upload,
    };
  }

  async completeUpload(
    staffUserId: string,
    caretakerId: string,
    dto: CompleteCaretakerProfilePhotoUploadDto,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretaker(caretakerId);

    this.assertUpload(dto.mimeType, dto.fileSize);

    this.storage.assertNamespace(
      dto.storageKey,
      this.namespace,
      caretaker.userId,
    );

    await this.storage.verifyUploadedObject(
      dto.storageKey,
      dto.mimeType,
      dto.fileSize,
    );

    const previous =
      caretaker.user.profilePhoto ?? null;

    await this.prisma.$transaction(
      async tx => {
        await tx.user.update({
          where: {
            id: caretaker.userId,
          },
          data: {
            profilePhoto: dto.storageKey,
          },
        });

        const actor =
          await tx.user.findUnique({
            where: {
              id: staffUserId,
            },
            select: {
              role: true,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            actorRole: actor?.role,
            action: previous
              ? 'CT_PROFILE_PHOTO_CHANGED'
              : 'CT_PROFILE_PHOTO_ADDED',
            entityType:
              'CaretakerProfile',
            entityId:
              caretaker.id,
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              hadPhoto:
                Boolean(previous),
            } as Prisma.InputJsonValue,
            afterValues: {
              storageKey:
                dto.storageKey,
              mimeType:
                dto.mimeType,
              fileSize:
                dto.fileSize,
            } as Prisma.InputJsonValue,
          },
        });
      },
    );

    return this.get(caretakerId);
  }

  async remove(
    staffUserId: string,
    caretakerId: string,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretaker(caretakerId);

    if (!caretaker.user.profilePhoto) {
      return {
        success: true,
        idempotent: true,
        message:
          'Profile photo is already empty.',
      };
    }

    await this.prisma.$transaction(
      async tx => {
        await tx.user.update({
          where: {
            id: caretaker.userId,
          },
          data: {
            profilePhoto: null,
          },
        });

        const actor =
          await tx.user.findUnique({
            where: {
              id: staffUserId,
            },
            select: {
              role: true,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            actorRole: actor?.role,
            action:
              'CT_PROFILE_PHOTO_REMOVED',
            entityType:
              'CaretakerProfile',
            entityId:
              caretaker.id,
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              hadPhoto: true,
            } as Prisma.InputJsonValue,
            afterValues: {
              hadPhoto: false,
              operationalStatus:
                caretaker.operationalStatus,
            } as Prisma.InputJsonValue,
          },
        });
      },
    );

    return {
      success: true,
      message:
        caretaker.operationalStatus ===
        CaretakerStatus.ACTIVE
          ? 'Photo removed. The already-active caretaker remains active.'
          : 'Photo removed. A photo is required before activation.',
      data: {
        caretakerId,
        hasPhoto: false,
        profilePhoto: null,
        operationalStatus:
          caretaker.operationalStatus,
        activationReady: false,
      },
    };
  }

  private async requireCaretaker(
    caretakerId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id: caretakerId,
        },
        include: {
          user: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker not found',
      );
    }

    return caretaker;
  }

  private assertUpload(
    mimeType: string,
    fileSize: number,
  ) {
    const normalized =
      mimeType.trim().toLowerCase();

    if (!this.allowedMimeTypes.has(normalized)) {
      throw new BadRequestException({
        code:
          'CARETAKER_PROFILE_PHOTO_TYPE_INVALID',
        message:
          'Caretaker profile photos must be JPEG, PNG or WEBP.',
      });
    }

    if (
      !Number.isInteger(fileSize) ||
      fileSize <= 0 ||
      fileSize > this.maxFileSize
    ) {
      throw new BadRequestException({
        code:
          'CARETAKER_PROFILE_PHOTO_SIZE_INVALID',
        message:
          'Caretaker profile photos must be no larger than 5 MB.',
      });
    }
  }

  private async audit(
    actorId: string,
    action: string,
    caretakerId: string,
    metadata: RequestMetadata,
    beforeValues?: Record<string, unknown>,
    afterValues?: Record<string, unknown>,
  ) {
    const actor =
      await this.prisma.user.findUnique({
        where: {
          id: actorId,
        },
        select: {
          role: true,
        },
      });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        actorRole:
          actor?.role,
        action,
        entityType:
          'CaretakerProfile',
        entityId:
          caretakerId,
        ipAddress:
          metadata.ipAddress,
        userAgent:
          metadata.userAgent,
        beforeValues:
          beforeValues
            ? beforeValues as
                Prisma.InputJsonValue
            : undefined,
        afterValues:
          afterValues
            ? afterValues as
                Prisma.InputJsonValue
            : undefined,
      },
    });
  }
}
