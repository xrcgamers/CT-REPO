// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_LIVE_QUOTE_MINIMUM_GUARD_V1
// CARETAKE_PRODUCTION_RUNTIME_HARDENING_V1
// CARETAKE_BOOKING_REUSE_SAVED_LOCATION_V1_1
// CARETAKE_SERVICE_LOCATION_PROVIDER_FIELD_FIX_V1
// CARETAKE_NAV_PRICING_TEXTNODE_FIX_V1

// CARETAKE_PRICING_BACKBONE_V2_1
// CARETAKE_CLIENT_WORKSPACE_REBUILD_V1
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  Alert } from 'react-native';
import {
  typography as careTypography } from '@/design/typography';
import { router,
  useLocalSearchParams } from 'expo-router';
import {
  Children,
  useEffect,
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
  getClientServiceWorkspace,
  type ClientServiceWorkspace,
} from '@/lib/service-workspace-api';
import { CareBookingWorkspaceMap } from '@/components/care/CareBookingWorkspaceMap';
import { WorkspaceNeedsSection } from './WorkspaceNeedsSection';
import { HomeCareQuantitySection } from './HomeCareQuantitySection';
import {
  confirmBooking,
  getBooking,
  createBooking,
  getLiveBookingQuote,
  requoteBooking,
  updateScheduledBooking,
  createCareRecipient,
  createServiceLocation,
  listServiceLocations,
listCareRecipients,
  updateCareRecipient,
  updateServiceLocation,
} from '@/lib/booking-api';

import {
  type DraftBookingMode,
  type DraftServiceType,
  useClientBookingDrafts,
} from '../drafts/ClientBookingDrafts';

import { serviceFor } from '../services';
import { AppSymbol } from '../ui/AppSymbol';
import { GoogleJobLocationPicker } from '@/features/client/location/GoogleJobLocationPicker';
import { CaretakerDiscoveryStep } from '@/features/caretaker-discovery/CaretakerDiscoveryStep';
import { CareWorkspaceSheet } from '@/components/care/CareWorkspaceSheet';
import { CareTakeCalendarSheet } from '@/components/date/CareTakeCalendarSheet';
import { CareTakeTimeSheet } from '@/components/date/CareTakeTimeSheet';
/*
 * CARETAKE_BOOKING_PHASES_V1
 *
 * Keep the existing numeric section IDs so current review/edit,
 * validation and persisted drafts stay compatible, while presenting
 * them in service-aware phase order.
 */
const PERSON_CARE_FLOW = [0, 2, 3, 1, 4, 5, 6] as const;
const HOME_CARE_FLOW = [2, 3, 7, 1, 4, 5, 6] as const;

const PHASE_LABELS: Record<number, string> = {
  0: 'Who',
  1: 'When',
  2: 'Location',
  3: 'Care needs',
  4: 'Caretaker',
  5: 'Review',
  6: 'Confirm',
};

const HOME_CARE_PHASE_LABELS: Record<number, string> = {
  1: 'Time',
  2: 'Location',
  3: 'Tasks',
  4: 'Caretaker',
  5: 'Review',
  6: 'Confirm',
  7: 'Details',
};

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

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours === 0) {
    return `${remainder} min`;
  }

  if (remainder === 0) {
    return `${hours} ${hours === 1 ? 'hr' : 'hrs'}`;
  }

  return `${hours}h ${remainder}m`;
}

