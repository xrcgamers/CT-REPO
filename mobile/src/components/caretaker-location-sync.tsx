// CARETAKE_CARETAKER_LOCATION_HEARTBEAT_30S_V1
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AppState,
  type AppStateStatus,
} from 'react-native';
import * as Location from 'expo-location';

import { useAuth } from '@/context/auth-context';
import {
  getCaretakerAvailability,
  updateCaretakerAvailability,
  type CaretakerAvailabilityStatus,
} from '@/lib/caretaker-availability-api';
import { updateCaretakerLocation } from '@/lib/caretaker-location-api';

const HEARTBEAT_MS = 30_000;
const MOVEMENT_METERS = 100;

type LocationStatus =
  | 'idle'
  | 'checking'
  | 'ready'
  | 'permission-required'
  | 'error';

type CaretakerOperationalState = {
  availabilityStatus: CaretakerAvailabilityStatus | null;
  available: boolean;
  availabilityLoading: boolean;
  availabilityError: string | null;
  setAvailable: (available: boolean) => Promise<void>;

  status: LocationStatus;
  lastUpdatedAt: Date | null;
  accuracyMeters: number | null;
  message: string | null;
  refresh: () => Promise<void>;
};

const CaretakerLocationContext =
  createContext<CaretakerOperationalState>({
    availabilityStatus: null,
    available: false,
    availabilityLoading: true,
    availabilityError: null,
    setAvailable: async () => undefined,

    status: 'idle',
    lastUpdatedAt: null,
    accuracyMeters: null,
    message: null,
    refresh: async () => undefined,
  });

function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = (value: number) =>
    value * Math.PI / 180;
  const earth = 6_371_000;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const lat1 = rad(a.latitude);
  const lat2 = rad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLng / 2) ** 2;

  return 2 * earth *
    Math.asin(Math.min(1, Math.sqrt(h)));
}

export function useCaretakerLocationStatus() {
  return useContext(CaretakerLocationContext);
}

