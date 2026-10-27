import { typography as careTypography } from '@/design/typography';
import {
  useCallback,
  useMemo,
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
  useFocusEffect,
  useRouter,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  listCaretakerContracts,
} from '@/lib/caretaker-contracts-api';

import type {
  CaretakerContractBucket,
  CaretakerContractSummary,
} from '@/lib/caretaker-contracts-api';

import {
  mobileTheme as theme,
} from '@/features/mobile/ui/theme';

type SectionDefinition = {
  key: CaretakerContractBucket;
  title: string;
  empty: string;
};

const SECTIONS: SectionDefinition[] = [
  {
    key: 'NEEDS_RESPONSE',
    title: 'Needs response',
    empty:
      'You have no care contracts waiting for your response.',
  },
  {
    key: 'ACTIVE',
    title: 'Active',
    empty:
      'You do not have any active care contracts.',
  },
  {
    key: 'PAST',
    title: 'Past',
    empty:
      'Completed and previous care contracts will appear here.',
  },
];

function formatDate(
  value: string,
) {
  try {
    return new Intl.DateTimeFormat(
      'en-UG',
      {
        timeZone:
          'Africa/Kampala',

        day:
          'numeric',

        month:
          'short',

        year:
          'numeric',
      },
    ).format(
      new Date(value),
    );
  } catch {
    return value;
  }
}

function humanize(
  value: string,
) {
  return value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1),
    )
    .join(' ');
}

function frequencyLabel(
  value: string,
) {
  switch (value) {
    case 'THREE_DAYS_WEEK':
      return '3 days / week';

    case 'FIVE_DAYS_WEEK':
      return '5 days / week';

    case 'DAILY':
      return 'Daily';

    default:
      return humanize(value);
  }
}

