import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  ConfigService,
} from '@nestjs/config';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  getSignedUrl,
} from '@aws-sdk/s3-request-presigner';
import {
  randomUUID,
} from 'crypto';

@Injectable()
export class PrivateStorageService
  implements OnModuleDestroy
{
  private readonly client:
    S3Client;

  private readonly bucket:
    string;

  private readonly uploadTtlSeconds =
    10 * 60;

  private readonly downloadTtlSeconds =
    5 * 60;

  constructor(
    private readonly config:
      ConfigService,
  ) {
    const accountId =
      this.config.get<string>(
        'R2_ACCOUNT_ID',
      );
    const accessKeyId =
      this.config.get<string>(
        'R2_ACCESS_KEY_ID',
      );
    const secretAccessKey =
      this.config.get<string>(
        'R2_SECRET_ACCESS_KEY',
      );
    const bucket =
      this.config.get<string>(
        'R2_PRIVATE_BUCKET',
      );

    if (
      !accountId ||
      !accessKeyId ||
      !secretAccessKey ||
      !bucket
    ) {
      throw new Error(
        'R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_PRIVATE_BUCKET are required',
      );
    }

    this.bucket =
      bucket;

    this.client =
      new S3Client({
        region:
          'auto',
        endpoint:
          `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
  }

  onModuleDestroy() {
    this.client.destroy();
  }

  createStorageKey(
    namespace: string,
    ownerId: string,
    mimeType: string,
  ) {
    const extension =
      this.extensionForMime(
        mimeType,
      );

    return [
      namespace,
      this.safeSegment(
        ownerId,
      ),
      new Date()
        .toISOString()
        .slice(
          0,
          10,
        ),
      `${randomUUID()}${extension}`,
    ].join('/');
  }

  async createUploadUrl(
    storageKey: string,
    mimeType: string,
  ) {
    this.assertSafeKey(
      storageKey,
    );

    const command =
      new PutObjectCommand({
        Bucket:
          this.bucket,
        Key:
          storageKey,
        ContentType:
          mimeType,
      });

    const uploadUrl =
      await getSignedUrl(
        this.client,
        command,
        {
          expiresIn:
            this.uploadTtlSeconds,
          signableHeaders:
            new Set([
              'content-type',
            ]),
        },
      );

    return {
      storageKey,
      uploadUrl,
      method:
        'PUT',
      requiredHeaders: {
        'Content-Type':
          mimeType,
      },
      expiresInSeconds:
        this.uploadTtlSeconds,
    };
  }

  async createDownloadUrl(
    storageKey: string,
  ) {
    this.assertSafeKey(
      storageKey,
    );

    await this.assertObjectExists(
      storageKey,
    );

    const downloadUrl =
      await getSignedUrl(
        this.client,
        new GetObjectCommand({
          Bucket:
            this.bucket,
          Key:
            storageKey,
        }),
        {
          expiresIn:
            this.downloadTtlSeconds,
        },
      );

    return {
      downloadUrl,
      expiresInSeconds:
        this.downloadTtlSeconds,
    };
  }

  async verifyUploadedObject(
    storageKey: string,
    expectedMimeType?: string,
    expectedFileSize?: number,
  ) {
    this.assertSafeKey(
      storageKey,
    );

    let head;

    try {
      head =
        await this.client.send(
          new HeadObjectCommand({
            Bucket:
              this.bucket,
            Key:
              storageKey,
          }),
        );
    } catch {
      throw new NotFoundException(
        'Uploaded object was not found',
      );
    }

    if (
      expectedFileSize &&
      head.ContentLength !==
        expectedFileSize
    ) {
      throw new BadRequestException(
        'Uploaded file size does not match the declared size',
      );
    }

    if (
      expectedMimeType &&
      head.ContentType &&
      head.ContentType.toLowerCase() !==
        expectedMimeType.toLowerCase()
    ) {
      throw new BadRequestException(
        'Uploaded content type does not match the declared content type',
      );
    }

    return {
      fileSize:
        head.ContentLength ??
        null,
      mimeType:
        head.ContentType ??
        null,
      etag:
        head.ETag ??
        null,
    };
  }

  assertNamespace(
    storageKey: string,
    namespace: string,
    ownerId: string,
  ) {
    const prefix =
      `${namespace}/${this.safeSegment(ownerId)}/`;

    if (
      !storageKey.startsWith(
        prefix,
      )
    ) {
      throw new BadRequestException(
        'Invalid storage key for this resource',
      );
    }
  }

  private async assertObjectExists(
    storageKey: string,
  ) {
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket:
            this.bucket,
          Key:
            storageKey,
        }),
      );
    } catch {
      throw new NotFoundException(
        'Stored file was not found',
      );
    }
  }

  private assertSafeKey(
    storageKey: string,
  ) {
    if (
      !storageKey ||
      storageKey.includes(
        '..',
      ) ||
      storageKey.startsWith(
        '/',
      ) ||
      storageKey.length >
        1000
    ) {
      throw new BadRequestException(
        'Invalid storage key',
      );
    }
  }

  private safeSegment(
    value: string,
  ) {
    return value.replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );
  }

  private extensionForMime(
    mimeType: string,
  ) {
    const extensions: Record<
      string,
      string
    > = {
      'image/jpeg':
        '.jpg',
      'image/png':
        '.png',
      'image/webp':
        '.webp',
      'application/pdf':
        '.pdf',
      'text/plain':
        '.txt',
    };

    return extensions[
      mimeType.toLowerCase()
    ] ?? '';
  }
}
