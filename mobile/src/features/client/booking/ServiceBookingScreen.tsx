import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  Alert } from 'react-native';
import {
  typography as careTypography } from '@/design/typography';
import { router,
  useLocalSearchParams } from 'expo-router';
import { useEffect,
  useMemo,
  useState,
  useRef,
} from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from '@/context/auth-context';
import { getUserErrorMessage } from '@/lib/user-error';
import {
  confirmBooking,
  createBooking,
  requoteBooking,
  updateScheduledBooking,
  createCareRecipient,
  createServiceLocation,
  getActivePricingPolicy,
  listCareRecipients,
  updateCareRecipient,
  updateServiceLocation,
} from '@/lib/booking-api';

import {
  type DraftBookingMode,
  type DraftServiceType,
  useClientBookingDrafts,
} from '../drafts/ClientBookingDrafts';

import { ACTIVITIES, serviceFor } from '../services';
import { AppSymbol } from '../ui/AppSymbol';
import { GoogleJobLocationPicker } from '@/features/client/location/GoogleJobLocationPicker';
import { CaretakerDiscoveryStep } from '@/features/caretaker-discovery/CaretakerDiscoveryStep';
import { CareWorkspaceSheet } from '@/components/care/CareWorkspaceSheet';
import { CareTakeCalendarSheet } from '@/components/date/CareTakeCalendarSheet';
import { CareTakeTimeSheet } from '@/components/date/CareTakeTimeSheet';

const STEP_LABELS = [
  'Recipient',
  'When',
  'Location',
  'Activities',
  'Caretaker',
  'Review',
  'Confirm',
];

const MAX_BOOKING_HOURS = 9;
const MAX_BOOKING_MINUTES = MAX_BOOKING_HOURS * 60;

function isValidSoon(date: Date) {
  const delta = date.getTime() - Date.now();

  return (
    delta > 0 &&
    delta <= 2 * 60 * 60 * 1000
  );
}

function isValidScheduled(date: Date) {
  const delta = date.getTime() - Date.now();

  return (
    delta > 2 * 60 * 60 * 1000 &&
    delta <= 90 * 24 * 60 * 60 * 1000
  );
}

