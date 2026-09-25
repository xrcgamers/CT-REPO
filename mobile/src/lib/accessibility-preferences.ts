import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type AppearanceMode = 'LIGHT' | 'DARK';
export type TextSizePreference =
  | 'SMALLEST'
  | 'SMALLER'
  | 'SMALL'
  | 'MEDIUM'
  | 'BIG'
  | 'BIGGER'
  | 'BIGGEST';
export type ContrastPreference = 'STANDARD' | 'ENHANCED' | 'HIGH';

export type AccessibilityPreferences = {
  appearance: AppearanceMode;
  textSize: TextSizePreference;
  contrast: ContrastPreference;
  reduceMotion: boolean;
  screenReaderHints: boolean;
};

type LegacyAccessibilityPreferences = Partial<{
  largeText: boolean;
  highContrast: boolean;
  reduceMotion: boolean;
  screenReaderHints: boolean;
}>;

const KEY = 'caretake_accessibility_preferences_v2';
const LEGACY_KEY = 'caretake_accessibility_preferences_v1';

export const DEFAULT_ACCESSIBILITY: AccessibilityPreferences = {
  appearance: 'LIGHT',
  textSize: 'MEDIUM',
  contrast: 'STANDARD',
  reduceMotion: false,
  screenReaderHints: false,
};

async function readStored(key: string) {
  return Platform.OS === 'web'
    ? globalThis.localStorage?.getItem(key) ?? null
    : SecureStore.getItemAsync(key);
}

function normalize(value: Partial<AccessibilityPreferences>): AccessibilityPreferences {
  const appearances: AppearanceMode[] = ['LIGHT', 'DARK'];
  const textSizes: TextSizePreference[] = ['SMALLEST','SMALLER','SMALL','MEDIUM','BIG','BIGGER','BIGGEST'];
  const contrasts: ContrastPreference[] = ['STANDARD','ENHANCED','HIGH'];

  return {
    appearance: appearances.includes(value.appearance as AppearanceMode) ? value.appearance! : 'LIGHT',
    textSize: textSizes.includes(value.textSize as TextSizePreference) ? value.textSize! : 'MEDIUM',
    contrast: contrasts.includes(value.contrast as ContrastPreference) ? value.contrast! : 'STANDARD',
    reduceMotion: Boolean(value.reduceMotion),
    screenReaderHints: Boolean(value.screenReaderHints),
  };
}

export async function loadAccessibilityPreferences() {
  try {
    const current = await readStored(KEY);
    if (current) return normalize(JSON.parse(current));

    const legacyRaw = await readStored(LEGACY_KEY);
    if (!legacyRaw) return DEFAULT_ACCESSIBILITY;

    const legacy = JSON.parse(legacyRaw) as LegacyAccessibilityPreferences;
    const migrated = normalize({
      appearance: 'LIGHT',
      textSize: legacy.largeText ? 'BIG' : 'MEDIUM',
      contrast: legacy.highContrast ? 'HIGH' : 'STANDARD',
      reduceMotion: legacy.reduceMotion ?? false,
      // New requirement: hints are opt-in even if the old default was true.
      screenReaderHints: false,
    });
    await saveAccessibilityPreferences(migrated);
    return migrated;
  } catch {
    return DEFAULT_ACCESSIBILITY;
  }
}

export async function saveAccessibilityPreferences(value: AccessibilityPreferences) {
  const raw = JSON.stringify(normalize(value));
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(KEY, raw);
    return;
  }
  await SecureStore.setItemAsync(KEY, raw);
}
