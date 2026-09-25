import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  acceptCareCircleInvitation,
  declineCareCircleInvitation,
  getCareCircle,
  inviteCareCircleMember,
  listCareCircleRecipients,
  listMyCareCircleInvitations,
  removeCareCircleMember,
  revokeCareCircleInvitation,
  type CareCircleInvitation,
  type CareCircleMember,
  type CareCircleRecipient,
} from '@/lib/care-circle-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

export default function CareCircleScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const router = useRouter();
  const [recipients, setRecipients] =
    useState<CareCircleRecipient[]>([]);
  const [incoming, setIncoming] =
    useState<CareCircleInvitation[]>([]);
  const [selectedRecipientId, setSelectedRecipientId] =
    useState('');
  const [members, setMembers] =
    useState<CareCircleMember[]>([]);
  const [pending, setPending] =
    useState<CareCircleInvitation[]>([]);
  const [inviteValue, setInviteValue] =
    useState('');
  const [loading, setLoading] =
    useState(true);
  const [circleLoading, setCircleLoading] =
    useState(false);
  const [busyId, setBusyId] =
    useState<string | null>(null);
  const [error, setError] =
    useState('');
  const [message, setMessage] =
    useState('');

  const selectedRecipient =
    useMemo(
      () =>
        recipients.find(
          item => item.id === selectedRecipientId,
        ) ?? null,
      [recipients, selectedRecipientId],
    );

  const refreshOverview =
    useCallback(async () => {
      setLoading(true);
      setError('');

      try {
        const [recipientResponse, inviteResponse] =
          await Promise.all([
            listCareCircleRecipients(),
            listMyCareCircleInvitations(),
          ]);

        const nextRecipients =
          recipientResponse.data ?? [];

        setRecipients(nextRecipients);
        setIncoming(
          (inviteResponse.data ?? []).filter(
            invitation =>
              invitation.status === 'PENDING',
          ),
        );

        setSelectedRecipientId(current => {
          if (
            current &&
            nextRecipients.some(
              recipient => recipient.id === current,
            )
          ) {
            return current;
          }

          return nextRecipients[0]?.id ?? '';
        });
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not load your Care Circles.',
          ),
        );
      } finally {
        setLoading(false);
      }
    }, []);

  const loadCircle =
    useCallback(
      async (recipientId: string) => {
        if (!recipientId) {
          setMembers([]);
          setPending([]);
          return;
        }

        setCircleLoading(true);

        try {
          const response =
            await getCareCircle(recipientId);

          setMembers(
            response.data.members ?? [],
          );
          setPending(
            response.data.pendingInvitations ?? [],
          );
        } catch (e: unknown) {
          setError(
            getUserErrorMessage(
              e,
              'We could not load this Care Circle.',
            ),
          );
        } finally {
          setCircleLoading(false);
        }
      },
      [],
    );

  useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  useEffect(() => {
    void loadCircle(selectedRecipientId);
  }, [loadCircle, selectedRecipientId]);

  async function accept(invitationId: string) {
    setBusyId(invitationId);
    setError('');
    setMessage('');

    try {
      const response =
        await acceptCareCircleInvitation(invitationId);

      setMessage(response.message);
      await refreshOverview();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not accept this invitation.',
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function decline(invitationId: string) {
    setBusyId(invitationId);
    setError('');
    setMessage('');

    try {
      const response =
        await declineCareCircleInvitation(invitationId);

      setMessage(response.message);
      await refreshOverview();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not decline this invitation.',
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function invite() {
    const value = inviteValue.trim();

    if (!selectedRecipientId) {
      setError('Choose a care recipient first.');
      return;
    }

    if (!value) {
      setError(
        'Enter a phone number or email address.',
      );
      return;
    }

    setBusyId('invite');
    setError('');
    setMessage('');

    try {
      const response =
        await inviteCareCircleMember(
          selectedRecipientId,
          value.includes('@')
            ? {
                inviteeEmail:
                  value.toLowerCase(),
              }
            : {
                inviteePhone: value,
              },
        );

      setInviteValue('');
      setMessage(response.message);
      await loadCircle(selectedRecipientId);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not send this invitation.',
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(invitationId: string) {
    setBusyId(invitationId);
    setError('');
    setMessage('');

    try {
      const response =
        await revokeCareCircleInvitation(invitationId);

      setMessage(response.message);
      await loadCircle(selectedRecipientId);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not revoke this invitation.',
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  function confirmRemove(member: CareCircleMember) {
    if (!member.membershipId) {
      return;
    }

    const name =
      [
        member.user.firstName,
        member.user.lastName,
      ]
        .filter(Boolean)
        .join(' ');

    Alert.alert(
      'Remove from Care Circle?',
      `${name} will immediately lose access to this care recipient's client-facing care information.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            void remove(member.membershipId!),
        },
      ],
    );
  }

  async function remove(membershipId: string) {
    setBusyId(membershipId);
    setError('');
    setMessage('');

    try {
      const response =
        await removeCareCircleMember(
          selectedRecipientId,
          membershipId,
        );

      setMessage(response.message);
      await loadCircle(selectedRecipientId);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not remove this Care Circle member.',
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/(client)/account' as any)}
        style={styles.backToAccount}
      >
        <Text style={styles.backToAccountText}>
          ‹ Back to Account
        </Text>
      </Pressable>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          FAMILY & CARE CIRCLES
        </Text>

        <Text style={styles.title}>
          Care stays connected
        </Text>

        <Text style={styles.subtitle}>
          Invite trusted family members with a
          CareTake Client account. Accepted members
          can help arrange and follow care for the
          same person.
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator
          color={theme.colors.primary}
        />
      ) : null}

      {error ? (
        <View style={styles.error}>
          <Text style={styles.errorText}>
            {error}
          </Text>
        </View>
      ) : null}

      {message ? (
        <View style={styles.success}>
          <Text style={styles.successText}>
            {message}
          </Text>
        </View>
      ) : null}

      {!loading && incoming.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Invitations for you
          </Text>

          {incoming.map(invitation => {
            const recipient =
              invitation.careRecipient;
            const inviter =
              invitation.invitedByUser;

            return (
              <View
                key={invitation.id}
                style={styles.card}
              >
                <Text style={styles.cardTitle}>
                  {recipient
                    ? `${recipient.firstName}'s Care Circle`
                    : 'Care Circle invitation'}
                </Text>

                <Text style={styles.body}>
                  {inviter
                    ? `${inviter.firstName} invited you to help arrange and follow care.`
                    : 'You have been invited to help arrange and follow care.'}
                </Text>

                <View style={styles.actionRow}>
                  <Pressable
                    disabled={busyId !== null}
                    onPress={() =>
                      void accept(invitation.id)
                    }
                    style={styles.primaryCompact}
                  >
                    {busyId === invitation.id ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.colors.textInverse}
                      />
                    ) : (
                      <Text style={styles.primaryText}>
                        Accept
                      </Text>
                    )}
                  </Pressable>

                  <Pressable
                    disabled={busyId !== null}
                    onPress={() =>
                      void decline(invitation.id)
                    }
                    style={styles.secondaryCompact}
                  >
                    <Text style={styles.secondaryText}>
                      Decline
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {!loading && recipients.length === 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            No Care Circles yet
          </Text>

          <Text style={styles.body}>
            Add a care recipient or accept an
            invitation to start sharing care.
          </Text>
        </View>
      ) : null}

      {recipients.length > 0 ? (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              People you care for
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {recipients.map(recipient => {
                const active =
                  recipient.id === selectedRecipientId;

                return (
                  <Pressable
                    key={recipient.id}
                    onPress={() =>
                      setSelectedRecipientId(
                        recipient.id,
                      )
                    }
                    style={[
                      styles.chip,
                      active &&
                        styles.chipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active &&
                          styles.chipTextActive,
                      ]}
                    >
                      {recipient.firstName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Family members
            </Text>

            <Text style={styles.body}>
              {selectedRecipient
                ? `People connected to ${selectedRecipient.firstName}'s care.`
                : 'People connected to this care recipient.'}
            </Text>

            {circleLoading ? (
              <ActivityIndicator
                color={theme.colors.primary}
              />
            ) : null}

            {!circleLoading &&
            members.length === 0 ? (
              <Text style={styles.body}>
                No connected family members yet.
              </Text>
            ) : null}

            {members.map(member => (
              <View
                key={
                  member.membershipId ??
                  `original-${member.user.id}`
                }
                style={styles.personRow}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {member.user.firstName
                      .slice(0, 1)
                      .toUpperCase()}
                  </Text>
                </View>

                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>
                    {[
                      member.user.firstName,
                      member.user.lastName,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  </Text>

                  <Text style={styles.meta}>
                    {member.isOriginalClient
                      ? 'Primary client'
                      : 'Care Circle member'}
                  </Text>
                </View>

                {!member.isOriginalClient &&
                member.membershipId ? (
                  <Pressable
                    disabled={busyId !== null}
                    onPress={() =>
                      confirmRemove(member)
                    }
                    style={styles.textButton}
                  >
                    <Text style={styles.dangerText}>
                      Remove
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Invite family
            </Text>

            <Text style={styles.body}>
              {selectedRecipient
                ? `Invite another CareTake Client to ${selectedRecipient.firstName}'s Care Circle.`
                : 'Invite another CareTake Client.'}
            </Text>

            <TextInput
              value={inviteValue}
              onChangeText={setInviteValue}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="Phone number or email"
              placeholderTextColor={
                theme.colors.textSecondary
              }
              style={styles.input}
            />

            <Pressable
              disabled={
                busyId !== null ||
                !selectedRecipientId
              }
              onPress={() => void invite()}
              style={styles.primary}
            >
              {busyId === 'invite' ? (
                <ActivityIndicator
                  color={theme.colors.textInverse}
                />
              ) : (
                <Text style={styles.primaryText}>
                  Send invitation
                </Text>
              )}
            </Pressable>
          </View>

          {pending.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Pending invitations
              </Text>

              {pending.map(invitation => (
                <View
                  key={invitation.id}
                  style={styles.personRow}
                >
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle}>
                      {invitation.invitedUser
                        ? [
                            invitation.invitedUser.firstName,
                            invitation.invitedUser.lastName,
                          ]
                            .filter(Boolean)
                            .join(' ')
                        : invitation.inviteeEmail ??
                          invitation.inviteePhone ??
                          'Invitation'}
                    </Text>

                    <Text style={styles.meta}>
                      Awaiting acceptance
                    </Text>
                  </View>

                  <Pressable
                    disabled={busyId !== null}
                    onPress={() =>
                      void revoke(invitation.id)
                    }
                    style={styles.textButton}
                  >
                    <Text style={styles.dangerText}>
                      Revoke
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  backToAccount: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  backToAccountText: {
    ...theme.typography.button,
    color: theme.colors.primary,
  },
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 16,
  },
  header: {
    gap: 6,
    marginBottom: 4,
  },
  eyebrow: {
    ...theme.typography.caption,
    color: theme.colors.primary,
  },
  title: {
    ...theme.typography.pageTitle,
    color: theme.colors.text,
  },
  subtitle: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
    lineHeight: 21,
  },
  section: {
    padding: 16,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 12,
  },
  sectionTitle: {
    ...theme.typography.sectionTitle,
    color: theme.colors.text,
  },
  body: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  card: {
    padding: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 8,
  },
  cardTitle: {
    ...theme.typography.cardTitle,
    color: theme.colors.text,
  },
  chips: {
    gap: 8,
    paddingRight: 12,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: theme.radius.pill,
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: {
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.primary,
  },
  chipText: {
    ...theme.typography.button,
    color: theme.colors.textSecondary,
  },
  chipTextActive: {
    color: theme.colors.primary,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },
  avatarText: {
    ...theme.typography.cardTitle,
    color: theme.colors.primary,
  },
  flex: {
    flex: 1,
  },
  input: {
    minHeight: 50,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    color: theme.colors.text,
    backgroundColor: theme.colors.background,
  },
  primary: {
    minHeight: 50,
    borderRadius: theme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  primaryCompact: {
    flex: 1,
    minHeight: 42,
    borderRadius: theme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  secondaryCompact: {
    flex: 1,
    minHeight: 42,
    borderRadius: theme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  primaryText: {
    ...theme.typography.button,
    color: theme.colors.textInverse,
  },
  secondaryText: {
    ...theme.typography.button,
    color: theme.colors.text,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  textButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  dangerText: {
    ...theme.typography.button,
    color: theme.colors.danger,
  },
  error: {
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.danger,
  },
  errorText: {
    ...theme.typography.secondary,
    color: theme.colors.danger,
  },
  success: {
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.success,
  },
  successText: {
    ...theme.typography.secondary,
    color: theme.colors.success,
  },
}); }