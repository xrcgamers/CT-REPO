import { PropsWithChildren, useEffect } from 'react';
import { router, useSegments } from 'expo-router';

import { useAuthStore } from '@/stores/auth.store';

/**
 * Enforces role ownership at the navigation boundary.
 *
 * Expo Router route groups are pathless on web. A stale browser URL or
 * an ambiguous group navigation must never leave a CLIENT inside the
 * Caretaker tree (or vice versa).
 */
export function RoleRouteGuard({ children }: PropsWithChildren) {
  const ready = useAuthStore((state) => state.ready);
  const session = useAuthStore((state) => state.session);
  const segments = useSegments();

  useEffect(() => {
    if (!ready) return;

    const group = segments[0];

    if (!session) {
      if (group === '(client)' || group === '(caretaker)') {
        router.replace('/welcome');
      }
      return;
    }

    if (session.user.role === 'CLIENT' && group === '(caretaker)') {
      router.replace('/(client)/home');
      return;
    }

    if (session.user.role === 'CARETAKER' && group === '(client)') {
      router.replace('/(caretaker)/caretake');
    }
  }, [ready, session, segments]);

  return children;
}
