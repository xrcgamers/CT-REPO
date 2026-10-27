import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { mobileTheme as theme } from '@/design';
import {
  createCareRecipient,
  deleteCareRecipient,
  listCareRecipients,
  updateCareRecipient,
} from '@/lib/booking-api';
import { getUserErrorMessage } from '@/lib/user-error';
import type {
  CareRecipient,
  CreateCareRecipientPayload,
} from '@/types/booking';

type Form = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  relationship: string;
  medicalNotes: string;
  allergies: string;
  emergencyInstructions: string;
  specialNeeds: string;
};

const empty: Form = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  relationship: '',
  medicalNotes: '',
  allergies: '',
  emergencyInstructions: '',
  specialNeeds: '',
};

const optional = (value: string) => value.trim() || undefined;

export default function RecipientsScreen() {
  const { session } = useAuth();
  const token = session?.accessToken ?? '';

  const [items, setItems] = useState<CareRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingAdd, setSavingAdd] = useState(false);
  const [error, setError] = useState('');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Form>(empty);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [add, setAdd] = useState<Form>(empty);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');

    try {
      const response = await listCareRecipients(token);
      setItems(response.data ?? []);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(e, 'We could not load the people you care for.'),
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function fromRecipient(recipient: CareRecipient): Form {
    return {
      firstName: recipient.firstName ?? '',
      lastName: recipient.lastName ?? '',
      dateOfBirth: recipient.dateOfBirth
        ? String(recipient.dateOfBirth).slice(0, 10)
        : '',
      relationship: recipient.relationship ?? '',
      medicalNotes: recipient.medicalNotes ?? '',
      allergies: recipient.allergies ?? '',
      emergencyInstructions: recipient.emergencyInstructions ?? '',
      specialNeeds: recipient.specialNeeds ?? '',
    };
  }

  function openEdit(recipient: CareRecipient) {
    if (expandedId === recipient.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(recipient.id);
    setConfirmRemoveId(null);
    setEdit(fromRecipient(recipient));
  }

  function payload(form: Form): CreateCareRecipientPayload {
    return {
      firstName: form.firstName.trim(),
      lastName: optional(form.lastName),
      dateOfBirth: optional(form.dateOfBirth),
      relationship: optional(form.relationship),
      medicalNotes: optional(form.medicalNotes),
      allergies: optional(form.allergies),
      emergencyInstructions: optional(form.emergencyInstructions),
      specialNeeds: optional(form.specialNeeds),
      isActive: true,
    } as CreateCareRecipientPayload;
  }

  async function saveNew() {
    if (!token || savingAdd) return;
    if (add.firstName.trim().length < 2) {
      setError("Please enter the person's first name.");
      return;
    }

    setSavingAdd(true);
    setError('');

    try {
      const response = await createCareRecipient(token, payload(add));
      setItems((current) => [response.data, ...current]);
      setAdd(empty);
      setAddOpen(false);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not add this person.'));
    } finally {
      setSavingAdd(false);
    }
  }

  async function saveEdit(recipient: CareRecipient) {
    if (!token || busyId) return;
    if (edit.firstName.trim().length < 2) {
      setError("Please enter the person's first name.");
      return;
    }

    setBusyId(recipient.id);
    setError('');

    try {
      const response = await updateCareRecipient(
        token,
        recipient.id,
        payload(edit),
      );
      setItems((current) =>
        current.map((entry) =>
          entry.id === recipient.id ? response.data : entry,
        ),
      );
      setExpandedId(null);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not save these details.'));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(recipient: CareRecipient) {
    if (!token || busyId) return;

    setBusyId(recipient.id);
    setError('');

    try {
      await deleteCareRecipient(token, recipient.id);
      setItems((current) =>
        current.filter((entry) => entry.id !== recipient.id),
      );
      if (expandedId === recipient.id) setExpandedId(null);
      setConfirmRemoveId(null);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not remove this person.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/(client)/account' as any)}
          style={styles.back}
        >
          <Text style={styles.backText}>← Back to Account</Text>
        </Pressable>

        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>PEOPLE YOU CARE FOR</Text>
            <Text style={styles.title}>Care recipients</Text>
            <Text style={styles.subtitle}>
              Keep their care details ready for future bookings.
            </Text>
          </View>

          <Pressable
            onPress={() => {
              setAdd(empty);
              setAddOpen(true);
              setError('');
            }}
            style={styles.addButton}
          >
            <Text style={styles.addButtonText}>+ Add person</Text>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={theme.colors.primary} style={styles.loader} />
        ) : null}

        {!loading && items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No one added yet</Text>
            <Text style={styles.emptyText}>
              Add the first person you arrange care for.
            </Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {items.map((recipient) => {
            const expanded = expandedId === recipient.id;
            const confirming = confirmRemoveId === recipient.id;
            const fullName = [recipient.firstName, recipient.lastName]
              .filter(Boolean)
              .join(' ');

            return (
              <View key={recipient.id} style={styles.card}>
                <Text style={styles.name}>{fullName}</Text>
                {recipient.relationship ? (
                  <Text style={styles.meta}>{recipient.relationship}</Text>
                ) : null}
                {recipient.dateOfBirth ? (
                  <Text style={styles.meta}>
                    Born {String(recipient.dateOfBirth).slice(0, 10)}
                  </Text>
                ) : null}

                <View style={styles.actions}>
                  <Pressable
                    onPress={() => openEdit(recipient)}
                    style={styles.textButton}
                  >
                    <Text style={styles.textButtonText}>
                      {expanded ? 'Close' : 'Edit details'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      setConfirmRemoveId(confirming ? null : recipient.id)
                    }
                    style={styles.removeButton}
                  >
                    <Text style={styles.removeText}>
                      {confirming ? 'Cancel' : 'Remove'}
                    </Text>
                  </Pressable>
                </View>

                {confirming ? (
                  <View style={styles.confirmStrip}>
                    <Text style={styles.confirmText}>
                      Remove {recipient.firstName} from your care list? Past care
                      history stays unchanged.
                    </Text>
                    <Pressable
                      disabled={busyId === recipient.id}
                      onPress={() => void remove(recipient)}
                      style={styles.confirmDanger}
                    >
                      {busyId === recipient.id ? (
                        <ActivityIndicator color={theme.colors.textInverse} />
                      ) : (
                        <Text style={styles.confirmDangerText}>Yes, remove</Text>
                      )}
                    </Pressable>
                  </View>
                ) : null}

                {expanded ? (
                  <View style={styles.expanded}>
                    <RecipientFields form={edit} setForm={setEdit} />
                    <Pressable
                      disabled={busyId === recipient.id}
                      onPress={() => void saveEdit(recipient)}
                      style={styles.primary}
                    >
                      {busyId === recipient.id ? (
                        <ActivityIndicator color={theme.colors.textInverse} />
                      ) : (
                        <Text style={styles.primaryText}>Save changes</Text>
                      )}
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <Modal
        visible={addOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAddOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.scrim} onPress={() => setAddOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetGrabber} />
            <View style={styles.sheetHeader}>
              <View style={styles.headerCopy}>
                <Text style={styles.sheetTitle}>Add someone</Text>
                <Text style={styles.sheetSubtitle}>
                  You can add more care preferences later.
                </Text>
              </View>
              <Pressable onPress={() => setAddOpen(false)}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <RecipientFields form={add} setForm={setAdd} />
              <Pressable
                disabled={savingAdd}
                onPress={() => void saveNew()}
                style={styles.primary}
              >
                {savingAdd ? (
                  <ActivityIndicator color={theme.colors.textInverse} />
                ) : (
                  <Text style={styles.primaryText}>Add person</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function RecipientFields({
  form,
  setForm,
}: {
  form: Form;
  setForm: React.Dispatch<React.SetStateAction<Form>>;
}) {
  function field(
    key: keyof Form,
    label: string,
    multiline = false,
    placeholder?: string,
  ) {
    return (
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
          value={form[key]}
          onChangeText={(value) =>
            setForm((current) => ({ ...current, [key]: value }))
          }
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textTertiary}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[styles.input, multiline && styles.multiline]}
        />
      </View>
    );
  }

  return (
    <>
      <View style={styles.twoCol}>
        <View style={styles.flex}>{field('firstName', 'First name')}</View>
        <View style={styles.flex}>{field('lastName', 'Last name')}</View>
      </View>
      <View style={styles.twoCol}>
        <View style={styles.flex}>
          {field('relationship', 'Relationship', false, 'e.g. Daughter')}
        </View>
        <View style={styles.flex}>
          {field('dateOfBirth', 'Date of birth', false, 'YYYY-MM-DD')}
        </View>
      </View>
      {field('allergies', 'Allergies', true)}
      {field('medicalNotes', 'Care notes', true)}
      {field('specialNeeds', 'Support preferences', true)}
      {field('emergencyInstructions', 'Emergency instructions', true)}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 20, paddingBottom: 100 },
  back: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginBottom: 8,
  },
  backText: { ...theme.typography.button, color: theme.colors.primary },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerCopy: { flex: 1 },
  eyebrow: { ...theme.typography.label, color: theme.colors.primary },
  title: { ...theme.typography.titleLarge, color: theme.colors.text, marginTop: 4 },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  addButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
  },
  addButtonText: { ...theme.typography.button, color: theme.colors.textInverse },
  loader: { marginTop: 24 },
  errorBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceMuted,
  },
  error: { ...theme.typography.body, color: theme.colors.danger },
  empty: {
    marginTop: 28,
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surfaceMuted,
  },
  emptyTitle: { ...theme.typography.headline, color: theme.colors.text },
  emptyText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  list: { marginTop: 20, gap: 10 },
  card: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: 15,
  },
  name: { ...theme.typography.headline, color: theme.colors.text },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  actions: { flexDirection: 'row', gap: 6, marginTop: 10 },
  textButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10 },
  textButtonText: { ...theme.typography.button, color: theme.colors.primary },
  removeButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10 },
  removeText: { ...theme.typography.button, color: theme.colors.danger },
  confirmStrip: {
    marginTop: 10,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceMuted,
  },
  confirmText: { ...theme.typography.body, color: theme.colors.textSecondary },
  confirmDanger: {
    alignSelf: 'flex-start',
    marginTop: 10,
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.danger,
  },
  confirmDangerText: { ...theme.typography.button, color: theme.colors.textInverse },
  expanded: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  field: { marginTop: 10 },
  fieldLabel: { ...theme.typography.label, color: theme.colors.text, marginBottom: 5 },
  input: {
    ...theme.typography.body,
    color: theme.colors.text,
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.background,
  },
  multiline: { minHeight: 82, paddingTop: 12 },
  twoCol: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  primary: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
  },
  primaryText: { ...theme.typography.button, color: theme.colors.textInverse },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.28)' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 34,
  },
  sheetGrabber: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.border,
    marginBottom: 14,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 8 },
  sheetTitle: { ...theme.typography.headline, color: theme.colors.text },
  sheetSubtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  closeText: { ...theme.typography.button, color: theme.colors.primary },
});
