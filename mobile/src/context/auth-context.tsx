import {
  PropsWithChildren,
  useEffect,
} from 'react';

import { useAuthStore } from '@/stores/auth.store';

/**
 * Transitional compatibility provider.
 *
 * Auth state is owned by Zustand. This provider only starts
 * session restoration so existing route structure can migrate
 * without a risky all-at-once rewrite.
 */
export function AuthProvider({
  children,
}: PropsWithChildren) {
  const initialize =
    useAuthStore(
      state => state.initialize,
    );

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return children;
}

/**
 * Compatibility hook for existing screens.
 * New code should use `useAuthStore` directly.
 */
export function useAuth() {
  return useAuthStore();
}
