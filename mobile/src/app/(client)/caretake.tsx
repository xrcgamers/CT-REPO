import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaretakeLogo } from '@/components/caretake-logo';
import { useAuth } from '@/context/auth-context';
import { useBookingDraft } from '@/context/booking-draft-context';
import { theme } from '@/lib/theme';
import type { ServiceType } from '@/types/booking';

const services = [
  {
    title: 'Baby Care',
    description: 'Trusted support for infants and young children.',
    mark: 'B',
    serviceType: 'BABY_CARE' as ServiceType,
  },
  {
    title: 'Elderly Care',
    description: 'Compassionate assistance for older family members.',
    mark: 'E',
    serviceType: 'ELDERLY_CARE' as ServiceType,
  },
  {
    title: 'Special Needs Care',
    description: 'Personalised support built around individual needs.',
    mark: 'S',
    serviceType: 'SPECIAL_NEEDS_CARE' as ServiceType,
  },
  {
    title: 'Home Care',
    description: 'Reliable help with care needs at home.',
    mark: 'H',
    serviceType: 'HOME_CARE' as ServiceType,
  },
];

export default function CareTakeHome() {
  const { session } = useAuth();
  const { startNewDraft } = useBookingDraft();
  const firstName = session?.user.firstName?.trim();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.hello}>
              {firstName ? `Hello, ${firstName}` : 'Hello'}
            </Text>
            <Text style={styles.subhead}>How can Caretake help today?</Text>
          </View>
          <CaretakeLogo size={52} />
        </View>

        <View style={styles.hero}>
          <View style={styles.heroGlow} />
          <Text style={styles.heroEyebrow}>CARE. CONNECTED.</Text>
          <Text style={styles.heroTitle}>
            Find the right care, when you need it.
          </Text>
          <Text style={styles.heroBody}>
            Choose a service below or schedule care for another time.
          </Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Choose a service</Text>
        </View>

        <View style={styles.grid}>
          {services.map((service) => (
            <Pressable
              key={service.title}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.serviceCard,
                pressed && styles.pressed,
              ]}
              onPress={() => {
                const bookingSessionId =
                  startNewDraft({
                    serviceType:
                      service.serviceType,
                  });

                router.push({
                  pathname: '/(client)/booking-workspace',
                  params: {
                    service: service.title,
                    bookingSessionId,
                  },
                });
              }}
            >
              <View style={styles.serviceMark}>
                <Text style={styles.serviceMarkText}>{service.mark}</Text>
              </View>
              <Text style={styles.serviceTitle}>{service.title}</Text>
              <Text style={styles.serviceDescription}>
                {service.description}
              </Text>
              <Text style={styles.serviceAction}>Explore →</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.scheduleCard,
            pressed && styles.pressed,
          ]}
          onPress={() => router.push('/(client)/schedule')}
        >
          <View style={styles.scheduleIcon}>
            <Text style={styles.scheduleIconText}>◷</Text>
          </View>
          <View style={styles.scheduleCopy}>
            <Text style={styles.scheduleTitle}>Schedule Session</Text>
            <Text style={styles.scheduleBody}>
              Plan care for a date and time that works for you.
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          style={styles.about}
          onPress={() => router.push('/guest')}
        >
          <Text style={styles.aboutText}>About Caretake</Text>
          <Text style={styles.aboutArrow}>→</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.midnight,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  header: {
    paddingTop: 8,
    paddingBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hello: {
    color: theme.colors.white,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subhead: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 13,
  },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    minHeight: 190,
    borderRadius: 26,
    padding: 22,
    justifyContent: 'flex-end',
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  heroGlow: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    top: -80,
    right: -55,
    backgroundColor: theme.colors.primary,
    opacity: 0.12,
  },
  heroEyebrow: {
    color: theme.colors.primaryLight,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2,
  },
  heroTitle: {
    marginTop: 9,
    maxWidth: 310,
    color: theme.colors.white,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  heroBody: {
    marginTop: 9,
    maxWidth: 340,
    color: theme.colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  sectionHeader: {
    marginTop: 28,
    marginBottom: 13,
  },
  sectionTitle: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  serviceCard: {
    width: '48%',
    minHeight: 205,
    padding: 16,
    borderRadius: 20,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  serviceMark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(35,169,189,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(75,196,214,0.35)',
  },
  serviceMarkText: {
    color: theme.colors.primaryLight,
    fontSize: 16,
    fontWeight: '900',
  },
  serviceTitle: {
    marginTop: 14,
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  serviceDescription: {
    marginTop: 7,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  serviceAction: {
    marginTop: 'auto',
    paddingTop: 14,
    color: theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '800',
  },
  scheduleCard: {
    marginTop: 14,
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 20,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.primaryDark,
  },
  scheduleIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  scheduleIconText: {
    color: theme.colors.midnight,
    fontSize: 23,
    fontWeight: '900',
  },
  scheduleCopy: {
    flex: 1,
    marginLeft: 14,
  },
  scheduleTitle: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  scheduleBody: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  chevron: {
    marginLeft: 10,
    color: theme.colors.primaryLight,
    fontSize: 31,
    fontWeight: '300',
  },
  about: {
    minHeight: 54,
    marginTop: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aboutText: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  aboutArrow: {
    color: theme.colors.primaryLight,
    fontSize: 18,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
});
