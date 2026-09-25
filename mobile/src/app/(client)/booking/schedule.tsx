import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import {
  useEffect,
} from 'react';

export default function LegacyScheduleRedirect() {
  const params = useLocalSearchParams<{ editBookingId?: string }>();

  useEffect(() => {
    router.replace({
      pathname:
        '/(client)/care' as any,
      params: {
        mode: 'SCHEDULED',
        editBookingId: params.editBookingId,
      },
    });
  }, [params.editBookingId]);

  return null;
}
