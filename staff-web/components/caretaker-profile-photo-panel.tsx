'use client';

import {
  ChangeEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  caretakerIntakeApi,
  uploadCaretakerProfilePhotoFile,
} from '@/lib/caretaker-intake-api';

type PhotoState = {
  caretakerId: string;
  hasPhoto: boolean;
  profilePhoto?: string | null;
  operationalStatus: string;
  activationReady: boolean;
};

const ALLOWED =
  new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
  ]);

const MAX_BYTES =
  5 * 1024 * 1024;

export function CaretakerProfilePhotoPanel({
  caretakerId,
  operationalStatus,
  onChanged,
}: {
  caretakerId: string;
  operationalStatus: string;
  onChanged?: () =>
    void |
    Promise<void>;
}) {
  const [photo, setPhoto] =
    useState<PhotoState | null>(null);
  const [loading, setLoading] =
    useState(true);
  const [busy, setBusy] =
    useState('');
  const [message, setMessage] =
    useState('');
  const [error, setError] =
    useState('');

  const load =
    useCallback(async () => {
      setLoading(true);
      setError('');

      try {
        const result =
          await caretakerIntakeApi
            .getProfilePhoto(
              caretakerId,
            );

        setPhoto(
          result?.data ?? null,
        );
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load profile photo.',
        );
      } finally {
        setLoading(false);
      }
    }, [caretakerId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function chooseFile(
    event:
      ChangeEvent<HTMLInputElement>,
  ) {
    const file =
      event.target.files?.[0];

    event.target.value = '';

    if (!file) return;

    if (!ALLOWED.has(file.type)) {
      setError(
        'Choose a JPEG, PNG or WEBP image.',
      );
      return;
    }

    if (file.size > MAX_BYTES) {
      setError(
        'Profile photo must be no larger than 5 MB.',
      );
      return;
    }

    setBusy('upload');
    setMessage('');
    setError('');

    try {
      const requested =
        await caretakerIntakeApi
          .requestProfilePhotoUpload(
            caretakerId,
            {
              mimeType: file.type,
              fileSize: file.size,
              fileName: file.name,
            },
          );

      const upload =
        requested?.data;

      if (
        !upload?.uploadUrl ||
        !upload?.storageKey
      ) {
        throw new Error(
          'No upload destination was returned.',
        );
      }

      await uploadCaretakerProfilePhotoFile(
        upload.uploadUrl,
        file,
        upload.requiredHeaders,
      );

      await caretakerIntakeApi
        .completeProfilePhotoUpload(
          caretakerId,
          {
            mimeType: file.type,
            fileSize: file.size,
            fileName: file.name,
            storageKey:
              upload.storageKey,
          },
        );

      setMessage(
        photo?.hasPhoto
          ? 'Caretaker profile photo changed.'
          : 'Caretaker profile photo added.',
      );

      await load();
      await onChanged?.();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Profile photo could not be saved. Check that CareTake private storage is configured with real Cloudflare R2 credentials.',
      );
    } finally {
      setBusy('');
    }
  }

  async function remove() {
    if (
      busy ||
      !photo?.hasPhoto
    ) {
      return;
    }

    const warning =
      operationalStatus === 'ACTIVE'
        ? 'Remove this photo? The already-active caretaker will remain active.'
        : 'Remove this photo? Activation will remain blocked until another photo is added.';

    if (!window.confirm(warning)) {
      return;
    }

    setBusy('remove');
    setMessage('');
    setError('');

    try {
      const result =
        await caretakerIntakeApi
          .removeProfilePhoto(
            caretakerId,
          );

      setMessage(
        result?.message ??
        'Profile photo removed.',
      );

      await load();
      await onChanged?.();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Profile photo could not be removed.',
      );
    } finally {
      setBusy('');
    }
  }

  const incomplete =
    operationalStatus ===
    'INCOMPLETE_ACTIVATION';

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Profile photo</h2>
          <p className="muted">
            Managed by CareTake staff. This photo is shown to clients and the caretaker.
          </p>
        </div>

        {incomplete ? (
          <span className="count-pill">
            {photo?.hasPhoto
              ? 'Photo ready'
              : 'Photo required'}
          </span>
        ) : null}
      </div>

      {loading ? (
        <p className="muted">
          Loading photo...
        </p>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              gap: 20,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            {photo?.profilePhoto ? (
              <img
                src={photo.profilePhoto}
                alt="Caretaker profile"
                width={140}
                height={140}
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border:
                    '1px solid #d1d5db',
                }}
              />
            ) : (
              <div
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: '50%',
                  border:
                    '1px dashed #9ca3af',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <span className="muted">
                  No photo
                </span>
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gap: 10,
              }}
            >
              <label
                className="primary-button"
                style={{
                  cursor:
                    busy
                      ? 'not-allowed'
                      : 'pointer',
                  opacity:
                    busy
                      ? 0.65
                      : 1,
                }}
              >
                {busy === 'upload'
                  ? 'Uploading...'
                  : photo?.hasPhoto
                    ? 'Change photo'
                    : 'Add profile photo'}

                <input
                  hidden
                  disabled={Boolean(busy)}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={chooseFile}
                />
              </label>

              {photo?.hasPhoto ? (
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void remove()
                  }
                >
                  {busy === 'remove'
                    ? 'Removing...'
                    : 'Remove photo'}
                </button>
              ) : null}
            </div>
          </div>

          <p className="muted">
            JPEG, PNG or WEBP. Maximum 5 MB.
          </p>

          {incomplete &&
          !photo?.hasPhoto ? (
            <p role="status">
              This caretaker cannot complete account activation until a CareTake manager or admin adds a profile photo.
            </p>
          ) : null}

          {message ? (
            <p role="status">
              {message}
            </p>
          ) : null}

          {error ? (
            <p role="alert">
              {error}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
