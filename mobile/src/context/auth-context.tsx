import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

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

interface AuthContextValue {
  session: MobileSession | null;
  ready: boolean;
  signIn(identifier: string, password: string): Promise<MobileSession>;
  signOut(): Promise<void>;
  refreshSession(): Promise<MobileSession | null>;
  updateProfile(input: UpdateProfileInput): Promise<AuthUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function assertMobileRole(role: string): asserts role is MobileRole {
  if (role !== 'CLIENT' && role !== 'CARETAKER') {
    throw new ApiError(
      'This account cannot sign in to the Caretake mobile app.',
      403,
    );
  }
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<MobileSession | null>(null);
  const [ready, setReady] = useState(false);

  const applySession = useCallback(async (next: MobileSession | null) => {
    setSession(next);

    if (next) {
      await saveSession(next);
    } else {
      await clearSession();
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const current =
      (await loadSession()) ??
      session;

    if (!current?.refreshToken) {
      await applySession(null);
      return null;
    }

    try {
      const refreshed = await refreshRequest(current.refreshToken);
      const next: MobileSession = {
        ...current,
        accessToken: refreshed.data.accessToken,
        refreshToken: refreshed.data.refreshToken,
        tokenType: refreshed.data.tokenType,
        expiresAt: Date.now() + refreshed.data.expiresIn * 1000,
      };

      const profile = await profileRequest(next.accessToken);
      assertMobileRole(profile.data.role);

      next.user = profile.data;
      await applySession(next);
      return next;
    } catch {
      await applySession(null);
      return null;
    }
  }, [applySession, session]);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      const current =
        (await loadSession()) ??
        session;

      if (!current?.accessToken) {
        throw new ApiError(
          'Your session has expired. Please sign in again.',
          401,
        );
      }

      const response = await updateProfileRequest(
        current.accessToken,
        input,
      );

      assertMobileRole(response.data.role);

      const next: MobileSession = {
        ...current,
        user: response.data,
      };

      await applySession(next);

      return response.data;
    },
    [applySession, session],
  );

  useEffect(() => {
    let mounted = true;

    (async () => {
      const stored = await loadSession();

      if (!mounted) return;

      if (!stored) {
        setReady(true);
        return;
      }

      try {
        assertMobileRole(stored.user.role);

        // Refresh when close to expiry or expired; otherwise verify with /me.
        if (stored.expiresAt <= Date.now() + 60_000) {
          const refreshed = await refreshRequest(stored.refreshToken);
          const next: MobileSession = {
            ...stored,
            accessToken: refreshed.data.accessToken,
            refreshToken: refreshed.data.refreshToken,
            tokenType: refreshed.data.tokenType,
            expiresAt: Date.now() + refreshed.data.expiresIn * 1000,
          };

          const profile = await profileRequest(next.accessToken);
          assertMobileRole(profile.data.role);
          next.user = profile.data;

          await saveSession(next);
          if (mounted) setSession(next);
        } else {
          const profile = await profileRequest(stored.accessToken);
          assertMobileRole(profile.data.role);

          const next = { ...stored, user: profile.data };
          await saveSession(next);
          if (mounted) setSession(next);
        }
      } catch {
        await clearSession();
        if (mounted) setSession(null);
      } finally {
        if (mounted) setReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const response = await loginRequest(
        normalizeIdentifier(identifier),
        password,
      );

      assertMobileRole(response.data.user.role);

      const next = sessionFromLogin(response);
      await applySession(next);
      return next;
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    const current =
      (await loadSession()) ??
      session;

    // Local logout must still succeed if the network is unavailable.
    await applySession(null);

    if (current?.accessToken) {
      try {
        await logoutRequest(current.accessToken);
      } catch {
        // Session is already removed locally.
      }
    }
  }, [applySession, session]);

  const value = useMemo(
    () => ({
      session,
      ready,
      signIn,
      signOut,
      refreshSession,
      updateProfile,
    }),
    [
      ready,
      refreshSession,
      session,
      signIn,
      signOut,
      updateProfile,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return value;
}
