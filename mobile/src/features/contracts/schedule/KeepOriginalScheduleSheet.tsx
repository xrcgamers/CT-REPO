import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';

import {
  typography as careTypography,
} from '@/design/typography';

type Props = {
  visible: boolean;

  busy?: boolean;

  onClose:
    () => void;

  onSubmit:
    (
      reason: string,
    ) => void;
};

export function KeepOriginalScheduleSheet({
  visible,
  busy = false,
  onClose,
  onSubmit,
}: Props) {
  const [
    reason,
    setReason,
  ] =
    useState('');

  const [
    error,
    setError,
  ] =
    useState('');

  const slide =
    useRef(
      new Animated.Value(
        40,
      ),
    ).current;

  const fade =
    useRef(
      new Animated.Value(
        0,
      ),
    ).current;

  useEffect(
    () => {
      if (!visible) {
        setReason('');
        setError('');

        slide.setValue(
          40,
        );

        fade.setValue(
          0,
        );

        return;
      }

      Animated.parallel([
        Animated.spring(
          slide,
          {
            toValue:
              0,

            useNativeDriver:
              true,

            damping:
              19,

            stiffness:
              180,

            mass:
              0.9,
          },
        ),

        Animated.timing(
          fade,
          {
            toValue:
              1,

            duration:
              180,

            useNativeDriver:
              true,
          },
        ),
      ]).start();
    },
    [
      visible,
      slide,
      fade,
    ],
  );

  function submit() {
    const clean =
      reason.trim();

    if (!clean) {
      setError(
        'Tell the client why you need to keep the original schedule.',
      );

      return;
    }

    onSubmit(
      clean,
    );
  }

  return (
    <Modal
      visible={
        visible
      }
      transparent
      animationType="none"
      onRequestClose={
        busy
          ? undefined
          : onClose
      }
    >
      <KeyboardAvoidingView
        behavior={
          Platform.OS ===
          'ios'
            ? 'padding'
            : undefined
        }
        style={
          styles.root
        }
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdrop,

            {
              opacity:
                fade,
            },
          ]}
        />

        <Pressable
          style={
            StyleSheet.absoluteFill
          }
          disabled={
            busy
          }
          onPress={
            onClose
          }
        />

        <Animated.View
          style={[
            styles.sheet,

            {
              transform: [
                {
                  translateY:
                    slide,
                },
              ],

              opacity:
                fade,
            },
          ]}
        >
          <View
            style={
              styles.handle
            }
          />

          <Text
            style={
              styles.eyebrow
            }
          >
            SCHEDULE RESPONSE
          </Text>

          <Text
            style={
              styles.title
            }
          >
            Keep original schedule
          </Text>

          <Text
            style={
              styles.description
            }
          >
            The client's proposed change will be declined. Add a short explanation so they know why.
          </Text>

          <Text
            style={
              styles.label
            }
          >
            Message to client
          </Text>

          <TextInput
            value={
              reason
            }
            editable={
              !busy
            }
            onChangeText={
              value => {
                setReason(
                  value,
                );

                if (
                  error &&
                  value.trim()
                ) {
                  setError(
                    '',
                  );
                }
              }
            }
            multiline
            maxLength={
              500
            }
            autoFocus
            textAlignVertical="top"
            placeholder="For example: I already have another commitment at the proposed time."
            placeholderTextColor={
              theme.colors.textTertiary
            }
            style={[
              styles.input,

              Boolean(
                error,
              ) &&
                styles.inputError,
            ]}
          />

          <View
            style={
              styles.inputFooter
            }
          >
            <Text
              style={
                styles.error
              }
            >
              {error}
            </Text>

            <Text
              style={
                styles.counter
              }
            >
              {
                reason.length
              }
              /500
            </Text>
          </View>

          <View
            style={
              styles.actions
            }
          >
            <Pressable
              disabled={
                busy
              }
              onPress={
                onClose
              }
              style={[
                styles.secondary,

                busy &&
                  styles.disabled,
              ]}
            >
              <Text
                style={
                  styles.secondaryText
                }
              >
                Cancel
              </Text>
            </Pressable>

            <Pressable
              disabled={
                busy
              }
              onPress={
                submit
              }
              style={[
                styles.primary,

                busy &&
                  styles.disabled,
              ]}
            >
              <Text
                style={
                  styles.primaryText
                }
              >
                {busy
                  ? 'Sending…'
                  : 'Send response'}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles =
  StyleSheet.create({
    root: {
      flex:
        1,

      justifyContent:
        'flex-end',
    },

    backdrop: {
  ...StyleSheet.absoluteFill,

  backgroundColor:
    'rgba(15, 14, 24, 0.48)',
},

    sheet: {
      paddingHorizontal:
        20,

      paddingTop:
        12,

      paddingBottom:
        28,

      borderTopLeftRadius:
        28,

      borderTopRightRadius:
        28,

      backgroundColor:
        theme.colors.surface,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    handle: {
      width:
        42,

      height:
        5,

      alignSelf:
        'center',

      marginBottom:
        20,

      borderRadius:
        999,

      backgroundColor:
        theme.colors.border,
    },

    eyebrow: {
      ...careTypography.label,

      color:
        theme.colors.primary,
    },

    title: {
      ...careTypography.headline,

      marginTop:
        5,

      color:
        theme.colors.text,
    },

    description: {
      ...careTypography.body,

      marginTop:
        8,

      color:
        theme.colors.textSecondary,
    },

    label: {
      ...careTypography.label,

      marginTop:
        22,

      marginBottom:
        8,

      color:
        theme.colors.text,
    },

    input: {
      minHeight:
        118,

      padding:
        15,

      borderRadius:
        16,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.background,

      ...careTypography.body,

      color:
        theme.colors.text,
    },

    inputError: {
      borderColor:
        theme.colors.danger,
    },

    inputFooter: {
      minHeight:
        24,

      marginTop:
        6,

      flexDirection:
        'row',

      justifyContent:
        'space-between',

      gap:
        12,
    },

    error: {
      ...careTypography.caption,

      flex:
        1,

      color:
        theme.colors.danger,
    },

    counter: {
      ...careTypography.caption,

      color:
        theme.colors.textTertiary,
    },

    actions: {
      flexDirection:
        'row',

      gap:
        10,

      marginTop:
        18,
    },

    secondary: {
      flex:
        1,

      minHeight:
        52,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        15,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    secondaryText: {
      ...careTypography.button,

      color:
        theme.colors.textSecondary,
    },

    primary: {
      flex:
        1.35,

      minHeight:
        52,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        15,

      backgroundColor:
        theme.colors.primary,
    },

    primaryText: {
      ...careTypography.button,

      color:
        theme.colors.textInverse,
    },

    disabled: {
      opacity:
        0.5,
    },
  });
