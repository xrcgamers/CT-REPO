import {
  useCallback,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  router,
  useFocusEffect,
} from 'expo-router';

import { SafeAreaView } from
  'react-native-safe-area-context';

import { useAuth } from
  '@/context/auth-context';

import { useBookingDraft } from
  '@/context/booking-draft-context';

import {
  listCareRecipients,
} from '@/lib/booking-api';

import { theme } from '@/lib/theme';

import type {
  CareRecipient,
} from '@/types/booking';

export default function BookingRecipientScreen() {
  const { session } = useAuth();

  const {
    draft,
    patchDraft,
  } = useBookingDraft();

  const [items, setItems] =
    useState<CareRecipient[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const homeCare =
    draft.serviceType === 'HOME_CARE';

  const load = useCallback(async () => {
    if (!session?.accessToken) {
      setLoading(false);
      return;
    }

    try {
      setError(null);

      const response =
        await listCareRecipients(
          session.accessToken,
        );

      setItems(
        response.data.filter(
          (item) =>
            item.isActive !== false,
        ),
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not load the people you care for.',
      );
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);

      void load();
    }, [load]),
  );

  function choose(
    recipientId: string,
  ) {
    patchDraft({
      careRecipientId:
        recipientId,
    });

    router.replace(
      '/(client)/booking-location',
    );
  }

  function continueWithoutPerson() {
    if (!homeCare) {
      return;
    }

    patchDraft({
      careRecipientId:
        undefined,
    });

    router.replace(
      '/(client)/booking-location',
    );
  }

  function addPerson() {
    router.push({
      pathname:
        '/(client)/booking-recipient-form',
      params: {
        mode: 'create',
      },
    });
  }

  function editPerson(
    recipientId: string,
  ) {
    router.push({
      pathname:
        '/(client)/booking-recipient-form',
      params: {
        mode: 'edit',
        recipientId,
      },
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={
          styles.screen
        }
      >
        <Pressable
          onPress={() =>
            router.replace(
              '/(client)/booking-when',
            )
          }
          style={styles.back}
        >
          <Text
            style={
              styles.backText
            }
          >
            ‹ Back
          </Text>
        </Pressable>

        <Text style={styles.step}>
          STEP 2 OF 5
        </Text>

        <Text style={styles.title}>
          {homeCare
            ? 'Is this care for someone specific?'
            : 'Who needs care?'}
        </Text>

        <Text style={styles.body}>
          {homeCare
            ? 'Choose someone you have saved, or continue without selecting a person.'
            : 'Choose the person who will receive care.'}
        </Text>

        <Pressable
          onPress={addPerson}
          style={styles.addButton}
        >
          <Text style={styles.addPlus}>
            +
          </Text>

          <View style={styles.addCopy}>
            <Text
              style={
                styles.addTitle
              }
            >
              Add someone
            </Text>

            <Text
              style={
                styles.addBody
              }
            >
              Save their care information
            </Text>
          </View>

          <Text style={styles.arrow}>
            ›
          </Text>
        </Pressable>

        {loading ? (
          <View
            style={
              styles.loadingArea
            }
          >
            <ActivityIndicator
              color={
                theme.colors.primary
              }
            />
          </View>
        ) : null}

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
              onPress={() =>
                void load()
              }
            >
              <Text
                style={
                  styles.retry
                }
              >
                Try again
              </Text>
            </Pressable>
          </View>
        ) : null}

        {!loading &&
        !error &&
        items.length === 0 ? (
          <View style={styles.empty}>
            <Text
              style={
                styles.emptyTitle
              }
            >
              No one saved yet
            </Text>

            <Text
              style={
                styles.emptyBody
              }
            >
              {homeCare
                ? 'You can add someone now, or continue because Home Care does not require a specific person.'
                : 'Add the person who needs care before continuing.'}
            </Text>
          </View>
        ) : null}

        {items.length > 0 ? (
          <>
            <Text
              style={
                styles.sectionTitle
              }
            >
              Saved people
            </Text>

            <View style={styles.list}>
              {items.map(
                (item) => {
                  const selected =
                    draft.careRecipientId ===
                    item.id;

                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.card,
                        selected &&
                          styles.selected,
                      ]}
                    >
                      <Pressable
                        style={
                          styles.chooseArea
                        }
                        onPress={() =>
                          choose(
                            item.id,
                          )
                        }
                      >
                        <View
                          style={
                            styles.avatar
                          }
                        >
                          <Text
                            style={
                              styles
                                .avatarText
                            }
                          >
                            {item.firstName
                              .charAt(0)
                              .toUpperCase()}
                          </Text>
                        </View>

                        <View
                          style={
                            styles.copy
                          }
                        >
                          <Text
                            style={
                              styles.name
                            }
                          >
                            {[
                              item.firstName,
                              item.lastName,
                            ]
                              .filter(
                                Boolean,
                              )
                              .join(' ')}
                          </Text>

                          {item.relationship ? (
                            <Text
                              style={
                                styles.meta
                              }
                            >
                              {
                                item.relationship
                              }
                            </Text>
                          ) : (
                            <Text
                              style={
                                styles.meta
                              }
                            >
                              Saved person
                            </Text>
                          )}
                        </View>

                        {selected ? (
                          <View
                            style={
                              styles
                                .selectedMark
                            }
                          >
                            <Text
                              style={
                                styles
                                  .selectedMarkText
                              }
                            >
                              ✓
                            </Text>
                          </View>
                        ) : (
                          <Text
                            style={
                              styles.arrow
                            }
                          >
                            ›
                          </Text>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          editPerson(
                            item.id,
                          )
                        }
                        style={
                          styles.editButton
                        }
                      >
                        <Text
                          style={
                            styles.editText
                          }
                        >
                          Edit
                        </Text>
                      </Pressable>
                    </View>
                  );
                },
              )}
            </View>
          </>
        ) : null}

        {homeCare ? (
          <Pressable
            onPress={
              continueWithoutPerson
            }
            style={
              styles.secondary
            }
          >
            <Text
              style={
                styles.secondaryText
              }
            >
              Continue without selecting someone
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.midnight,
    },

    screen: {
      flexGrow: 1,
      padding: 22,
      paddingBottom: 40,
    },

    back: {
      minHeight: 44,
      justifyContent:
        'center',
      alignSelf:
        'flex-start',
    },

    backText: {
      color:
        theme.colors.primaryLight,
      fontSize: 15,
      fontWeight: '700',
    },

    step: {
      marginTop: 20,
      color:
        theme.colors.primaryLight,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.7,
    },

    title: {
      marginTop: 9,
      color: theme.colors.white,
      fontSize: 29,
      fontWeight: '800',
      lineHeight: 36,
    },

    body: {
      marginTop: 8,
      color: theme.colors.muted,
      fontSize: 14,
      lineHeight: 21,
    },

    addButton: {
      marginTop: 22,
      minHeight: 76,
      padding: 14,
      borderRadius: 18,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor:
        'rgba(35,169,189,.08)',
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    addPlus: {
      width: 44,
      color:
        theme.colors.primaryLight,
      fontSize: 31,
      fontWeight: '400',
      textAlign: 'center',
    },

    addCopy: {
      flex: 1,
      marginLeft: 8,
    },

    addTitle: {
      color: theme.colors.white,
      fontSize: 15,
      fontWeight: '800',
    },

    addBody: {
      marginTop: 3,
      color: theme.colors.muted,
      fontSize: 11,
    },

    loadingArea: {
      paddingVertical: 45,
    },

    errorCard: {
      marginTop: 20,
      padding: 16,
      borderRadius: 16,
      backgroundColor:
        'rgba(231,76,60,.08)',
      borderWidth: 1,
      borderColor:
        'rgba(231,76,60,.35)',
    },

    errorText: {
      color: '#FF9C91',
      fontSize: 12,
    },

    retry: {
      marginTop: 10,
      color:
        theme.colors.primaryLight,
      fontWeight: '800',
      fontSize: 12,
    },

    empty: {
      marginTop: 22,
      padding: 20,
      borderRadius: 18,
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    emptyTitle: {
      color:
        theme.colors.white,
      fontSize: 15,
      fontWeight: '800',
    },

    emptyBody: {
      marginTop: 7,
      color:
        theme.colors.muted,
      lineHeight: 19,
      fontSize: 12,
    },

    sectionTitle: {
      marginTop: 26,
      marginBottom: 10,
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '800',
    },

    list: {
      gap: 10,
    },

    card: {
      borderRadius: 18,
      overflow: 'hidden',
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    selected: {
      borderColor:
        theme.colors.primary,
    },

    chooseArea: {
      minHeight: 76,
      padding: 13,
      flexDirection: 'row',
      alignItems: 'center',
    },

    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        'rgba(35,169,189,.12)',
    },

    avatarText: {
      color:
        theme.colors.primaryLight,
      fontSize: 17,
      fontWeight: '900',
    },

    copy: {
      flex: 1,
      marginLeft: 13,
    },

    name: {
      color:
        theme.colors.white,
      fontSize: 15,
      fontWeight: '800',
    },

    meta: {
      marginTop: 3,
      color:
        theme.colors.muted,
      fontSize: 12,
    },

    arrow: {
      color:
        theme.colors.primaryLight,
      fontSize: 26,
    },

    selectedMark: {
      width: 27,
      height: 27,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    selectedMarkText: {
      color:
        theme.colors.midnight,
      fontWeight: '900',
    },

    editButton: {
      minHeight: 39,
      alignItems:
        'flex-end',
      justifyContent:
        'center',
      paddingHorizontal: 15,
      borderTopWidth:
        StyleSheet.hairlineWidth,
      borderTopColor:
        theme.colors.divider,
    },

    editText: {
      color:
        theme.colors.primaryLight,
      fontSize: 12,
      fontWeight: '800',
    },

    secondary: {
      marginTop: 24,
      minHeight: 52,
      alignItems: 'center',
      justifyContent:
        'center',
      borderRadius: 15,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    secondaryText: {
      color:
        theme.colors.primaryLight,
      fontWeight: '800',
      fontSize: 13,
      textAlign: 'center',
    },
  });