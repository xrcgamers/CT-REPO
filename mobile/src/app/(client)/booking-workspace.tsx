import { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingDateTimePicker } from '@/components/booking-date-time-picker';
import { BookingWorkspaceMap } from '@/components/booking-workspace-map';
import { useBookingDraft } from '@/context/booking-draft-context';
import { theme } from '@/lib/theme';
import type { BookingMode, ServiceType } from '@/types/booking';

type WorkspaceStep = 'SERVICE' | 'WHEN';
type SnapPoint = 'EXPANDED' | 'HALF' | 'COLLAPSED';

const WINDOW_HEIGHT = Dimensions.get('window').height;
const EXPANDED_Y = 72;
const HALF_Y = Math.max(220, WINDOW_HEIGHT * 0.42);
const COLLAPSED_Y = Math.max(HALF_Y + 130, WINDOW_HEIGHT - 190);

const KAMPALA = {
  latitude: 0.3476,
  longitude: 32.5825,
};

const SERVICE_LABELS: Record<ServiceType, string> = {
  BABY_CARE: 'Baby Care',
  ELDERLY_CARE: 'Elderly Care',
  SPECIAL_NEEDS_CARE: 'Special Needs Care',
  HOME_CARE: 'Home Care',
};

const WHEN_OPTIONS: Array<{
  mode: BookingMode;
  title: string;
  body: string;
}> = [
  { mode: 'NOW', title: 'Now', body: 'Begin matching immediately.' },
  { mode: 'SOON', title: 'Soon', body: 'Choose a time within the next two hours.' },
  { mode: 'SCHEDULED', title: 'Schedule', body: 'Choose a later date and time.' },
];