function ContractCard({
  item,
  onPress,
}: {
  item:
    CaretakerContractSummary;

  onPress:
    () => void;
}) {
  const needsResponse =
    item.bucket ===
    'NEEDS_RESPONSE';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open care contract ${item.publicCode}`}
      onPress={onPress}
      style={({
        pressed,
      }) => [
        styles.card,
        pressed &&
          styles.pressed,
      ]}
    >
      <View
        style={
          styles.cardHeader
        }
      >
        <View
          style={
            styles.cardHeaderCopy
          }
        >
          <Text
            style={
              styles.recipient
            }
          >
            {item.recipientName}
          </Text>

          <Text
            style={styles.code}
          >
            {item.publicCode}
          </Text>
        </View>

        {needsResponse ? (
          <View
            style={
              styles.actionBadge
            }
          >
            <Text
              style={
                styles.actionBadgeText
              }
            >
              ACTION
            </Text>
          </View>
        ) : null}
      </View>

      <Text
        style={
          styles.service
        }
      >
        {humanize(
          item.serviceType,
        )}
      </Text>

      <Text style={styles.meta}>
        {frequencyLabel(
          item.frequency,
        )}
      </Text>

      <Text style={styles.meta}>
        {formatDate(
          item.startDate,
        )}
        {' – '}
        {formatDate(
          item.endDate,
        )}
      </Text>

      {item.dailyDurationMinutes ? (
        <Text style={styles.meta}>
          {Math.floor(
            item.dailyDurationMinutes /
              60,
          )}
          {'h '}
          {item.dailyDurationMinutes %
            60
            ? `${
                item.dailyDurationMinutes %
                60
              }m`
            : ''}
          {' per care day'}
        </Text>
      ) : null}

      <View
        style={
          styles.openRow
        }
      >
        <Text
          style={
            styles.openText
          }
        >
          {needsResponse
            ? 'Review contract'
            : 'View contract'}
        </Text>

        <Text
          style={
            styles.chevron
          }
        >
          ›
        </Text>
      </View>
    </Pressable>
  );
}

export default function CaretakerContractsScreen() {
  const router =
    useRouter();

  const [
    contracts,
    setContracts,
  ] = useState<
    CaretakerContractSummary[]
  >([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState('');

  const load =
    useCallback(
      async (
        refresh = false,
      ) => {
        if (refresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setError('');

        try {
          const rows =
            await listCaretakerContracts();

          setContracts(rows);
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'We could not load your care contracts.',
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
      void load();

      return undefined;
    }, [load]),
  );

  const grouped =
    useMemo(() => {
      const result: Record<
        CaretakerContractBucket,
        CaretakerContractSummary[]
      > = {
        NEEDS_RESPONSE: [],
        ACTIVE: [],
        PAST: [],
      };

      for (
        const contract of
          contracts
      ) {
        result[
          contract.bucket
        ].push(contract);
      }

      return result;
    }, [contracts]);

  if (
    loading &&
    contracts.length === 0
  ) {
    return (
      <View
        style={
          styles.center
        }
      >
        <ActivityIndicator
          size="large"
          color={
            theme.colors.primary
          }
        />

        <Text
          style={
            styles.loadingText
          }
        >
          Loading care contracts...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={
        styles.content
      }
      showsVerticalScrollIndicator={
        false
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
        style={
          styles.header
        }
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => {
            if (router.canGoBack()) {
              safeBack('/(caretaker)/caretake');
              return;
            }

            router.replace(
              '/(caretaker)/caretake' as any,
            );
          }}
          style={
            styles.backButton
          }
        >
          <Text
            style={
              styles.backButtonText
            }
          >
            ‹ Back
          </Text>
        </Pressable>

        <Text
          style={
            styles.eyebrow
          }
        >
          CARETAKER WORK
        </Text>

        <Text
          style={
            styles.title
          }
        >
          Care Contracts
        </Text>

        <Text
          style={
            styles.subtitle
          }
        >
          Review recurring care
          offers and manage your
          active contracts.
        </Text>
      </View>

      {error ? (
        <View
          style={
            styles.errorCard
          }
        >
          <Text
            style={
              styles.errorText
            }
          >
            {error}
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void load()
            }
          >
            <Text
              style={
                styles.retryText
              }
            >
              Try again
            </Text>
          </Pressable>
        </View>
      ) : null}

      {SECTIONS.map(
        (section) => {
          const rows =
            grouped[
              section.key
            ];

          return (
            <View
              key={
                section.key
              }
              style={
                styles.section
              }
            >
              <View
                style={
                  styles.sectionHeader
                }
              >
                <Text
                  style={
                    styles.sectionTitle
                  }
                >
                  {section.title}
                </Text>

                <View
                  style={
                    styles.countBadge
                  }
                >
                  <Text
                    style={
                      styles.countText
                    }
                  >
                    {rows.length}
                  </Text>
                </View>
              </View>

              {rows.length ===
              0 ? (
                <View
                  style={
                    styles.emptyCard
                  }
                >
                  <Text
                    style={
                      styles.emptyText
                    }
                  >
                    {section.empty}
                  </Text>
                </View>
              ) : (
                rows.map(
                  (item) => (
                    <ContractCard
                      key={
                        item.id
                      }
                      item={
                        item
                      }
                      onPress={() =>
                        router.push({
                          pathname:
                            '/(caretaker)/care-contracts/[contractId]' as any,

                          params: {
                            contractId:
                              item.id,
                          },
                        })
                      }
                    />
                  ),
                )
              )}
            </View>
          );
        },
      )}
    </ScrollView>
  );
}

const styles =
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },

    content: {
      padding: 20,
      paddingBottom: 120,
    },

    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent:
        'center',
      padding: 24,
      backgroundColor:
        theme.colors.background,
    },

    loadingText: {
      marginTop: 12,
      color:
        theme.colors
          .textSecondary,
    },

    header: {
      marginBottom: 24,
    },

    backButton: {
      alignSelf:
        'flex-start',
      minHeight: 38,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent:
        'center',
      borderRadius: 19,
      backgroundColor:
        theme.colors
          .primarySoft,
      marginBottom: 18,
    },

    backButtonText: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    eyebrow: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    title: {
    ...careTypography.headline,
      marginTop: 6,
      color:
        theme.colors.text,
    },

    subtitle: {
    ...careTypography.headline,
      marginTop: 8,
      color:
        theme.colors
          .textSecondary,
    },

    section: {
      marginBottom: 28,
    },

    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },

    sectionTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    countBadge: {
      minWidth: 25,
      height: 25,
      marginLeft: 8,
      paddingHorizontal: 7,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    countText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    card: {
      marginBottom: 12,
      padding: 17,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    pressed: {
      opacity: 0.76,
    },

    cardHeader: {
      flexDirection: 'row',
      alignItems:
        'flex-start',
    },

    cardHeaderCopy: {
      flex: 1,
    },

    recipient: {
    ...careTypography.body,
      color:
        theme.colors.text,
    },

    code: {
    ...careTypography.label,
      marginTop: 3,
      color:
        theme.colors
          .textSecondary,
    },

    actionBadge: {
      marginLeft: 12,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    actionBadgeText: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    service: {
    ...careTypography.headline,
      marginTop: 14,
      color:
        theme.colors.text,
    },

    meta: {
    ...careTypography.caption,
      marginTop: 5,
      color:
        theme.colors
          .textSecondary,
    },

    openRow: {
      marginTop: 15,
      paddingTop: 13,
      borderTopWidth: 1,
      borderTopColor:
        theme.colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
    },

    openText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    chevron: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    emptyCard: {
      padding: 17,
      borderRadius: 16,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    emptyText: {
    ...careTypography.body,
      color:
        theme.colors
          .textSecondary,
    },

    errorCard: {
      marginBottom: 22,
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
      backgroundColor:
        theme.colors
          .dangerSoft,
    },

    errorText: {
    ...careTypography.body,
      color:
        theme.colors.danger,
    },

    retryText: {
    ...careTypography.button,
      marginTop: 10,
      color:
        theme.colors.primary,
    },
  });