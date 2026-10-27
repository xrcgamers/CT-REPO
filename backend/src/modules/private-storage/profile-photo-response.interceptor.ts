import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';

import {
  Observable,
  from,
} from 'rxjs';

import {
  mergeMap,
} from 'rxjs/operators';

import {
  PrivateStorageService,
} from './private-storage.service';

@Injectable()
export class ProfilePhotoResponseInterceptor
  implements NestInterceptor {
  private readonly namespace =
    'caretaker-profile-photos';

  private readonly prefix =
    `${this.namespace}/`;

  constructor(
    private readonly storage:
      PrivateStorageService,
  ) {}

  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(
      mergeMap(
        value =>
          from(
            this.walk(
              value,
              new Map<
                string,
                Promise<string | null>
              >(),
              new WeakSet<object>(),
            ),
          ),
      ),
    );
  }

  private async walk(
    value: unknown,
    cache: Map<
      string,
      Promise<string | null>
    >,
    seen: WeakSet<object>,
  ): Promise<unknown> {
    if (
      value === null ||
      value === undefined ||
      value instanceof Date ||
      Buffer.isBuffer(value)
    ) {
      return value;
    }

    if (Array.isArray(value)) {
      await Promise.all(
        value.map(
          async (item, index) => {
            value[index] =
              await this.walk(
                item,
                cache,
                seen,
              );
          },
        ),
      );

      return value;
    }

    if (typeof value !== 'object') {
      return value;
    }

    const prototype =
      Object.getPrototypeOf(value);

    if (
      prototype !== Object.prototype &&
      prototype !== null
    ) {
      return value;
    }

    const object =
      value as Record<string, unknown>;

    if (seen.has(object)) {
      return value;
    }

    seen.add(object);

    await Promise.all(
      Object.keys(object).map(
        async key => {
          const current = object[key];

          if (
            key === 'profilePhoto' &&
            typeof current === 'string'
          ) {
            object[key] =
              await this.resolvePhoto(
                current,
                cache,
              );
            return;
          }

          object[key] =
            await this.walk(
              current,
              cache,
              seen,
            );
        },
      ),
    );

    return object;
  }

  private async resolvePhoto(
    value: string,
    cache: Map<
      string,
      Promise<string | null>
    >,
  ) {
    const clean = value.trim();

    if (!clean) return null;

    if (/^https?:\/\//i.test(clean)) {
      return clean;
    }

    if (!clean.startsWith(this.prefix)) {
      return clean;
    }

    let pending = cache.get(clean);

    if (!pending) {
      pending = this.signSafely(clean);
      cache.set(clean, pending);
    }

    return pending;
  }

  private async signSafely(
    storageKey: string,
  ) {
    try {
      const ownerId =
        storageKey.split('/')[1];

      if (!ownerId) return null;

      this.storage.assertNamespace(
        storageKey,
        this.namespace,
        ownerId,
      );

      return (
        await this.storage.createDownloadUrl(
          storageKey,
        )
      ).downloadUrl;
    } catch {
      return null;
    }
  }
}
