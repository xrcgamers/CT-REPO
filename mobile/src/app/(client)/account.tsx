import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { theme } from '@/lib/theme';

function normalizeUgandanPhone(value: string): string | null {
  const phone = value
    .trim()
    .replace(/[\s()-]/g, '');

  if (/^07\d{8}$/.test(phone)) {
    return `+256${phone.slice(1)}`;
  }

  if (/^\+2567\d{8}$/.test(phone)) {
    return phone;
  }

  return null;
}

export default function AccountScreen() {
  const {
    session,
    signOut,
    updateProfile,
  } = useAuth();

  const user = session?.user;

  const [firstName, setFirstName] =
    useState(user?.firstName ?? '');
  const [lastName, setLastName] =
    useState(user?.lastName ?? '');
  const [phone, setPhone] =
    useState(user?.phone ?? '');

  const [saving, setSaving] =
    useState(false);
  const [error, setError] =
    useState<string | null>(null);
  const [success, setSuccess] =
    useState<string | null>(null);

  useEffect(() => {
    setFirstName(user?.firstName ?? '');
    setLastName(user?.lastName ?? '');
    setPhone(user?.phone ?? '');
  }, [
    user?.firstName,
    user?.lastName,
    user?.phone,
  ]);

  const normalizedPhone =
    useMemo(
      () =>
        phone.trim()
          ? normalizeUgandanPhone(phone)
          : null,
      [phone],
    );

  const changed =
    firstName.trim() !==
      (user?.firstName ?? '') ||
    lastName.trim() !==
      (user?.lastName ?? '') ||
    (normalizedPhone ??
      phone.trim()) !==
      (user?.phone ?? '');

  async function save() {
    if (saving) return;

    const cleanFirstName =
      firstName.trim();
    const cleanLastName =
      lastName.trim();

    if (!cleanFirstName) {
      setError(
        'Enter your first name.',
      );
      return;
    }

    if (!cleanLastName) {
      setError(
        'Enter your last name.',
      );
      return;
    }

    if (!phone.trim()) {
      setError(
        'Add a phone number before booking care.',
      );
      return;
    }

    const cleanPhone =
      normalizeUgandanPhone(phone);

    if (!cleanPhone) {
      setError(
        'Enter a Uganda phone number as 07XXXXXXXX or +2567XXXXXXXX.',
      );
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const updated =
        await updateProfile({
          firstName: cleanFirstName,
          lastName: cleanLastName,
          phone: cleanPhone,
        });

      setFirstName(
        updated.firstName ?? '',
      );
      setLastName(
        updated.lastName ?? '',
      );
      setPhone(
        updated.phone ?? cleanPhone,
      );

      setSuccess(
        'Profile saved. Your phone number can now be used for bookings.',
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not save your profile.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          Account
        </Text>

        <Text style={styles.subtitle}>
          Keep your contact details current so
          Caretake can coordinate bookings and
          care sessions.
        </Text>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(
                user?.firstName?.[0] ||
                user?.email?.[0] ||
                'C'
              ).toUpperCase()}
            </Text>
          </View>

          <Text style={styles.name}>
            {[
              user?.firstName,
              user?.lastName,
            ]
              .filter(Boolean)
              .join(' ') ||
              'Caretake Client'}
          </Text>

          {user?.email ? (
            <Text style={styles.meta}>
              {user.email}
            </Text>
          ) : null}

          {user?.phone ? (
            <View style={styles.completeBadge}>
              <Text
                style={
                  styles.completeBadgeText
                }
              >
                Phone added
              </Text>
            </View>
          ) : (
            <View style={styles.warningBadge}>
              <Text
                style={
                  styles.warningBadgeText
                }
              >
                Phone required for booking
              </Text>
            </View>
          )}
        </View>

        <View style={styles.formCard}>
          <Text style={styles.sectionEyebrow}>
            PERSONAL DETAILS
          </Text>

          <Field
            label="First name"
            value={firstName}
            onChangeText={(value) => {
              setFirstName(value);
              setSuccess(null);
            }}
            placeholder="First name"
            autoCapitalize="words"
          />

          <Field
            label="Last name"
            value={lastName}
            onChangeText={(value) => {
              setLastName(value);
              setSuccess(null);
            }}
            placeholder="Last name"
            autoCapitalize="words"
          />

          <Field
            label="Phone number"
            value={phone}
            onChangeText={(value) => {
              setPhone(value);
              setSuccess(null);
            }}
            placeholder="07XXXXXXXX"
            keyboardType="phone-pad"
            hint="Uganda numbers: 07XXXXXXXX or +2567XXXXXXXX"
          />

          <View style={styles.readOnlyField}>
            <Text style={styles.label}>
              Email
            </Text>

            <View style={styles.readOnlyInput}>
              <Text style={styles.readOnlyText}>
                {user?.email || 'Not set'}
              </Text>
            </View>

            <Text style={styles.hint}>
              Email changes require separate
              identity verification.
            </Text>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.error}>
                {error}
              </Text>
            </View>
          ) : null}

          {success ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>
                {success}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={save}
            disabled={
              saving || !changed
            }
            style={[
              styles.saveButton,
              (saving || !changed) &&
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
                  styles.saveButtonText
                }
              >
                Save changes
              </Text>
            )}
          </Pressable>
        </View>

        <View style={styles.list}>
          <Row
            label="Care recipients"
          />
          <Row
            label="Notifications"
          />
          <Row
            label="Privacy & security"
          />
          <Row
            label="Help & support"
            last
          />
        </View>

        <Pressable
          style={styles.signOut}
          onPress={signOut}
        >
          <Text style={styles.signOutText}>
            Sign out
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'none',
  hint,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?:
    | 'default'
    | 'phone-pad';
  autoCapitalize?:
    | 'none'
    | 'words';
  hint?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
      </Text>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={
          theme.colors.muted
        }
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={styles.input}
      />

      {hint ? (
        <Text style={styles.hint}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function Row({
  label,
  last = false,
}: {
  label: string;
  last?: boolean;
}) {
  return (
    <Pressable
      style={[
        styles.row,
        last && styles.rowLast,
      ]}
    >
      <Text style={styles.rowText}>
        {label}
      </Text>

      <Text style={styles.rowArrow}>
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor:
      theme.colors.midnight,
  },

  screen: {
    padding: 20,
    paddingBottom: 32,
  },

  title: {
    color: theme.colors.white,
    fontSize: 28,
    fontWeight: '800',
  },

  subtitle: {
    marginTop: 7,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 20,
  },

  profile: {
    marginTop: 22,
    alignItems: 'center',
    paddingVertical: 25,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(35,169,189,0.15)',
    borderWidth: 1,
    borderColor:
      theme.colors.primaryDark,
  },

  avatarText: {
    color:
      theme.colors.primaryLight,
    fontSize: 28,
    fontWeight: '900',
  },

  name: {
    marginTop: 14,
    color: theme.colors.white,
    fontSize: 19,
    fontWeight: '800',
  },

  meta: {
    marginTop: 5,
    color: theme.colors.muted,
    fontSize: 13,
  },

  completeBadge: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor:
      'rgba(35,169,189,.4)',
    backgroundColor:
      'rgba(35,169,189,.1)',
  },

  completeBadgeText: {
    color:
      theme.colors.primaryLight,
    fontSize: 11,
    fontWeight: '800',
  },

  warningBadge: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor:
      'rgba(255,181,71,.45)',
    backgroundColor:
      'rgba(255,181,71,.08)',
  },

  warningBadgeText: {
    color: '#FFC76A',
    fontSize: 11,
    fontWeight: '800',
  },

  formCard: {
    marginTop: 18,
    padding: 18,
    borderRadius: 20,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  sectionEyebrow: {
    color:
      theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  field: {
    marginTop: 17,
  },

  readOnlyField: {
    marginTop: 17,
  },

  label: {
    color:
      theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },

  input: {
    marginTop: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    backgroundColor:
      theme.colors.midnight,
    color: theme.colors.white,
    fontSize: 15,
  },

  readOnlyInput: {
    marginTop: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    backgroundColor:
      'rgba(255,255,255,.025)',
  },

  readOnlyText: {
    color: theme.colors.muted,
    fontSize: 14,
  },

  hint: {
    marginTop: 7,
    color: theme.colors.muted,
    fontSize: 10,
    lineHeight: 15,
  },

  errorBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,.45)',
    backgroundColor:
      'rgba(231,76,60,.08)',
  },

  error: {
    color: '#FF9C91',
    fontSize: 12,
    lineHeight: 18,
  },

  successBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor:
      'rgba(35,169,189,.4)',
    backgroundColor:
      'rgba(35,169,189,.08)',
  },

  successText: {
    color:
      theme.colors.primaryLight,
    fontSize: 12,
    lineHeight: 18,
  },

  saveButton: {
    marginTop: 18,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor:
      theme.colors.primary,
  },

  disabled: {
    opacity: 0.45,
  },

  saveButtonText: {
    color:
      theme.colors.midnight,
    fontSize: 15,
    fontWeight: '900',
  },

  list: {
    marginTop: 18,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    backgroundColor:
      theme.colors.onyx,
  },

  row: {
    minHeight: 58,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    borderBottomWidth: 1,
    borderBottomColor:
      theme.colors.border,
  },

  rowLast: {
    borderBottomWidth: 0,
  },

  rowText: {
    color:
      theme.colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },

  rowArrow: {
    color: theme.colors.muted,
    fontSize: 23,
  },

  signOut: {
    marginTop: 18,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,0.45)',
  },

  signOutText: {
    color: '#FF9C91',
    fontSize: 15,
    fontWeight: '800',
  },
});