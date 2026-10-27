// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_MATCHING_TIMEOUT_STALE_CLEANUP_V1_1
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

export type BookingSessionPhase =
  | 'IDLE'
  | 'DRAFT'
  | 'READY_TO_CONFIRM'
  | 'SUBMITTING'
  | 'CONFIRMED'
  | 'DISCARDED';

export type DraftServiceType =
  | 'BABY_CARE'
  | 'ELDERLY_CARE'
  | 'SPECIAL_NEEDS_CARE'
  | 'HOME_CARE';

export type DraftBookingMode =
  | 'NOW'
  | 'SOON'
  | 'SCHEDULED';

export interface ClientBookingDraft {
  id: string;
  serviceType: DraftServiceType;
  bookingMode: DraftBookingMode;
  step: number;

  recipientName: string;
  careRecipientId?: string;

  scheduledAt: string | null;
  requestedStartAt?: string;

  durationMinutes: number;

  address: string;
  latitude: number | null;
  longitude: number | null;
  serviceLocationId?: string;
  providerPlaceId?: string | null;
  locationSource?:
    | 'CURRENT_LOCATION'
    | 'GOOGLE_PLACE'
    | 'MAP_PIN';

  preferredCaretakerId?: string;  activities: string[];
  activityQuantities: Record<string, number>;
  notes: string;

  quotedBookingId?: string;
  quoteSnapshot?: unknown;

  createdAt: string;
  updatedAt: string;
}

type PersistedBookingSession = {
  phase: BookingSessionPhase;
  draft: ClientBookingDraft | null;
};

type BookingSessionState = {
  clientId: string | null;
  ready: boolean;
  phase: BookingSessionPhase;
  draft: ClientBookingDraft | null;

  initializeForClient(
    clientId: string | null,
  ): Promise<void>;

  startNewDraft(
    serviceType: DraftServiceType,
    bookingMode?: DraftBookingMode,
  ): ClientBookingDraft;

  updateDraft(
    id: string,
    patch: Partial<ClientBookingDraft>,
  ): void;

  discardDraft(id?: string): void;

  markReadyToConfirm(): void;
  markSubmitting(): void;
  markConfirmed(): void;

  clearForSignOut(): void;
};

const STORAGE_KEY_PREFIX =
  'caretake.client.booking-session.v3';

const CLIENT_DRAFT_TTL_MS =
  24 * 60 * 60 * 1000;

function draftIsStale(
  draft: ClientBookingDraft,
) {
  const updatedAt =
    Date.parse(
      draft.updatedAt,
    );

  return (
    !Number.isFinite(updatedAt) ||
    Date.now() - updatedAt >
      CLIENT_DRAFT_TTL_MS
  );
}

function safeStorageId(
  value: string,
) {
  return value.replace(
    /[^A-Za-z0-9._-]/g,
    '_',
  );
}

function storageKey(
  clientId: string,
) {
  return `${STORAGE_KEY_PREFIX}.${safeStorageId(clientId)}`;
}

function legacyWebStorageKey(
  clientId: string,
) {
  return `${STORAGE_KEY_PREFIX}:${clientId}`;
}

function webStorageAvailable() {
  return (
    typeof window !== 'undefined' &&
    typeof window.localStorage !==
      'undefined'
  );
}

async function readStorage(
  clientId: string,
) {
  if (Platform.OS === 'web') {
    if (!webStorageAvailable()) {
      return null;
    }

    const key =
      storageKey(clientId);

    const current =
      window.localStorage.getItem(key);

    if (current != null) {
      return current;
    }

    const legacyKey =
      legacyWebStorageKey(clientId);

    const legacy =
      window.localStorage.getItem(
        legacyKey,
      );

    if (legacy != null) {
      window.localStorage.setItem(
        key,
        legacy,
      );

      window.localStorage.removeItem(
        legacyKey,
      );
    }

    return legacy;
  }

  return SecureStore.getItemAsync(
    storageKey(clientId),
  );
}

async function writeStorage(
  clientId: string,
  value: PersistedBookingSession,
) {
  const raw = JSON.stringify(value);

  if (Platform.OS === 'web') {
    if (webStorageAvailable()) {
      window.localStorage.setItem(
        storageKey(clientId),
        raw,
      );
    }
    return;
  }

  await SecureStore.setItemAsync(
    storageKey(clientId),
    raw,
    {
      keychainAccessible:
        SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    },
  );
}

async function clearStorage(
  clientId: string,
) {
  if (Platform.OS === 'web') {
    if (webStorageAvailable()) {
      window.localStorage.removeItem(
        storageKey(clientId),
      );

      window.localStorage.removeItem(
        legacyWebStorageKey(clientId),
      );
    }

    return;
  }

  await SecureStore.deleteItemAsync(
    storageKey(clientId),
  );
}

