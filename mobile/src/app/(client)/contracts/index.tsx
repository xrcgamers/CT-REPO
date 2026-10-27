// CARETAKE_CLIENT_CONTRACT_LIVE_STATE_V1
import {
  router,
  useFocusEffect,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';
import React, {
  useCallback,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  listClientContracts,
  type ClientContractSummary,
} from '@/lib/contracts-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';
import { contractPresentation } from '@/lib/contract-status';
import {
  ContractAmbientBackground,
} from '@/components/care/ContractAmbientBackground';
import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

function pretty(value?: string | null) {
  if (!value) {
    return '—';
  }

  return value
    .toLowerCase()
    .split('_')
    .map(
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1),
    )
    .join(' ');
}

function contractStatusLabel(
  status?:
    string |
    null,
) {
  const labels:
    Record<
      string,
      string
    > = {
      PENDING_STAFF_APPROVAL:
        'Waiting for CareTake approval',

      PENDING_CT_CONFIRMATION:
        'Waiting for caretaker response',

      ACTIVE:
        'Active',

      CANCELLED:
        'Cancelled',

      COMPLETED:
        'Completed',

      TERMINATED:
        'Closed',

      PAUSED:
        'Paused',

      SUSPENDED:
        'Suspended',
    };

  return status
    ? (
        labels[
          status
        ] ??
        pretty(
          status,
        )
      )
    : 'Unknown';
}

function dateLabel(value?: string | null) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString();
}

