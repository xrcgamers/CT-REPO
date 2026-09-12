import {
  useEffect,
  useRef,
} from 'react';
import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';

import type {
  JobLocationMapProps,
} from './JobLocationMap.types';

declare global {
  interface Window {
    google?: any;
    __caretakeGoogleMapsPromise?: Promise<any>;
  }
}

function loadGoogleMaps() {
  if (
    typeof window === 'undefined'
  ) {
    return Promise.reject(
      new Error(
        'Google Maps is unavailable during server rendering.',
      ),
    );
  }

  if (window.google?.maps) {
    return Promise.resolve(
      window.google,
    );
  }

  if (
    window.__caretakeGoogleMapsPromise
  ) {
    return window.__caretakeGoogleMapsPromise;
  }

  const key =
    process.env
      .EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY;

  if (!key) {
    return Promise.reject(
      new Error(
        'EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY is not configured.',
      ),
    );
  }

  window.__caretakeGoogleMapsPromise =
    new Promise((resolve, reject) => {
      const existing =
        document.querySelector(
          'script[data-caretake-google-maps="true"]',
        ) as HTMLScriptElement | null;

      if (existing) {
        existing.addEventListener(
          'load',
          () => resolve(window.google),
          { once: true },
        );
        existing.addEventListener(
          'error',
          reject,
          { once: true },
        );
        return;
      }

      const script =
        document.createElement(
          'script',
        );

      script.async = true;
      script.defer = true;
      script.dataset.caretakeGoogleMaps =
        'true';
      script.src =
        `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
          key,
        )}&v=weekly`;

      script.onload = () =>
        resolve(window.google);
      script.onerror = () =>
        reject(
          new Error(
            'Google Maps could not be loaded.',
          ),
        );

      document.head.appendChild(
        script,
      );
    });

  return window.__caretakeGoogleMapsPromise;
}

export function JobLocationMap({
  coordinate,
  onCoordinateChange,
}: JobLocationMapProps) {
  const elementRef =
    useRef<any>(null);

  const mapRef =
    useRef<any>(null);
  const markerRef =
    useRef<any>(null);

  const latestChange =
    useRef(onCoordinateChange);

  latestChange.current =
    onCoordinateChange;

  useEffect(() => {
    let cancelled = false;

    void loadGoogleMaps()
      .then(google => {
        if (
          cancelled ||
          !elementRef.current
        ) {
          return;
        }

        if (!mapRef.current) {
          mapRef.current =
            new google.maps.Map(
              elementRef.current,
              {
                center: coordinate,
                zoom: 16,
                mapTypeControl: false,
                streetViewControl: false,
                fullscreenControl: false,
                clickableIcons: true,
                gestureHandling:
                  'greedy',
              },
            );

          markerRef.current =
            new google.maps.Marker({
              map: mapRef.current,
              position: coordinate,
              draggable: true,
              title: 'Care location',
            });

          markerRef.current.addListener(
            'dragend',
            (event: any) => {
              const lat =
                event.latLng?.lat?.();
              const lng =
                event.latLng?.lng?.();

              if (
                typeof lat ===
                  'number' &&
                typeof lng ===
                  'number'
              ) {
                latestChange.current({
                  latitude: lat,
                  longitude: lng,
                });
              }
            },
          );

          mapRef.current.addListener(
            'click',
            (event: any) => {
              const lat =
                event.latLng?.lat?.();
              const lng =
                event.latLng?.lng?.();

              if (
                typeof lat ===
                  'number' &&
                typeof lng ===
                  'number'
              ) {
                latestChange.current({
                  latitude: lat,
                  longitude: lng,
                });
              }
            },
          );
        }

        mapRef.current.setCenter(
          coordinate,
        );

        markerRef.current?.setPosition(
          coordinate,
        );
      })
      .catch(() => {
        // The fallback message below remains visible.
      });

    return () => {
      cancelled = true;
    };
  }, [
    coordinate.latitude,
    coordinate.longitude,
  ]);

  const hasKey =
    Boolean(
      process.env
        .EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY,
    );

  return (
    <View style={styles.shell}>
      {hasKey ? (
        <View
          ref={elementRef}
          style={styles.map}
        />
      ) : (
        <View
          style={styles.fallback}
        >
          <Text
            style={styles.fallbackTitle}
          >
            Google Maps key required
          </Text>
          <Text
            style={styles.fallbackText}
          >
            Configure
            {' '}
            EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY
            {' '}
            to show the booking map on
            web.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles =
  StyleSheet.create({
    shell: {
      height: 300,
      overflow: 'hidden',
      borderRadius: 24,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    map: {
      flex: 1,
    },
    fallback: {
      flex: 1,
      padding: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    fallbackTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    fallbackText: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 6,
    },
  });