function createDraftId() {
  return `booking_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function newDraft(
  serviceType: DraftServiceType,
  bookingMode: DraftBookingMode,
): ClientBookingDraft {
  const now =
    new Date().toISOString();

  return {
    id: createDraftId(),
    serviceType,
    bookingMode,
    step: 0,

    recipientName: '',

    scheduledAt:
      bookingMode === 'NOW'
        ? null
        : new Date(
            Date.now() +
              2 * 60 * 60 * 1000,
          ).toISOString(),

    durationMinutes: 120,

    address: '',
    latitude: null,
    longitude: null,

    activities: [],
    activityQuantities: {},
    notes: '',

    createdAt: now,
    updatedAt: now,
  };
}

function meaningful(
  draft: ClientBookingDraft,
) {
  return Boolean(
    draft.recipientName.trim() ||
      draft.careRecipientId ||
      draft.address.trim() ||
      draft.serviceLocationId ||
      draft.latitude != null ||
      draft.longitude != null ||
      draft.preferredCaretakerId ||
      draft.activities.length ||
      draft.notes.trim() ||
      draft.step > 0 ||
      draft.durationMinutes !== 120 ||
      draft.scheduledAt ||
      draft.quotedBookingId,
  );
}

let initializedClientId:
  string | null = null;

export const useBookingSessionStore =
  create<BookingSessionState>(
    (
      set: (partial: Partial<BookingSessionState> | ((state: BookingSessionState) => Partial<BookingSessionState>)) => void,
      get: () => BookingSessionState,
    ) => ({
      clientId: null,
      ready: false,
      phase: 'IDLE',
      draft: null,

      initializeForClient:
        async (clientId: string | null) => {
          if (!clientId) {
            initializedClientId = null;

            set({
              clientId: null,
              ready: true,
              phase: 'IDLE',
              draft: null,
            });

            return;
          }

          if (
            initializedClientId ===
              clientId &&
            get().ready
          ) {
            return;
          }

          set({
            clientId,
            ready: false,
            phase: 'IDLE',
            draft: null,
          });

          try {
            const raw =
              await readStorage(
                clientId,
              );

            if (!raw) {
              set({
                clientId,
                ready: true,
                phase: 'IDLE',
                draft: null,
              });

              initializedClientId =
                clientId;
              return;
            }

            const parsed =
              JSON.parse(
                raw,
              ) as PersistedBookingSession;

            const candidateDraft =
              parsed?.draft &&
              meaningful(parsed.draft)
                ? parsed.draft
                : null;

            const restoredDraft =
              candidateDraft &&
              !draftIsStale(
                candidateDraft,
              )
                ? candidateDraft
                : null;

            if (
              candidateDraft &&
              !restoredDraft
            ) {
              /*
               * The client walked away from an unfinished
               * booking. Quietly forget the local intent
               * after 24 hours.
               */
              await clearStorage(
                clientId,
              );
            }

            set({
              clientId,
              ready: true,
              phase:
                restoredDraft
                  ? parsed.phase ===
                    'SUBMITTING'
                    ? 'READY_TO_CONFIRM'
                    : parsed.phase
                  : 'IDLE',
              draft:
                restoredDraft,
            });

            initializedClientId =
              clientId;
          } catch {
            set({
              clientId,
              ready: true,
              phase: 'IDLE',
              draft: null,
            });

            initializedClientId =
              clientId;
          }
        },

      startNewDraft: (
        serviceType: DraftServiceType,
        bookingMode: DraftBookingMode = 'NOW',
      ) => {
        const draft =
          newDraft(
            serviceType,
            bookingMode,
          );

        const clientId =
          get().clientId;

        set({
          phase: 'DRAFT',
          draft,
        });

        if (clientId) {
          void writeStorage(
            clientId,
            {
              phase: 'DRAFT',
              draft,
            },
          );
        }

        return draft;
      },

      updateDraft: (
        id: string,
        patch: Partial<ClientBookingDraft>,
      ) => {
        const current =
          get().draft;

        if (
          !current ||
          current.id !== id
        ) {
          return;
        }

        const draft = {
          ...current,
          ...patch,
          id: current.id,
          serviceType:
            patch.serviceType ??
            current.serviceType,
          updatedAt:
            new Date().toISOString(),
        };

        const phase:
          BookingSessionPhase =
          draft.step >= 4
            ? 'READY_TO_CONFIRM'
            : 'DRAFT';

        set({
          draft,
          phase,
        });

        const clientId =
          get().clientId;

        if (clientId) {
          void writeStorage(
            clientId,
            {
              phase,
              draft,
            },
          );
        }
      },

      discardDraft: (id?: string) => {
        const current =
          get().draft;

        if (
          id &&
          current &&
          current.id !== id
        ) {
          return;
        }

        const clientId =
          get().clientId;

        set({
          phase: 'DISCARDED',
          draft: null,
        });

        if (clientId) {
          void clearStorage(
            clientId,
          );
        }
      },

      markReadyToConfirm: () => {
        const draft =
          get().draft;

        if (!draft) return;

        set({
          phase:
            'READY_TO_CONFIRM',
        });

        const clientId =
          get().clientId;

        if (clientId) {
          void writeStorage(
            clientId,
            {
              phase:
                'READY_TO_CONFIRM',
              draft,
            },
          );
        }
      },

      markSubmitting: () => {
        const draft =
          get().draft;

        if (!draft) return;

        set({
          phase: 'SUBMITTING',
        });

        const clientId =
          get().clientId;

        if (clientId) {
          void writeStorage(
            clientId,
            {
              phase: 'SUBMITTING',
              draft,
            },
          );
        }
      },

      markConfirmed: () => {
        const clientId =
          get().clientId;

        set({
          phase: 'CONFIRMED',
          draft: null,
        });

        if (clientId) {
          void clearStorage(
            clientId,
          );
        }
      },

      clearForSignOut: () => {
        initializedClientId = null;

        set({
          clientId: null,
          ready: true,
          phase: 'IDLE',
          draft: null,
        });
      },
    }),
  );

export {
  meaningful as isMeaningfulBookingDraft,
};
