import {
  router,
} from 'expo-router';
import {
  useEffect,
} from 'react';

export default function LegacyContractsRedirect() {
  useEffect(() => {
    router.replace(
      '/(client)/activity' as any,
    );
  }, []);

  return null;
}
