import {
  Platform,
  Text,
  TextInput,
} from 'react-native';

import {
  fontFamily,
  fontFamilyMedium,
} from './tokens';

let configured = false;

/**
 * Applies CareTake's native system typography baseline to all
 * React Native Text/TextInput instances, including legacy screens.
 *
 * Individual typography tokens can still override size/weight.
 * Font scaling is intentionally left enabled for accessibility.
 */
export function configureGlobalTypography() {
  if (configured) return;
  configured = true;

  const TextComponent = Text as typeof Text & {
    defaultProps?: Record<string, unknown>;
  };

  const TextInputComponent =
    TextInput as typeof TextInput & {
      defaultProps?: Record<string, unknown>;
    };

  const baseTextStyle = {
    fontFamily,
    ...(Platform.OS === 'android'
      ? { includeFontPadding: false }
      : null),
  };

  TextComponent.defaultProps = {
    ...(TextComponent.defaultProps ?? {}),
    style: [
      baseTextStyle,
      (TextComponent.defaultProps as any)?.style,
    ],
  };

  TextInputComponent.defaultProps = {
    ...(TextInputComponent.defaultProps ?? {}),
    style: [
      {
        fontFamily:
          fontFamilyMedium ??
          fontFamily,
      },
      (TextInputComponent.defaultProps as any)?.style,
    ],
  };
}
