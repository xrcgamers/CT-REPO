import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_ACCESSIBILITY, loadAccessibilityPreferences, saveAccessibilityPreferences, type AccessibilityPreferences, type ContrastPreference, type TextSizePreference } from '@/lib/accessibility-preferences';

const TEXT_SCALE: Record<TextSizePreference, number> = {
  SMALLEST: 0.86,
  SMALLER: 0.92,
  SMALL: 0.96,
  MEDIUM: 1,
  BIG: 1.08,
  BIGGER: 1.16,
  BIGGEST: 1.24,
};

const BORDER_WIDTH: Record<ContrastPreference, number> = {
  STANDARD: 1,
  ENHANCED: 1.5,
  HIGH: 2,
};

type Value = {
  preferences: AccessibilityPreferences;
  ready: boolean;
  setPreference: <K extends keyof AccessibilityPreferences>(key: K, value: AccessibilityPreferences[K]) => Promise<void>;
  textScale: number;
  borderWidth: number;
};

const Context = createContext<Value | null>(null);

export function AccessibilityProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(DEFAULT_ACCESSIBILITY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void loadAccessibilityPreferences().then(value => {
      setPreferences(value);
      setReady(true);
    });
  }, []);

  async function setPreference<K extends keyof AccessibilityPreferences>(
    key: K,
    value: AccessibilityPreferences[K],
  ) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    await saveAccessibilityPreferences(next);
  }

  const value = useMemo(
    () => ({
      preferences,
      ready,
      setPreference,
      textScale: TEXT_SCALE[preferences.textSize],
      borderWidth: BORDER_WIDTH[preferences.contrast],
    }),
    [preferences, ready],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccessibility() {
  const value = useContext(Context);
  if (!value) throw new Error('useAccessibility must be used inside AccessibilityProvider');
  return value;
}

export function accessibilityHint(enabled: boolean, hint: string) {
  return enabled ? hint : undefined;
}
