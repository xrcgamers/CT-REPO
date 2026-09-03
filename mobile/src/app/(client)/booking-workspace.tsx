import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingDateTimePicker } from '@/components/booking-date-time-picker';
import { BookingWorkspaceMap } from '@/components/booking-workspace-map';
import { useAuth } from '@/context/auth-context';
import { useBookingDraft } from '@/context/booking-draft-context';
import {
  confirmBooking, createBooking, createCareRecipient, createServiceLocation,
  listCareRecipients, listNearbyCaretakers, listServiceLocations, type CreatedBooking,
} from '@/lib/booking-api';
import { theme } from '@/lib/theme';
import type { BookingMode, CareRecipient, NearbyCaretaker, ServiceLocation, ServiceType } from '@/types/booking';

type Step = 'SERVICE' | 'WHEN' | 'RECIPIENT' | 'LOCATION' | 'CARETAKER' | 'DETAILS' | 'REVIEW';
type Snap = 'EXPANDED' | 'HALF' | 'COLLAPSED';
const STEPS: Step[] = ['SERVICE', 'WHEN', 'RECIPIENT', 'LOCATION', 'CARETAKER', 'DETAILS', 'REVIEW'];
const HEIGHT = Dimensions.get('window').height;
const TOP = 72;
const HALF = Math.max(220, HEIGHT * 0.42);
const LOW = Math.max(HALF + 130, HEIGHT - 190);
const KAMPALA = { latitude: 0.3476, longitude: 32.5825 };
const SERVICE: Record<ServiceType, string> = {
  BABY_CARE: 'Baby Care', ELDERLY_CARE: 'Elderly Care',
  SPECIAL_NEEDS_CARE: 'Special Needs Care', HOME_CARE: 'Home Care',
};
const WHEN: Array<{ mode: BookingMode; title: string; body: string }> = [
  { mode: 'NOW', title: 'Now', body: 'Begin matching immediately.' },
  { mode: 'SOON', title: 'Soon', body: 'Choose a time within the next two hours.' },
  { mode: 'SCHEDULED', title: 'Schedule', body: 'Choose a later date and time.' },
];

