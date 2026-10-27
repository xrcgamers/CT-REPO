import {
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/features/mobile/ui/theme';

export function CaretakerProfileIdentityCard({
  firstName,
  lastName,
  profilePhoto,
  publicCode,
}: {
  firstName?: string | null;
  lastName?: string | null;
  profilePhoto?: string | null;
  publicCode?: string | null;
}) {
  const initials =
    [firstName, lastName]
      .filter(Boolean)
      .map(value =>
        String(value)
          .trim()
          .charAt(0)
          .toUpperCase(),
      )
      .join('')
      .slice(0, 2) || 'CT';

  return (
    <View style={styles.card}>
      {profilePhoto ? (
        <Image
          source={{
            uri: profilePhoto,
          }}
          style={styles.photo}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            styles.photo,
            styles.fallback,
          ]}
        >
          <Text style={styles.initials}>
            {initials}
          </Text>
        </View>
      )}

      <View style={styles.copy}>
        <Text style={styles.name}>
          {[firstName, lastName]
            .filter(Boolean)
            .join(' ') ||
            'Caretaker'}
        </Text>

        {publicCode ? (
          <Text style={styles.code}>
            {publicCode}
          </Text>
        ) : null}

        {!profilePhoto ? (
          <Text style={styles.help}>
            Your CareTake profile photo is managed by staff.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles =
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 16,
      borderRadius: 18,
      backgroundColor:
        theme.colors.surface,
      borderWidth:
        StyleSheet.hairlineWidth,
      borderColor:
        theme.colors.border,
    },

    photo: {
      width: 78,
      height: 78,
      borderRadius: 39,
    },

    fallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    initials: {
      fontSize: 24,
      fontWeight: '800',
      color:
        theme.colors.primary,
    },

    copy: {
      flex: 1,
      gap: 4,
    },

    name: {
      fontSize: 18,
      fontWeight: '800',
      color:
        theme.colors.text,
    },

    code: {
      fontSize: 13,
      fontWeight: '700',
      color:
        theme.colors.textSecondary,
    },

    help: {
      marginTop: 4,
      fontSize: 12,
      lineHeight: 17,
      color:
        theme.colors.textSecondary,
    },
  });