export function CaretakerLocationSync({
  children,
}: {
  children?: ReactNode;
}) {
  const { session } = useAuth();

  const syncingRef = useRef(false);
  const permissionRequestedRef = useRef(false);
  const watcherRef =
    useRef<Location.LocationSubscription | null>(null);
  const lastSentRef = useRef<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const [availabilityStatus, setAvailabilityStatus] =
    useState<CaretakerAvailabilityStatus | null>(null);
  const [available, setAvailableState] =
    useState(false);
  const [availabilityLoading, setAvailabilityLoading] =
    useState(true);
  const [availabilityError, setAvailabilityError] =
    useState<string | null>(null);

  const [status, setStatus] =
    useState<LocationStatus>('idle');
  const [lastUpdatedAt, setLastUpdatedAt] =
    useState<Date | null>(null);
  const [accuracyMeters, setAccuracyMeters] =
    useState<number | null>(null);
  const [message, setMessage] =
    useState<string | null>(null);

  const stopWatcher = useCallback(() => {
    watcherRef.current?.remove();
    watcherRef.current = null;
  }, []);

  const uploadPosition = useCallback(
    async (
      position: Location.LocationObject,
      force = false,
    ) => {
      if (
        !session?.accessToken ||
        session.user.role !== 'CARETAKER' ||
        !available
      ) {
        return;
      }

      const {
        latitude,
        longitude,
        accuracy,
      } = position.coords;

      const current = {
        latitude,
        longitude,
      };

      const moved =
        lastSentRef.current
          ? distanceMeters(
              lastSentRef.current,
              current,
            )
          : Number.POSITIVE_INFINITY;

      if (!force && moved < MOVEMENT_METERS) {
        return;
      }

      await updateCaretakerLocation(
        session.accessToken,
        {
          latitude,
          longitude,
          ...(typeof accuracy === 'number'
            ? { accuracyMeters: accuracy }
            : {}),
          capturedAt:
            new Date(position.timestamp).toISOString(),
        },
      );

      lastSentRef.current = current;
      setLastUpdatedAt(new Date());
      setAccuracyMeters(
        typeof accuracy === 'number'
          ? accuracy
          : null,
      );
      setStatus('ready');
      setMessage(null);
    },
    [
      available,
      session?.accessToken,
      session?.user.role,
    ],
  );

  const syncLocation = useCallback(
    async () => {
      if (
        !session?.accessToken ||
        session.user.role !== 'CARETAKER' ||
        !available ||
        syncingRef.current
      ) {
        return;
      }

      syncingRef.current = true;
      setStatus((current) =>
        current === 'ready'
          ? current
          : 'checking',
      );

      try {
        let permission =
          await Location
            .getForegroundPermissionsAsync();

        if (
          permission.status !== 'granted' &&
          !permissionRequestedRef.current
        ) {
          permissionRequestedRef.current = true;
          permission =
            await Location
              .requestForegroundPermissionsAsync();
        }

        if (permission.status !== 'granted') {
          setStatus('permission-required');
          setMessage(
            "We can't update your location. Turn on location access to receive nearby care requests.",
          );
          return;
        }

        const servicesEnabled =
          await Location.hasServicesEnabledAsync();

        if (!servicesEnabled) {
          setStatus('error');
          setMessage(
            "We can't update your location. Turn on your device location service to receive nearby care requests.",
          );
          return;
        }

        const position =
          await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });

        // A heartbeat is forced so currentLocationAt remains fresh
        // even when the caretaker is stationary.
        await uploadPosition(position, true);
      } catch {
        setStatus('error');
        setMessage(
          "We can't update your location. Check your connection and location settings, then try again.",
        );
      } finally {
        syncingRef.current = false;
      }
    },
    [
      available,
      session?.accessToken,
      session?.user.role,
      uploadPosition,
    ],
  );

  const startWatcher = useCallback(
    async () => {
      if (
        watcherRef.current ||
        !available
      ) {
        return;
      }

      try {
        const permission =
          await Location
            .getForegroundPermissionsAsync();

        if (permission.status !== 'granted') {
          return;
        }

        watcherRef.current =
          await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              distanceInterval: MOVEMENT_METERS,
            },
            (position) => {
              void uploadPosition(position, false);
            },
          );
      } catch {
        // The heartbeat still provides a safe fallback.
      }
    },
    [available, uploadPosition],
  );

  const loadAvailability = useCallback(
    async () => {
      if (
        !session?.accessToken ||
        session.user.role !== 'CARETAKER'
      ) {
        setAvailabilityLoading(false);
        return;
      }

      try {
        setAvailabilityError(null);

        const response =
          await getCaretakerAvailability(
            session.accessToken,
          );

        setAvailabilityStatus(
          response.data.availabilityStatus,
        );
        setAvailableState(
          response.data.available,
        );

        if (response.data.currentLocationAt) {
          setLastUpdatedAt(
            new Date(
              response.data.currentLocationAt,
            ),
          );
        }

        if (
          typeof response.data
            .currentLocationAccuracy === 'number'
        ) {
          setAccuracyMeters(
            response.data.currentLocationAccuracy,
          );
        }
      } catch {
        setAvailabilityError(
          'We could not load your availability. Please try again.',
        );
      } finally {
        setAvailabilityLoading(false);
      }
    },
    [
      session?.accessToken,
      session?.user.role,
    ],
  );

  const setAvailable = useCallback(
    async (nextAvailable: boolean) => {
      if (
        !session?.accessToken ||
        session.user.role !== 'CARETAKER' ||
        availabilityLoading
      ) {
        return;
      }

      setAvailabilityLoading(true);
      setAvailabilityError(null);

      try {
        const response =
          await updateCaretakerAvailability(
            session.accessToken,
            nextAvailable,
          );

        setAvailabilityStatus(
          response.data.availabilityStatus,
        );
        setAvailableState(
          response.data.available,
        );

        if (!response.data.available) {
          stopWatcher();
          setStatus('idle');
          setMessage(null);
          return;
        }
      } catch {
        setAvailabilityError(
          nextAvailable
            ? 'We could not make you available. Please try again.'
            : 'We could not make you unavailable. Please try again.',
        );
      } finally {
        setAvailabilityLoading(false);
      }
    },
    [
      availabilityLoading,
      session?.accessToken,
      session?.user.role,
      stopWatcher,
    ],
  );

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  useEffect(() => {
    if (!available) {
      stopWatcher();
      return;
    }

    // Turning availability on causes an immediate GPS refresh.
    void syncLocation();
    void startWatcher();

    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        void syncLocation();
      }
    }, HEARTBEAT_MS);

    function handleAppState(
      nextState: AppStateStatus,
    ) {
      if (nextState === 'active') {
        void syncLocation();
        void startWatcher();
      } else {
        // MVP1 does not perform background tracking.
        stopWatcher();
      }
    }

    const subscription =
      AppState.addEventListener(
        'change',
        handleAppState,
      );

    return () => {
      clearInterval(interval);
      subscription.remove();
      stopWatcher();
    };
  }, [
    available,
    startWatcher,
    stopWatcher,
    syncLocation,
  ]);

  const value =
    useMemo<CaretakerOperationalState>(
      () => ({
        availabilityStatus,
        available,
        availabilityLoading,
        availabilityError,
        setAvailable,

        status,
        lastUpdatedAt,
        accuracyMeters,
        message,
        refresh: syncLocation,
      }),
      [
        accuracyMeters,
        availabilityError,
        availabilityLoading,
        availabilityStatus,
        available,
        lastUpdatedAt,
        message,
        setAvailable,
        status,
        syncLocation,
      ],
    );

  return (
    <CaretakerLocationContext.Provider
      value={value}
    >
      {children ?? null}
    </CaretakerLocationContext.Provider>
  );
}
