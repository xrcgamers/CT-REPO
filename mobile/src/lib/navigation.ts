
import { router } from 'expo-router';

export function goTo(route: string) {
  router.replace(route as any);
}

export function safeBack(fallback: string) {
  try {
    if (typeof router.canGoBack === 'function' && router.canGoBack()) {
      router.back();
      return;
    }
  } catch {}
  router.replace(fallback as any);
}
