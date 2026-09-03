import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Redirect, router } from 'expo-router';

import { useAuth } from '../context/auth-context';

import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '../lib/theme';

const services = [
  {
    title: 'Baby Care',
    description:
      'Find trusted caretakers for babies and young children when you need dependable support.',
  },
  {
    title: 'Elderly Care',
    description:
      'Arrange respectful day-to-day support and companionship for older family members.',
  },
  {
    title: 'Special Needs Care',
    description:
      'Connect with caretakers suited to individual support needs and care routines.',
  },
  {
    title: 'Home Care',
    description:
      'Get dependable help at home, whether care is for you, someone else, or general household support.',
  },
] as const;

export default function GuestScreen() {
  const {
  ready,
  session,
} = useAuth();

if (!ready) {
  return null;
}

if (session?.user.role === 'CLIENT') {
  return (
    <Redirect href="/(client)/caretake" />
  );
}

if (session?.user.role === 'CARETAKER') {
  return (
    <Redirect href="/(caretaker)/caretake" />
  );
}

  const requireAccount = () => {
    router.push('/login');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>CareTake</Text>
            <Text style={styles.tagline}>Care. Connected.</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            onPress={() => router.push('/login')}
            style={styles.signInButton}
          >
            <Text style={styles.signInText}>Sign in</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>CARE WHEN YOU NEED IT</Text>

          <Text style={styles.heroTitle}>
            Caring support,
            {'\n'}
            easier to arrange.
          </Text>

          <Text style={styles.heroBody}>
            Discover CareTake services, learn how the platform works,
            and create an account when you are ready to book care.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/register')}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              Create account
            </Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Explore care services
          </Text>
          <Text style={styles.sectionDescription}>
            Choose the kind of support you are looking for.
          </Text>
        </View>

        <View style={styles.serviceList}>
          {services.map((service) => (
            <View
              key={service.title}
              style={styles.serviceCard}
            >
              <View style={styles.serviceAccent} />

              <View style={styles.serviceBody}>
                <Text style={styles.serviceTitle}>
                  {service.title}
                </Text>

                <Text style={styles.serviceDescription}>
                  {service.description}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={requireAccount}
                  style={styles.serviceAction}
                >
                  <Text style={styles.serviceActionText}>
                    Book this service
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.howCard}>
          <Text style={styles.howEyebrow}>
            HOW CARETAKE WORKS
          </Text>

          <Text style={styles.howTitle}>
            From finding care to completing a session
          </Text>

          <View style={styles.step}>
            <Text style={styles.stepNumber}>1</Text>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>
                Tell us what you need
              </Text>
              <Text style={styles.stepText}>
                Choose a service, when you need it, and where care
                should happen.
              </Text>
            </View>
          </View>

          <View style={styles.step}>
            <Text style={styles.stepNumber}>2</Text>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>
                Find a suitable caretaker
              </Text>
              <Text style={styles.stepText}>
                Let CareTake match for you or choose from available
                caretakers.
              </Text>
            </View>
          </View>

          <View style={styles.step}>
            <Text style={styles.stepNumber}>3</Text>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>
                Follow the care session
              </Text>
              <Text style={styles.stepText}>
                Confirm arrival securely, follow session progress, and
                complete payment records after care.
              </Text>
            </View>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('./about')}
          style={styles.aboutCard}
        >
          <View style={styles.aboutCopy}>
            <Text style={styles.aboutTitle}>
              About CareTake
            </Text>

            <Text style={styles.aboutText}>
              Learn about the platform, safety approach, and the care
              services we are building around families and caretakers.
            </Text>
          </View>

          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Ready to arrange care?
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/register')}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              Create account
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/login')}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              I already have an account
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.midnight,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 40,
    gap: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    color: theme.colors.white,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tagline: {
    marginTop: 2,
    color: theme.colors.muted,
    fontSize: 12,
  },
  signInButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: theme.colors.divider,
    borderRadius: 14,
  },
  signInText: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  hero: {
    paddingVertical: 20,
  },
  heroEyebrow: {
    marginBottom: 10,
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  heroTitle: {
    color: theme.colors.white,
    fontSize: 38,
    lineHeight: 43,
    fontWeight: '800',
    letterSpacing: -1.2,
  },
  heroBody: {
    marginTop: 16,
    color: theme.colors.muted,
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 560,
  },
  primaryButton: {
    marginTop: 22,
    minHeight: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: theme.colors.primary,
  },
  primaryButtonText: {
    color: theme.colors.midnight,
    fontSize: 16,
    fontWeight: '800',
  },
  sectionHeader: {
    gap: 5,
  },
  sectionTitle: {
    color: theme.colors.white,
    fontSize: 22,
    fontWeight: '800',
  },
  sectionDescription: {
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  serviceList: {
    gap: 12,
  },
  serviceCard: {
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.colors.divider,
  },
  serviceAccent: {
    width: 4,
    backgroundColor: theme.colors.primary,
  },
  serviceBody: {
    flex: 1,
    padding: 18,
  },
  serviceTitle: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  serviceDescription: {
    marginTop: 7,
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  serviceAction: {
    alignSelf: 'flex-start',
    marginTop: 14,
    minHeight: 40,
    justifyContent: 'center',
  },
  serviceActionText: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  howCard: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.divider,
    backgroundColor: theme.colors.onyx,
  },
  howEyebrow: {
    color: theme.colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  howTitle: {
    marginTop: 7,
    marginBottom: 20,
    color: theme.colors.white,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
  },
  step: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 18,
  },
  stepNumber: {
    width: 30,
    height: 30,
    textAlign: 'center',
    textAlignVertical: 'center',
    lineHeight: 30,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: theme.colors.primarySoft,
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  stepBody: {
    flex: 1,
  },
  stepTitle: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  stepText: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  aboutCard: {
    minHeight: 110,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.divider,
    backgroundColor: theme.colors.card,
  },
  aboutCopy: {
    flex: 1,
  },
  aboutTitle: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  aboutText: {
    marginTop: 6,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  chevron: {
    marginLeft: 12,
    color: theme.colors.primary,
    fontSize: 32,
    fontWeight: '300',
  },
  footer: {
    paddingTop: 6,
  },
  footerText: {
    textAlign: 'center',
    color: theme.colors.white,
    fontSize: 20,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  secondaryButtonText: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});