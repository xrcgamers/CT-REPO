import {
  useCallback,
  useState,
  useEffect,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  router,
  useLocalSearchParams,
} from 'expo-router';

import { SafeAreaView } from
  'react-native-safe-area-context';

import { useAuth } from
  '@/context/auth-context';

import {
  createCareRecipient,
  deleteCareRecipient,
  listCareRecipients,
  updateCareRecipient,
} from '@/lib/booking-api';

import { theme } from '@/lib/theme';

export default function BookingRecipientFormScreen() {
  const { session } = useAuth();

  const params =
    useLocalSearchParams<{
      mode?: string;
      recipientId?: string;
    }>();

  const editing =
    params.mode === 'edit' &&
    Boolean(params.recipientId);

  const [loaded, setLoaded] =
    useState(!editing);

  const [saving, setSaving] =
    useState(false);

  const [deleting, setDeleting] =
    useState(false);

  const [firstName, setFirstName] =
    useState('');

  const [lastName, setLastName] =
    useState('');

  const [dateOfBirth, setDateOfBirth] =
    useState('');

  const [relationship, setRelationship] =
    useState('');

  const [medicalNotes, setMedicalNotes] =
    useState('');

  const [allergies, setAllergies] =
    useState('');

  const [
    emergencyInstructions,
    setEmergencyInstructions,
  ] = useState('');

  const [specialNeeds, setSpecialNeeds] =
    useState('');

  const [error, setError] =
    useState<string | null>(null);

  const loadExisting =
    useCallback(async () => {
      if (
        !editing ||
        !session?.accessToken ||
        !params.recipientId
      ) {
        return;
      }

      try {
        setError(null);

        const response =
          await listCareRecipients(
            session.accessToken,
          );

        const person =
          response.data.find(
            (item) =>
              item.id ===
              params.recipientId,
          );

        if (!person) {
          throw new Error(
            'This saved person could not be found.',
          );
        }

        setFirstName(
          person.firstName ?? '',
        );

        setLastName(
          person.lastName ?? '',
        );

        setDateOfBirth(
          person.dateOfBirth
            ? person.dateOfBirth.slice(
                0,
                10,
              )
            : '',
        );

        setRelationship(
          person.relationship ?? '',
        );

        setMedicalNotes(
          person.medicalNotes ?? '',
        );

        setAllergies(
          person.allergies ?? '',
        );

        setEmergencyInstructions(
          person.emergencyInstructions ??
            '',
        );

        setSpecialNeeds(
          person.specialNeeds ?? '',
        );
      } catch (e: any) {
        setError(
          e?.message ||
            'We could not load this person.',
        );
      } finally {
        setLoaded(true);
      }
    }, [
      editing,
      params.recipientId,
      session?.accessToken,
    ]);

  useEffect(() => {
    void loadExisting();
  }, [loadExisting]);

  const cleanFirstName =
    firstName.trim();

  const validFirstName =
    cleanFirstName.length >= 2 &&
    cleanFirstName.length <= 100;

  const validDate =
    !dateOfBirth ||
    isValidDateOfBirth(
      dateOfBirth,
    );

  const canSave =
    validFirstName &&
    lastName.trim().length <= 100 &&
    relationship.trim().length <= 100 &&
    medicalNotes.trim().length <= 2000 &&
    allergies.trim().length <= 1000 &&
    emergencyInstructions.trim()
      .length <= 2000 &&
    specialNeeds.trim().length <= 2000 &&
    validDate &&
    !saving;

  async function save() {
    if (
      !session?.accessToken ||
      !canSave
    ) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const payload = {
        firstName:
          cleanFirstName,

        ...(lastName.trim()
          ? {
              lastName:
                lastName.trim(),
            }
          : {}),

        ...(dateOfBirth
          ? {
              dateOfBirth,
            }
          : {}),

        ...(relationship.trim()
          ? {
              relationship:
                relationship.trim(),
            }
          : {}),

        ...(medicalNotes.trim()
          ? {
              medicalNotes:
                medicalNotes.trim(),
            }
          : {}),

        ...(allergies.trim()
          ? {
              allergies:
                allergies.trim(),
            }
          : {}),

        ...(emergencyInstructions.trim()
          ? {
              emergencyInstructions:
                emergencyInstructions.trim(),
            }
          : {}),

        ...(specialNeeds.trim()
          ? {
              specialNeeds:
                specialNeeds.trim(),
            }
          : {}),

        isActive: true,
      };

      if (
        editing &&
        params.recipientId
      ) {
        await updateCareRecipient(
          session.accessToken,
          params.recipientId,
          payload,
        );
      } else {
        await createCareRecipient(
          session.accessToken,
          payload,
        );
      }

      router.replace(
        '/(client)/booking-recipient',
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not save this person.',
      );
    } finally {
      setSaving(false);
    }
  }

  function askDelete() {
    if (
      !editing ||
      !params.recipientId
    ) {
      return;
    }

    if (Platform.OS === 'web') {
      const confirmed =
        window.confirm(
          'Remove this saved person?',
        );

      if (confirmed) {
        void remove();
      }

      return;
    }

    Alert.alert(
      'Remove saved person?',
      'They will no longer appear when creating new care bookings.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            void remove(),
        },
      ],
    );
  }

  async function remove() {
    if (
      !session?.accessToken ||
      !params.recipientId
    ) {
      return;
    }

    try {
      setDeleting(true);
      setError(null);

      await deleteCareRecipient(
        session.accessToken,
        params.recipientId,
      );

      router.replace(
        '/(client)/booking-recipient',
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not remove this person.',
      );
    } finally {
      setDeleting(false);
    }
  }

  if (!loaded) {
    return (
      <SafeAreaView
        style={styles.safe}
      >
        <View
          style={styles.loading}
        >
          <ActivityIndicator
            color={
              theme.colors.primary
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={
          styles.screen
        }
      >
        <Pressable
          onPress={() =>
            router.replace(
              '/(client)/booking-recipient',
            )
          }
          style={styles.back}
        >
          <Text
            style={
              styles.backText
            }
          >
            ‹ Back
          </Text>
        </Pressable>

        <Text style={styles.title}>
          {editing
            ? 'Edit care details'
            : 'Add someone'}
        </Text>

        <Text style={styles.subtitle}>
          Keep important information here
          so the caretaker can prepare for
          the session.
        </Text>

        {error ? (
          <View
            style={
              styles.errorBox
            }
          >
            <Text
              style={
                styles.error
              }
            >
              {error}
            </Text>
          </View>
        ) : null}

        <FieldLabel
          label="First name"
          required
        />

        <TextInput
          value={firstName}
          onChangeText={setFirstName}
          maxLength={100}
          placeholder="First name"
          placeholderTextColor={
            theme.colors.muted
          }
          autoCapitalize="words"
          style={[
            styles.input,
            firstName.length > 0 &&
              !validFirstName &&
              styles.inputInvalid,
          ]}
        />

        {firstName.length > 0 &&
        !validFirstName ? (
          <Text style={styles.validation}>
            First name must be between 2
            and 100 characters.
          </Text>
        ) : null}

        <FieldLabel label="Last name" />

        <TextInput
          value={lastName}
          onChangeText={setLastName}
          maxLength={100}
          placeholder="Optional"
          placeholderTextColor={
            theme.colors.muted
          }
          autoCapitalize="words"
          style={styles.input}
        />

        <FieldLabel
          label="Date of birth"
          hint="Optional · YYYY-MM-DD"
        />

        <TextInput
          value={dateOfBirth}
          onChangeText={(value) =>
            setDateOfBirth(
              value.slice(0, 10),
            )
          }
          maxLength={10}
          placeholder="2018-04-23"
          placeholderTextColor={
            theme.colors.muted
          }
          keyboardType={
            Platform.OS === 'web'
              ? 'default'
              : 'numbers-and-punctuation'
          }
          style={[
            styles.input,
            dateOfBirth.length > 0 &&
              !validDate &&
              styles.inputInvalid,
          ]}
        />

        {dateOfBirth &&
        !validDate ? (
          <Text style={styles.validation}>
            Enter a valid date in
            YYYY-MM-DD format. The date
            cannot be in the future.
          </Text>
        ) : null}

        <FieldLabel
          label="Relationship"
          hint="Optional"
        />

        <TextInput
          value={relationship}
          onChangeText={setRelationship}
          maxLength={100}
          placeholder="e.g. My mother"
          placeholderTextColor={
            theme.colors.muted
          }
          style={styles.input}
        />

        <Text
          style={
            styles.sectionTitle
          }
        >
          Care information
        </Text>

        <Text
          style={
            styles.sectionBody
          }
        >
          Add only information that may
          help the caretaker provide safe,
          appropriate care.
        </Text>

        <FieldLabel
          label="Allergies"
          hint="Optional"
        />

        <TextInput
          value={allergies}
          onChangeText={setAllergies}
          maxLength={1000}
          multiline
          placeholder="Known allergies or reactions"
          placeholderTextColor={
            theme.colors.muted
          }
          style={[
            styles.input,
            styles.multiline,
          ]}
        />

        <FieldLabel
          label="Medical notes"
          hint="Optional"
        />

        <TextInput
          value={medicalNotes}
          onChangeText={
            setMedicalNotes
          }
          maxLength={2000}
          multiline
          placeholder="Important medical information"
          placeholderTextColor={
            theme.colors.muted
          }
          style={[
            styles.input,
            styles.multiline,
          ]}
        />

        <FieldLabel
          label="Special care needs"
          hint="Optional"
        />

        <TextInput
          value={specialNeeds}
          onChangeText={
            setSpecialNeeds
          }
          maxLength={2000}
          multiline
          placeholder="Mobility, communication, routines or other needs"
          placeholderTextColor={
            theme.colors.muted
          }
          style={[
            styles.input,
            styles.multiline,
          ]}
        />

        <FieldLabel
          label="Emergency instructions"
          hint="Optional"
        />

        <TextInput
          value={
            emergencyInstructions
          }
          onChangeText={
            setEmergencyInstructions
          }
          maxLength={2000}
          multiline
          placeholder="What should the caretaker know in an emergency?"
          placeholderTextColor={
            theme.colors.muted
          }
          style={[
            styles.input,
            styles.multiline,
          ]}
        />

        <Pressable
          disabled={!canSave}
          onPress={() =>
            void save()
          }
          style={[
            styles.saveButton,
            !canSave &&
              styles.disabled,
          ]}
        >
          {saving ? (
            <ActivityIndicator
              color={
                theme.colors.midnight
              }
            />
          ) : (
            <Text
              style={
                styles.saveText
              }
            >
              {editing
                ? 'Save Changes'
                : 'Save Person'}
            </Text>
          )}
        </Pressable>

        {editing ? (
          <Pressable
            disabled={deleting}
            onPress={askDelete}
            style={
              styles.deleteButton
            }
          >
            {deleting ? (
              <ActivityIndicator
                color={
                  theme.colors.error
                }
              />
            ) : (
              <Text
                style={
                  styles.deleteText
                }
              >
                Remove Saved Person
              </Text>
            )}
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function FieldLabel({
  label,
  hint,
  required,
}: {
  label: string;
  hint?: string;
  required?: boolean;
}) {
  return (
    <View
      style={
        styles.labelRow
      }
    >
      <Text style={styles.label}>
        {label}
        {required ? ' *' : ''}
      </Text>

      {hint ? (
        <Text
          style={
            styles.labelHint
          }
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function isValidDateOfBirth(
  value: string,
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      value,
    )
  ) {
    return false;
  }

  const date =
    new Date(
      `${value}T00:00:00`,
    );

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return false;
  }

  /*
   * Reject impossible values such as
   * 2026-02-31, which JavaScript would
   * otherwise normalize into March.
   */
  const normalized =
    [
      date.getFullYear(),
      String(
        date.getMonth() + 1,
      ).padStart(2, '0'),
      String(
        date.getDate(),
      ).padStart(2, '0'),
    ].join('-');

  if (normalized !== value) {
    return false;
  }

  return (
    date.getTime() <=
    Date.now()
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.midnight,
    },

    loading: {
      flex: 1,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    screen: {
      padding: 22,
      paddingBottom: 50,
    },

    back: {
      minHeight: 44,
      justifyContent:
        'center',
      alignSelf:
        'flex-start',
    },

    backText: {
      color:
        theme.colors.primaryLight,
      fontSize: 15,
      fontWeight: '700',
    },

    title: {
      marginTop: 18,
      color:
        theme.colors.white,
      fontSize: 28,
      fontWeight: '800',
    },

    subtitle: {
      marginTop: 8,
      color:
        theme.colors.muted,
      fontSize: 13,
      lineHeight: 20,
    },

    errorBox: {
      marginTop: 18,
      padding: 14,
      borderRadius: 14,
      backgroundColor:
        'rgba(231,76,60,.08)',
      borderWidth: 1,
      borderColor:
        'rgba(231,76,60,.35)',
    },

    error: {
      color: '#FF9C91',
      fontSize: 12,
    },

    labelRow: {
      marginTop: 20,
      marginBottom: 7,
      flexDirection: 'row',
      justifyContent:
        'space-between',
      gap: 12,
    },

    label: {
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '800',
    },

    labelHint: {
      color:
        theme.colors.muted,
      fontSize: 10,
    },

    input: {
      minHeight: 52,
      paddingHorizontal: 15,
      borderRadius: 14,
      color:
        theme.colors.white,
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      fontSize: 14,
    },

    inputInvalid: {
      borderColor:
        theme.colors.error,
    },

    validation: {
      marginTop: 6,
      color: '#FF9C91',
      fontSize: 11,
      lineHeight: 16,
    },

    multiline: {
      minHeight: 100,
      paddingTop: 14,
      paddingBottom: 14,
      textAlignVertical: 'top',
    },

    sectionTitle: {
      marginTop: 30,
      color:
        theme.colors.white,
      fontSize: 18,
      fontWeight: '800',
    },

    sectionBody: {
      marginTop: 6,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 18,
    },

    saveButton: {
      marginTop: 30,
      minHeight: 56,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    saveText: {
      color:
        theme.colors.midnight,
      fontSize: 14,
      fontWeight: '900',
    },

    disabled: {
      opacity: 0.4,
    },

    deleteButton: {
      marginTop: 14,
      minHeight: 52,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent:
        'center',
      borderWidth: 1,
      borderColor:
        'rgba(231,76,60,.45)',
    },

    deleteText: {
      color:
        theme.colors.error,
      fontSize: 13,
      fontWeight: '800',
    },
  });