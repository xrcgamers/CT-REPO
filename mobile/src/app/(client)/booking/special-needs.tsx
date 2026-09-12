import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import {
  useEffect,
} from 'react';

export default function LegacyServiceRedirect() {
  const params =
    useLocalSearchParams<{
      draftId?: string;
      mode?: string;
    }>();

  useEffect(() => {
    router.replace({
      pathname:
        '/(client)/care' as any,
      params: {
        serviceType:
          'SPECIAL_NEEDS_CARE',
        draftId:
          params.draftId,
        mode:
          params.mode,
      },
    });
  }, [
    params.draftId,
    params.mode,
  ]);

  return null;
}
