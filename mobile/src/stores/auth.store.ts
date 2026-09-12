import { create } from 'zustand';

import {
  ApiError,
  loginRequest,
  logoutRequest,
  profileRequest,
  refreshRequest,
  sessionFromLogin,
  updateProfileRequest,
  type UpdateProfileInput,
} from '@/lib/api';
import {
  clearSession,
  loadSession,
  saveSession,
} from '@/lib/auth-storage';
import { normalizeIdentifier } from '@/lib/auth-validation';
import type {
  AuthUser,
  MobileRole,
  MobileSession,
} from '@/types/auth';

type AuthState = {
  session: MobileSession | null;
  ready: boolean;
  initialize(): Promise<void>;
  signIn(
    identifier: string,
    password: string,
  ): Promise<MobileSession>;
  signOut(): Promise<void>;
  refreshSession():
    Promise<MobileSession | null>;
  updateProfile(
    input: UpdateProfileInput,
  ): Promise<AuthUser>;
};

let initializePromise:
  Promise<void> | null = null;

function assertMobileRole(
  role: string,
): asserts role is MobileRole {
  if (
    role !== 'CLIENT' &&
    role !== 'CARETAKER'
  ) {
    throw new ApiError(
      'This account cannot sign in to the CareTake mobile app.',
      403,
    );
  }
}

async function persistSession(
  next: MobileSession | null,
) {
  if (next) {
    await saveSession(next);
  } else {
    await clearSession();
  }
}

export const useAuthStore =
  create<AuthState>((set, get) => ({
    session: null,
    ready: false,

    initialize: async () => {
      if (get().ready) {
        return;
      }

      if (initializePromise) {
        return initializePromise;
      }

      initializePromise = (async () => {
        try {
          const stored =
            await loadSession();

          if (!stored) {
            set({
              session: null,
              ready: true,
            });
            return;
          }

          assertMobileRole(
            stored.user.role,
          );

          let next = stored;

          if (
            stored.expiresAt <=
            Date.now() + 60_000
          ) {
            const refreshed =
              await refreshRequest(
                stored.refreshToken,
              );

            next = {
              ...stored,
              accessToken:
                refreshed.data.accessToken,
              refreshToken:
                refreshed.data.refreshToken,
              tokenType:
                refreshed.data.tokenType,
              expiresAt:
                Date.now() +
                refreshed.data.expiresIn *
                  1000,
            };
          }

          const profile =
            await profileRequest(
              next.accessToken,
            );

          assertMobileRole(
            profile.data.role,
          );

          next = {
            ...next,
            user: profile.data,
          };

          await saveSession(next);

          set({
            session: next,
            ready: true,
          });
        } catch {
          await clearSession();

          set({
            session: null,
            ready: true,
          });
        } finally {
          initializePromise = null;
        }
      })();

      return initializePromise;
    },

    signIn: async (
      identifier,
      password,
    ) => {
      const response =
        await loginRequest(
          normalizeIdentifier(
            identifier,
          ),
          password,
        );

      assertMobileRole(
        response.data.user.role,
      );

      const next =
        sessionFromLogin(response);

      await persistSession(next);

      set({
        session: next,
        ready: true,
      });

      return next;
    },

    signOut: async () => {
      const current =
        (await loadSession()) ??
        get().session;

      await persistSession(null);

      set({
        session: null,
        ready: true,
      });

      if (current?.accessToken) {
        try {
          await logoutRequest(
            current.accessToken,
          );
        } catch {
          // Local logout already succeeded.
        }
      }
    },

    refreshSession: async () => {
      const current =
        (await loadSession()) ??
        get().session;

      if (!current?.refreshToken) {
        await persistSession(null);

        set({
          session: null,
          ready: true,
        });

        return null;
      }

      try {
        const refreshed =
          await refreshRequest(
            current.refreshToken,
          );

        let next: MobileSession = {
          ...current,
          accessToken:
            refreshed.data.accessToken,
          refreshToken:
            refreshed.data.refreshToken,
          tokenType:
            refreshed.data.tokenType,
          expiresAt:
            Date.now() +
            refreshed.data.expiresIn *
              1000,
        };

        const profile =
          await profileRequest(
            next.accessToken,
          );

        assertMobileRole(
          profile.data.role,
        );

        next = {
          ...next,
          user: profile.data,
        };

        await persistSession(next);

        set({
          session: next,
          ready: true,
        });

        return next;
      } catch {
        await persistSession(null);

        set({
          session: null,
          ready: true,
        });

        return null;
      }
    },

    updateProfile: async (
      input,
    ) => {
      const current =
        (await loadSession()) ??
        get().session;

      if (!current?.accessToken) {
        throw new ApiError(
          'Your session has expired. Please sign in again.',
          401,
        );
      }

      const response =
        await updateProfileRequest(
          current.accessToken,
          input,
        );

      assertMobileRole(
        response.data.role,
      );

      const next: MobileSession = {
        ...current,
        user: response.data,
      };

      await persistSession(next);

      set({
        session: next,
        ready: true,
      });

      return response.data;
    },
  }));
