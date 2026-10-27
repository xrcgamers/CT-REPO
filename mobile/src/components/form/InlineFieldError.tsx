import {
  StyleSheet,
  Text,
} from 'react-native';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

export function InlineFieldError({
  message,
}: {
  message?:
    string |
    null;
}) {
  const theme =
    useCaretakeTheme();

  if (!message) {
    return null;
  }

  return (
    <Text
      accessibilityRole="alert"
      style={[
        styles.text,
        {
          color:
            theme.colors.danger,
        },
      ]}
    >
      {message}
    </Text>
  );
}

const styles =
  StyleSheet.create({
    text: {
      marginTop:
        6,

      fontSize:
        13,

      lineHeight:
        18,
    },
  });
