import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import type { MobileSession } from '@/types/auth';

const SESSION_KEY = 'caretake_mobile_session';

function webStorageAvailable() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export async function saveSession(session: MobileSession): Promise<void> {
  const value = JSON.stringify(session);

  if (Platform.OS === 'web') {
    if (webStorageAvailable()) {
      window.localStorage.setItem(SESSION_KEY, value);
    }
    return;
  }

  await SecureStore.setItemAsync(SESSION_KEY, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function loadSession(): Promise<MobileSession | null> {
  try {
    const value =
      Platform.OS === 'web'
        ? webStorageAvailable()
          ? window.localStorage.getItem(SESSION_KEY)
          : null
        : await SecureStore.getItemAsync(SESSION_KEY);

    if (!value) return null;

    const parsed = JSON.parse(value) as MobileSession;

    if (
      !parsed?.user?.id ||
      !parsed?.user?.role ||
      !parsed?.accessToken ||
      !parsed?.refreshToken
    ) {
      await clearSession();
      return null;
    }

    return parsed;
  } catch {
    await clearSession();
    return null;
  }
}

export async function clearSession(): Promise<void> {
  if (Platform.OS === 'web') {
    if (webStorageAvailable()) {
      window.localStorage.removeItem(SESSION_KEY);
    }
    return;
  }

  await SecureStore.deleteItemAsync(SESSION_KEY);
}
