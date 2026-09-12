import {
  PropsWithChildren,
  useEffect,
  useMemo,
} from 'react';

import { useAuth } from '@/context/auth-context';
import {
  isMeaningfulBookingDraft,
  useBookingSessionStore,
  type ClientBookingDraft,
  type DraftBookingMode,
  type DraftServiceType,
} from '@/stores/booking-session.store';

export type {
  ClientBookingDraft,
  DraftBookingMode,
  DraftServiceType,
};

/**
 * Transitional compatibility provider.
 *
 * Booking creation state is now owned by the Zustand
 * booking-session store. Only one active booking draft
 * exists per authenticated Client.
 */
export function ClientBookingDraftProvider({
  children,
}: PropsWithChildren) {
  const { ready: authReady, session } =
    useAuth();

  const initializeForClient =
    useBookingSessionStore(
      (state: ReturnType<typeof useBookingSessionStore.getState>) =>
        state.initializeForClient,
    );

  const clientId =
    session?.user.role === 'CLIENT'
      ? session.user.id
      : null;

  useEffect(() => {
    if (!authReady) {
      return;
    }

    void initializeForClient(
      clientId,
    );
  }, [
    authReady,
    clientId,
    initializeForClient,
  ]);

  return children;
}

export function useClientBookingDrafts() {
  const ready =
    useBookingSessionStore(
      (state: ReturnType<typeof useBookingSessionStore.getState>) => state.ready,
    );

  const draft =
    useBookingSessionStore(
      (state: ReturnType<typeof useBookingSessionStore.getState>) => state.draft,
    );

  const createDraft =
    useBookingSessionStore(
      (state: ReturnType<typeof useBookingSessionStore.getState>) => state.startNewDraft,
    );

  const updateDraft =
    useBookingSessionStore(
      (state: ReturnType<typeof useBookingSessionStore.getState>) => state.updateDraft,
    );

  const removeDraft =
    useBookingSessionStore(
      (state: ReturnType<typeof useBookingSessionStore.getState>) => state.discardDraft,
    );

  return useMemo(
    () => ({
      ready,
      drafts:
        draft &&
        isMeaningfulBookingDraft(
          draft,
        )
          ? [draft]
          : [],
      createDraft,
      updateDraft,
      removeDraft,
      getDraft:
        (id: string) =>
          draft?.id === id
            ? draft
            : undefined,
      isMeaningful:
        isMeaningfulBookingDraft,
    }),
    [
      createDraft,
      draft,
      ready,
      removeDraft,
      updateDraft,
    ],
  );
}
