import {
  useCallback,
  useState,
} from 'react';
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
import * as ExpoLocation from 'expo-location';

import { useAuth } from '@/context/auth-context';
import { mobileTheme as theme } from '@/design';
import { GoogleJobLocationPicker } from '@/features/client/location/GoogleJobLocationPicker';
import {
  createServiceLocation,
  deleteServiceLocation,
  listServiceLocations,
  updateServiceLocation,
} from '@/lib/booking-api';
import { getUserErrorMessage } from '@/lib/user-error';
import type { ServiceLocation } from '@/types/booking';

type Details = {
  label: string;
  buildingName: string;
  apartmentNumber: string;
  landmark: string;
  accessInstructions: string;
};

const emptyDetails: Details = {
  label: '',
  buildingName: '',
  apartmentNumber: '',
  landmark: '',
  accessInstructions: '',
};

function clean(value: string) {
  return value.trim() || undefined;
}

export default function LocationsScreen() {
  const { session } = useAuth();
  const token = session?.accessToken ?? '';

  const [items, setItems] = useState<ServiceLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Details>(emptyDetails);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const [addDetails, setAddDetails] = useState<Details>(emptyDetails);
  const [addCoordinate, setAddCoordinate] =
    useState<{ latitude: number; longitude: number } | null>(null);
  const [addAddress, setAddAddress] = useState('');
  const [addProviderPlaceId, setAddProviderPlaceId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const response = await listServiceLocations(token);
      setItems(response.data ?? []);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not load your saved places.'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function openEdit(item: ServiceLocation) {
    if (expandedId === item.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(item.id);
    setConfirmRemoveId(null);
    setEdit({
      label: item.label ?? '',
      buildingName: item.buildingName ?? '',
      apartmentNumber: item.apartmentNumber ?? '',
      landmark: item.landmark ?? '',
      accessInstructions: item.accessInstructions ?? '',
    });
  }

  async function saveEdit(item: ServiceLocation) {
    if (!token || busyId) return;
    setBusyId(item.id);
    setError('');
    try {
      const response = await updateServiceLocation(token, item.id, {
        label: clean(edit.label),
        buildingName: clean(edit.buildingName),
        apartmentNumber: clean(edit.apartmentNumber),
        landmark: clean(edit.landmark),
        accessInstructions: clean(edit.accessInstructions),
      });
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, ...response.data } : entry,
        ),
      );
      setExpandedId(null);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not save this place.'));
    } finally {
      setBusyId(null);
    }
  }

  async function makeDefault(item: ServiceLocation) {
    if (!token || busyId || item.isDefault) return;
    setBusyId(item.id);
    setError('');
    try {
      await updateServiceLocation(token, item.id, { isDefault: true });
      setItems((current) =>
        current.map((entry) => ({ ...entry, isDefault: entry.id === item.id })),
      );
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not change your usual place.'));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(item: ServiceLocation) {
    if (!token || busyId) return;
    setBusyId(item.id);
    setError('');
    try {
      await deleteServiceLocation(token, item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (expandedId === item.id) setExpandedId(null);
      setConfirmRemoveId(null);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not remove this saved place.'));
    } finally {
      setBusyId(null);
    }
  }

  async function openAdd() {
    setError('');
    setAddDetails(emptyDetails);
    setAddAddress('');
    setAddProviderPlaceId(null);
    setAddCoordinate(null);
    setAddOpen(true);

    try {
      const permission = await ExpoLocation.requestForegroundPermissionsAsync();
      if (permission.status === 'granted') {
        const position = await ExpoLocation.getCurrentPositionAsync({
          accuracy: ExpoLocation.Accuracy.Balanced,
        });
        setAddCoordinate({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      }
    } catch {
      // Address search remains available.
    }
  }

  async function saveNew() {
    if (!token || addSaving) return;

    if (!addCoordinate || !addAddress.trim()) {
      setError('Choose the exact place on the map or search for the address first.');
      return;
    }

    setAddSaving(true);
    setError('');

    try {
      const response = await createServiceLocation(token, {
        label: clean(addDetails.label),
        addressText: addAddress.trim(),
        latitude: addCoordinate.latitude,
        longitude: addCoordinate.longitude,
        providerPlaceId: addProviderPlaceId ?? undefined,
        buildingName: clean(addDetails.buildingName),
        apartmentNumber: clean(addDetails.apartmentNumber),
        landmark: clean(addDetails.landmark),
        accessInstructions: clean(addDetails.accessInstructions),
      });
      setItems((current) => [response.data, ...current]);
      setAddOpen(false);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not save this place.'));
    } finally {
      setAddSaving(false);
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
            <Text style={styles.eyebrow}>YOUR PLACES</Text>
            <Text style={styles.title}>Saved locations</Text>
            <Text style={styles.subtitle}>
              Reuse the places where care happens.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void openAdd()}
            style={styles.addButton}
          >
            <Text style={styles.addButtonText}>+ Add place</Text>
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
            <Text style={styles.emptyTitle}>No saved places yet</Text>
            <Text style={styles.emptyText}>
              Add a place once, then reuse it for future care.
            </Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {items.map((item) => {
            const expanded = expandedId === item.id;
            const confirming = confirmRemoveId === item.id;

            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.nameRow}>
                  <Text style={styles.name}>{item.label || 'Care location'}</Text>
                  {item.isDefault ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>Usual place</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.address}>{item.addressText}</Text>

                {item.buildingName || item.apartmentNumber ? (
                  <Text style={styles.meta}>
                    {[
                      item.buildingName,
                      item.apartmentNumber
                        ? 'Apt ' + item.apartmentNumber
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}

                <View style={styles.actions}>
                  <Pressable onPress={() => openEdit(item)} style={styles.textButton}>
                    <Text style={styles.textButtonText}>
                      {expanded ? 'Close' : 'Edit details'}
                    </Text>
                  </Pressable>

                  {!item.isDefault ? (
                    <Pressable
                      disabled={busyId === item.id}
                      onPress={() => void makeDefault(item)}
                      style={styles.textButton}
                    >
                      <Text style={styles.textButtonText}>Use as usual</Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() =>
                      setConfirmRemoveId(confirming ? null : item.id)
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
                      Remove this place from your saved locations? Past care stays
                      unchanged.
                    </Text>
                    <Pressable
                      disabled={busyId === item.id}
                      onPress={() => void remove(item)}
                      style={styles.confirmDanger}
                    >
                      {busyId === item.id ? (
                        <ActivityIndicator color={theme.colors.textInverse} />
                      ) : (
                        <Text style={styles.confirmDangerText}>Yes, remove</Text>
                      )}
                    </Pressable>
                  </View>
                ) : null}

                {expanded ? (
                  <View style={styles.expanded}>
                    <Field
                      label="Place name"
                      value={edit.label}
                      onChangeText={(value) =>
                        setEdit((current) => ({ ...current, label: value }))
                      }
                    />
                    <View style={styles.twoCol}>
                      <View style={styles.flex}>
                        <Field
                          label="Building"
                          value={edit.buildingName}
                          onChangeText={(value) =>
                            setEdit((current) => ({
                              ...current,
                              buildingName: value,
                            }))
                          }
                        />
                      </View>
                      <View style={styles.flex}>
                        <Field
                          label="Apartment / unit"
                          value={edit.apartmentNumber}
                          onChangeText={(value) =>
                            setEdit((current) => ({
                              ...current,
                              apartmentNumber: value,
                            }))
                          }
                        />
                      </View>
                    </View>
                    <Field
                      label="Nearby landmark"
                      value={edit.landmark}
                      onChangeText={(value) =>
                        setEdit((current) => ({ ...current, landmark: value }))
                      }
                    />
                    <Field
                      label="Entry instructions"
                      multiline
                      value={edit.accessInstructions}
                      onChangeText={(value) =>
                        setEdit((current) => ({
                          ...current,
                          accessInstructions: value,
                        }))
                      }
                    />
                    <Pressable
                      disabled={busyId === item.id}
                      onPress={() => void saveEdit(item)}
                      style={styles.primary}
                    >
                      {busyId === item.id ? (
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
                <Text style={styles.sheetTitle}>Add a saved place</Text>
                <Text style={styles.sheetSubtitle}>
                  Choose the exact location, then add any helpful details.
                </Text>
              </View>
              <Pressable onPress={() => setAddOpen(false)}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {token ? (
                <GoogleJobLocationPicker
                  accessToken={token}
                  coordinate={addCoordinate as any}
                  address={addAddress}
                  providerPlaceId={addProviderPlaceId}
                  onChange={(selection) => {
                    setAddCoordinate(selection.coordinate);
                    setAddAddress(selection.address);
                    setAddProviderPlaceId(selection.providerPlaceId ?? null);
                  }}
                />
              ) : null}

              <Field
                label="Place name"
                placeholder="Home, Mum's place, Office…"
                value={addDetails.label}
                onChangeText={(value) =>
                  setAddDetails((current) => ({ ...current, label: value }))
                }
              />

              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Field
                    label="Building"
                    value={addDetails.buildingName}
                    onChangeText={(value) =>
                      setAddDetails((current) => ({
                        ...current,
                        buildingName: value,
                      }))
                    }
                  />
                </View>
                <View style={styles.flex}>
                  <Field
                    label="Apartment / unit"
                    value={addDetails.apartmentNumber}
                    onChangeText={(value) =>
                      setAddDetails((current) => ({
                        ...current,
                        apartmentNumber: value,
                      }))
                    }
                  />
                </View>
              </View>

              <Field
                label="Nearby landmark"
                value={addDetails.landmark}
                onChangeText={(value) =>
                  setAddDetails((current) => ({ ...current, landmark: value }))
                }
              />

              <Field
                label="Entry instructions"
                multiline
                value={addDetails.accessInstructions}
                onChangeText={(value) =>
                  setAddDetails((current) => ({
                    ...current,
                    accessInstructions: value,
                  }))
                }
              />

              <Pressable
                disabled={addSaving}
                onPress={() => void saveNew()}
                style={styles.primary}
              >
                {addSaving ? (
                  <ActivityIndicator color={theme.colors.textInverse} />
                ) : (
                  <Text style={styles.primaryText}>Save place</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Field({
  label,
  value,
  onChangeText,
  multiline,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textTertiary}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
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
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  name: { ...theme.typography.headline, color: theme.colors.text },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: theme.colors.surfaceMuted,
  },
  badgeText: { ...theme.typography.caption, color: theme.colors.primary },
  address: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.textTertiary,
    marginTop: 3,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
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
  multiline: { minHeight: 86, paddingTop: 12 },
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
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  sheetTitle: { ...theme.typography.headline, color: theme.colors.text },
  sheetSubtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  closeText: { ...theme.typography.button, color: theme.colors.primary },
});
