import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  useCallback,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useFocusEffect,
} from 'expo-router';

import {
  favouriteCaretaker,
  listCareAgainSuggestions,
  removeFavouriteCaretaker,
  type CareAgainSuggestion,
} from '@/lib/care-circle-retention-api';

type Props = {
  onBookAgain(
    item: CareAgainSuggestion,
  ): void | Promise<void>;

  onArrangeRecurring(
    item: CareAgainSuggestion,
  ): void | Promise<void>;
};

export function CareAgainSection({
  onBookAgain,
  onArrangeRecurring,
}: Props) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const [items, setItems] =
    useState<CareAgainSuggestion[]>(
      [],
    );
  const [loading, setLoading] =
    useState(true);
  const [busyId, setBusyId] =
    useState<string | null>(null);
  const [bookingId, setBookingId] =
    useState<string | null>(null);

  const load =
    useCallback(async () => {
      setLoading(true);

      try {
        const response =
          await listCareAgainSuggestions();

        setItems(
          response.data ?? [],
        );
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function toggleFavourite(
    item: CareAgainSuggestion,
  ) {
    const caretaker =
      item.caretaker;

    if (!caretaker) {
      return;
    }

    setBusyId(
      caretaker.id,
    );

    try {
      if (caretaker.isFavourite) {
        await removeFavouriteCaretaker(
          caretaker.id,
        );
      } else {
        await favouriteCaretaker(
          caretaker.id,
        );
      }

      setItems(current =>
        current.map(candidate =>
          candidate.caretaker?.id ===
          caretaker.id
            ? {
                ...candidate,
                caretaker: {
                  ...candidate.caretaker!,
                  isFavourite:
                    !caretaker.isFavourite,
                },
              }
            : candidate,
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function bookAgain(
    item: CareAgainSuggestion,
  ) {
    setBookingId(item.bookingId);

    try {
      await onBookAgain(item);
    } finally {
      setBookingId(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          color={
            theme.colors.primary
          }
        />
      </View>
    );
  }

  const visible =
    items.filter(
      item => item.caretaker,
    );

  if (!visible.length) {
    return null;
  }

  return (
    <View>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>
            Care again
          </Text>

          <Text
            style={styles.subtitle}
          >
            Repeat a previous care session with the same recipient, service and caretaker.
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={
          false
        }
        contentContainerStyle={
          styles.row
        }
      >
        {visible
          .slice(0, 4)
          .map(item => {
            const caretaker =
              item.caretaker!;

            return (
              <View
                key={item.bookingId}
                style={styles.card}
              >
                <View
                  style={styles.topRow}
                >
                  {caretaker.profilePhoto ? (
                    <Image
                      source={{
                        uri:
                          caretaker.profilePhoto,
                      }}
                      style={
                        styles.avatar
                      }
                    />
                  ) : (
                    <View
                      style={[
                        styles.avatar,
                        styles.avatarFallback,
                      ]}
                    >
                      <Text
                        style={
                          styles.avatarText
                        }
                      >
                        {caretaker.firstName
                          .slice(0, 1)
                          .toUpperCase()}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    disabled={
                      busyId ===
                      caretaker.id
                    }
                    onPress={() =>
                      void toggleFavourite(
                        item,
                      )
                    }
                    style={
                      styles.favouriteButton
                    }
                  >
                    {busyId ===
                    caretaker.id ? (
                      <ActivityIndicator
                        size="small"
                        color={
                          theme.colors
                            .primary
                        }
                      />
                    ) : (
                      <Text
                        style={[
                          styles.heart,
                          caretaker
                            .isFavourite &&
                            styles
                              .heartActive,
                        ]}
                      >
                        {caretaker
                          .isFavourite
                          ? '♥'
                          : '♡'}
                      </Text>
                    )}
                  </Pressable>
                </View>

                <Text style={styles.sessionLabel}>
                  PAST CARE SESSION
                </Text>

                <Text
                  numberOfLines={1}
                  style={styles.sessionTitle}
                >
                  {item.careRecipient
                    ? [item.careRecipient.firstName, item.careRecipient.lastName]
                        .filter(Boolean)
                        .join(' ')
                    : 'Care recipient'}
                </Text>

                <Text style={styles.meta}>
                  {item.serviceType
                    .replaceAll('_', ' ')
                    .toLowerCase()
                    .replace(/\b\w/g, char => char.toUpperCase())}
                  {' · '}
                  {item.requestedDurationMinutes >= 60
                    ? `${Math.round(item.requestedDurationMinutes / 60)} hr${Math.round(item.requestedDurationMinutes / 60) === 1 ? '' : 's'} requested`
                    : `${item.requestedDurationMinutes} min requested`}
                </Text>

                <Text
                  numberOfLines={1}
                  style={styles.caretakerLine}
                >
                  Caretaker: {caretaker.firstName}
                </Text>

                <Text style={styles.completedDate}>
                  {new Date(item.completedAt).toLocaleDateString()}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  disabled={
                    bookingId ===
                    item.bookingId
                  }
                  onPress={() =>
                    void bookAgain(
                      item,
                    )
                  }
                  style={
                    styles.bookButton
                  }
                >
                  {bookingId ===
                  item.bookingId ? (
                    <ActivityIndicator
                      size="small"
                      color={
                        theme.colors
                          .primary
                      }
                    />
                  ) : (
                    <Text
                      style={
                        styles.bookText
                      }
                    >
                      Book again
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Arrange recurring care"
                  onPress={() =>
                    void onArrangeRecurring(
                      item,
                    )
                  }
                  style={
                    styles.recurringButton
                  }
                >
                  <Text
                    style={
                      styles.recurringText
                    }
                  >
                    Arrange regular care
                  </Text>
                </Pressable>
              </View>
            );
          })}
      </ScrollView>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
    header: {
      marginBottom: 10,
    },

    title: {
      ...theme.typography
        .sectionTitle,
      color: theme.colors.text,
    },

    subtitle: {
      ...theme.typography
        .secondary,
      color:
        theme.colors
          .textSecondary,
      marginTop: 2,
    },

    loading: {
      minHeight: 60,
      justifyContent: 'center',
    },

    row: {
      gap: 10,
      paddingRight: 16,
    },

    card: {
      width: 176,
      padding: 12,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent:
        'space-between',
    },

    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
    },

    avatarFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    avatarText: {
      ...theme.typography
        .cardTitle,
      color:
        theme.colors.primary,
    },

    favouriteButton: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },

    heart: {
      ...theme.typography
        .sectionTitle,
      color:
        theme.colors
          .textTertiary,
    },

    heartActive: {
      color: theme.colors.danger,
    },

    sessionLabel: {
      ...theme.typography.status,
      color: theme.colors.textTertiary,
      marginTop: 9,
    },

    sessionTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
      marginTop: 3,
    },

    caretakerLine: {
      ...theme.typography.caption,
      color: theme.colors.text,
      marginTop: 5,
    },

    completedDate: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
      marginTop: 3,
    },

    verified: {
      ...theme.typography.status,
      color:
        theme.colors.success,
      marginTop: 3,
    },

    meta: {
      ...theme.typography.caption,
      color:
        theme.colors
          .textSecondary,
      marginTop: 5,
    },

    bookButton: {
      minHeight: 40,
      borderRadius:
        theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
      marginTop: 11,
    },

    bookText: {
      ...theme.typography.button,
      color:
        theme.colors.primary,
    },

    recurringButton: {
      minHeight: 40,
      borderRadius:
        theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      marginTop: 8,
      paddingHorizontal: 8,
    },

    recurringText: {
      ...theme.typography.button,
      color:
        theme.colors.text,
      textAlign: 'center',
    },
  }); }