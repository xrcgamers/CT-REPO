// CARETAKE_PAYMENT_UX_REDESIGN_V1
// CARETAKE_HOME_EARNINGS_OVERVIEW_V1
// CARETAKE_CARETAKER_TAB_NAV_FIX_V2
import { typography as careTypography } from '@/design/typography';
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
import { router } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import {
  CaretakerProfileIdentityCard,
} from '@/features/caretaker/components/CaretakerProfileIdentityCard';
import { mobileTheme as theme } from '@/design';
import { getUserErrorMessage } from '@/lib/user-error';

function normalizeUgandanPhone(value: string): string | null {
  const phone = value.trim().replace(/[\s()-]/g, '');

  if (/^07\d{8}$/.test(phone)) {
    return `+256${phone.slice(1)}`;
  }

  if (/^\+2567\d{8}$/.test(phone)) {
    return phone;
  }

  return null;
}


export default function AccountScreen() {
  const { session, signOut, updateProfile } = useAuth();
  const user = session?.user;

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setFirstName(user?.firstName ?? '');
    setLastName(user?.lastName ?? '');
    setPhone(user?.phone ?? '');
  }, [user?.firstName, user?.lastName, user?.phone]);

  const normalizedPhone = useMemo(
    () => (phone.trim() ? normalizeUgandanPhone(phone) : null),
    [phone],
  );

  const changed =
    firstName.trim() !== (user?.firstName ?? '') ||
    lastName.trim() !== (user?.lastName ?? '') ||
    (normalizedPhone ?? phone.trim()) !== (user?.phone ?? '');

  async function save() {
    if (saving) return;

    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();

    if (!cleanFirstName) {
      setError('Enter your first name.');
      return;
    }

    if (!cleanLastName) {
      setError('Enter your last name.');
      return;
    }

    if (!phone.trim()) {
      setError('Add your phone number so CareTake can coordinate assignments.');
      return;
    }

    const cleanPhone = normalizeUgandanPhone(phone);

    if (!cleanPhone) {
      setError('Enter a Uganda phone number as 07XXXXXXXX or +2567XXXXXXXX.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const updated = await updateProfile({
        firstName: cleanFirstName,
        lastName: cleanLastName,
        phone: cleanPhone,
      });

      setFirstName(updated.firstName ?? '');
      setLastName(updated.lastName ?? '');
      setPhone(updated.phone ?? cleanPhone);
      setSuccess('Profile saved.');
    } catch (e: any) {
      setError(getUserErrorMessage(e, 'We could not save your profile. Please try again.'));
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

        <CaretakerProfileIdentityCard
          firstName={
            session?.user?.firstName
          }
          lastName={
            session?.user?.lastName
          }
          profilePhoto={
            typeof session?.user?.profilePhoto === 'string'
              ? session.user.profilePhoto
              : null
          }
          publicCode={
            (session?.user as any)
              ?.caretakerProfile
              ?.publicCode
          }
        />

        <Text style={styles.title}>Profile</Text>

        <Text style={styles.subtitle}>
          Your CareTake account, work and payment settings.
        </Text>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.firstName?.[0] || user?.email?.[0] || 'C').toUpperCase()}
            </Text>
          </View>

          <Text style={styles.name}>
            {[user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
              'CareTake Caretaker'}
          </Text>

          {user?.email ? <Text style={styles.meta}>{user.email}</Text> : null}

          <View style={styles.completeBadge}>
            <Text style={styles.completeBadgeText}>Caretaker account</Text>
          </View>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.sectionEyebrow}>PERSONAL DETAILS</Text>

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
            <Text style={styles.label}>Email</Text>

            <View style={styles.readOnlyInput}>
              <Text style={styles.readOnlyText}>{user?.email || 'Not set'}</Text>
            </View>

            <Text style={styles.hint}>
              Email changes require separate identity verification.
            </Text>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}

          {success ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{success}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={save}
            disabled={saving || !changed}
            style={[
              styles.saveButton,
              (saving || !changed) && styles.disabled,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={theme.colors.background} />
            ) : (
              <Text style={styles.saveButtonText}>Save profile</Text>
            )}
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Work & money</Text>
        <View style={styles.list}>
          <Row
            label="Activity"
            description="Upcoming and completed care assignments"
            onPress={() =>
              router.replace(
                '/(caretaker)/schedule',
              )
            }
          />
          <Row
            label="Care"
            description="Care requests and active care"
            onPress={() =>
              router.replace(
                '/(caretaker)/caretake',
              )
            }
          />
          <Row
            label="Earnings & payments"
            description="Earnings, CareTake fees and contract payouts"
            onPress={() =>
              router.push(
                '/(caretaker)/earnings',
              )
            }
            last
          />
        </View>

        <Text style={styles.sectionTitle}>Support</Text>
        <View style={styles.accountNote}>
          <Text style={styles.accountNoteTitle}>Caretaker account</Text>
          <Text style={styles.accountNoteBody}>
            CareTake manages approved services and qualifications. Contact support if your work access or approved care services need to change.
          </Text>
        </View>

        <Pressable style={styles.signOut} onPress={signOut}>
          <Text style={styles.signOutText}>Sign out</Text>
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
  keyboardType?: 'default' | 'phone-pad';
  autoCapitalize?: 'none' | 'words';
  hint?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={styles.input}
      />

      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

function Row({
  label,
  description,
  onPress,
  last = false,
}: {
  label: string;
  description?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        last && styles.rowLast,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowCopy}>
        <Text style={styles.rowText}>{label}</Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      <Text style={styles.rowArrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionEyebrow: {...careTypography.label, color: theme.colors.textSecondary, marginBottom: 8},
  safe: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  screen: {
    padding: 20,
    paddingBottom: 120,
  },
  title: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  subtitle: {
    ...careTypography.headline,
    marginTop: 7,
    color: theme.colors.textSecondary,
  },
  profile: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
    borderWidth: 1,
    borderColor: theme.colors.primaryDark,
  },
  avatarText: {
    ...careTypography.body,
    color: theme.colors.primary,
  },
  name: {
    ...careTypography.headline,
    marginTop: 14,
    color: theme.colors.text,
  },
  meta: {
    ...careTypography.caption,
    marginTop: 5,
    color: theme.colors.textSecondary,
  },
  completeBadge: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.primarySoft,
  },
  completeBadgeText: {
    ...careTypography.label,
    color: theme.colors.primary,
  },
  formCard: {
    marginTop: 18,
    padding: 18,
    borderRadius: 22,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  field: {
    marginTop: 17,
  },
  readOnlyField: {
    marginTop: 17,
  },
  label: {
    ...careTypography.label,
    color: theme.colors.textSecondary,
  },
  input: {
    ...careTypography.body,
    marginTop: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    color: theme.colors.text,
  },
  readOnlyInput: {
    marginTop: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  readOnlyText: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
  },
  hint: {
    ...careTypography.caption,
    marginTop: 7,
    color: theme.colors.textSecondary,
  },
  errorBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    backgroundColor: theme.colors.dangerSoft,
  },
  error: {
    ...careTypography.body,
    color: theme.colors.danger,
  },
  successBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.primarySoft,
  },
  successText: {
    ...careTypography.body,
    color: theme.colors.primary,
  },
  saveButton: {
    marginTop: 18,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
  },
  disabled: {
    opacity: 0.45,
  },
  saveButtonText: {
    ...careTypography.button,
    color: theme.colors.background,
    textAlign: 'center',
  },
  sectionTitle: {
    ...careTypography.headline,
    marginTop: 22,
    color: theme.colors.text,
  },
  accountNote: {
    marginTop: 10,
    padding: 16,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  accountNoteTitle: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  accountNoteBody: {
    ...careTypography.body,
    marginTop: 6,
    color: theme.colors.textSecondary,
  },
  list: {
    marginTop: 10,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  row: {
    minHeight: 58,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowCopy: {
    flex: 1,
    paddingRight: 12,
  },
  rowText: {
    ...careTypography.body,
    color: theme.colors.text,
  },
  rowDescription: {
    ...careTypography.body,
    marginTop: 3,
    color: theme.colors.textSecondary,
  },
  pressed: {
    opacity: 0.72,
  },
  rowArrow: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
  },
  signOut: {
    marginTop: 18,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.danger,
  },
  signOutText: {
    ...careTypography.body,
    color: theme.colors.danger,
  },
});