function humanizeLocation(value: string) {
  const clean = value.trim().replace(/\s+/g, ' ');

  if (!clean) {
    return {
      primary: 'Care location',
      secondary: 'Choose a place or landmark',
    };
  }

  const coordinateOnly =
    /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(clean) ||
    /^GPS location/i.test(clean);

  if (coordinateOnly) {
    return {
      primary: 'Care location',
      secondary: 'Exact pin saved for your caretaker',
    };
  }

  const parts = clean
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);

  return {
    primary: parts[0] ?? clean,
    secondary:
      parts.length > 1
        ? parts.slice(1).join(', ')
        : 'Exact pin saved for your caretaker',
  };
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
  const confirmInFlightRef =
    useRef(false);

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

  const isHomeCare =
    serviceType === 'HOME_CARE';

  const [step, setStep] = useState(
    existingDraft?.step ??
      (isHomeCare ? 2 : 0),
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

  const [activityQuantities, setActivityQuantities] =
    useState<Record<string, number>>(
      existingDraft?.activityQuantities ?? {},
    );

  const [notes, setNotes] = useState(
    existingDraft?.notes ?? '',
  );

  const [serviceWorkspace, setServiceWorkspace] =
    useState<ClientServiceWorkspace | null>(null);
  const [workspaceLoading, setWorkspaceLoading] =
    useState(true);
  const [workspaceError, setWorkspaceError] =
    useState('');

  const [
    workspaceRetryToken,
    setWorkspaceRetryToken,
  ] = useState(0);
/*
   * Existing booking-pricing configuration state.
   * Kept while the new Service Workspace endpoint is rolled out,
   * so quote/review and availability guards remain compatible.
   */
  const [
    minimumBookingMinutes,
    setMinimumBookingMinutes,
  ] = useState<number | null>(null);

  const [
    pricingLoading,
    setPricingLoading,
  ] = useState(true);

  const [
    pricingError,
    setPricingError,
  ] = useState('');

  /*
   * Duration and selection rules come from ACTIVE Pricing Policy.
   */
  const minimumDurationMinutes =
    serviceWorkspace?.pricing.servicePolicy?.minimumDurationMinutes ??
    null;

  const durationIncrementMinutes =
    serviceWorkspace?.pricing.servicePolicy?.durationIncrementMinutes ??
    null;

  const selectedHomeCareItems =
    useMemo(
      () =>
        (serviceWorkspace?.service.categories ?? [])
          .flatMap(category => category.items)
          .filter(item =>
            activities.includes(item.displayName),
          ),
      [
        activities,
        serviceWorkspace,
      ],
    );

  const homeCareWorkload =
    useMemo(() => {
      if (
        !isHomeCare ||
        activities.length === 0
      ) {
        return {
          available: false,
          rawMinutes: null as number | null,
          estimatedMinutes: null as number | null,
          missingEstimates: false,
        };
      }

      const selectedCodes =
        new Set(
          (serviceWorkspace?.service.categories ?? [])
            .flatMap(category => category.items)
            .filter(item =>
              activities.includes(item.displayName),
            )
            .map(item => item.code),
        );

      const factors =
        (serviceWorkspace?.pricing.factors ?? [])
          .filter(
            factor =>
              factor.serviceItemCode &&
              selectedCodes.has(factor.serviceItemCode),
          );

      const missingEstimates =
        factors.length !== selectedCodes.size ||
        factors.some(
          factor =>
            factor.estimatedMinutes == null ||
            factor.estimatedMinutes <= 0,
        );

      if (
        missingEstimates ||
        durationIncrementMinutes == null ||
        durationIncrementMinutes <= 0
      ) {
        return {
          available: false,
          rawMinutes: null as number | null,
          estimatedMinutes: null as number | null,
          missingEstimates,
        };
      }

      const rawMinutes =
        factors.reduce(
          (total, factor) => {
            const quantity =
              factor.serviceItemCode
                ? (
                    activityQuantities[
                      factor.serviceItemCode
                    ] ?? 1
                  )
                : 1;

            return (
              total +
              (factor.estimatedMinutes ?? 0) *
                quantity
            );
          },
          0,
        );

      const estimatedMinutes =
        Math.ceil(
          rawMinutes / durationIncrementMinutes,
        ) * durationIncrementMinutes;

      return {
        available: estimatedMinutes > 0,
        rawMinutes,
        estimatedMinutes:
          estimatedMinutes > 0
            ? estimatedMinutes
            : null,
        missingEstimates: false,
      };
    }, [
      activities,
      activityQuantities,
      durationIncrementMinutes,
      isHomeCare,
      serviceWorkspace,
    ]);

  const workspaceMinimumDurationMinutes =
    isHomeCare
      ? (
          homeCareWorkload.estimatedMinutes ??
          minimumDurationMinutes ??
          durationIncrementMinutes
        )
      : minimumDurationMinutes;

  /*
   * The backend always enforces the ACTIVE policy's global minimum when a
   * service-specific minimum is null. Home Care previously ignored that
   * global minimum and could generate 30/60/90/... minute quote requests
   * that the backend correctly rejected with 400.
   */
  const effectiveMinimumDurationMinutes =
    workspaceMinimumDurationMinutes == null &&
    minimumBookingMinutes == null
      ? null
      : Math.max(
          workspaceMinimumDurationMinutes ?? 0,
          minimumBookingMinutes ?? 0,
        );

  const durationOptions = useMemo(() => {
    if (
      effectiveMinimumDurationMinutes == null ||
      durationIncrementMinutes == null ||
      durationIncrementMinutes <= 0
    ) {
      return [];
    }

    const start = Math.max(
      durationIncrementMinutes,
      Math.ceil(
        effectiveMinimumDurationMinutes /
          durationIncrementMinutes,
      ) * durationIncrementMinutes,
    );

    const values: number[] = [];

    for (
      let value = start;
      value <= MAX_BOOKING_MINUTES;
      value += durationIncrementMinutes
    ) {
      values.push(value);
    }

    return values;
  }, [
    durationIncrementMinutes,
    effectiveMinimumDurationMinutes,
  ]);

  const minimumActivities =
    serviceWorkspace?.pricing.servicePolicy?.minimumActivities ?? 1;

  const maximumActivities =
    serviceWorkspace?.pricing.servicePolicy?.maximumActivities ?? null;

  const maximumChargeableActivities =
    serviceWorkspace?.pricing.servicePolicy?.maximumChargeableActivities ??
    null;

  const workspaceCategories = useMemo(
    () =>
      serviceWorkspace?.service.categories ??
      [],
    [serviceWorkspace?.service.categories],
  );

  const activityInstruction =
    maximumActivities != null
      ? `Choose at least ${minimumActivities} and up to ${maximumActivities}.`
      : `Choose at least ${minimumActivities}.`;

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

  const [
    attemptedSteps,
    setAttemptedSteps,
  ] =
    useState<
      Record<
        number,
        boolean
      >
    >({});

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
    livePriceQuote,
    setLivePriceQuote,
  ] = useState<any | null>(null);

  const [
    priceCalculating,
    setPriceCalculating,
  ] = useState(false);

  const [
    livePriceError,
    setLivePriceError,
  ] = useState('');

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

  const flowSteps: readonly number[] =
    isHomeCare
      ? HOME_CARE_FLOW
      : PERSON_CARE_FLOW;

  const rawFlowIndex =
    flowSteps.indexOf(step);

  const flowIndex =
    rawFlowIndex >= 0
      ? rawFlowIndex
      : 0;

  const phaseLabels =
    isHomeCare
      ? HOME_CARE_PHASE_LABELS
      : PHASE_LABELS;

  const currentPhaseLabel =
    phaseLabels[step] ??
    'Care';

  const workspaceSnap:
    | 'LOW'
    | 'MID'
    | 'HIGH' =
    step === 2
      ? 'LOW'
      : step === 5 || step === 6
        ? 'HIGH'
        : 'MID';

  const humanLocation =
    useMemo(
      () => humanizeLocation(address),
      [address],
    );

  /*
   * Migrate any old Home Care draft that was parked on the
   * legacy Recipient section. Home Care has no recipient.
   */
  useEffect(() => {
    if (
      isHomeCare &&
      step === 0
    ) {
      setStep(2);
    }
  }, [
    isHomeCare,
    step,
  ]);

  useEffect(() => {
    let cancelled = false;
    setWorkspaceLoading(true);
    setWorkspaceError('');

    void getClientServiceWorkspace(serviceType as any)
      .then(response => {
        if (cancelled) return;
        setServiceWorkspace(response.data);

        const minimum =
          response.data.pricing.servicePolicy?.minimumDurationMinutes;

        if (minimum != null && durationMinutes < minimum) {
          setDurationMinutes(minimum);
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setServiceWorkspace(null);
        setWorkspaceError(
          getUserErrorMessage(
            e,
            'We could not load this care service. Please try again.',
          ),
        );
      })
      .finally(() => {
        if (!cancelled) setWorkspaceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    serviceType,
    workspaceRetryToken,
  ]);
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
/*
   * Generate minimum -> 9 hours.
   */
  // Removed duplicate legacy durationOptions declaration.


  /*
   * If Admin increased the minimum since an old draft was
   * created, automatically move the draft to the current
   * whole-hour minimum.
   */
  useEffect(() => {
    if (
      effectiveMinimumDurationMinutes == null
    ) {
      return;
    }

    if (
      durationMinutes <
      effectiveMinimumDurationMinutes
    ) {
      setDurationMinutes(
        effectiveMinimumDurationMinutes,
      );
    }
  }, [
    durationMinutes,
    effectiveMinimumDurationMinutes,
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
      serviceWorkspace?.service.recipientMode !== 'NONE' &&
      !recipientName.trim()
    ) {
      return 'Please enter the name of the person receiving care.';
    }

    if (step === 1) {
      if (workspaceLoading) {
        return 'Please wait while we load the current booking rules.';
      }

      if (
        workspaceError ||
        effectiveMinimumDurationMinutes == null
      ) {
        return 'We could not load the current booking rules. Please try again before continuing.';
      }

      const minimumAllowedMinutes =
        effectiveMinimumDurationMinutes;

      if (
        durationMinutes <
        minimumAllowedMinutes
      ) {
        return `The minimum booking duration is ${formatMinutes(
          effectiveMinimumDurationMinutes,
        )}. Please choose ${formatMinutes(
          effectiveMinimumDurationMinutes,
        )} or longer.`;
      }

      if (
        durationMinutes >
        MAX_BOOKING_MINUTES
      ) {
        return 'The maximum booking duration is 9 hours.';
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

    if (step === 3) {
      if (workspaceLoading) {
        return 'Care options are still loading.';
      }

      if (
        workspaceError ||
        workspaceCategories.length === 0
      ) {
        return 'Care options are unavailable right now.';
      }

      if (activities.length < minimumActivities) {
        return `Please choose at least ${minimumActivities} care option${minimumActivities === 1 ? '' : 's'} before continuing.`;
      }

      if (
        maximumActivities != null &&
        activities.length > maximumActivities
      ) {
        return `Please choose no more than ${maximumActivities} care options.`;
      }
    }


    if (
      isHomeCare &&
      step === 7
    ) {
      for (
        const item of selectedHomeCareItems
      ) {
        const quantity =
          activityQuantities[item.code] ??
          item.minimumQuantity ??
          1;

        const minimum =
          Math.max(
            1,
            item.minimumQuantity ?? 1,
          );

        const maximum =
          item.maximumQuantity ?? 20;

        if (
          !Number.isInteger(quantity) ||
          quantity < minimum ||
          quantity > maximum
        ) {
          return `Please check the quantity for ${item.displayName}.`;
        }
      }
    }

    return '';
  }

  function next() {
    setAttemptedSteps(
      current => ({
        ...current,

        [step]:
          true,
      }),
    );

    const message =
      validateCurrent();

    if (message) {
      /*
       * Phase validation renders inline.
       * Do not duplicate the same message in the global notice.
       */
      setError('');
      return;
    }

    setError('');

    if (
      editingFromReview &&
      step !== 5 &&
      step !== 6
    ) {
      setEditingFromReview(false);
      setStep(5);
      return;
    }

    const index =
      flowSteps.indexOf(step);

    const nextIndex =
      index < 0
        ? 0
        : Math.min(
            index + 1,
            flowSteps.length - 1,
          );

    setStep(
      flowSteps[nextIndex],
    );
  }

  function toggleActivity(
    item: string,
  ) {
    const workspaceItem =
      (serviceWorkspace?.service.categories ?? [])
        .flatMap(category => category.items)
        .find(row => row.displayName === item);

    const selecting =
      !activities.includes(item);

    setActivities(current =>
      selecting
        ? [...current, item]
        : current.filter(
            value => value !== item,
          ),
    );

    if (
      isHomeCare &&
      workspaceItem
    ) {
      setActivityQuantities(current => {
        const next = {
          ...current,
        };

        if (selecting) {
          next[workspaceItem.code] =
            Math.max(
              1,
              workspaceItem.minimumQuantity ?? 1,
            );
        } else {
          delete next[
            workspaceItem.code
          ];
        }

        return next;
      });
    }
  }

  function setHomeCareQuantity(
    code: string,
    quantity: number,
  ) {
    setActivityQuantities(current => ({
      ...current,
      [code]: quantity,
    }));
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
      confirmInFlightRef.current =
        false;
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

    if (
      serviceWorkspace?.service.recipientMode !== 'NONE' &&
      !recipientName.trim()
    ) {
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
      workspaceLoading ||
      effectiveMinimumDurationMinutes == null ||
      Boolean(workspaceError)
    ) {
      setError(
        'We could not verify the current booking rules. Please try again before requesting a price.',
      );
      return;
    }

    if (
      durationMinutes <
        effectiveMinimumDurationMinutes ||
      durationMinutes >
        MAX_BOOKING_MINUTES
    ) {
      setError(
        `Please choose a booking duration between ${formatMinutes(
          effectiveMinimumDurationMinutes,
        )} and 9 hours.`,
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
      const requiresRecipient =
        serviceWorkspace?.service.recipientMode !== 'NONE';

      let nextCareRecipientId =
        requiresRecipient
          ? careRecipientId
          : null;

      /*
       * Home Care has no recipient. For person-centred services,
       * reuse an existing identity record before creating one.
       */
      if (
        requiresRecipient &&
        !nextCareRecipientId
      ) {
        const existingRecipient =
          findExistingRecipientByName(
            recipientName,
          );

        if (existingRecipient) {
          nextCareRecipientId =
            existingRecipient.id;
        } else {
          const recipient =
            await createCareRecipient(
              session.accessToken,
              {
                firstName:
                  recipientName.trim(),
              },
            );

          nextCareRecipientId =
            recipient.data.id;
        }

        setCareRecipientId(
          nextCareRecipientId,
        );

        updateDraft(draftId, {
          careRecipientId:
            nextCareRecipientId,
        });
      }

      let nextServiceLocationId =
        serviceLocationId;

      const cleanAddress =
        address.trim();

      const genericCurrentLocation =
        /^current location$/i.test(
          cleanAddress,
        );

      const normalizeLocationText = (
        value: string | null | undefined,
      ) =>
        (value ?? '')
          .trim()
          .toLocaleLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const coordinatesAreNear = (
        first: {
          latitude: number;
          longitude: number;
        },
        second: {
          latitude: number;
          longitude: number;
        },
      ) => {
        const latitudeDelta =
          first.latitude -
          second.latitude;

        const longitudeDelta =
          first.longitude -
          second.longitude;

        return (
          Math.abs(latitudeDelta) <=
            0.00068 &&
          Math.abs(longitudeDelta) <=
            0.00068
        );
      };

      const serviceLocationPayload = {
        label:
          humanLocation.primary ||
          'Care location',
        addressText:
          cleanAddress,
        latitude:
          coords.latitude,
        longitude:
          coords.longitude,
        providerPlaceId:
          providerPlaceId ?? undefined,
        allowDuplicate:
          genericCurrentLocation
            ? true
            : undefined,
      };

      if (nextServiceLocationId) {
        await updateServiceLocation(
          session.accessToken,
          nextServiceLocationId,
          serviceLocationPayload,
        );
      } else {
        const savedLocationsResponse =
          await listServiceLocations(
            session.accessToken,
          );

        const savedLocations =
          savedLocationsResponse.data ??
          [];

        const normalizedAddress =
          normalizeLocationText(
            cleanAddress,
          );

        const existingLocation =
          savedLocations.find(
            location => {
              if (
                location.active ===
                false
              ) {
                return false;
              }

              if (
                providerPlaceId &&
                location.providerPlaceId &&
                location.providerPlaceId ===
                  providerPlaceId
              ) {
                return true;
              }

              const near =
                coordinatesAreNear(
                  {
                    latitude:
                      coords.latitude,
                    longitude:
                      coords.longitude,
                  },
                  {
                    latitude:
                      Number(
                        location.latitude,
                      ),
                    longitude:
                      Number(
                        location.longitude,
                      ),
                  },
                );

              if (
                genericCurrentLocation
              ) {
                return near;
              }

              return (
                normalizedAddress.length >
                  0 &&
                normalizeLocationText(
                  location.addressText,
                ) ===
                  normalizedAddress
              );
            },
          );

        if (existingLocation) {
          nextServiceLocationId =
            existingLocation.id;
        } else {
          const location =
            await createServiceLocation(
              session.accessToken,
              serviceLocationPayload,
            );

          nextServiceLocationId =
            location.data.id;
        }

        setServiceLocationId(
          nextServiceLocationId,
        );

        updateDraft(draftId, {
          serviceLocationId:
            nextServiceLocationId,
        });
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
      const selectedItems =
        (serviceWorkspace?.service.categories ?? [])
          .flatMap(category => category.items)
          .filter(item =>
            activities.includes(item.displayName),
          )
          .map(item => ({
            code: item.code,
            displayName: item.displayName,
            itemKind: item.itemKind,
            recipientScope: item.recipientScope,
            quantityMode: item.quantityMode,
            quantity: isHomeCare
              ? (
                  activityQuantities[item.code] ??
                  item.minimumQuantity ??
                  1
                )
              : 1,
          }));

      const carePlanSnapshot = {
        schemaVersion: 1,
        serviceType,
        serviceDefinitionId:
          serviceWorkspace?.service.definitionId ?? null,
        serviceDefinitionVersion:
          serviceWorkspace?.service.version ?? null,
        pricingPolicyId:
          serviceWorkspace?.pricing.policyId ?? null,
        pricingPolicyVersion:
          serviceWorkspace?.pricing.version ?? null,
        recipient:
          nextCareRecipientId
            ? {
                careRecipientId: nextCareRecipientId,
                name: recipientName.trim(),
              }
            : null,
        location: {
          serviceLocationId: nextServiceLocationId,
          addressText: address.trim(),
          latitude: coords.latitude,
          longitude: coords.longitude,
        },
        selectedItems,
        workload:
          isHomeCare
            ? {
                estimatedMinutes:
                  homeCareWorkload.estimatedMinutes,
                selectedDurationMinutes:
                  durationMinutes,
                durationIncrementMinutes,
              }
            : null,
        notes: notes.trim() || null,
        capturedAt: new Date().toISOString(),
      };

      const bookingPayload = {
        serviceType,

        bookingMode: mode,

        requestedStartAt,

        requestedDurationHours:
          durationMinutes / 60,

        serviceLocationId:
          nextServiceLocationId,

        ...(nextCareRecipientId
          ? {
              careRecipientId:
                nextCareRecipientId,
            }
          : {}),

        preferredCaretakerId:
          preferredCaretakerId ??
          undefined,

        activityNames:
          activities,

        activitySelections:
          isHomeCare
            ? selectedItems.map(item => ({
                code: item.code,
                quantity:
                  item.quantity ?? 1,
              }))
            : undefined,

        carePlanSnapshot,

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
    if (
      submitting ||
      confirmInFlightRef.current
    ) {
      return;
    }

    confirmInFlightRef.current =
      true;

    if (!session?.accessToken) {
      setError(
        'Your session is unavailable. Please sign in again.',
      );
      return;
    }

    if (!quotedBookingId) {
      confirmInFlightRef.current =
        false;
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
      /*
       * CARETAKE_CONFIRM_MATCHING_HANDOFF_V1
       *
       * The request can fail after the backend has already committed the
       * confirmation. Read the authoritative booking before telling the
       * Client that confirmation failed.
       */
      try {
        const current =
          await getBooking(
            session.accessToken,
            quotedBookingId,
          );

        const confirmedStatuses =
          new Set([
            'MATCHING',
            'CT_OFFERED',
            'CT_MATCHED',
            'CONFIRMED',
            'AWAITING_CLIENT_CODE',
            'CT_EN_ROUTE',
            'CT_ARRIVED',
            'IN_PROGRESS',
          ]);

        if (
          confirmedStatuses.has(
            String(current.data.status),
          )
        ) {
          if (draftId) {
            removeDraft(draftId);
          }

          router.replace(
            `/(client)/booking/${quotedBookingId}` as any,
          );
          return;
        }
      } catch {
        // Preserve the original confirmation error below.
      }

      setError(
        getUserErrorMessage(
          e,
          'We could not confirm this booking. Please review the price and try again.',
        ),
      );
    } finally {
      confirmInFlightRef.current =
        false;
      setSubmitting(false);
    }
  }


  /*
   * CARETAKE_PRICING_BACKBONE_V2_1
   * Every price-relevant change requests a fresh server quote.
   * The loading label is tied to the real request, not a fake timer.
   */
  useEffect(() => {
    if (
      !session?.accessToken ||
      !serviceWorkspace ||
      workspaceLoading ||
      workspaceError ||
      effectiveMinimumDurationMinutes == null ||
      durationMinutes <
        effectiveMinimumDurationMinutes ||
      (
        durationIncrementMinutes != null &&
        durationIncrementMinutes > 0 &&
        durationMinutes %
          durationIncrementMinutes !==
          0
      )
    ) {
      return;
    }

    let cancelled = false;

    setPriceCalculating(true);
    setLivePriceError('');

    const timer = setTimeout(() => {
      void getLiveBookingQuote(
        session.accessToken,
        {
          serviceType,
          durationMinutes,
          activityNames:
            activities,
          activitySelections:
            isHomeCare
              ? selectedHomeCareItems.map(item => ({
                  code: item.code,
                  quantity:
                    activityQuantities[item.code] ??
                    item.minimumQuantity ??
                    1,
                }))
              : undefined,
          recipientCount:
            serviceWorkspace.service.recipientMode === 'NONE'
              ? 0
              : 1,
          bookingMode:
            mode,
          requestedStartAt:
            mode === 'NOW'
              ? new Date().toISOString()
              : scheduledAt.toISOString(),
        },
      )
        .then((response) => {
          if (cancelled) return;
          setLivePriceQuote(
            response.data,
          );
        })
        .catch((e: unknown) => {
          if (cancelled) return;
          setLivePriceError(
            getUserErrorMessage(
              e,
              'Price could not be refreshed.',
            ),
          );
        })
        .finally(() => {
          if (!cancelled) {
            setPriceCalculating(
              false,
            );
          }
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setPriceCalculating(false); // quantity-v1 cleanup
    };
  }, [
    activities,
    activityQuantities,
    durationMinutes,
    mode,
    scheduledAt,
    serviceType,
    serviceWorkspace,
    session?.accessToken,
    workspaceError,
    workspaceLoading,
  ]);

  const bookingRulesUnavailable =
    workspaceLoading ||
    effectiveMinimumDurationMinutes == null ||
    Boolean(workspaceError);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : undefined
      }
    >
      <CareBookingWorkspaceMap
        coordinate={coords}
        address={
          humanLocation.primary
        }
        interactive={step === 2}
        mode="BOOKING"
      />

      <View
        pointerEvents="none"
        style={
          styles.floatingPriceDock
        }
      >
        <View
          style={
            styles.floatingPricePill
          }
        >
          {priceCalculating ? (
            <>
              <ActivityIndicator
                size="small"
                color={
                  clientTheme.colors
                    .primary
                }
              />
              <Text
                style={
                  styles.floatingPriceMuted
                }
              >
                Calculating…
              </Text>
            </>
          ) : livePriceQuote ? (
            <Text
              style={
                styles.floatingPriceText
              }
            >
              {livePriceQuote.currency}{' '}
              {Number(
                livePriceQuote.finalAmount ??
                  0,
              ).toLocaleString()}
            </Text>
          ) : (
            <Text
              style={
                styles.floatingPriceMuted
              }
            >
              Price pending
            </Text>
          )}
        </View>
      </View>

      <CareWorkspaceSheet
        snap={workspaceSnap}
        style={styles.workspaceSheet}
      >
        <View
          style={
            styles.phaseHeader
          }
        >
          <View
            style={
              styles.phaseHeaderTop
            }
          >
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
                          'Cancel this care request?',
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
              style={
                styles.cancelInline
              }
            >
              <Text
                style={
                  styles.cancelInlineText
                }
              >
                Cancel
              </Text>
            </Pressable>

            <View
              style={
                styles.phaseCopy
              }
            >
              <Text
                style={
                  styles.contextTitle
                }
              >
                {service.title}
              </Text>

              <Text
                style={
                  styles.contextMeta
                }
              >
                {currentPhaseLabel}
              </Text>
            </View>

            <Text
              style={
                styles.phaseCount
              }
            >
              {flowIndex + 1}/{flowSteps.length}
            </Text>
          </View>

          <View
            style={
              styles.progressLine
            }
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${((flowIndex + 1) / flowSteps.length) * 100}%`,
                },
              ]}
            />
          </View>
        </View>

      <ScrollView
        contentContainerStyle={
          styles.content
        }
        keyboardShouldPersistTaps="handled"
      >
        

        {step === 0 ? (
          <Section
            title={
              serviceWorkspace?.service.recipientMode === 'NONE'
                ? 'What do you need help with?'
                : 'Who needs care?'
            }
            subtitle={
              serviceWorkspace?.service.recipientMode === 'NONE'
                ? 'Home Care does not require a recipient profile. Continue to choose timing and tasks.'
                : 'Tell us who this session is for.'
            }
          >
            {serviceWorkspace?.service.recipientMode !== 'NONE' &&
            knownRecipients.length ? (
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

            {serviceWorkspace?.service.recipientMode !== 'NONE' ? (
            <TextInput
              value={recipientName}
              onChangeText={value => {
                setRecipientName(value);
                setError('');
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
            ) : (
              <View
              style={{
                padding: 16,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: '#E6E6EC',
                backgroundColor: '#F7F7FA',
              }}
            >
                <Text style={styles.helperText}>
                  No recipient profile is needed for Home Care.
                </Text>
              </View>
            )}

            {attemptedSteps[0] &&
            validateCurrent() ? (
              <ValidationNotice
                message={
                  validateCurrent()
                }
              />
            ) : null}
          </Section>
        ) : null}

        {step === 1 ? (
          <Section
            title={
              isHomeCare
                ? 'When do you need the service?'
                : 'When do you need care?'
            }
            subtitle={
              isHomeCare
                ? 'Choose when the service should start and how much time to book.'
                : 'Choose timing and how long care is needed.'
            }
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

            {workspaceLoading ? (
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
            ) : workspaceError ? (
              <Text
                style={styles.error}
              >
                {workspaceError}
              </Text>
            ) : effectiveMinimumDurationMinutes != null ? (
              <>
                {isHomeCare ? (
                  <View style={styles.workloadCard}>
                    <Text style={styles.workloadTitle}>
                      {homeCareWorkload.available
                        ? `Estimated time: ${formatMinutes(homeCareWorkload.estimatedMinutes!)}`
                        : 'Choose the time you want to book'}
                    </Text>

                    <Text style={styles.workloadBody}>
                      {homeCareWorkload.available
                        ? 'This estimate comes from the tasks you selected. You can keep it or add more time.'
                        : homeCareWorkload.missingEstimates
                          ? 'Some selected tasks do not have a time estimate yet. Choose a duration to continue.'
                          : 'Select your Home Care tasks first, then choose the time you want to book.'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.helperText}>
                    Minimum booking: {formatMinutes(effectiveMinimumDurationMinutes)}. If care runs longer, the final care charge uses actual worked time. For a 9-hour booking, the 9th hour is free.
                  </Text>
                )}

                <View
                  style={
                    styles.durationRow
                  }
                >
                  {durationOptions.map(
                    value => {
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
                            {formatMinutes(
                              value,
                            )}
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
            {attemptedSteps[1] &&
            validateCurrent() ? (
              <ValidationNotice
                message={
                  validateCurrent()
                }
              />
            ) : null}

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
            title={
              isHomeCare
                ? 'Where do you need help?'
                : 'Where should care happen?'
            }
            subtitle={
              isHomeCare
                ? 'Choose the address where the service will take place.'
                : 'Search by place, address or landmark. Your exact pin stays saved for the caretaker.'
            }
          >
            {coords && address.trim() ? (
              <View
                style={
                  styles.locationSummary
                }
              >
                <View
                  style={
                    styles.locationPinDot
                  }
                />
                <View
                  style={
                    styles.locationSummaryCopy
                  }
                >
                  <Text
                    numberOfLines={1}
                    style={
                      styles.locationPrimary
                    }
                  >
                    {humanLocation.primary}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={
                      styles.locationSecondary
                    }
                  >
                    {humanLocation.secondary}
                  </Text>
                </View>
              </View>
            ) : null}

            {session?.accessToken ? (
              <GoogleJobLocationPicker
                accessToken={session.accessToken}
                coordinate={coords}
                address={address}
                providerPlaceId={providerPlaceId}
                onChange={selection => {
                  setCoords(selection.coordinate);
                setError('');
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

            {attemptedSteps[2] &&
            validateCurrent() ? (
              <ValidationNotice
                message={
                  validateCurrent()
                }
              />
            ) : null}
          </Section>
        ) : null}

        {step === 3 ? (
          <Section
            title={
              isHomeCare
                ? 'What needs to be done?'
                : 'What kind of help is needed?'
            }
            subtitle={
              isHomeCare
                ? `Select the rooms and household tasks you want help with. ${activityInstruction}`
                : activityInstruction
            }
          >
            {workspaceLoading ? (
              <View style={styles.workspaceLoading}>
                <ActivityIndicator
                  size="small"
                  color={clientTheme.colors.primary}
                />
                <Text style={styles.helperText}>
                  Loading care activities…
                </Text>
              </View>
            ) : null}            {!workspaceLoading &&
            workspaceCategories.length === 0 ? (
              <View
                style={
                  styles.workspaceUnavailable
                }
              >
                <Text
                  style={
                    styles.workspaceUnavailableTitle
                  }
                >
                  Care options aren’t available.
                </Text>

                <Text
                  style={
                    styles.workspaceUnavailableText
                  }
                >
                  {workspaceError ||
                    'We could not load this service right now.'}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setWorkspaceError('');
                    setError('');
                    setAttemptedSteps(
                      current => ({
                        ...current,
                        3: false,
                      }),
                    );
                    setWorkspaceRetryToken(
                      current =>
                        current + 1,
                    );
                  }}
                  style={
                    styles.retryButton
                  }
                >
                  <Text
                    style={
                      styles.retryButtonText
                    }
                  >
                    Try again
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {workspaceCategories.length > 0 ? (
            <WorkspaceNeedsSection
              categories={workspaceCategories}
              pricingFactors={
                serviceWorkspace?.pricing.factors ?? []
              }
              currency={
                serviceWorkspace?.pricing.currency ?? 'UGX'
              }
              selected={activities}
              onToggle={toggleActivity}
              notes={notes}
              onNotesChange={value => {
                setNotes(value);
                setError('');
              }}
              minimumActivities={minimumActivities}
              maximumActivities={maximumActivities}
              maximumChargeableActivities={
                maximumChargeableActivities
              }
            />
            ) : null}

            {!workspaceError &&
            workspaceCategories.length > 0 &&
            attemptedSteps[3] &&
            validateCurrent() ? (
              <ValidationNotice
                message={
                  validateCurrent()
                }
              />
            ) : null}
          </Section>
        ) : null}

        {step === 7 && isHomeCare ? (
          <Section
            title="How much needs doing?"
            subtitle="Tell us how many rooms, loads or batches are involved."
          >
            <HomeCareQuantitySection
              items={selectedHomeCareItems}
              pricingFactors={
                serviceWorkspace?.pricing.factors ??
                []
              }
              quantities={activityQuantities}
              currency={
                serviceWorkspace?.pricing.currency ??
                'UGX'
              }
              onChange={
                setHomeCareQuantity
              }
            />

            {attemptedSteps[7] &&
            validateCurrent() ? (
              <ValidationNotice
                message={
                  validateCurrent()
                }
              />
            ) : null}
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
            {livePriceQuote ? (
              <View
                style={
                  styles.priceBreakdown
                }
              >
                <Text
                  style={
                    styles.priceBreakdownTitle
                  }
                >
                  Current price breakdown
                </Text>

                <Review
                  label="Duration"
                  value={`${livePriceQuote.currency} ${Number(
                    livePriceQuote.calculationDetails?.durationAmount ?? 0,
                  ).toLocaleString()}`}
                  onEdit={() => {
                    setEditingFromReview(true);
                    setStep(1);
                  }}
                />

                <Review
                  label="Activities"
                  value={`${livePriceQuote.currency} ${Number(
                    livePriceQuote.calculationDetails?.activities?.discountedSubtotal ?? 0,
                  ).toLocaleString()}`}
                  onEdit={() => {
                    setEditingFromReview(true);
                    setStep(3);
                  }}
                />

                {Number(
                  livePriceQuote.calculationDetails?.activities?.discount?.amount ?? 0,
                ) > 0 ? (
                  <Review
                    label="Activity discount"
                    value={`- ${livePriceQuote.currency} ${Number(
                      livePriceQuote.calculationDetails?.activities?.discount?.amount ?? 0,
                    ).toLocaleString()}`}
                    onEdit={() => {
                      setEditingFromReview(true);
                      setStep(3);
                    }}
                  />
                ) : null}

                {Number(
                  livePriceQuote.calculationDetails?.recipients?.amount ?? 0,
                ) > 0 ? (
                  <Review
                    label="Additional recipient"
                    value={`${livePriceQuote.currency} ${Number(
                      livePriceQuote.calculationDetails?.recipients?.amount ?? 0,
                    ).toLocaleString()}`}
                    onEdit={() => {
                      setEditingFromReview(true);
                      setStep(0);
                    }}
                  />
                ) : null}

                {Number(
                  livePriceQuote.calculationDetails?.schedule?.amount ?? 0,
                ) > 0 ? (
                  <Review
                    label="Timing adjustment"
                    value={`${livePriceQuote.currency} ${Number(
                      livePriceQuote.calculationDetails?.schedule?.amount ?? 0,
                    ).toLocaleString()}`}
                    onEdit={() => {
                      setEditingFromReview(true);
                      setStep(1);
                    }}
                  />
                ) : null}

                <Review
                  label="Transport"
                  value="Calculated after a caretaker and travel distance are known"
                  onEdit={() => {
                    setEditingFromReview(true);
                    setStep(2);
                  }}
                />

                <View
                  style={
                    styles.priceTotalRow
                  }
                >
                  <Text
                    style={
                      styles.priceTotalLabel
                    }
                  >
                    Current care total
                  </Text>
                  <Text
                    style={
                      styles.priceTotalValue
                    }
                  >
                    {livePriceQuote.currency}{' '}
                    {Number(
                      livePriceQuote.finalAmount ?? 0,
                    ).toLocaleString()}
                  </Text>
                </View>
              </View>
            ) : null}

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

            {!isHomeCare ? (
              <Review
                label="Recipient"
                value={recipientName}
                onEdit={() => {
                  setEditingFromReview(true);
                  setStep(0);
                }}
              />
            ) : null}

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
              value={
                humanLocation.secondary
                  ? `${humanLocation.primary} · ${humanLocation.secondary}`
                  : humanLocation.primary
              }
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
          <ValidationNotice
            message={error}
          />
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {flowIndex > 0 ? (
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

              const index =
                flowSteps.indexOf(step);

              const previousIndex =
                index <= 0
                  ? 0
                  : index - 1;

              setStep(
                flowSteps[
                  previousIndex
                ],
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
      </CareWorkspaceSheet>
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
  const clientTheme =
    useCaretakeTheme();
  const styles =
    createStyles(clientTheme);

  return (
    <View
      style={
        styles.phaseSection
      }
    >
      <View
        style={
          styles.phaseIntro
        }
      >
        <Text
          style={
            styles.sectionTitle
          }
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
      </View>

      {Children.toArray(children).filter(


        child =>


          typeof child !== 'string' ||


          child.trim().length > 0,


      )}
    </View>
  );
}

function ValidationNotice({
  message,
}: {
  message: string;
}) {
  const clientTheme =
    useCaretakeTheme();
  const styles =
    createStyles(clientTheme);

  return (
    <View
      accessibilityRole="alert"
      style={
        styles.validationNotice
      }
    >
      <View
        style={
          styles.validationMark
        }
      >
        <Text
          style={
            styles.validationMarkText
          }
        >
          !
        </Text>
      </View>

      <View
        style={
          styles.validationCopy
        }
      >
        <Text
          style={
            styles.validationTitle
          }
        >
          Check this detail
        </Text>

        <Text
          style={
            styles.validationMessage
          }
        >
          {message}
        </Text>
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

  workspaceSheet: {
    zIndex: 20,
  },

  floatingPriceDock: {
    position: 'absolute',
    top:
      Platform.OS === 'ios'
        ? 58
        : 24,
    right: 16,
    zIndex: 15,
    alignItems: 'flex-end',
  },

  floatingPricePill: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius:
      clientTheme.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor:
      'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    ...clientTheme.shadow.floating,
  },

  floatingPriceText: {
    ...careTypography.button,
    color:
      clientTheme.colors.primary,
    fontWeight: '800',
  },

  floatingPriceMuted: {
    ...careTypography.caption,
    color:
      clientTheme.colors.primary,
    fontWeight: '700',
  },

  workspaceLoading: {
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  phaseHeader: {
    paddingHorizontal:
      clientTheme.spacing.md,
    paddingBottom:
      clientTheme.spacing.sm,
    backgroundColor:
      clientTheme.colors.surface,
  },

  phaseHeaderTop: {
    flexDirection:
      'row',
    alignItems:
      'center',
    gap:
      clientTheme.spacing.sm,
  },

  phaseCopy: {
    flex: 1,
    alignItems:
      'center',
  },

  livePricePill: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius:
      clientTheme.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor:
      clientTheme.colors.primarySoft,
  },

  livePriceText: {
    ...clientTheme.typography.label,
    color:
      clientTheme.colors.primary,
    fontWeight: '800',
  },

  livePriceLoading: {
    ...clientTheme.typography.caption,
    color:
      clientTheme.colors.primary,
  },

  priceBreakdown: {
    padding: 12,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    borderRadius:
      clientTheme.radius.lg,
    backgroundColor:
      clientTheme.colors.surfaceMuted,
    marginBottom: 12,
  },

  priceBreakdownTitle: {
    ...clientTheme.typography.label,
    color:
      clientTheme.colors.text,
    marginBottom: 4,
  },

  priceTotalRow: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth:
      StyleSheet.hairlineWidth,
    borderTopColor:
      clientTheme.colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },

  priceTotalLabel: {
    ...clientTheme.typography.label,
    color:
      clientTheme.colors.text,
  },

  priceTotalValue: {
    ...clientTheme.typography.sectionTitle,
    color:
      clientTheme.colors.primary,
  },

  phaseCount: {
    minWidth: 38,
    textAlign:
      'right',
    ...clientTheme.typography.caption,
    color:
      clientTheme.colors.textSecondary,
  },

  cancelInline: {
    minWidth: 54,
    minHeight: 36,
    alignItems:
      'flex-start',
    justifyContent:
      'center',
  },

  cancelInlineText: {
    ...clientTheme.typography.button,
    color:
      clientTheme.colors.danger,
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
    paddingHorizontal:
      clientTheme.spacing.lg,
    paddingTop:
      clientTheme.spacing.md,
    paddingBottom: 112,
  },

  phaseSection: {
    gap: 14,
  },

  phaseIntro: {
    gap: 5,
    paddingBottom: 2,
  },

  sectionTitle: {
    ...careTypography.headline,
    color:
      clientTheme.colors.text,
  },

  sectionSubtitle: {
    ...careTypography.body,
    color:
      clientTheme.colors
        .textSecondary,
  },

  locationSummary: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor:
      clientTheme.colors.surfaceMuted,
  },

  locationPinDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor:
      clientTheme.colors.primary,
  },

  locationSummaryCopy: {
    flex: 1,
  },

  locationPrimary: {
    ...careTypography.label,
    color:
      clientTheme.colors.text,
  },

  locationSecondary: {
    ...careTypography.caption,
    color:
      clientTheme.colors.textSecondary,
    marginTop: 2,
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

  workloadCard: {
    marginTop: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    backgroundColor:
      clientTheme.colors.primarySoft,
  },

  workloadTitle: {
    ...careTypography.label,
    color:
      clientTheme.colors.primary,
  },

  workloadBody: {
    ...careTypography.body,
    color:
      clientTheme.colors.textSecondary,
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

  workspaceUnavailable: {
    marginTop: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.border,
    backgroundColor:
      clientTheme.colors.surfaceMuted,
  },

  workspaceUnavailableTitle: {
    ...careTypography.label,
    color:
      clientTheme.colors.text,
  },

  workspaceUnavailableText: {
    ...careTypography.body,
    color:
      clientTheme.colors.textSecondary,
    marginTop: 4,
  },

  retryButton: {
    alignSelf:
      'flex-start',
    minHeight: 38,
    marginTop: 10,
    paddingHorizontal: 14,
    borderRadius:
      clientTheme.radius.pill,
    alignItems:
      'center',
    justifyContent:
      'center',
    backgroundColor:
      clientTheme.colors.primary,
  },

  retryButtonText: {
    ...careTypography.button,
    color:
      clientTheme.colors.textInverse,
  },

  validationNotice: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor:
      clientTheme.colors.danger,
    backgroundColor:
      clientTheme.colors.dangerSoft,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },

  validationMark: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      clientTheme.colors.danger,
  },

  validationMarkText: {
    ...careTypography.button,
    color:
      clientTheme.colors.textInverse,
  },

  validationCopy: {
    flex: 1,
  },

  validationTitle: {
    ...careTypography.label,
    color:
      clientTheme.colors.danger,
  },

  validationMessage: {
    ...careTypography.body,
    color:
      clientTheme.colors.text,
    marginTop: 2,
  },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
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
// CARETAKE_CLIENT_WORKSPACE_REBUILD_V1_COMPLETE

