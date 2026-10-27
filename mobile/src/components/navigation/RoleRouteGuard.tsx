import { PropsWithChildren, useEffect } from 'react';
import { router, useSegments } from 'expo-router';

import { useAuth } from '@/context/auth-context';

/**
 * Enforces role ownership at the navigation boundary.
 *
 * Important:
 * Expo Router route groups such as (client) and (caretaker) are pathless on web.
 * The guard therefore uses the SAME auth source as the layouts instead of a
 * second store, so role redirects cannot drift out of sync.
 */
export function RoleRouteGuard({
  children,
}: PropsWithChildren) {
  const { ready, session } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (!ready) return;

    const group = segments[0];

    if (!session) {
      if (
        group === '(client)' ||
        group === '(caretaker)'
      ) {
        router.replace('/welcome');
      }

      return;
    }

    if (
      session.user.role === 'CLIENT' &&
      group === '(caretaker)'
    ) {
      router.replace('/(client)/home');
      return;
    }

    if (
      session.user.role === 'CARETAKER' &&
      group === '(client)'
    ) {
      router.replace('/(caretaker)/caretake');
      return;
    }
  }, [
    ready,
    session?.user.role,
    segments.join('/'),
  ]);

  return children;
}
