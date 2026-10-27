import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  router,
  useFocusEffect,
} from 'expo-router';

import {
  InlineFieldError,
} from '@/components/form/InlineFieldError';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  isoDate,
  minText,
  optionalMax,
} from '@/lib/form-validation';

import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

type Recipient = {
  id: string;
  firstName: string;
  lastName?: string | null;
  relationship?: string | null;
  dateOfBirth?: string | null;
  medicalNotes?: string | null;
  allergies?: string | null;
  specialNeeds?: string | null;
  emergencyInstructions?: string | null;
};

type Form = {
  firstName: string;
  lastName: string;
  relationship: string;
  dateOfBirth: string;
  medicalNotes: string;
  allergies: string;
  specialNeeds: string;
  emergencyInstructions: string;
};

const empty: Form = {
  firstName: '',
  lastName: '',
  relationship: '',
  dateOfBirth: '',
  medicalNotes: '',
  allergies: '',
  specialNeeds: '',
  emergencyInstructions: '',
};

export default function CareRecipientsScreen() {
  const theme =
    useCaretakeTheme();

  const styles =
    createStyles(
      theme,
    );

  const [
    items,
    setItems,
  ] =
    useState<
      Recipient[]
    >([]);

  const [
    form,
    setForm,
  ] =
    useState<Form>(
      empty,
    );

  const [
    touched,
    setTouched,
  ] =
    useState<
      Record<
        keyof Form,
        boolean
      >
    >({
      firstName:
        false,

      lastName:
        false,

      relationship:
        false,

      dateOfBirth:
        false,

      medicalNotes:
        false,

      allergies:
        false,

      specialNeeds:
        false,

      emergencyInstructions:
        false,
    });

  const [
    editing,
    setEditing,
  ] =
    useState<
      Recipient |
      null
    >(
      null,
    );

  const [
    removeTarget,
    setRemoveTarget,
  ] =
    useState<
      Recipient |
      null
    >(
      null,
    );

  const [
    loading,
    setLoading,
  ] =
    useState(
      true,
    );

  const [
    saving,
    setSaving,
  ] =
    useState(
      false,
    );

  const [
    error,
    setError,
  ] =
    useState('');

  const errors =
    useMemo(
      () => ({
        firstName:
          minText(
            form.firstName,
            'First name',
            2,
          ),

        lastName:
          form.lastName.trim()
            ? optionalMax(
                form.lastName,
                'Last name',
                80,
              )
            : '',

        relationship:
          form.relationship.trim()
            ? optionalMax(
                form.relationship,
                'Relationship',
                80,
              )
            : '',

        dateOfBirth:
          form.dateOfBirth.trim()
            ? isoDate(
                form.dateOfBirth,
                'Date of birth',
              )
            : '',

        medicalNotes:
          optionalMax(
            form.medicalNotes,
            'Medical notes',
            1500,
          ),

        allergies:
          optionalMax(
            form.allergies,
            'Allergies',
            1000,
          ),

        specialNeeds:
          optionalMax(
            form.specialNeeds,
            'Special needs',
            1500,
          ),

        emergencyInstructions:
          optionalMax(
            form.emergencyInstructions,
            'Emergency instructions',
            1500,
          ),
      }),
      [
        form,
      ],
    );

  async function load() {
    setLoading(
      true,
    );

    setError('');

    try {
      const response =
        await authenticatedRequest<{
          success:
            true;

          data:
            Recipient[];
        }>(
          '/mobile/client/care-recipients',
        );

      setItems(
        response.data,
      );
    } catch (e) {
      setError(
        getUserErrorMessage(
          e,
          'We could not load your care recipients.',
        ),
      );
    } finally {
      setLoading(
        false,
      );
    }
  }

  useFocusEffect(
    useCallback(
      () => {
        void load();

        return undefined;
      },
      [],
    ),
  );

  function beginAdd() {
    setEditing(
      null,
    );

    setForm(
      empty,
    );

    setTouched({
      firstName:
        false,

      lastName:
        false,

      relationship:
        false,

      dateOfBirth:
        false,

      medicalNotes:
        false,

      allergies:
        false,

      specialNeeds:
        false,

      emergencyInstructions:
        false,
    });

    setError('');
  }

  function beginEdit(
    recipient:
      Recipient,
  ) {
    setEditing(
      recipient,
    );

    setForm({
      firstName:
        recipient.firstName ??
        '',

      lastName:
        recipient.lastName ??
        '',

      relationship:
        recipient.relationship ??
        '',

      dateOfBirth:
        recipient.dateOfBirth
          ? recipient.dateOfBirth.slice(
              0,
              10,
            )
          : '',

      medicalNotes:
        recipient.medicalNotes ??
        '',

      allergies:
        recipient.allergies ??
        '',

      specialNeeds:
        recipient.specialNeeds ??
        '',

      emergencyInstructions:
        recipient.emergencyInstructions ??
        '',
    });

    setTouched({
      firstName:
        false,

      lastName:
        false,

      relationship:
        false,

      dateOfBirth:
        false,

      medicalNotes:
        false,

      allergies:
        false,

      specialNeeds:
        false,

      emergencyInstructions:
        false,
    });

    setError('');
  }

  async function save() {
    const allTouched =
      Object.keys(
        touched,
      ).reduce(
        (
          result,
          key,
        ) => ({
          ...result,

          [key]:
            true,
        }),
        {},
      ) as typeof touched;

    setTouched(
      allTouched,
    );

    const firstError =
      Object.values(
        errors,
      )
        .find(Boolean);

    if (firstError) {
      return;
    }

    setSaving(
      true,
    );

    setError('');

    try {
      const body = {
        firstName:
          form.firstName.trim(),

        lastName:
          form.lastName.trim() ||
          undefined,

        relationship:
          form.relationship.trim() ||
          undefined,

        dateOfBirth:
          form.dateOfBirth.trim() ||
          undefined,

        medicalNotes:
          form.medicalNotes.trim() ||
          undefined,

        allergies:
          form.allergies.trim() ||
          undefined,

        specialNeeds:
          form.specialNeeds.trim() ||
          undefined,

        emergencyInstructions:
          form.emergencyInstructions.trim() ||
          undefined,
      };

      if (editing) {
        await authenticatedRequest(
          `/mobile/client/care-recipients/${editing.id}`,
          {
            method:
              'PATCH',

            body:
              JSON.stringify(
                body,
              ),
          },
        );
      } else {
        await authenticatedRequest(
          '/mobile/client/care-recipients',
          {
            method:
              'POST',

            body:
              JSON.stringify(
                body,
              ),
          },
        );
      }

      beginAdd();

      await load();
    } catch (e) {
      setError(
        getUserErrorMessage(
          e,
          'We could not save this care recipient.',
        ),
      );
    } finally {
      setSaving(
        false,
      );
    }
  }

  async function confirmRemove() {
    if (
      !removeTarget
    ) {
      return;
    }

    setSaving(
      true,
    );

    setError('');

    try {
      await authenticatedRequest(
        `/mobile/client/care-recipients/${removeTarget.id}`,
        {
          method:
            'DELETE',
        },
      );

      if (
        editing?.id ===
        removeTarget.id
      ) {
        setEditing(
          null,
        );

        setForm(
          empty,
        );
      }

      setRemoveTarget(
        null,
      );

      await load();
    } catch (e) {
      setError(
        getUserErrorMessage(
          e,
          'We could not remove this care recipient.',
        ),
      );
    } finally {
      setSaving(
        false,
      );
    }
  }

  function field(
    key:
      keyof Form,

    label:
      string,

    multiline =
      false,

    placeholder?:
      string,
  ) {
    return (
      <View
        style={
          styles.field
        }
      >
        <Text
          style={
            styles.label
          }
        >
          {label}
        </Text>

        <TextInput
          value={
            form[key]
          }
          onChangeText={
            value =>
              setForm(
                previous => ({
                  ...previous,

                  [key]:
                    value,
                }),
              )
          }
          onBlur={() =>
            setTouched(
              previous => ({
                ...previous,

                [key]:
                  true,
              }),
            )
          }
          style={[
            styles.input,

            multiline &&
              styles.multiline,

            touched[key] &&
            errors[key]
              ? styles.inputError
              : null,
          ]}
          multiline={
            multiline
          }
          placeholder={
            placeholder
          }
          placeholderTextColor={
            theme.colors
              .textSecondary
          }
        />

        <InlineFieldError
          message={
            touched[key]
              ? errors[key]
              : ''
          }
        />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={
          styles.page
        }
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={
            styles.header
          }
        >
          <View>
            <Text
              style={
                styles.eyebrow
              }
            >
              PEOPLE
            </Text>

            <Text
              style={
                styles.title
              }
            >
              Care recipients
            </Text>

            <Text
              style={
                styles.copy
              }
            >
              Manage the people you book care for.
            </Text>
          </View>

          <Pressable
            style={
              styles.secondary
            }
            onPress={() =>
              router.replace(
                '/(client)/account' as any,
              )
            }
          >
            <Text
              style={
                styles.secondaryText
              }
            >
              Back to Account
            </Text>
          </Pressable>
        </View>

        <View
          style={
            styles.card
          }
        >
          <Text
            style={
              styles.sectionTitle
            }
          >
            {editing
              ? 'Edit care recipient'
              : 'Add care recipient'}
          </Text>

          {field(
            'firstName',
            'First name',
          )}

          {field(
            'lastName',
            'Last name',
          )}

          {field(
            'dateOfBirth',
            'Date of birth',
            false,
            'YYYY-MM-DD',
          )}

          {field(
            'relationship',
            'Relationship',
            false,
            'e.g. Mother, Son, Self',
          )}

          {field(
            'medicalNotes',
            'Medical notes',
            true,
          )}

          {field(
            'allergies',
            'Allergies',
            true,
          )}

          {field(
            'specialNeeds',
            'Special needs',
            true,
          )}

          {field(
            'emergencyInstructions',
            'Emergency instructions',
            true,
          )}

          {!!error && (
            <Text
              accessibilityRole="alert"
              style={
                styles.error
              }
            >
              {error}
            </Text>
          )}

          <View
            style={
              styles.row
            }
          >
            <Pressable
              style={[
                styles.primary,

                saving &&
                  styles.disabled,
              ]}
              disabled={
                saving
              }
              onPress={() =>
                void save()
              }
            >
              <Text
                style={
                  styles.primaryText
                }
              >
                {saving
                  ? 'Saving…'
                  : editing
                    ? 'Save changes'
                    : 'Add recipient'}
              </Text>
            </Pressable>

            {editing && (
              <Pressable
                style={
                  styles.secondary
                }
                onPress={
                  beginAdd
                }
              >
                <Text
                  style={
                    styles.secondaryText
                  }
                >
                  Cancel edit
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <Text
          style={
            styles.sectionTitle
          }
        >
          Saved recipients
        </Text>

        {loading ? (
          <Text
            style={
              styles.copy
            }
          >
            Loading…
          </Text>
        ) : items.length ===
          0 ? (
          <View
            style={
              styles.card
            }
          >
            <Text
              style={
                styles.copy
              }
            >
              No saved care recipients yet.
            </Text>
          </View>
        ) : (
          items.map(
            recipient => (
              <View
                key={
                  recipient.id
                }
                style={
                  styles.card
                }
              >
                <Text
                  style={
                    styles.name
                  }
                >
                  {[
                    recipient.firstName,
                    recipient.lastName,
                  ]
                    .filter(
                      Boolean,
                    )
                    .join(
                      ' ',
                    )}
                </Text>

                <Text
                  style={
                    styles.copy
                  }
                >
                  {recipient.relationship ||
                    'Relationship not added'}
                </Text>

                <View
                  style={
                    styles.row
                  }
                >
                  <Pressable
                    style={
                      styles.secondary
                    }
                    onPress={() =>
                      beginEdit(
                        recipient,
                      )
                    }
                  >
                    <Text
                      style={
                        styles.secondaryText
                      }
                    >
                      Edit
                    </Text>
                  </Pressable>

                  <Pressable
                    style={
                      styles.danger
                    }
                    onPress={() =>
                      setRemoveTarget(
                        recipient,
                      )
                    }
                  >
                    <Text
                      style={
                        styles.dangerText
                      }
                    >
                      Remove
                    </Text>
                  </Pressable>
                </View>
              </View>
            ),
          )
        )}
      </ScrollView>

      <Modal
        visible={
          !!removeTarget
        }
        transparent
        animationType="fade"
        onRequestClose={() =>
          !saving &&
          setRemoveTarget(
            null,
          )
        }
      >
        <View
          style={
            styles.backdrop
          }
        >
          <View
            style={
              styles.modal
            }
          >
            <Text
              style={
                styles.sectionTitle
              }
            >
              Remove care recipient?
            </Text>

            <Text
              style={
                styles.copy
              }
            >
              This removes the saved profile for {removeTarget?.firstName}. Existing care history is not changed.
            </Text>

            <Pressable
              disabled={
                saving
              }
              style={
                styles.danger
              }
              onPress={() =>
                void confirmRemove()
              }
            >
              <Text
                style={
                  styles.dangerText
                }
              >
                {saving
                  ? 'Removing…'
                  : 'Remove recipient'}
              </Text>
            </Pressable>

            <Pressable
              disabled={
                saving
              }
              style={
                styles.secondary
              }
              onPress={() =>
                setRemoveTarget(
                  null,
                )
              }
            >
              <Text
                style={
                  styles.secondaryText
                }
              >
                Keep recipient
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function createStyles(
  theme:
    ReturnType<
      typeof useCaretakeTheme
    >,
) {
  return StyleSheet.create({
    page: {
      padding:
        20,

      paddingBottom:
        100,

      gap:
        14,

      backgroundColor:
        theme.colors.background,
    },

    header: {
      gap:
        10,
    },

    eyebrow: {
      color:
        theme.colors.primary,

      fontWeight:
        '800',

      fontSize:
        12,
    },

    title: {
      fontSize:
        28,

      fontWeight:
        '900',

      color:
        theme.colors.text,
    },

    copy: {
      color:
        theme.colors.textSecondary,

      lineHeight:
        20,
    },

    card: {
      padding:
        18,

      borderRadius:
        18,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,

      gap:
        8,
    },

    sectionTitle: {
      fontSize:
        18,

      fontWeight:
        '800',

      color:
        theme.colors.text,
    },

    field: {
      marginTop:
        8,
    },

    label: {
      color:
        theme.colors.text,

      fontWeight:
        '700',

      marginBottom:
        6,
    },

    input: {
      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      borderRadius:
        12,

      padding:
        12,

      color:
        theme.colors.text,

      backgroundColor:
        theme.colors.background,
    },

    inputError: {
      borderColor:
        theme.colors.danger,
    },

    multiline: {
      minHeight:
        88,

      textAlignVertical:
        'top',
    },

    row: {
      flexDirection:
        'row',

      gap:
        10,

      marginTop:
        12,

      flexWrap:
        'wrap',
    },

    primary: {
      paddingHorizontal:
        16,

      minHeight:
        46,

      borderRadius:
        12,

      backgroundColor:
        theme.colors.primary,

      alignItems:
        'center',

      justifyContent:
        'center',
    },

    primaryText: {
      color:
        theme.colors.textInverse,

      fontWeight:
        '800',
    },

    secondary: {
      paddingHorizontal:
        14,

      minHeight:
        44,

      borderRadius:
        12,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      alignItems:
        'center',

      justifyContent:
        'center',
    },

    secondaryText: {
      color:
        theme.colors.primary,

      fontWeight:
        '700',
    },

    danger: {
      paddingHorizontal:
        14,

      minHeight:
        44,

      borderRadius:
        12,

      borderWidth:
        1,

      borderColor:
        theme.colors.danger,

      alignItems:
        'center',

      justifyContent:
        'center',
    },

    dangerText: {
      color:
        theme.colors.danger,

      fontWeight:
        '800',
    },

    disabled: {
      opacity:
        0.55,
    },

    error: {
      color:
        theme.colors.danger,

      fontSize:
        14,
    },

    name: {
      fontSize:
        18,

      fontWeight:
        '800',

      color:
        theme.colors.text,
    },

    backdrop: {
      flex:
        1,

      backgroundColor:
        'rgba(0,0,0,.35)',

      justifyContent:
        'center',

      padding:
        24,
    },

    modal: {
      backgroundColor:
        theme.colors.surface,

      borderRadius:
        20,

      padding:
        20,

      gap:
        14,
    },
  });
}
