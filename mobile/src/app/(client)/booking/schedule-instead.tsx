import {
  router,
} from 'expo-router';
import {
  useEffect,
} from 'react';

export default function LegacyScheduleRedirect() {
  useEffect(() => {
    router.replace({
      pathname:
        '/(client)/care' as any,
      params: {
        mode: 'SCHEDULED',
      },
    });
  }, []);

  return null;
}