export default function BookingWorkspaceScreen() {
  const params = useLocalSearchParams<{
    bookingSessionId?: string;
  }>();
  const { draft, patchDraft, resetDraft } = useBookingDraft();

  const [step, setStep] = useState<WorkspaceStep>('SERVICE');
  const [snapPoint, setSnapPoint] = useState<SnapPoint>('HALF');
  const [mode, setMode] = useState<BookingMode | undefined>(draft.bookingMode);
  const [startAt, setStartAt] = useState<string | undefined>(draft.requestedStartAt);
  const [error, setError] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState(KAMPALA);

  const translateY = useSharedValue(HALF_Y);
  const gestureStartY = useSharedValue(HALF_Y);

  const sessionMatches =
    !!params.bookingSessionId &&
    params.bookingSessionId === draft.bookingSessionId;

  useEffect(() => {
    if (!params.bookingSessionId || sessionMatches) return;
    router.replace('/(client)/caretake');
  }, [params.bookingSessionId, sessionMatches]);

  useEffect(() => {
    let mounted = true;

    async function locate() {
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted') return;

      try {
        const position = await Location.getLastKnownPositionAsync();
        if (!mounted || !position) return;

        setMapCenter({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      } catch {
        // Kampala remains the safe visual fallback until location is selected.
      }
    }

    void locate();
    return () => {
      mounted = false;
    };
  }, []);

  function updateSnapPoint(next: SnapPoint) {
    setSnapPoint(next);
  }

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .onBegin(() => {
          gestureStartY.value = translateY.value;
        })
        .onUpdate((event) => {
          translateY.value = Math.min(
            COLLAPSED_Y,
            Math.max(EXPANDED_Y, gestureStartY.value + event.translationY),
          );
        })
        .onEnd((event) => {
          const projected = translateY.value + event.velocityY * 0.12;
          const points: Array<{ name: SnapPoint; value: number }> = [
            { name: 'EXPANDED', value: EXPANDED_Y },
            { name: 'HALF', value: HALF_Y },
            { name: 'COLLAPSED', value: COLLAPSED_Y },
          ];

          const nearest = points.reduce((best, point) =>
            Math.abs(point.value - projected) < Math.abs(best.value - projected)
              ? point
              : best,
          );

          translateY.value = withSpring(nearest.value, {
            damping: 22,
            stiffness: 220,
          });
          runOnJS(updateSnapPoint)(nearest.name);
        }),
    [gestureStartY, translateY],
  );

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  function openSheet() {
    translateY.value = withSpring(HALF_Y);
    setSnapPoint('HALF');
  }

  function continueFromService() {
    if (!draft.serviceType) {
      setError('Choose a care service to continue.');
      return;
    }

    setError(null);
    setStep('WHEN');
    translateY.value = withSpring(EXPANDED_Y);
    setSnapPoint('EXPANDED');
  }

  function continueFromWhen() {
    if (!mode) {
      setError('Choose when you need care.');
      return;
    }

    if (mode !== 'NOW') {
      if (!startAt || new Date(startAt).getTime() <= Date.now()) {
        setError('Choose a future start date and time.');
        return;
      }

      if (
        mode === 'SOON' &&
        new Date(startAt).getTime() > Date.now() + 2 * 60 * 60 * 1000
      ) {
        setError('SOON bookings must start within two hours.');
        return;
      }
    }

    patchDraft({
      bookingMode: mode,
      requestedStartAt: mode === 'NOW' ? undefined : startAt,
    });
    router.replace('/(client)/booking-recipient');
  }

  function discard() {
    resetDraft();
    router.replace('/(client)/caretake');
  }

  if (!sessionMatches || !draft.serviceType) return null;

  return (
    <View style={styles.screen}>
      <BookingWorkspaceMap
        latitude={mapCenter.latitude}
        longitude={mapCenter.longitude}
      />

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topBar}>
          <Pressable onPress={discard} style={styles.roundButton}>
            <Text style={styles.roundButtonText}>×</Text>
          </Pressable>

          <View style={styles.sessionPill}>
            <View style={styles.liveDot} />
            <Text style={styles.sessionText}>New booking</Text>
          </View>

          <Pressable onPress={openSheet} style={styles.roundButton}>
            <Text style={styles.moreText}>•••</Text>
          </Pressable>
        </View>
      </SafeAreaView>

      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.sheet, sheetStyle]}>
          <View style={styles.handleArea}>
            <View style={styles.handle} />
            <Text style={styles.snapLabel}>{snapPoint.toLowerCase()}</Text>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}
          >
            {step === 'SERVICE' ? (
              <>
                <Text style={styles.eyebrow}>CARETAKE BOOKING</Text>
                <Text style={styles.title}>{SERVICE_LABELS[draft.serviceType]}</Text>
                <Text style={styles.body}>
                  Your map stays active while you arrange the care session.
                </Text>

                <View style={styles.summaryCard}>
                  <View style={styles.serviceMark}>
                    <Text style={styles.serviceMarkText}>
                      {SERVICE_LABELS[draft.serviceType].charAt(0)}
                    </Text>
                  </View>
                  <View style={styles.summaryCopy}>
                    <Text style={styles.summaryTitle}>Selected service</Text>
                    <Text style={styles.summaryValue}>
                      {SERVICE_LABELS[draft.serviceType]}
                    </Text>
                  </View>
                </View>

                <Pressable onPress={continueFromService} style={styles.primary}>
                  <Text style={styles.primaryText}>Choose when</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable onPress={() => setStep('SERVICE')}>
                  <Text style={styles.backText}>‹ Service</Text>
                </Pressable>
                <Text style={styles.eyebrow}>STEP 1 OF 5</Text>
                <Text style={styles.title}>When do you need care?</Text>

                <View style={styles.options}>
                  {WHEN_OPTIONS.map((item) => {
                    const selected = mode === item.mode;
                    return (
                      <Pressable
                        key={item.mode}
                        onPress={() => {
                          setMode(item.mode);
                          setError(null);
                          if (item.mode === 'NOW') setStartAt(undefined);
                        }}
                        style={[styles.option, selected && styles.optionSelected]}
                      >
                        <View style={[styles.radio, selected && styles.radioSelected]}>
                          {selected ? <View style={styles.radioInner} /> : null}
                        </View>
                        <View style={styles.optionCopy}>
                          <Text style={styles.optionTitle}>{item.title}</Text>
                          <Text style={styles.optionBody}>{item.body}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                {mode && mode !== 'NOW' ? (
                  <BookingDateTimePicker
                    value={startAt}
                    onChange={(value) => {
                      setStartAt(value);
                      setError(null);
                    }}
                  />
                ) : null}

                {error ? <Text style={styles.error}>{error}</Text> : null}

                <Pressable onPress={continueFromWhen} style={styles.primary}>
                  <Text style={styles.primaryText}>Continue</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.midnight },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(1,3,16,0.88)',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  roundButtonText: { color: theme.colors.white, fontSize: 28, lineHeight: 30 },
  moreText: { color: theme.colors.white, fontSize: 14, fontWeight: '900' },
  sessionPill: {
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(1,3,16,0.88)',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8, backgroundColor: theme.colors.primary },
  sessionText: { color: theme.colors.white, fontSize: 12, fontWeight: '800' },
  sheet: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  handleArea: { height: 42, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 48, height: 5, borderRadius: 3, backgroundColor: theme.colors.border },
  snapLabel: { position: 'absolute', right: 20, color: theme.colors.muted, fontSize: 9, textTransform: 'uppercase' },
  sheetContent: { paddingHorizontal: 22, paddingBottom: 120 },
  eyebrow: { color: theme.colors.primaryLight, fontSize: 10, fontWeight: '900', letterSpacing: 1.7 },
  title: { marginTop: 8, color: theme.colors.white, fontSize: 28, lineHeight: 34, fontWeight: '900' },
  body: { marginTop: 8, color: theme.colors.textSecondary, fontSize: 14, lineHeight: 21 },
  summaryCard: {
    marginTop: 22,
    padding: 16,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  serviceMark: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary },
  serviceMarkText: { color: theme.colors.midnight, fontSize: 20, fontWeight: '900' },
  summaryCopy: { marginLeft: 14 },
  summaryTitle: { color: theme.colors.muted, fontSize: 11 },
  summaryValue: { marginTop: 3, color: theme.colors.white, fontSize: 16, fontWeight: '800' },
  primary: { marginTop: 22, minHeight: 54, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary },
  primaryText: { color: theme.colors.midnight, fontSize: 15, fontWeight: '900' },
  backText: { marginBottom: 10, color: theme.colors.primaryLight, fontSize: 14, fontWeight: '800' },
  options: { marginTop: 18, gap: 10 },
  option: { minHeight: 76, padding: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border },
  optionSelected: { borderColor: theme.colors.primary, backgroundColor: '#103039' },
  radio: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: theme.colors.border },
  radioSelected: { borderColor: theme.colors.primaryLight },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primaryLight },
  optionCopy: { flex: 1, marginLeft: 12 },
  optionTitle: { color: theme.colors.white, fontSize: 15, fontWeight: '800' },
  optionBody: { marginTop: 3, color: theme.colors.muted, fontSize: 11, lineHeight: 16 },
  error: { marginTop: 14, color: '#FF9C91', fontSize: 12, lineHeight: 18 },
});
