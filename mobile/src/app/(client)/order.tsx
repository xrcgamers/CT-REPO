import {
  router,
} from 'expo-router';
import {
  useEffect,
} from 'react';

export default function LegacyActivitiesRedirect() {
  useEffect(() => {
    router.replace(
      '/(client)/care' as any,
    );
  }, []);

  return null;
}
