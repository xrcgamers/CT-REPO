import {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { useAuth } from './auth-context';

import type {
  BookingMode,
  ServiceType,
} from '@/types/booking';

const STORAGE_KEY_PREFIX =
  'caretake.client.booking-session.v2';

const LEGACY_STORAGE_KEY_PREFIX =
  'caretake.client.booking-draft.v1';

function safeStorageId(
  value: string,
) {
  return value.replace(
    /[^A-Za-z0-9._-]/g,
    '_',
  );
}

function getStorageKey(
  userId: string,
) {
  return `${STORAGE_KEY_PREFIX}.${safeStorageId(userId)}`;
}

export interface BookingDraft {
  bookingSessionId?: string;
  createdAt?: string;
  updatedAt?: string;
  serviceType?: ServiceType;
  bookingMode?: BookingMode;
  careRecipientId?: string;
  serviceLocationId?: string;
  preferredCaretakerId?: string;
  requestedStartAt?: string;
  requestedDurationHours: number;
  activityNames: string[];
  notes: string;
}

const initialDraft: BookingDraft = {
  requestedDurationHours: 4,
  activityNames: [],
  notes: '',
};

interface BookingDraftContextValue {
  draft: BookingDraft;
  ready: boolean;
  hasDraft: boolean;

  patchDraft(
    values: Partial<BookingDraft>,
  ): void;

  startNewDraft(
    values?: Partial<BookingDraft>,
  ): string;

  resetDraft(): void;

  getResumeRoute():
    | '/(client)/service'
    | '/(client)/booking-when'
    | '/(client)/booking-recipient'
    | '/(client)/booking-location'
    | '/(client)/booking-caretaker';
}

const BookingDraftContext =
  createContext<BookingDraftContextValue | null>(
    null,
  );

export function BookingDraftProvider({
  children,
}: PropsWithChildren) {
  const {
    ready: authReady,
    session,
  } = useAuth();

  const clientId =
    session?.user.role === 'CLIENT'
      ? session.user.id
      : null;

  const [draft, setDraft] =
    useState<BookingDraft>({
      ...initialDraft,
    });

  const [ready, setReady] =
    useState(false);

  /*
   * Restore only after authentication has
   * finished restoring.
   *
   * Each Client gets a separate local draft:
   *
   * caretake.client.booking-draft.v1:<userId>
   *
   * This prevents another Client using the
   * same device from inheriting somebody
   * else's unfinished booking.
   */
  useEffect(() => {
    let mounted = true;

    async function restore() {
      if (!authReady) {
        return;
      }

      /*
       * A logged-out user or non-Client role
       * must never receive a Client booking
       * draft.
       */
      if (!clientId) {
        if (mounted) {
          setDraft({
            ...initialDraft,
          });

          setReady(true);
        }

        return;
      }

      setReady(false);

      try {
        const storageKey =
          getStorageKey(clientId);

        const currentStored =
          await readStoredDraft(
            storageKey,
          );

        const legacyStorageKey =
          `${LEGACY_STORAGE_KEY_PREFIX}.${safeStorageId(clientId)}`;

        const legacyStored =
          currentStored
            ? null
            : await readStoredDraft(
                legacyStorageKey,
              );

        const stored =
          currentStored ?? legacyStored;

        if (!mounted) {
          return;
        }

        if (stored) {
          const now =
            new Date().toISOString();

          setDraft({
            ...initialDraft,
            ...stored,

            bookingSessionId:
              stored.bookingSessionId ??
              createBookingSessionId(),

            createdAt:
              stored.createdAt ?? now,

            updatedAt:
              stored.updatedAt ?? now,

            activityNames:
              Array.isArray(
                stored.activityNames,
              )
                ? stored.activityNames
                : [],

            notes:
              typeof stored.notes ===
              'string'
                ? stored.notes
                : '',
          });

          if (legacyStored) {
            await removeStoredDraft(
              legacyStorageKey,
            );
          }
        } else {
          setDraft({
            ...initialDraft,
          });
        }
      } catch {
        /*
         * Corrupted or inaccessible local
         * storage must never prevent CareTake
         * from opening.
         */
        if (mounted) {
          setDraft({
            ...initialDraft,
          });
        }
      } finally {
        if (mounted) {
          setReady(true);
        }
      }
    }

    void restore();

    return () => {
      mounted = false;
    };
  }, [
    authReady,
    clientId,
  ]);

  /*
   * Persist changes only for an authenticated
   * Client and only after that Client's
   * existing draft has finished restoring.
   *
   * The ready guard is important: without it,
   * the initial blank draft could overwrite
   * the saved draft during application startup.
   */
  useEffect(() => {
    if (
      !authReady ||
      !ready ||
      !clientId
    ) {
      return;
    }

    const storageKey =
      getStorageKey(clientId);

    void writeStoredDraft(
      storageKey,
      draft,
    );
  }, [
    authReady,
    clientId,
    draft,
    ready,
  ]);

  const value =
    useMemo<BookingDraftContextValue>(
      () => ({
        draft,
        ready,

        hasDraft:
          isBookingDraftStarted(
            draft,
          ),

        patchDraft(
          values:
            Partial<BookingDraft>,
        ) {
          /*
           * Booking drafts belong only to
           * authenticated Clients.
           */
          if (!clientId) {
            return;
          }

          setDraft((current) => {
            const now =
              new Date().toISOString();

            return {
              ...current,
              bookingSessionId:
                current.bookingSessionId ??
                createBookingSessionId(),
              createdAt:
                current.createdAt ?? now,
              ...values,
              updatedAt: now,
            };
          });
        },

        startNewDraft(
          values:
            Partial<BookingDraft> = {},
        ) {
          const bookingSessionId =
            createBookingSessionId();

          if (!clientId) {
            return bookingSessionId;
          }

          const now =
            new Date().toISOString();

          setDraft({
            ...initialDraft,
            ...values,
            bookingSessionId,
            createdAt: now,
            updatedAt: now,
          });

          return bookingSessionId;
        },

        resetDraft() {
          setDraft({
            ...initialDraft,
          });

          if (!clientId) {
            return;
          }

          const storageKey =
            getStorageKey(clientId);

          void removeStoredDraft(
            storageKey,
          );

          void removeStoredDraft(
            `${LEGACY_STORAGE_KEY_PREFIX}.${safeStorageId(clientId)}`,
          );
        },

        getResumeRoute() {
          return inferResumeRoute(
            draft,
          );
        },
      }),
      [
        clientId,
        draft,
        ready,
      ],
    );

  return (
    <BookingDraftContext.Provider
      value={value}
    >
      {children}
    </BookingDraftContext.Provider>
  );
}

export function useBookingDraft() {
  const value =
    useContext(
      BookingDraftContext,
    );

  if (!value) {
    throw new Error(
      'useBookingDraft must be used inside BookingDraftProvider',
    );
  }

  return value;
}

function isBookingDraftStarted(
  draft: BookingDraft,
) {
  return Boolean(
      draft.serviceType ||
      draft.bookingMode ||
      draft.careRecipientId ||
      draft.serviceLocationId ||
      draft.preferredCaretakerId ||
      draft.requestedStartAt ||
      draft.activityNames.length >
        0 ||
      draft.notes.trim().length >
        0,
  );
}

function createBookingSessionId() {
  const randomPart =
    Math.random()
      .toString(36)
      .slice(2, 12);

  return `booking_${Date.now().toString(36)}_${randomPart}`;
}

function inferResumeRoute(
  draft: BookingDraft,
):
  | '/(client)/service'
  | '/(client)/booking-when'
  | '/(client)/booking-recipient'
  | '/(client)/booking-location'
  | '/(client)/booking-caretaker' {
  if (!draft.serviceType) {
    return '/(client)/service';
  }

  if (!draft.bookingMode) {
    return '/(client)/booking-when';
  }

  /*
   * Every booking goes through the
   * "Who needs care?" step before location.
   *
   * Home Care is allowed to continue without
   * careRecipientId, but the Client must
   * explicitly make that choice on that screen.
   */
  if (!draft.serviceLocationId) {
    if (!draft.careRecipientId) {
      return '/(client)/booking-recipient';
    }

    return '/(client)/booking-location';
  }

  /*
   * Once a service location exists, caretaker
   * selection is the safest deterministic
   * resume point.
   *
   * preferredCaretakerId is intentionally
   * optional because "Match for me" is valid.
   */
  return '/(client)/booking-caretaker';
}

async function readStoredDraft(
  storageKey: string,
): Promise<
  Partial<BookingDraft> | null
> {
  const raw =
    Platform.OS === 'web'
      ? globalThis.localStorage?.getItem(
          storageKey,
        ) ?? null
      : await SecureStore.getItemAsync(
          storageKey,
        );

  if (!raw) {
    return null;
  }

  const parsed =
    JSON.parse(raw);

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed)
  ) {
    return null;
  }

  return parsed as Partial<BookingDraft>;
}

async function writeStoredDraft(
  storageKey: string,
  draft: BookingDraft,
) {
  const raw =
    JSON.stringify(draft);

  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(
      storageKey,
      raw,
    );

    return;
  }

  await SecureStore.setItemAsync(
    storageKey,
    raw,
  );
}

async function removeStoredDraft(
  storageKey: string,
) {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(
      storageKey,
    );

    return;
  }

  await SecureStore.deleteItemAsync(
    storageKey,
  );
}