export default function ClientContractsScreen() {
  const theme = useCaretakeTheme();

  const [contracts, setContracts] =
    useState<ClientContractSummary[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError(null);

      try {
        const response =
          await listClientContracts();

        setContracts(
          response.data ?? [],
        );
      } catch (cause) {
        setError(
          getUserErrorMessage(
            cause,
            'We could not load recurring care right now.',
          ),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void load();

      /*
       * CARETAKE_CLIENT_CONTRACT_LIVE_STATE_V1
       *
       * Keep recurring-care status current while this screen is visible.
       * This is intentionally silent: no loading spinner every poll.
       */
      const timer =
        setInterval(() => {
          void listClientContracts()
            .then(response => {
              if (!active) {
                return;
              }

              setContracts(
                response.data ?? [],
              );
            })
            .catch(() => {
              // Preserve the last known list on transient poll failure.
            });
        }, 10000);

      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [
      load,
    ]),
  );

  const background =
    theme.colors.background;

  const surface =
    theme.colors.surface;

  const text =
    theme.colors.textSecondary;

  const muted =
    theme.colors.textSecondary;

  const border =
    theme.colors.border;

  const primary =
    theme.colors.primary;

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor:
            background,
        },
      ]}
    >
      <ContractAmbientBackground />
      <View
        style={[
          styles.header,
          {
            borderBottomColor:
              border,
          },
        ]}
      >
        <Pressable
          onPress={() =>
            router.replace('/(client)/account' as any)
          }
          style={styles.headerButton}
        >
          <Text
            style={[
              styles.headerButtonText,
              {
                color: primary,
              },
            ]}
          >
            Back
          </Text>
        </Pressable>

        <View style={styles.headerTitleWrap}>
          <Text
            style={[
              styles.headerTitle,
              {
                color: text,
              },
            ]}
          >
            Recurring care
          </Text>

          <Text
            style={[
              styles.headerSubtitle,
              {
                color: muted,
              },
            ]}
          >
            Your ongoing care arrangements
          </Text>
        </View>

        <View
          style={styles.headerButton}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            color={primary}
          />

          <Text
            style={[
              styles.loadingText,
              {
                color: muted,
              },
            ]}
          >
            Loading recurring care…
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={
            styles.content
          }
          refreshControl={
            <RefreshControl
              refreshing={
                refreshing
              }
              onRefresh={() =>
                void load(true)
              }
            />
          }
        >
          <View
            style={[
              styles.hero,
              {
                backgroundColor:
                  surface,
                borderColor:
                  border,
              },
            ]}
          >
            <Text
              style={[
                styles.heroTitle,
                {
                  color: text,
                },
              ]}
            >
              Arrange regular care
            </Text>

            <Text
              style={[
                styles.heroBody,
                {
                  color: muted,
                },
              ]}
            >
              Set a repeating care schedule. CareTake reviews the request and matches an eligible caretaker for the full schedule.
            </Text>

            <Pressable
              onPress={() =>
                router.push(
                  '/(client)/contracts/workspace' as any,
                )
              }
              style={[
                styles.primaryButton,
                {
                  backgroundColor:
                    primary,
                },
              ]}
            >
              <Text
                style={
                  styles.primaryButtonText
                }
              >
                Arrange recurring care
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View
              style={[
                styles.messageCard,
                {
                  backgroundColor:
                    surface,
                  borderColor:
                    border,
                },
              ]}
            >
              <Text
                style={[
                  styles.errorText,
                  {
                    color: text,
                  },
                ]}
              >
                {error}
              </Text>

              <Pressable
                onPress={() =>
                  void load()
                }
              >
                <Text
                  style={[
                    styles.retryText,
                    {
                      color:
                        primary,
                    },
                  ]}
                >
                  Try again
                </Text>
              </Pressable>
            </View>
          ) : null}

          {!error &&
          contracts.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor:
                    surface,
                  borderColor:
                    border,
                },
              ]}
            >
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: text,
                  },
                ]}
              >
                No recurring care yet
              </Text>

              <Text
                style={[
                  styles.emptyBody,
                  {
                    color: muted,
                  },
                ]}
              >
                When you arrange regular care, its review, caretaker matching and active schedule will appear here.
              </Text>
            </View>
          ) : null}

          {contracts.map(
            (contract) => {
              const caretaker =
                contract.primaryCaretaker;

              const caretakerName =
                caretaker
                  ? [
                      caretaker.user.firstName,
                      caretaker.user.lastName,
                    ]
                      .filter(Boolean)
                      .join(' ')
                  : null;

              return (
                <Pressable
                  key={
                    contract.id
                  }
                  onPress={() =>
                    router.push(
                      `/(client)/contracts/${contract.id}` as any,
                    )
                  }
                  style={[
                    styles.contractCard,
                    {
                      backgroundColor:
                        surface,
                      borderColor:
                        border,
                    },
                  ]}
                >
                  <View
                    style={
                      styles.contractTop
                    }
                  >
                    <View
                      style={
                        styles.contractTitleWrap
                      }
                    >
                      <Text
                        style={[
                          styles.contractTitle,
                          {
                            color:
                              text,
                          },
                        ]}
                      >
                        {pretty(
                          contract.serviceType,
                        )}
                      </Text>

                      <Text
                        style={[
                          styles.contractStatus,
                          {
                            color:
                              primary,
                          },
                        ]}
                      >
                        {contractStatusLabel(
                          contract.status,
                        )}
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.chevron,
                        {
                          color:
                            muted,
                        },
                      ]}
                    >
                      ›
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.contractLine,
                      {
                        color: muted,
                      },
                    ]}
                  >
                    {pretty(
                      contract.frequency,
                    )}{' '}
                    •{' '}
                    {dateLabel(
                      contract.startDate,
                    )}{' '}
                    –{' '}
                    {dateLabel(
                      contract.endDate,
                    )}
                  </Text>

                  {contract.recipientName ? (
                    <Text
                      style={[
                        styles.contractLine,
                        {
                          color:
                            muted,
                        },
                      ]}
                    >
                      Care for{' '}
                      {contract.recipientName}
                    </Text>
                  ) : null}

                  <Text
                    style={[
                      styles.contractLine,
                      {
                        color: muted,
                      },
                    ]}
                  >
                    {caretakerName
                      ? `Primary caretaker: ${caretakerName}`
                      : 'Caretaker matching pending'}
                  </Text>
                </Pressable>
              );
            },
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },

  header: {
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
  },

  headerButton: {
    width: 60,
  },

  headerButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },

  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },

  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
  },

  headerSubtitle: {
    marginTop: 2,
    fontSize: 12,
  },

  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },

  loadingText: {
    fontSize: 14,
  },

  hero: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
  },

  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
  },

  heroBody: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
  },

  primaryButton: {
    minHeight: 48,
    marginTop: 18,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  messageCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },

  errorText: {
    fontSize: 14,
    lineHeight: 20,
  },

  retryText: {
    marginTop: 10,
    fontWeight: '800',
  },

  emptyCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
  },

  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
  },

  emptyBody: {
    marginTop: 6,
    lineHeight: 20,
  },

  contractCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },

  contractTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  contractTitleWrap: {
    flex: 1,
  },

  contractTitle: {
    fontSize: 17,
    fontWeight: '800',
  },

  contractStatus: {
    marginTop: 3,
    fontSize: 12,
    fontWeight: '800',
  },

  contractLine: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
  },

  chevron: {
    fontSize: 30,
    marginLeft: 12,
  },
});
