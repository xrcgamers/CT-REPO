import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

export function CareWorkspaceNotice({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const theme =
    useCaretakeTheme();

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.root,
        {
          borderColor:
            theme.colors.danger,
          backgroundColor:
            theme.colors.dangerSoft,
        },
      ]}
    >
      <View
        style={[
          styles.mark,
          {
            backgroundColor:
              theme.colors.danger,
          },
        ]}
      >
        <Text
          style={[
            styles.markText,
            {
              color:
                theme.colors
                  .textInverse,
            },
          ]}
        >
          !
        </Text>
      </View>

      <View
        style={
          styles.copy
        }
      >
        <Text
          style={[
            styles.title,
            {
              color:
                theme.colors.danger,
            },
          ]}
        >
          {title}
        </Text>

        <Text
          style={[
            styles.message,
            {
              color:
                theme.colors.text,
            },
          ]}
        >
          {message}
        </Text>
      </View>
    </View>
  );
}

const styles =
  StyleSheet.create({
    root: {
      marginTop: 14,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },

    mark: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },

    markText: {
      fontSize: 14,
      fontWeight: '800',
    },

    copy: {
      flex: 1,
    },

    title: {
      fontSize: 13,
      fontWeight: '800',
    },

    message: {
      marginTop: 3,
      fontSize: 14,
      lineHeight: 20,
    },
  });
