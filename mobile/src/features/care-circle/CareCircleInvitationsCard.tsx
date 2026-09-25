import {
  useCallback,
  useEffect,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';
import {
  acceptCareCircleInvitation,
  declineCareCircleInvitation,
  listMyCareCircleInvitations,
  type CareCircleInvitation,
} from '@/lib/care-circle-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

export function CareCircleInvitationsCard() {
  const [items, setItems] =
    useState<CareCircleInvitation[]>([]);
  const [loading, setLoading] =
    useState(true);
  const [busyId, setBusyId] =
    useState<string | null>(null);
  const [error, setError] =
    useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response =
        await listMyCareCircleInvitations();

      setItems(response.data ?? []);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not load your Care Circle invitations.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function respond(
    invitationId: string,
    action: 'accept' | 'decline',
  ) {
    setBusyId(invitationId);
    setError('');

    try {
      if (action === 'accept') {
        await acceptCareCircleInvitation(
          invitationId,
        );
      } else {
        await declineCareCircleInvitation(
          invitationId,
        );
      }

      setItems(current =>
        current.filter(
          item => item.id !== invitationId,
        ),
      );
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          action === 'accept'
            ? 'We could not accept this invitation.'
            : 'We could not decline this invitation.',
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          color={theme.colors.primary}
        />
      </View>
    );
  }

  if (items.length === 0 && !error) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>
        Care Circle invitations
      </Text>

      {error ? (
        <Pressable
          onPress={() => void load()}
          style={styles.error}
        >
          <Text style={styles.errorText}>
            {error}
          </Text>
          <Text style={styles.retry}>
            Try again
          </Text>
        </Pressable>
      ) : null}

      {items.map(item => {
        const busy = busyId === item.id;
        const recipient =
          item.careRecipient;
        const inviter =
          item.invitedByUser;

        return (
          <View
            key={item.id}
            style={styles.card}
          >
            <Text style={styles.title}>
              {recipient
                ? `Help care for ${recipient.firstName}`
                : 'Join a Care Circle'}
            </Text>

            <Text style={styles.body}>
              {inviter
                ? `${inviter.firstName} invited you to share care for this person.`
                : 'A family member invited you to share care for this person.'}
            </Text>

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() =>
                  void respond(
                    item.id,
                    'accept',
                  )
                }
                style={[
                  styles.primary,
                  busy &&
                    styles.disabled,
                ]}
              >
                {busy ? (
                  <ActivityIndicator
                    color={
                      theme.colors
                        .textInverse
                    }
                  />
                ) : (
                  <Text
                    style={
                      styles.primaryText
                    }
                  >
                    Accept
                  </Text>
                )}
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() =>
                  void respond(
                    item.id,
                    'decline',
                  )
                }
                style={[
                  styles.secondary,
                  busy &&
                    styles.disabled,
                ]}
              >
                <Text
                  style={
                    styles.secondaryText
                  }
                >
                  Decline
                </Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles =
  StyleSheet.create({
    wrap: {
      gap: theme.spacing.sm,
    },

    loading: {
      minHeight: 56,
      justifyContent: 'center',
      alignItems: 'center',
    },

    heading: {
      ...theme.typography.sectionTitle,
      color: theme.colors.text,
    },

    card: {
      padding: theme.spacing.md,
      gap: theme.spacing.sm,
      borderRadius: theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      borderWidth:
        StyleSheet.hairlineWidth,
      borderColor:
        theme.colors.border,
    },

    title: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    body: {
      ...theme.typography.body,
      color:
        theme.colors.textSecondary,
    },

    actions: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
    },

    primary: {
      minHeight: 44,
      paddingHorizontal:
        theme.spacing.md,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    primaryText: {
      ...theme.typography.button,
      color:
        theme.colors.textInverse,
    },

    secondary: {
      minHeight: 44,
      paddingHorizontal:
        theme.spacing.md,
      borderRadius:
        theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth:
        StyleSheet.hairlineWidth,
      borderColor:
        theme.colors.border,
    },

    secondaryText: {
      ...theme.typography.button,
      color: theme.colors.text,
    },

    disabled: {
      opacity: 0.55,
    },

    error: {
      padding: theme.spacing.md,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.dangerSoft,
    },

    errorText: {
      ...theme.typography.body,
      color: theme.colors.danger,
    },

    retry: {
      ...theme.typography.button,
      color: theme.colors.danger,
      marginTop:
        theme.spacing.xs,
    },
  });