export default function BookingWorkspaceScreen() {
  const params = useLocalSearchParams<{ bookingSessionId?: string }>();
  const { session } = useAuth();
  const { draft, patchDraft, resetDraft } = useBookingDraft();
  const [step, setStep] = useState<Step>('SERVICE');
  const [snap, setSnap] = useState<Snap>('HALF');
  const [mode, setMode] = useState<BookingMode | undefined>(draft.bookingMode);
  const [startAt, setStartAt] = useState<string | undefined>(draft.requestedStartAt);
  const [center, setCenter] = useState(KAMPALA);
  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
  const [locations, setLocations] = useState<ServiceLocation[]>([]);
  const [caretakers, setCaretakers] = useState<NearbyCaretaker[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipientForm, setRecipientForm] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [locationForm, setLocationForm] = useState(false);
  const [locationLabel, setLocationLabel] = useState('');
  const [address, setAddress] = useState('');
  const [newPoint, setNewPoint] = useState(KAMPALA);
  const [hours, setHours] = useState(String(draft.requestedDurationHours));
  const [activities, setActivities] = useState(draft.activityNames.join(', '));
  const [notes, setNotes] = useState(draft.notes);
  const [created, setCreated] = useState<CreatedBooking | null>(null);
  const [quote, setQuote] = useState<CreatedBooking | null>(null);
  const [busy, setBusy] = useState(false);

  const y = useSharedValue(HALF);
  const startY = useSharedValue(HALF);
  const matches = !!params.bookingSessionId && params.bookingSessionId === draft.bookingSessionId;
  const selectedLocation = locations.find((x) => x.id === draft.serviceLocationId);
  const selectedRecipient = recipients.find((x) => x.id === draft.careRecipientId);
  const selectedCaretaker = caretakers.find((x) => x.caretakerId === draft.preferredCaretakerId);
  const pricing = quote?.pricingSnapshot;

  useEffect(() => {
    if (!params.bookingSessionId || matches) return;
    router.replace('/(client)/caretake');
  }, [matches, params.bookingSessionId]);

  useEffect(() => {
    let active = true;
    void Location.getLastKnownPositionAsync().then((p) => {
      if (active && p) setCenter({ latitude: p.coords.latitude, longitude: p.coords.longitude });
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session?.accessToken || (step !== 'RECIPIENT' && step !== 'LOCATION')) return;
    let active = true;
    setLoading(true); setError(null);
    if (step === 'RECIPIENT') {
      void listCareRecipients(session.accessToken).then((r) => active && setRecipients(r.data.filter((x) => x.isActive !== false)))
        .catch((e: any) => active && setError(e?.message || 'Could not load saved people.')).finally(() => active && setLoading(false));
    } else {
      void listServiceLocations(session.accessToken).then((r) => active && setLocations(r.data))
        .catch((e: any) => active && setError(e?.message || 'Could not load saved locations.')).finally(() => active && setLoading(false));
    }
    return () => { active = false; };
  }, [session?.accessToken, step]);

  useEffect(() => {
    if (step !== 'CARETAKER' || !session?.accessToken || !draft.serviceType || !draft.serviceLocationId) return;
    let active = true;
    setLoading(true); setError(null);
    void listServiceLocations(session.accessToken).then(async (r) => {
      if (!active) return;
      setLocations(r.data);
      const location = r.data.find((x) => x.id === draft.serviceLocationId);
      if (!location) throw new Error('Selected location could not be found.');
      const point = { latitude: Number(location.latitude), longitude: Number(location.longitude) };
      setCenter(point);
      return listNearbyCaretakers(session.accessToken!, { serviceType: draft.serviceType!, ...point });
    }).then((r) => { if (active && r) setCaretakers(r.data.caretakers); })
      .catch((e: any) => active && setError(e?.message || 'Could not load nearby caretakers.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [draft.serviceLocationId, draft.serviceType, session?.accessToken, step]);

  const pan = useMemo(() => Gesture.Pan().onBegin(() => { startY.value = y.value; })
    .onUpdate((e) => { y.value = Math.min(LOW, Math.max(TOP, startY.value + e.translationY)); })
    .onEnd((e) => {
      const projected = y.value + e.velocityY * 0.12;
      const points: Array<{ name: Snap; value: number }> = [
        { name: 'EXPANDED', value: TOP }, { name: 'HALF', value: HALF }, { name: 'COLLAPSED', value: LOW },
      ];
      const next = points.reduce((a, b) => Math.abs(b.value - projected) < Math.abs(a.value - projected) ? b : a);
      y.value = withSpring(next.value, { damping: 22, stiffness: 220 });
      runOnJS(setSnap)(next.name);
    }), [startY, y]);
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  function go(next: Step) {
    setError(null); setStep(next); y.value = withSpring(TOP); setSnap('EXPANDED');
  }
  function back() {
    if (recipientForm) return setRecipientForm(false);
    if (locationForm) return setLocationForm(false);
    const index = STEPS.indexOf(step);
    if (index > 0) go(STEPS[index - 1]);
  }
  function discard() { resetDraft(); router.replace('/(client)/caretake'); }

  function nextWhen() {
    if (!mode) return setError('Choose when you need care.');
    if (mode !== 'NOW' && (!startAt || new Date(startAt).getTime() <= Date.now())) return setError('Choose a future start date and time.');
    if (mode === 'SOON' && startAt && new Date(startAt).getTime() > Date.now() + 7200000) return setError('SOON bookings must start within two hours.');
    patchDraft({ bookingMode: mode, requestedStartAt: mode === 'NOW' ? undefined : startAt });
    go('RECIPIENT');
  }

  async function addRecipient() {
    if (!session?.accessToken || firstName.trim().length < 2) return setError('Enter a valid first name.');
    setLoading(true); setError(null);
    try {
      const r = await createCareRecipient(session.accessToken, {
        firstName: firstName.trim(), lastName: lastName.trim() || undefined, relationship: relationship.trim() || undefined,
      });
      setRecipients((old) => [...old, r.data]); patchDraft({ careRecipientId: r.data.id });
      setRecipientForm(false); go('LOCATION');
    } catch (e: any) { setError(e?.message || 'Could not save this person.'); } finally { setLoading(false); }
  }

  async function detectLocation() {
    setLoading(true); setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Location permission is required.');
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const point = { latitude: p.coords.latitude, longitude: p.coords.longitude };
      setNewPoint(point); setCenter(point);
      const result = (await Location.reverseGeocodeAsync(point))[0];
      setAddress(result?.formattedAddress || [result?.name, result?.street, result?.city, result?.country].filter(Boolean).join(', '));
    } catch (e: any) { setError(e?.message || 'Could not detect your location.'); } finally { setLoading(false); }
  }

  async function addLocation() {
    if (!session?.accessToken || !address.trim()) return setError('Detect or enter the service address.');
    setLoading(true); setError(null);
    try {
      const r = await createServiceLocation(session.accessToken, {
        label: locationLabel.trim() || undefined, addressText: address.trim(), country: 'Uganda', ...newPoint,
      });
      setLocations((old) => [...old, r.data]); patchDraft({ serviceLocationId: r.data.id, preferredCaretakerId: undefined });
      setCenter({ latitude: Number(r.data.latitude), longitude: Number(r.data.longitude) });
      setLocationForm(false); go('CARETAKER');
    } catch (e: any) { setError(e?.message || 'Could not save this location.'); } finally { setLoading(false); }
  }

  function saveDetails() {
    const duration = Number(hours);
    const names = activities.split(',').map((x) => x.trim()).filter(Boolean);
    if (!Number.isInteger(duration) || duration < 1 || duration > 24) return setError('Duration must be a whole number from 1 to 24.');
    if (names.length > 20 || notes.length > 2000) return setError('Check the activity and notes limits.');
    patchDraft({ requestedDurationHours: duration, activityNames: names, notes: notes.trim() });
    go('REVIEW');
  }

  async function submit() {
    if (!session?.accessToken || busy || created) return;
    const verified = Boolean((session.user as { phoneVerified?: boolean }).phoneVerified);
    if (!session.user.phone || !verified) {
      setError('Verify your phone number in My Account before submitting this booking.');
      return;
    }
    setBusy(true); setError(null);
    try {
      const r = await createBooking(session.accessToken, {
        serviceType: draft.serviceType!, bookingMode: draft.bookingMode!, careRecipientId: draft.careRecipientId,
        serviceLocationId: draft.serviceLocationId!, preferredCaretakerId: draft.preferredCaretakerId,
        requestedStartAt: draft.requestedStartAt, requestedDurationHours: draft.requestedDurationHours,
        activityNames: draft.activityNames.length ? draft.activityNames : undefined, notes: draft.notes || undefined,
      });
      setCreated(r.data.booking);
      if (r.data.booking.status === 'AWAITING_CLIENT_CONFIRMATION' && r.data.booking.pricingSnapshot) setQuote(r.data.booking);
      else setError(r.message || 'Booking created; matching is still in progress.');
    } catch (e: any) { setError(e?.message || 'Could not prepare your booking.'); } finally { setBusy(false); }
  }

  async function confirm() {
    if (!session?.accessToken || !quote || busy) return;
    setBusy(true); setError(null);
    try {
      await confirmBooking(session.accessToken, quote.id);
      const bookingId = quote.id; resetDraft();
      router.replace({ pathname: '/(client)/booking-success', params: { bookingId } });
    } catch (e: any) { setError(e?.message || 'Could not confirm your booking.'); } finally { setBusy(false); }
  }

  if (!matches || !draft.serviceType) return null;
  const number = Math.max(1, STEPS.indexOf(step));
  return (
    <View style={styles.screen}>
      <BookingWorkspaceMap latitude={center.latitude} longitude={center.longitude} />
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topBar}>
          <Pressable onPress={discard} style={styles.round}><Text style={styles.close}>×</Text></Pressable>
          <View style={styles.pill}><View style={styles.dot} /><Text style={styles.pillText}>Booking · {number}/6</Text></View>
          <Pressable onPress={() => { y.value = withSpring(HALF); setSnap('HALF'); }} style={styles.round}><Text style={styles.more}>•••</Text></Pressable>
        </View>
      </SafeAreaView>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.sheet, sheetStyle]}>
          <View style={styles.handleArea}><View style={styles.handle} /><Text style={styles.snap}>{snap.toLowerCase()}</Text></View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {step !== 'SERVICE' ? <Pressable onPress={back}><Text style={styles.back}>‹ Back</Text></Pressable> : null}
            <Text style={styles.eyebrow}>{step === 'SERVICE' ? 'CARETAKE BOOKING' : `STEP ${number} OF 6`}</Text>

            {step === 'SERVICE' ? <>
              <Title>{SERVICE[draft.serviceType]}</Title><Body>Your map stays active throughout this booking.</Body>
              <View style={styles.card}><Text style={styles.badge}>{SERVICE[draft.serviceType][0]}</Text><View style={styles.copy}><Text style={styles.muted}>Selected service</Text><Text style={styles.cardTitle}>{SERVICE[draft.serviceType]}</Text></View></View>
              <Primary label="Choose when" onPress={() => go('WHEN')} />
            </> : null}

            {step === 'WHEN' ? <>
              <Title>When do you need care?</Title>
              <View style={styles.list}>{WHEN.map((item) => <Choice key={item.mode} selected={mode === item.mode} title={item.title} body={item.body} onPress={() => { setMode(item.mode); setError(null); if (item.mode === 'NOW') setStartAt(undefined); }} />)}</View>
              {mode && mode !== 'NOW' ? <BookingDateTimePicker value={startAt} onChange={setStartAt} /> : null}
              <Primary label="Continue" onPress={nextWhen} />
            </> : null}

            {step === 'RECIPIENT' ? <>
              <Title>{draft.serviceType === 'HOME_CARE' ? 'Is this for someone specific?' : 'Who needs care?'}</Title><Body>Choose or add someone without leaving the map.</Body>
              {recipientForm ? <View style={styles.form}><Field label="First name" value={firstName} onChangeText={setFirstName} /><Field label="Last name" value={lastName} onChangeText={setLastName} /><Field label="Relationship" value={relationship} onChangeText={setRelationship} /><Primary label="Save & continue" onPress={addRecipient} disabled={loading} /></View> : <>
                <Add title="Add someone" body="Save their care information" onPress={() => setRecipientForm(true)} />
                <Loader show={loading} />
                <View style={styles.list}>{recipients.map((item) => <Choice key={item.id} selected={draft.careRecipientId === item.id} title={[item.firstName, item.lastName].filter(Boolean).join(' ')} body={item.relationship || 'Saved person'} onPress={() => { patchDraft({ careRecipientId: item.id }); go('LOCATION'); }} />)}</View>
                {draft.serviceType === 'HOME_CARE' ? <Pressable onPress={() => { patchDraft({ careRecipientId: undefined }); go('LOCATION'); }}><Text style={styles.secondary}>Continue without a person</Text></Pressable> : null}
              </>}
            </> : null}

            {step === 'LOCATION' ? <>
              <Title>Where is care needed?</Title><Body>Choose or add the address inside this workspace.</Body>
              {locationForm ? <View style={styles.form}><Field label="Label" placeholder="Home" value={locationLabel} onChangeText={setLocationLabel} /><Field label="Address" multiline value={address} onChangeText={setAddress} /><Pressable onPress={detectLocation}><Text style={styles.secondary}>⌖ {loading ? 'Locating…' : 'Use current location'}</Text></Pressable><Primary label="Save & continue" onPress={addLocation} disabled={loading} /></View> : <>
                <Add title="Add a location" body="Detect and confirm your address" onPress={() => setLocationForm(true)} /><Loader show={loading} />
                <View style={styles.list}>{locations.map((item) => <Choice key={item.id} selected={draft.serviceLocationId === item.id} title={item.label || item.addressText} body={item.label ? item.addressText : undefined} onPress={() => { patchDraft({ serviceLocationId: item.id, preferredCaretakerId: undefined }); setCenter({ latitude: Number(item.latitude), longitude: Number(item.longitude) }); go('CARETAKER'); }} />)}</View>
              </>}
            </> : null}

            {step === 'CARETAKER' ? <>
              <Title>Who would you like?</Title><Body>{selectedLocation ? `Available near ${selectedLocation.label || selectedLocation.addressText}.` : 'Choose a nearby caretaker.'}</Body>
              <Choice selected={!draft.preferredCaretakerId} title="Match for me" body="Recommended · Best eligible caretaker nearby" onPress={() => { patchDraft({ preferredCaretakerId: undefined }); go('DETAILS'); }} />
              <Loader show={loading} /><View style={styles.list}>{caretakers.map((item) => <Choice key={item.caretakerId} selected={draft.preferredCaretakerId === item.caretakerId} title={item.firstName} body={`${item.distanceLabel} · ${item.totalRatings ? Number(item.rating).toFixed(1) + ' ★' : 'New'} · ${item.totalJobs} jobs`} onPress={() => { patchDraft({ preferredCaretakerId: item.caretakerId }); go('DETAILS'); }} />)}</View>
            </> : null}

            {step === 'DETAILS' ? <>
              <Title>Session details</Title><Body>Add duration, activities and instructions.</Body>
              <Field label="Duration in hours" keyboardType="number-pad" value={hours} onChangeText={setHours} />
              <Field label="Activities (comma separated)" value={activities} onChangeText={setActivities} placeholder="Feeding, mobility support" />
              <Field label="Notes" multiline value={notes} onChangeText={setNotes} placeholder="Anything else Caretake should know?" />
              <Primary label="Review booking" onPress={saveDetails} />
            </> : null}

            {step === 'REVIEW' ? <>
              <Title>{pricing ? 'Confirm your booking' : 'Review booking'}</Title><Body>{pricing ? 'A caretaker was matched. Confirm the reserved quote.' : 'Check the request before matching begins.'}</Body>
              {pricing ? <View style={styles.priceCard}><Text style={styles.muted}>ESTIMATED TOTAL</Text><Text style={styles.price}>{pricing.currency} {Math.round(pricing.finalAmount).toLocaleString()}</Text><Row label="Care" value={`${pricing.currency} ${Math.round(pricing.baseAmount + pricing.adjustmentsAmount).toLocaleString()}`} /><Row label="Transport" value={`${pricing.currency} ${Math.round(pricing.transportAmount).toLocaleString()}`} /></View> : null}
              <View style={styles.form}><Row label="Service" value={SERVICE[draft.serviceType]} /><Row label="Start" value={draft.bookingMode === 'NOW' ? 'Now' : draft.requestedStartAt ? new Date(draft.requestedStartAt).toLocaleString() : 'Missing'} /><Row label="Duration" value={`${draft.requestedDurationHours} hours`} /><Row label="Recipient" value={selectedRecipient ? [selectedRecipient.firstName, selectedRecipient.lastName].filter(Boolean).join(' ') : 'Not specified'} /><Row label="Location" value={selectedLocation?.label || selectedLocation?.addressText || 'Selected'} /><Row label="Caretaker" value={selectedCaretaker?.firstName || 'Best available'} /></View>
              {created && !quote ? <Text style={styles.notice}>Booking {created.publicCode} already exists. Status: {created.status.replaceAll('_', ' ')}. It will not be submitted twice.</Text> : null}
              <Primary label={pricing ? (busy ? 'Confirming…' : 'Confirm booking') : busy ? 'Finding caretaker…' : created ? 'Booking submitted' : 'Find caretaker & calculate total'} onPress={pricing ? confirm : submit} disabled={busy || (!!created && !pricing)} />
            </> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function Title({ children }: { children: React.ReactNode }) { return <Text style={styles.title}>{children}</Text>; }
function Body({ children }: { children: React.ReactNode }) { return <Text style={styles.body}>{children}</Text>; }
function Loader({ show }: { show: boolean }) { return show ? <ActivityIndicator style={styles.loader} color={theme.colors.primary} /> : null; }
function Primary({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) { return <Pressable disabled={disabled} onPress={onPress} style={[styles.primary, disabled && styles.disabled]}><Text style={styles.primaryText}>{label}</Text></Pressable>; }
function Choice({ selected, title, body, onPress }: { selected: boolean; title: string; body?: string; onPress: () => void }) { return <Pressable onPress={onPress} style={[styles.choice, selected && styles.selected]}><View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioInner} /> : null}</View><View style={styles.copy}><Text style={styles.cardTitle}>{title}</Text>{body ? <Text style={styles.muted}>{body}</Text> : null}</View></Pressable>; }
function Add({ title, body, onPress }: { title: string; body: string; onPress: () => void }) { return <Pressable onPress={onPress} style={styles.addCard}><Text style={styles.add}>＋</Text><View style={styles.copy}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.muted}>{body}</Text></View></Pressable>; }
function Field({ label, multiline, ...props }: React.ComponentProps<typeof TextInput> & { label: string }) { return <View><Text style={styles.label}>{label}</Text><TextInput {...props} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} placeholderTextColor={theme.colors.muted} style={[styles.input, multiline && styles.multiline]} /></View>; }
function Row({ label, value }: { label: string; value: string }) { return <View style={styles.row}><Text style={styles.muted}>{label}</Text><Text style={styles.rowValue}>{value}</Text></View>; }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.midnight }, overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  topBar: { paddingHorizontal: 16, paddingTop: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(1,3,16,0.88)', borderWidth: 1, borderColor: theme.colors.border },
  close: { color: theme.colors.white, fontSize: 28, lineHeight: 30 }, more: { color: theme.colors.white, fontWeight: '900' },
  pill: { minHeight: 40, paddingHorizontal: 15, borderRadius: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(1,3,16,0.88)', borderWidth: 1, borderColor: theme.colors.border },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 8, backgroundColor: theme.colors.primary }, pillText: { color: theme.colors.white, fontSize: 12, fontWeight: '800' },
  sheet: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: theme.colors.onyx, borderWidth: 1, borderColor: theme.colors.border, elevation: 16 },
  handleArea: { height: 42, alignItems: 'center', justifyContent: 'center' }, handle: { width: 48, height: 5, borderRadius: 3, backgroundColor: theme.colors.border },
  snap: { position: 'absolute', right: 20, color: theme.colors.muted, fontSize: 9, textTransform: 'uppercase' }, content: { paddingHorizontal: 22, paddingBottom: 140 },
  back: { marginBottom: 10, color: theme.colors.primaryLight, fontSize: 14, fontWeight: '800' }, eyebrow: { color: theme.colors.primaryLight, fontSize: 10, fontWeight: '900', letterSpacing: 1.7 },
  title: { marginTop: 8, color: theme.colors.white, fontSize: 27, lineHeight: 33, fontWeight: '900' }, body: { marginTop: 8, color: theme.colors.textSecondary, fontSize: 14, lineHeight: 21 },
  card: { marginTop: 22, padding: 16, borderRadius: 18, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border },
  badge: { width: 48, height: 48, paddingTop: 12, borderRadius: 16, textAlign: 'center', backgroundColor: theme.colors.primary, color: theme.colors.midnight, fontSize: 20, fontWeight: '900' },
  copy: { flex: 1, marginLeft: 13 }, cardTitle: { color: theme.colors.white, fontSize: 15, fontWeight: '800' }, muted: { marginTop: 3, color: theme.colors.muted, fontSize: 11, lineHeight: 16 },
  list: { marginTop: 16, gap: 10 }, choice: { minHeight: 72, padding: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border },
  selected: { borderColor: theme.colors.primary, backgroundColor: '#103039' }, radio: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: theme.colors.border },
  radioSelected: { borderColor: theme.colors.primaryLight }, radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primaryLight },
  primary: { marginTop: 22, minHeight: 54, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary }, primaryText: { color: theme.colors.midnight, fontSize: 15, fontWeight: '900' }, disabled: { opacity: 0.45 },
  addCard: { marginTop: 20, minHeight: 78, padding: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.primary, backgroundColor: theme.colors.card },
  add: { width: 34, color: theme.colors.primaryLight, fontSize: 24, textAlign: 'center' }, form: { marginTop: 18, padding: 16, borderRadius: 18, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border },
  label: { marginTop: 12, marginBottom: 7, color: theme.colors.textSecondary, fontSize: 12, fontWeight: '800' }, input: { minHeight: 50, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.midnight, color: theme.colors.white, fontSize: 14 },
  multiline: { minHeight: 100, paddingTop: 13 }, loader: { marginTop: 20 }, secondary: { marginTop: 18, color: theme.colors.primaryLight, textAlign: 'center', fontSize: 13, fontWeight: '800' },
  error: { marginTop: 14, color: '#FF9C91', fontSize: 12, lineHeight: 18 }, notice: { marginTop: 15, padding: 13, borderRadius: 12, color: theme.colors.textSecondary, backgroundColor: theme.colors.card, fontSize: 12, lineHeight: 18 },
  row: { paddingVertical: 11, flexDirection: 'row', justifyContent: 'space-between', gap: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border }, rowValue: { flex: 1, color: theme.colors.white, textAlign: 'right', fontSize: 12, fontWeight: '700' },
  priceCard: { marginTop: 18, padding: 18, borderRadius: 18, backgroundColor: '#103039', borderWidth: 1, borderColor: theme.colors.primary }, price: { marginVertical: 8, color: theme.colors.white, fontSize: 28, fontWeight: '900' },
});
