import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useEffect,
  useState,
} from 'react';

import {
  mobileTheme as theme,
} from '@/design';

export function CareTakeTimeSheet({
  visible,
  value,
  onClose,
  onChange,
}: {
  visible: boolean;
  value: Date;
  onClose: () => void;
  onChange: (
    value: Date,
  ) => void;
}) {
  const [draft, setDraft] =
    useState(value);

  useEffect(() => {
    if (visible) {
      setDraft(value);
    }
  }, [value, visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={
        onClose
      }
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
      />

      <View style={styles.sheet}>
        <View style={styles.handle} />

        <Text
          style={styles.eyebrow}
        >
          START TIME
        </Text>

        <Text
          style={styles.title}
        >
          When should care start?
        </Text>

        <View
          style={styles.picker}
        >
          <DateTimePicker
            value={draft}
            mode="time"
            display={
              Platform.OS ===
              'ios'
                ? 'spinner'
                : 'default'
            }
            onChange={(
              _,
              next,
            ) => {
              if (next) {
                setDraft(
                  next,
                );
              }
            }}
          />
        </View>

        <Pressable
          onPress={() => {
            const next =
              new Date(value);

            next.setHours(
              draft.getHours(),
              draft.getMinutes(),
              0,
              0,
            );

            onChange(next);
            onClose();
          }}
          style={styles.button}
        >
          <Text
            style={styles.buttonText}
          >
            Use this time
          </Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles =
  StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor:
        'rgba(21,21,33,0.28)',
    },

    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding:
        theme.spacing.lg,
      paddingBottom:
        theme.spacing.xl,
      borderTopLeftRadius:
        theme.radius.xl,
      borderTopRightRadius:
        theme.radius.xl,
      backgroundColor:
        theme.colors.surface,
    },

    handle: {
      width: 42,
      height: 5,
      borderRadius:
        theme.radius.pill,
      backgroundColor:
        theme.colors.border,
      alignSelf: 'center',
    },

    eyebrow: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
      marginTop:
        theme.spacing.lg,
    },

    title: {
      ...theme.typography.title,
      color: theme.colors.text,
      marginTop:
        theme.spacing.xs,
    },

    picker: {
      minHeight: 180,
      alignItems: 'center',
      justifyContent:
        'center',
      marginVertical:
        theme.spacing.md,
    },

    button: {
      minHeight:
        theme.touch.comfortable,
      borderRadius:
        theme.radius.md,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    buttonText: {
      ...theme.typography.button,
      color:
        theme.colors.textInverse,
    },
  });