function formatHours(hours: number) {
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

export function ServiceBookingScreen({
  serviceType,
  editBookingId,
}: {
  serviceType: DraftServiceType;
  editBookingId?: string;
}) {
  const clientTheme = useCaretakeTheme();
  const styles = createStyles(clientTheme);
  const cancellingRef = useRef(false);

  const params = useLocalSearchParams<{
    draftId?: string;
    mode?: string;
    preferredCaretakerId?: string;
  }>();

  const { session } = useAuth();

  const {
    getDraft,
    createDraft,
    updateDraft,
    removeDraft,
    isMeaningful,
  } = useClientBookingDrafts();

  /*
   * IMPORTANT:
   * Reading an existing draft during render is safe.
   * Creating/updating a draft during render is not.
   */
  const requestedDraftId =
    typeof params.draftId === 'string'
      ? params.draftId
      : undefined;

  const requestedMode: DraftBookingMode =
    params.mode === 'SCHEDULED'
      ? 'SCHEDULED'
      : 'NOW';

  const existingDraft = requestedDraftId
    ? getDraft(requestedDraftId)
    : undefined;

  /*
   * Local screen state.
   *
   * New drafts start locally and are registered with the
   * ClientBookingDraftProvider from useEffect below.
   */
  const [draftId, setDraftId] = useState<string | null>(
    existingDraft?.id ?? null,
  );

  const [step, setStep] = useState(
    existingDraft?.step ?? 0,
  );

  const [recipientName, setRecipientName] = useState(
    existingDraft?.recipientName ?? '',
  );

  const [mode, setMode] = useState<DraftBookingMode>(
    existingDraft?.bookingMode ?? requestedMode,
  );

  const [scheduledAt, setScheduledAt] = useState(
    new Date(
      existingDraft?.scheduledAt ??
        Date.now() + 2 * 60 * 60 * 1000,
    ),
  );

  const [durationMinutes, setDurationMinutes] = useState(
    existingDraft?.durationMinutes ?? 120,
  );

  const [address, setAddress] = useState(
    existingDraft?.address ?? '',
  );

  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(
    existingDraft?.latitude != null &&
      existingDraft?.longitude != null
      ? {
          latitude: existingDraft.latitude,
          longitude: existingDraft.longitude,
        }
      : null,
  );

  const [providerPlaceId, setProviderPlaceId] = useState<string | null>(
    existingDraft?.providerPlaceId ?? null,
  );

  const [locationSource, setLocationSource] = useState<
    'CURRENT_LOCATION' | 'GOOGLE_PLACE' | 'MAP_PIN' | null
  >(
    existingDraft?.locationSource ?? null,
  );

  const [activities, setActivities] = useState<string[]>(
    existingDraft?.activities ?? [],
  );

  const [notes, setNotes] = useState(
    existingDraft?.notes ?? '',
  );

  /*
   * Pricing policy state.
   */
  const [
    minimumBookingMinutes,
    setMinimumBookingMinutes,
  ] = useState<number | null>(null);

  const [pricingLoading, setPricingLoading] =
    useState(true);

  const [pricingError, setPricingError] =
    useState('');

  /*
   * UI state.
   */
  const [showDate, setShowDate] =
    useState(false);

  const [showTime, setShowTime] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [knownRecipients, setKnownRecipients] = useState<Array<{ id: string; firstName: string; lastName?: string | null }>>([]);

  const [error, setError] =
    useState('');

  /*
   * Server-side records created for this local draft.
   *
   * Persisting these IDs prevents duplicate recipients and
   * service locations when the user requotes or resumes.
   */
  const [
    careRecipientId,
    setCareRecipientId,
  ] = useState<string | null>(
    existingDraft?.careRecipientId ?? null,
  );

  const [
    serviceLocationId,
    setServiceLocationId,
  ] = useState<string | null>(
    existingDraft?.serviceLocationId ?? null,
  );

  const [
    quotedBookingId,
    setQuotedBookingId,
  ] = useState<string | null>(
    existingDraft?.quotedBookingId ?? null,
  );

  const [quote, setQuote] =
    useState<any | null>(null);

  const [
    preferredCaretakerId,
    setPreferredCaretakerId,
  ] = useState<string | null>(
    existingDraft?.preferredCaretakerId ??
      (typeof params.preferredCaretakerId === 'string'
        ? params.preferredCaretakerId
        : null),
  );

  const [editingFromReview, setEditingFromReview] =
    useState(false);

  const service = serviceFor(serviceType);

  /*
   * Create a local draft AFTER render.
   *
   * This fixes:
   *
   * Cannot update ClientBookingDraftProvider while rendering
   * ServiceBookingScreen.
   */
  useEffect(() => {
    if (draftId || cancellingRef.current) {
      return;
    }

    const created = createDraft(
      serviceType,
      requestedMode,
    );

    if (typeof params.preferredCaretakerId === 'string') {
      updateDraft(created.id, {
        preferredCaretakerId: params.preferredCaretakerId,
      });
    }

    setDraftId(created.id);
  }, [
    createDraft,
    draftId,
    requestedMode,
    serviceType,
    params.preferredCaretakerId,
    updateDraft,
  ]);

  /*
   * Existing care recipients are identity records. Booking should select/reuse
   * them rather than silently creating a second person with the same name.
   */
  useEffect(() => {
    let cancelled = false;

    if (!session?.accessToken) {
      setKnownRecipients([]);
      return () => { cancelled = true; };
    }

    void listCareRecipients(session.accessToken)
      .then(response => {
        if (!cancelled) {
          setKnownRecipients((response.data ?? []).filter(item => item.isActive));
        }
      })
      .catch(() => {
        if (!cancelled) setKnownRecipients([]);
      });

    return () => { cancelled = true; };
  }, [session?.accessToken]);

  function recipientDisplayName(item: { firstName: string; lastName?: string | null }) {
    return [item.firstName, item.lastName].filter(Boolean).join(' ').trim();
  }

  function normalizedRecipientName(value: string) {
    return value.trim().replace(/\\s+/g, ' ').toLocaleLowerCase();
  }

  function findExistingRecipientByName(value: string) {
    const normalized = normalizedRecipientName(value);
    if (!normalized) return null;

    const fullMatches = knownRecipients.filter(
      item => normalizedRecipientName(recipientDisplayName(item)) === normalized,
    );
    if (fullMatches.length === 1) return fullMatches[0];

    const firstNameMatches = knownRecipients.filter(
      item => normalizedRecipientName(item.firstName) === normalized,
    );
    return firstNameMatches.length === 1 ? firstNameMatches[0] : null;
  }

  /*
   * Load the ACTIVE Admin pricing policy.
   *
   * There is deliberately no hard-coded minimum fallback.
   */
  useEffect(() => {
    let cancelled = false;

    async function loadPricingPolicy() {
      if (!session?.accessToken) {
        if (!cancelled) {
          setMinimumBookingMinutes(null);
          setPricingLoading(false);
          setPricingError(
            'We could not load the current booking rules because your session is unavailable. Please sign in again.',
          );
        }

        return;
      }

      setPricingLoading(true);
      setPricingError('');

      try {
        const response =
          await getActivePricingPolicy(
            session.accessToken,
          );

        const minimum = Number(
          response.data.minimumBookingMinutes,
        );

        if (
          !Number.isFinite(minimum) ||
          minimum <= 0
        ) {
          throw new Error(
            'The active pricing policy has an invalid minimum booking duration.',
          );
        }

        const minimumHours =
          Math.ceil(minimum / 60);

        if (
          minimumHours >
          MAX_BOOKING_HOURS
        ) {
          throw new Error(
            'The current minimum booking duration is greater than the maximum booking duration.',
          );
        }

        if (!cancelled) {
          setMinimumBookingMinutes(
            minimum,
          );

          setPricingError('');
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setMinimumBookingMinutes(null);

          setPricingError(
            getUserErrorMessage(
              e,
              'We could not load the current booking rules. Please try again.',
            ),
          );
        }
      } finally {
        if (!cancelled) {
          setPricingLoading(false);
        }
      }
    }

    void loadPricingPolicy();

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  /*
   * MVP1 mobile duration choices are whole hours.
   *
   * If Admin sets:
   * 60 minutes  -> minimum UI option 1 hour
   * 90 minutes  -> minimum UI option 2 hours
   * 120 minutes -> minimum UI option 2 hours
   */
  const minimumBookingHours =
    useMemo(() => {
      if (
        minimumBookingMinutes == null
      ) {
        return null;
      }

      return Math.ceil(
        minimumBookingMinutes / 60,
      );
    }, [minimumBookingMinutes]);

  /*
   * Generate minimum -> 9 hours.
   */
  const durationOptions =
    useMemo(() => {
      if (
        minimumBookingHours == null ||
        minimumBookingHours < 1 ||
        minimumBookingHours >
          MAX_BOOKING_HOURS
      ) {
        return [];
      }

      return Array.from(
        {
          length:
            MAX_BOOKING_HOURS -
            minimumBookingHours +
            1,
        },
        (_, index) =>
          (minimumBookingHours +
            index) *
          60,
      );
    }, [minimumBookingHours]);

  /*
   * If Admin increased the minimum since an old draft was
   * created, automatically move the draft to the current
   * whole-hour minimum.
   */
  useEffect(() => {
  if (minimumBookingHours == null) {
    return;
  }

  const minimumAllowedMinutes =
    minimumBookingHours * 60;

  if (durationMinutes < minimumAllowedMinutes) {
    setDurationMinutes(
      minimumAllowedMinutes,
    );
  }
}, [
  durationMinutes,
  minimumBookingHours,
]);

  /*
   * Persist local draft AFTER render.
   */
  useEffect(() => {
    if (!draftId) {
      return;
    }

    updateDraft(draftId, {
      step,
      recipientName,
      careRecipientId:
        careRecipientId ?? undefined,
      serviceLocationId:
        serviceLocationId ?? undefined,
      quotedBookingId:
        quotedBookingId ?? undefined,
      bookingMode: mode,

      scheduledAt:
        mode === 'NOW'
          ? null
          : scheduledAt.toISOString(),

      durationMinutes,
      address,

      latitude:
        coords?.latitude ?? null,

      longitude:
        coords?.longitude ?? null,
      providerPlaceId,
      locationSource: locationSource ?? undefined,

      activities,
      notes,
      preferredCaretakerId:
        preferredCaretakerId ??
        undefined,
    });
  }, [
    activities,
    address,
    careRecipientId,
    coords,
    draftId,
    durationMinutes,
    mode,
    notes,
    providerPlaceId,
    locationSource,
    quotedBookingId,
    recipientName,
    scheduledAt,
    serviceLocationId,
    step,
    updateDraft,
  ]);

  function cancelOrderAndReturnToCare() {
    cancellingRef.current = true;

    if (draftId) {
      removeDraft(draftId);
    }

    router.replace({
      pathname: '/(client)/care' as any,
      params: { cancelled: '1' },
    });
  }



  function leave() {
    if (draftId) {
      const current =
        getDraft(draftId);

      if (
        current &&
        !isMeaningful(current)
      ) {
        removeDraft(draftId);
      }
    }

    router.replace(
      '/(client)/care' as any,
    );
  }

  /*
   * Android hardware back.
   */
  useEffect(() => {
    const sub =
      BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          leave();
          return true;
        },
      );

    return () => sub.remove();
  });

  function validateCurrent() {
    if (
      step === 0 &&
      !recipientName.trim()
    ) {
      return 'Please enter the name of the person receiving care.';
    }

    if (step === 1) {
      if (pricingLoading) {
        return 'Please wait while we load the current booking rules.';
      }

      if (
        pricingError ||
        minimumBookingHours == null
      ) {
        return 'We could not load the current booking rules. Please try again before continuing.';
      }

      const minimumAllowedMinutes =
        minimumBookingHours * 60;

      if (
        durationMinutes <
        minimumAllowedMinutes
      ) {
        return `The minimum booking duration is ${formatHours(
          minimumBookingHours,
        )}. Please choose ${formatHours(
          minimumBookingHours,
        )} or longer.`;
      }

      if (
        durationMinutes >
        MAX_BOOKING_MINUTES
      ) {
        return 'The maximum booking duration is 9 hours.';
      }

      if (
        durationMinutes % 60 !== 0
      ) {
        return 'Please choose a whole-hour booking duration.';
      }

      if (
        mode === 'SOON' &&
        !isValidSoon(scheduledAt)
      ) {
        return 'Please choose a start time within the next 2 hours.';
      }

      if (
        mode === 'SCHEDULED' &&
        !isValidScheduled(scheduledAt)
      ) {
        return 'Please choose a scheduled start time more than 2 hours and up to 90 days from now.';
      }
    }

    if (
      step === 2 &&
      !coords
    ) {
      return 'Please confirm the care location before continuing.';
    }

    if (
      step === 3 &&
      activities.length === 0
    ) {
      return 'Please select at least one care activity before continuing.';
    }

    return '';
  }

  function next() {
    const message =
      validateCurrent();

    if (message) {
      setError(message);
      return;
    }

    setError('');

    if (editingFromReview && step < 5) {
      setEditingFromReview(false);
      setStep(5);
      return;
    }

    setStep((current: number) =>
      Math.min(current + 1, 6),
    );
  }

  function toggleActivity(
    item: string,
  ) {
    setActivities(current =>
      current.includes(item)
        ? current.filter(
            value => value !== item,
          )
        : [...current, item],
    );
  }

  /*
   * Creates/requotes the authoritative server Booking.
   *
   * MVP1 intentionally sends NO:
   * - transportPreference
   * - BODA
   * - PUBLIC_TAXI
   * - OWN_TRANSPORT
   *
   * Transport pricing is determined by the backend Caretake
   * distance allowance model.
   */
  async function prepareQuote() {
    if (submitting) {
      return;
    }

    if (!session?.accessToken) {
      setError(
        'Your session is unavailable. Please sign in again.',
      );
      return;
    }

    if (!draftId) {
      setError(
        'We are still preparing your booking. Please try again in a moment.',
      );
      return;
    }

    if (!recipientName.trim()) {
      setError(
        'Please enter the name of the person receiving care.',
      );
      return;
    }

    if (
      !coords ||
      !address.trim()
    ) {
      setError(
        'Please confirm the care location before requesting a price.',
      );
      return;
    }

    if (
      activities.length === 0
    ) {
      setError(
        'Please select at least one care activity before requesting a price.',
      );
      return;
    }

    if (
      pricingLoading ||
      minimumBookingHours == null ||
      Boolean(pricingError)
    ) {
      setError(
        'We could not verify the current booking rules. Please try again before requesting a price.',
      );
      return;
    }

    if (
      durationMinutes <
        minimumBookingHours *
          60 ||
      durationMinutes >
        MAX_BOOKING_MINUTES
    ) {
      setError(
        `Please choose a booking duration between ${formatHours(
          minimumBookingHours,
        )} and 9 hours.`,
      );
      return;
    }

    if (
      durationMinutes % 60 !== 0
    ) {
      setError(
        'Please choose a whole-hour booking duration.',
      );
      return;
    }

    if (
      mode === 'SOON' &&
      !isValidSoon(scheduledAt)
    ) {
      setError(
        'Please choose a start time within the next 2 hours.',
      );
      return;
    }

    if (
      mode === 'SCHEDULED' &&
      !isValidScheduled(
        scheduledAt,
      )
    ) {
      setError(
        'Please choose a scheduled start time more than 2 hours and up to 90 days from now.',
      );
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      /*
       * The backend booking contract requires persisted
       * CareRecipient and ServiceLocation IDs.
       *
       * Reuse the records already attached to this local
       * draft. If the user edits the draft before requoting,
       * update those same records instead of creating
       * duplicates.
       */
      let nextCareRecipientId = careRecipientId;

      /*
       * Never rename an existing CareRecipient as a side effect of booking.
       * If the draft has no recipient ID, reuse an unambiguous existing
       * recipient with the same displayed name before creating a new record.
       */
      if (!nextCareRecipientId) {
        const existingRecipient = findExistingRecipientByName(recipientName);

        if (existingRecipient) {
          nextCareRecipientId = existingRecipient.id;
        } else {
          const recipient = await createCareRecipient(
            session.accessToken,
            { firstName: recipientName.trim() },
          );
          nextCareRecipientId = recipient.data.id;
        }

        setCareRecipientId(nextCareRecipientId);
        updateDraft(draftId, { careRecipientId: nextCareRecipientId });
      }

      let nextServiceLocationId =
        serviceLocationId;

      const serviceLocationPayload = {
        label: 'Care location',
        addressText:
          address.trim() ||
          `GPS location · ${coords.latitude.toFixed(
            6,
          )}, ${coords.longitude.toFixed(6)}`,
        latitude:
          coords.latitude,
        longitude:
          coords.longitude,
        providerPlaceId:
          providerPlaceId ?? undefined,
      };

      if (nextServiceLocationId) {
        await updateServiceLocation(
          session.accessToken,
          nextServiceLocationId,
          serviceLocationPayload,
        );
      } else {
        const location =
          await createServiceLocation(
            session.accessToken,
            serviceLocationPayload,
          );

        nextServiceLocationId =
          location.data.id;

        setServiceLocationId(
          nextServiceLocationId,
        );

        if (draftId) {
          updateDraft(draftId, {
            serviceLocationId:
              nextServiceLocationId,
          });
        }
      }

      const requestedStartAt =
        mode === 'NOW'
          ? new Date().toISOString()
          : scheduledAt.toISOString();

      if (editBookingId) {
        if (mode !== 'SCHEDULED') {
          setError('Rescheduling requires a scheduled start time.');
          return;
        }

        await updateScheduledBooking(
          session.accessToken,
          editBookingId,
          requestedStartAt,
        );

        if (draftId) {
          removeDraft(draftId);
        }

        router.replace(
          `/(client)/booking/${editBookingId}` as any,
        );
        return;
      }

      /*
       * IMPORTANT:
       *
       * There is deliberately NO transportPreference in this
       * payload.
       *
       * The backend must derive transport allowance from the
       * distance between the confirmed service location and
       * the eligible caretaker.
       */
      const bookingPayload = {
        serviceType,

        bookingMode: mode,

        requestedStartAt,

        requestedDurationHours:
          durationMinutes / 60,

        serviceLocationId:
          nextServiceLocationId,

        careRecipientId:
          nextCareRecipientId,

        preferredCaretakerId:
          preferredCaretakerId ??
          undefined,

        activityNames:
          activities,

        notes:
          notes.trim() ||
          undefined,
      } as any;

      /*
       * Keep one server Booking authoritative.
       *
       * First quote:
       * POST /mobile/bookings
       *
       * Edit after quote:
       * PATCH /mobile/bookings/:id/quote
       */
      const response =
        quotedBookingId
          ? await requoteBooking(
              session.accessToken,
              quotedBookingId,
              bookingPayload,
            )
          : await createBooking(
              session.accessToken,
              bookingPayload,
            );

      const booking =
        response.data.booking;

      if (!booking?.id) {
        setError(
          'We could not create this booking. Please try again.',
        );
        return;
      }

      if (
        !booking.pricingSnapshot
      ) {
        setError(
          'We could not prepare a price for this booking. Please try again.',
        );
        return;
      }

      setQuotedBookingId(
        booking.id,
      );

      if (draftId) {
        updateDraft(draftId, {
          quotedBookingId:
            booking.id,
        });
      }

      setQuote({
        ...booking.pricingSnapshot,

        quoteExpiresAt:
          booking.quoteExpiresAt ??
          null,
      });

      setStep(6);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not prepare the price for this booking. Please review the details and try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function confirm() {
    if (submitting) {
      return;
    }

    if (!session?.accessToken) {
      setError(
        'Your session is unavailable. Please sign in again.',
      );
      return;
    }

    if (!quotedBookingId) {
      setError(
        'Please request a current price before confirming this booking.',
      );
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await confirmBooking(
        session.accessToken,
        quotedBookingId,
      );

      if (draftId) {
        removeDraft(draftId);
      }

      router.replace(
        `/(client)/booking/${quotedBookingId}` as any,
      );
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not confirm this booking. Please review the price and try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const bookingRulesUnavailable =
    pricingLoading ||
    minimumBookingHours == null ||
    Boolean(pricingError);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : undefined
      }
    >
      <View style={styles.context}>
        <View style={styles.contextTop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel care"
            onPress={() => {
              if (Platform.OS === 'web') {
                const webConfirm = (
                  globalThis as typeof globalThis & {
                    confirm?: (message: string) => boolean;
                  }
                ).confirm;

                const confirmed =
                  typeof webConfirm === 'function'
                    ? webConfirm(
                        'Cancel this care request? Your current booking workspace will be discarded.',
                      )
                    : true;

                if (confirmed) {
                  cancelOrderAndReturnToCare();
                }

                return;
              }

              Alert.alert(
                'Cancel this care request?',
                'Your current booking workspace will be discarded.',
                [
                  {
                    text: 'Keep booking',
                    style: 'cancel',
                  },
                  {
                    text: 'Cancel care',
                    style: 'destructive',
                    onPress: cancelOrderAndReturnToCare,
                  },
                ],
              );
            }}
            style={styles.cancelOrder}
          >
            <Text style={styles.cancelOrderText}>
              Cancel care
            </Text>
          </Pressable>

          <View style={styles.contextCopy}>
            <Text style={styles.contextEyebrow}>
              CARE WORKSPACE
            </Text>
            <Text style={styles.contextTitle}>
              {service.title}
            </Text>
            <Text style={styles.contextMeta}>
              {STEP_LABELS[step]} · Step {step + 1} of {STEP_LABELS.length}
            </Text>
          </View>

          <View style={styles.topSpacer} />
        </View>

        <View style={styles.progressLine}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${((step + 1) / STEP_LABELS.length) * 100}%`,
              },
            ]}
          />
        </View>
      </View>

      <CareWorkspaceSheet>
      <ScrollView
        contentContainerStyle={
          styles.content
        }
        keyboardShouldPersistTaps="handled"
      >
        {step === 0 ? (
          <Section
            title="Who needs care?"
            subtitle="Tell us who this session is for."
          >
            {knownRecipients.length ? (
              <View style={styles.recipientChoices}>
                {knownRecipients.map(item => {
                  const displayName = recipientDisplayName(item);
                  const selected = careRecipientId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        setRecipientName(displayName);
                        setCareRecipientId(item.id);
                        setQuotedBookingId(null);
                        setQuote(null);
                        setError('');
                      }}
                      style={[styles.recipientChoice, selected && styles.recipientChoiceActive]}
                    >
                      <Text style={[styles.recipientChoiceText, selected && styles.recipientChoiceTextActive]}>
                        {displayName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <TextInput
              value={recipientName}
              onChangeText={value => {
                setRecipientName(value);
                const match = findExistingRecipientByName(value);
                setCareRecipientId(match?.id ?? null);
                setQuotedBookingId(null);
                setQuote(null);
              }}
              placeholder="Recipient name"
              placeholderTextColor={
                clientTheme.colors
                  .textTertiary
              }
              style={styles.input}
              autoFocus
            />
          </Section>
        ) : null}

        {step === 1 ? (
          <Section
            title="When do you need care?"
            subtitle="Choose timing and how long care is needed."
          >
            <View
              style={styles.segment}
            >
              {(
                [
                  'NOW',
                  'SOON',
                ] as DraftBookingMode[]
              ).map(value => (
                <Pressable
                  key={value}
                  onPress={() => {
                    setMode(value);
                    setError('');
                  }}
                  style={[
                    styles.segmentItem,

                    mode === value &&
                      styles.segmentActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,

                      mode === value &&
                        styles.segmentTextActive,
                    ]}
                  >
                    {value === 'NOW'
                      ? 'Now'
                      : 'Soon'}
                  </Text>
                </Pressable>
              ))}

              {mode ===
              'SCHEDULED' ? (
                <View
                  style={[
                    styles.segmentItem,
                    styles.segmentActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      styles.segmentTextActive,
                    ]}
                  >
                    Scheduled
                  </Text>
                </View>
              ) : null}
            </View>

            {mode !== 'NOW' ? (
              <>
                <FieldLabel
                  label="Date"
                />

                <Pressable
                  style={styles.select}
                  onPress={() =>
                    setShowDate(true)
                  }
                >
                  <Text
                    style={
                      styles.selectText
                    }
                  >
                    {scheduledAt.toLocaleDateString()}
                  </Text>

                  <AppSymbol
                    name="calendar"
                    size={19}
                    color={
                      clientTheme.colors
                        .primary
                    }
                  />
                </Pressable>

                <FieldLabel
                  label="Start time"
                />

                <Pressable
                  style={styles.select}
                  onPress={() =>
                    setShowTime(true)
                  }
                >
                  <Text
                    style={
                      styles.selectText
                    }
                  >
                    {scheduledAt.toLocaleTimeString(
                      [],
                      {
                        hour:
                          '2-digit',
                        minute:
                          '2-digit',
                      },
                    )}
                  </Text>

                  <AppSymbol
                    name="clock"
                    size={19}
                    color={
                      clientTheme.colors
                        .primary
                    }
                  />
                </Pressable>
              </>
            ) : null}

            <FieldLabel
              label="Duration"
            />

            {pricingLoading ? (
              <View
                style={
                  styles.pricingLoading
                }
              >
                <ActivityIndicator
                  size="small"
                  color={
                    clientTheme.colors
                      .primary
                  }
                />

                <Text
                  style={[
                    styles.helperText,
                    styles.pricingLoadingText,
                  ]}
                >
                  Loading current
                  booking rules…
                </Text>
              </View>
            ) : pricingError ? (
              <Text
                style={styles.error}
              >
                {pricingError}
              </Text>
            ) : minimumBookingHours !=
              null ? (
              <>
                <Text
                  style={
                    styles.helperText
                  }
                >
                  Minimum booking: {formatHours(minimumBookingHours)}. This is also the minimum care-charge basis: if care ends earlier, the care charge still uses at least the minimum duration. If care runs longer, the final care charge uses actual worked time. For a 9-hour booking, the 9th hour is free.
                </Text>

                <View
                  style={
                    styles.durationRow
                  }
                >
                  {durationOptions.map(
                    value => {
                      const hours =
                        value / 60;

                      const selected =
                        durationMinutes ===
                        value;

                      return (
                        <Pressable
                          key={value}
                          onPress={() => {
                            setDurationMinutes(
                              value,
                            );

                            setError('');
                          }}
                          style={[
                            styles.duration,

                            selected &&
                              styles.durationActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.durationText,

                              selected &&
                                styles.durationTextActive,
                            ]}
                          >
                            {hours}{' '}
                            {hours === 1
                              ? 'hr'
                              : 'hrs'}
                          </Text>
                        </Pressable>
                      );
                    },
                  )}
                </View>
              </>
            ) : (
              <Text
                style={styles.error}
              >
                No valid booking
                durations are currently
                available. Please try
                again later.
              </Text>
            )}
            <CareTakeCalendarSheet
              visible={showDate}
              value={scheduledAt}
              onClose={() => setShowDate(false)}
              onChange={value => {
                setScheduledAt(value);
                setShowDate(false);
              }}
            />

            <CareTakeTimeSheet
              visible={showTime}
              value={scheduledAt}
              onClose={() => setShowTime(false)}
              onChange={setScheduledAt}
            />
          </Section>
        ) : null}

        {step === 2 ? (
          <Section
            title="Where should care happen?"
            subtitle="Current location is the default. You can also search Google Maps or fine-tune the job pin."
          >
            {session?.accessToken ? (
              <GoogleJobLocationPicker
                accessToken={session.accessToken}
                coordinate={coords}
                address={address}
                providerPlaceId={providerPlaceId}
                onChange={selection => {
                  setCoords(selection.coordinate);
                  setAddress(selection.address);
                  setProviderPlaceId(
                    selection.providerPlaceId ?? null,
                  );
                  setLocationSource(selection.source);
                  setServiceLocationId(null);
                  setQuotedBookingId(null);
                  setQuote(null);
                }}
              />
            ) : (
              <Text style={styles.error}>
                Sign in again to choose the care location.
              </Text>
            )}
          </Section>
        ) : null}

        {step === 3 ? (
          <Section
            title="What activities are needed?"
            subtitle="Select everything that applies."
          >
            {ACTIVITIES[
              serviceType
            ].map(item => {
              const selected =
                activities.includes(
                  item,
                );

              return (
                <Pressable
                  key={item}
                  onPress={() =>
                    toggleActivity(
                      item,
                    )
                  }
                  style={
                    styles.checkRow
                  }
                >
                  <View
                    style={[
                      styles.checkbox,

                      selected &&
                        styles.checkboxActive,
                    ]}
                  >
                    {selected ? (
                      <Text
                        style={
                          styles.check
                        }
                      >
                        ✓
                      </Text>
                    ) : null}
                  </View>

                  <Text
                    style={
                      styles.checkLabel
                    }
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            })}

            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Additional notes (optional)"
              placeholderTextColor={
                clientTheme.colors
                  .textTertiary
              }
              style={[
                styles.input,
                styles.notes,
              ]}
              multiline
            />
          </Section>
        ) : null}

        {step === 4 ? (
          <Section
            title="Do you prefer a Caretaker?"
            subtitle="Choose someone available nearby, or let CareTake automatically match the best eligible Caretaker."
          >
            {session?.accessToken &&
            coords ? (
              <CaretakerDiscoveryStep
                accessToken={
                  session.accessToken
                }
                serviceType={
                  serviceType
                }
                latitude={
                  coords.latitude
                }
                longitude={
                  coords.longitude
                }
                selectedCaretakerId={
                  preferredCaretakerId
                }
                onSelect={
                  setPreferredCaretakerId
                }
              />
            ) : (
              <Text
                style={
                  styles.helperText
                }
              >
                Confirm the care location
                first so we can show
                nearby available
                Caretakers.
              </Text>
            )}
          </Section>
        ) : null}

        {step === 5 ? (
          <Section
            title="Review your booking"
            subtitle="Check the important details before confirmation."
          >
            <Review
              label="Service"
              value={service.title}
              onEdit={() => {
                if (!draftId) return;

                router.replace({
                  pathname: '/(client)/care' as any,
                  params: { draftId },
                });
              }}
            />

            <Review
              label="Recipient"
              value={recipientName}
              onEdit={() => {
                setEditingFromReview(true);
                setStep(0);
              }}
            />

            <Review
              label="When"
              onEdit={() => {
                setEditingFromReview(true);
                setStep(1);
              }}
              value={`${
                mode === 'NOW'
                  ? 'Now'
                  : scheduledAt.toLocaleString()
              } · ${
                durationMinutes /
                60
              } ${
                durationMinutes ===
                60
                  ? 'hr'
                  : 'hrs'
              }`}
            />

            {durationMinutes ===
            540 ? (
              <Review
                label="Billing"
                value="9 hours requested · 8 hours billed · 1 hour free"
              />
            ) : null}

            <Review
              label="Location"
              value={address}
              onEdit={() => {
                setEditingFromReview(true);
                setStep(2);
              }}
            />

            <Review
              label="Activities"
              onEdit={() => {
                setEditingFromReview(true);
                setStep(3);
              }}
              value={
                activities.length
                  ? activities.join(
                      ', ',
                    )
                  : 'No activities selected'
              }
            />

            <Review
              label="Caretaker preference"
              onEdit={() => {
                setEditingFromReview(true);
                setStep(4);
              }}
              value={
                preferredCaretakerId
                  ? 'Preferred Caretaker selected · CareTake will try them first'
                  : 'Automatic matching'
              }
            />
          </Section>
        ) : null}

        {step === 6 &&
        quote ? (
          <Section
            title="Review your price"
            subtitle="This price uses Caretake's current pricing and distance allowance rules."
          >
            <Review
              label="Care amount"
              value={`${
                quote.currency ??
                'UGX'
              } ${Number(
                quote
                  .calculationDetails
                  ?.careAmount ??
                  quote.baseAmount ??
                  0,
              ).toLocaleString()}`}
            />

            <Review
              label="Transport"
              value={`${
                quote.currency ??
                'UGX'
              } ${Number(
                quote
                  .calculationDetails
                  ?.clientTransportAmount ??
                  quote.transportAmount ??
                  0,
              ).toLocaleString()}`}
            />

            <Review
              label="Total you pay"
              value={`${
                quote.currency ??
                'UGX'
              } ${Number(
                quote
                  .calculationDetails
                  ?.clientTotal ??
                  quote.finalAmount ??
                  0,
              ).toLocaleString()}`}
            />

            {Number(
              quote
                .calculationDetails
                ?.subsidyAmount ??
                quote
                  .calculationDetails
                  ?.caretakeTransportSubsidy ??
                0,
            ) > 0 ? (
              <Review
                label="Caretake transport support"
                value={`${
                  quote.currency ??
                  'UGX'
                } ${Number(
                  quote
                    .calculationDetails
                    ?.subsidyAmount ??
                    quote
                      .calculationDetails
                      ?.caretakeTransportSubsidy ??
                    0,
                ).toLocaleString()} paid by Caretake`}
              />
            ) : null}

            {durationMinutes ===
            540 ? (
              <Review
                label="Hours"
                value="9 requested · 8 billed · 1 free"
              />
            ) : null}

            {quote.quoteExpiresAt ? (
              <Text
                style={
                  styles.helperText
                }
              >
                This quote expires at{' '}
                {new Date(
                  quote.quoteExpiresAt,
                ).toLocaleTimeString(
                  [],
                  {
                    hour:
                      '2-digit',
                    minute:
                      '2-digit',
                  },
                )}
                .
              </Text>
            ) : null}

            <Text
              style={
                styles.readyText
              }
            >
              Confirm only after
              reviewing this total. The
              caretaker is not alerted
              until confirmation.
            </Text>
          </Section>
        ) : null}

        {error ? (
          <Text
            style={styles.error}
          >
            {error}
          </Text>
        ) : null}
      </ScrollView>
      </CareWorkspaceSheet>


      <View style={styles.footer}>
        {step > 0 ? (
          <Pressable
            style={styles.previous}
            onPress={() => {
              if (step === 6) {
                /*
                 * Keep quotedBookingId.
                 * If the client edits the booking,
                 * Get Price will requote the same
                 * server Booking.
                 */
                setQuote(null);
              }

              setStep((current: number) =>
                Math.max(
                  0,
                  current - 1,
                ),
              );

              setError('');
            }}
          >
            <Text
              style={
                styles.previousText
              }
            >
              Previous
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          disabled={
            submitting ||
            !draftId ||
            (step === 1 &&
              bookingRulesUnavailable)
          }
          style={[
            styles.primary,

            (submitting ||
              !draftId ||
              (step === 1 &&
                bookingRulesUnavailable)) && {
              opacity: 0.6,
            },
          ]}
          onPress={
            step === 6
              ? confirm
              : step === 5
                ? prepareQuote
                : next
          }
        >
          {submitting ? (
            <ActivityIndicator
              color={clientTheme.colors.textInverse}
            />
          ) : (
            <Text
              style={
                styles.primaryText
              }
            >
              {step === 6
                ? 'Confirm Booking'
                : step === 5
                  ? 'Get Price'
                  : 'Continue'}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const clientTheme = useCaretakeTheme();
  const styles = createStyles(clientTheme);
  return (
    <View>
      <Text
        style={styles.sectionTitle}
      >
        {title}
      </Text>

      <Text
        style={
          styles.sectionSubtitle
        }
      >
        {subtitle}
      </Text>

      <View style={styles.card}>
        {children}
      </View>
    </View>
  );
}

function FieldLabel({
  label,
}: {
  label: string;
}) {
  const clientTheme = useCaretakeTheme();
  const styles = createStyles(clientTheme);
  return (
    <Text
      style={styles.fieldLabel}
    >
      {label}
    </Text>
  );
}

function Review({
  label,
  value,
  onEdit,
}: {
  label: string;
  value: string;
  onEdit?: () => void;
}) {
  const clientTheme = useCaretakeTheme();
  const styles = createStyles(clientTheme);
  return (
    <View style={styles.review}>
      <View style={styles.reviewTop}>
        <Text style={styles.reviewLabel}>
          {label}
        </Text>

        {onEdit ? (
          <Pressable onPress={onEdit}>
            <Text style={styles.reviewEdit}>
              Edit
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.reviewValue}>
        {value}
      </Text>
    </View>
  );
}

function createStyles(clientTheme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  helperText: {
    ...careTypography.caption,
    color:
      clientTheme.colors
        .textSecondary,
    marginTop: 8,
  },

  recipientChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  recipientChoice: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 13,
    borderRadius: clientTheme.radius.pill,
    borderWidth: 1,
    borderColor: clientTheme.colors.border,
    backgroundColor: clientTheme.colors.surface,
  },
  recipientChoiceActive: {
    borderColor: clientTheme.colors.primary,
    backgroundColor: clientTheme.colors.primarySoft,
  },
  recipientChoiceText: {
    ...careTypography.body,
    color: clientTheme.colors.text,
  },
  recipientChoiceTextActive: {
    color: clientTheme.colors.primary,
    fontWeight: '700',
  },
  pricingLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },

  pricingLoadingText: {
    marginTop: 0,
  },

  screen: {
    flex: 1,
    backgroundColor:
      clientTheme.colors
        .background,
  },

  context: {
    paddingHorizontal: clientTheme.spacing.lg,
    paddingTop: clientTheme.spacing.md,
    paddingBottom: clientTheme.spacing.md,
    backgroundColor: clientTheme.colors.background,
  },

  contextTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: clientTheme.spacing.sm,
  },

  contextCopy: {
    flex: 1,
  },

  contextEyebrow: {
    ...clientTheme.typography.label,
    color: clientTheme.colors.primary,
  },

  contextTitle: {
    ...clientTheme.typography.sectionTitle,
    color: clientTheme.colors.text,
    marginTop: 2,
  },

  contextMeta: {
    ...clientTheme.typography.caption,
    color: clientTheme.colors.textSecondary,
    marginTop: 2,
  },

  progressLine: {
    height: 4,
    borderRadius: clientTheme.radius.pill,
    backgroundColor: clientTheme.colors.border,
    overflow: 'hidden',
    marginTop: clientTheme.spacing.md,
  },

  progressFill: {
    height: '100%',
    borderRadius: clientTheme.radius.pill,
    backgroundColor: clientTheme.colors.primary,
  },

  topBar: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    backgroundColor:
      'rgba(255,255,255,0.92)',
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    borderBottomColor:
      clientTheme.colors.border,
  },

  cancelOrder: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: clientTheme.colors.dangerSoft,
    borderWidth: 1,
    borderColor: clientTheme.colors.danger,
  },
  cancelOrderText: {
    ...clientTheme.typography.button,
    color: clientTheme.colors.danger,
  },


  back: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backText: {
    ...careTypography.body,
    color:
      clientTheme.colors.text,
  },

  topTitle: {
    ...careTypography.headline,
    color:
      clientTheme.colors.text,
  },

  topSpacer: {
    width: 40,
  },

  progress: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor:clientTheme.colors.surface,
  },

  progressItem: {
    flex: 1,
    alignItems: 'center',
  },

  progressDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      clientTheme.colors.border,
  },

  progressDotActive: {
    backgroundColor:
      clientTheme.colors
        .primary,
  },

  progressNumber: {
    ...careTypography.body,
    color:
      clientTheme.colors
        .textSecondary,
  },

  progressNumberActive: {
    color:clientTheme.colors.textInverse,
  },

  progressLabel: {
    ...careTypography.label,
    color:
      clientTheme.colors
        .textTertiary,
    marginTop: 4,
  },

  progressLabelActive: {
    color:
      clientTheme.colors
        .primary,
  },

  content: {
    paddingHorizontal: clientTheme.spacing.lg,
    paddingTop: clientTheme.spacing.sm,
    paddingBottom: 124,
  },

  sectionTitle: {
    ...careTypography.headline,
    color:
      clientTheme.colors.text,
  },

  sectionSubtitle: {
    ...careTypography.headline,
    color:
      clientTheme.colors
        .textSecondary,
    marginTop: 5,
  },

  card: {
    marginTop: 18,
    padding: 16,
    borderRadius: 22,
    backgroundColor:clientTheme.colors.surface,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
  },

  input: {
    ...careTypography.body,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor:
      clientTheme.colors.background,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    color:
      clientTheme.colors.text,
  },

  notes: {
    minHeight: 92,
    textAlignVertical: 'top',
    paddingTop: 13,
    marginTop: 14,
  },

  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    backgroundColor:
      clientTheme.colors.surfaceMuted,
    marginBottom: 16,
  },

  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  segmentActive: {
    backgroundColor:
      clientTheme.colors
        .primary,
  },

  segmentText: {
    ...careTypography.label,
    color:
      clientTheme.colors
        .textSecondary,
  },

  segmentTextActive: {
    color:clientTheme.colors.textInverse,
  },

  fieldLabel: {
    ...careTypography.label,
    color:
      clientTheme.colors
        .textSecondary,
    marginTop: 14,
    marginBottom: 6,
  },

  select: {
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor:
      clientTheme.colors.background,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
  },

  selectText: {
    ...careTypography.body,
    color:
      clientTheme.colors.text,
  },

  durationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 10,
  },

  duration: {
    width: '23%',
    minHeight: 42,
    borderRadius: 12,
    backgroundColor:
      clientTheme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
  },

  durationActive: {
    backgroundColor:
      clientTheme.colors
        .primary,
    borderColor:
      clientTheme.colors
        .primary,
  },

  durationText: {
    ...careTypography.body,
    color:
      clientTheme.colors
        .textSecondary,
  },

  durationTextActive: {
    color:clientTheme.colors.textInverse,
  },

  locationButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor:
      clientTheme.colors
        .primarySoft,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  locationButtonText: {
    ...careTypography.button,
    color:
      clientTheme.colors
        .primary,
  },

  checkRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    borderBottomColor:
      clientTheme.colors.border,
  },

  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor:
      clientTheme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxActive: {
    backgroundColor:
      clientTheme.colors
        .primary,
    borderColor:
      clientTheme.colors
        .primary,
  },

  check: {
    ...careTypography.body,
    color:clientTheme.colors.textInverse,
  },

  checkLabel: {
    ...careTypography.label,
    marginLeft: 11,
    color:
      clientTheme.colors.text,
  },

  review: {
    paddingVertical: 12,
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    borderBottomColor:
      clientTheme.colors.border,
  },


  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  reviewEdit: {
    ...careTypography.button,
    color: clientTheme.colors.primary,
  },

  reviewLabel: {
    ...careTypography.label,
    color:
      clientTheme.colors
        .textTertiary,
  },

  reviewValue: {
    ...careTypography.body,
    color:
      clientTheme.colors.text,
    marginTop: 4,
  },

  readyText: {
    ...careTypography.body,
    color:
      clientTheme.colors
        .textSecondary,
    textAlign: 'center',
    marginTop: 7,
  },

  error: {
    ...careTypography.body,
    color:
      clientTheme.colors
        .danger,
    marginTop: 14,
  },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom:
      Platform.OS === 'ios'
        ? 28
        : 16,
    flexDirection: 'row',
    gap: 9,
    backgroundColor:
      clientTheme.colors.surface,
    borderTopWidth:
      StyleSheet.hairlineWidth,
    borderTopColor:
      clientTheme.colors.border,
  },

  previous: {
    minWidth: 94,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:clientTheme.colors.surface,
  },

  previousText: {
    ...careTypography.body,
    color:
      clientTheme.colors.text,
  },

  primary: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      clientTheme.colors
        .primary,
  },

  primaryText: {
    ...careTypography.button,
    color:clientTheme.colors.textInverse,
  },
}); }