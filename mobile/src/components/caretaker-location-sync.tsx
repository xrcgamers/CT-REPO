import {
  useCallback,
  useEffect,
  useRef,
} from 'react';

import {
  AppState,
  type AppStateStatus,
} from 'react-native';

import * as Location from 'expo-location';

import { useAuth } from
  '@/context/auth-context';

import {
  updateCaretakerLocation,
} from '@/lib/caretaker-location-api';

const NORMAL_REFRESH_MS =
  60_000;

export function CaretakerLocationSync() {
  const {
    session,
  } = useAuth();

  const syncingRef =
    useRef(false);

  const permissionRequestedRef =
    useRef(false);

  const syncLocation =
    useCallback(async () => {
      if (
        !session?.accessToken ||
        session.user.role !==
          'CARETAKER' ||
        syncingRef.current
      ) {
        return;
      }

      syncingRef.current = true;

      try {
        let permission =
          await Location
            .getForegroundPermissionsAsync();

        if (
          permission.status !==
            'granted' &&
          !permissionRequestedRef.current
        ) {
          permissionRequestedRef.current =
            true;

          permission =
            await Location
              .requestForegroundPermissionsAsync();
        }

        if (
          permission.status !==
          'granted'
        ) {
          console.warn(
            '[Caretake location] Foreground location permission was not granted.',
          );

          return;
        }

        const position =
          await Location
            .getCurrentPositionAsync({
              accuracy:
                Location.Accuracy.High,
            });

        const {
          latitude,
          longitude,
          accuracy,
        } = position.coords;

        await updateCaretakerLocation(
          session.accessToken,
          {
            latitude,
            longitude,

            ...(typeof accuracy ===
            'number'
              ? {
                  accuracyMeters:
                    accuracy,
                }
              : {}),

            capturedAt:
              new Date(
                position.timestamp,
              ).toISOString(),
          },
        );

        console.log(
          '[Caretake location] CT device location updated.',
          {
            latitude,
            longitude,
            accuracyMeters:
              accuracy,
          },
        );
      } catch (error) {
        console.warn(
          '[Caretake location] Could not update CT location.',
          error,
        );
      } finally {
        syncingRef.current =
          false;
      }
    }, [
      session?.accessToken,
      session?.user.role,
    ]);

  useEffect(() => {
    if (
      !session?.accessToken ||
      session.user.role !==
        'CARETAKER'
    ) {
      return;
    }

    /*
     * Immediately replace any stale /
     * seeded location when the CT app
     * becomes active.
     */
    void syncLocation();

    const interval =
      setInterval(() => {
        if (
          AppState.currentState ===
          'active'
        ) {
          void syncLocation();
        }
      }, NORMAL_REFRESH_MS);

    function handleAppState(
      nextState:
        AppStateStatus,
    ) {
      if (
        nextState === 'active'
      ) {
        void syncLocation();
      }
    }

    const subscription =
      AppState.addEventListener(
        'change',
        handleAppState,
      );

    return () => {
      clearInterval(
        interval,
      );

      subscription.remove();
    };
  }, [
    session?.accessToken,
    session?.user.role,
    syncLocation,
  ]);

  return null;
}