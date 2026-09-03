import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Modal,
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

import {
  useBookingDraft,
} from '@/context/booking-draft-context';

import {
  listBookings,
  type ClientBooking,
} from '@/lib/booking-api';

import {
  confirmSessionCompletion,
  getSession,
  issueSessionStartPin,
  type MobileSession,
} from '@/lib/session-api';

import { theme } from '@/lib/theme';

const ACTIVE_SESSION_STATUSES = [
  'UPCOMING',
  'CT_EN_ROUTE',
  'CT_ARRIVED',
  'IN_PROGRESS',
  'COMPLETION_REQUESTED',
];

const PENDING_BOOKING_STATUSES = [
  'SUBMITTED',
  'MATCHING',
];

export default function ActiveScreen() {
  const { session: authSession } =
    useAuth();

  const {
    draft,
    ready: draftReady,
    hasDraft,
    getResumeRoute,
    resetDraft,
  } =
    useBookingDraft();

  const [bookings, setBookings] =
    useState<ClientBooking[]>([]);

  const [liveSession, setLiveSession] =
    useState<MobileSession | null>(
      null,
    );

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [
    showPendingBookingDetails,
    setShowPendingBookingDetails,
  ] = useState(false);

  const [startPin, setStartPin] =
    useState<string | null>(null);

  const [pinExpiresAt, setPinExpiresAt] =
    useState<string | null>(null);

  const [, setClock] =
    useState(Date.now());

  const activeBooking = useMemo(
    () =>
      bookings.find(
        (booking) =>
          booking.session &&
          ACTIVE_SESSION_STATUSES.includes(
            booking.session.status,
          ),
      ) ?? null,
    [bookings],
  );

  const pendingBooking = useMemo(
    () =>
      bookings.find(
        (booking) =>
          PENDING_BOOKING_STATUSES.includes(
            booking.status,
          ),
      ) ?? null,
    [bookings],
  );

  useEffect(() => {
    const timer =
      setInterval(() => {
        setClock(Date.now());
      }, 1000);

    return () =>
      clearInterval(timer);
  }, []);

  const load = useCallback(
    async () => {
      if (
        !authSession?.accessToken
      ) {
        setLoading(false);
        return;
      }

      try {
        setError(null);

        const response =
          await listBookings(
            authSession.accessToken,
          );

        setBookings(
          response.data,
        );

        const current =
          response.data.find(
            (booking) =>
              booking.session &&
              ACTIVE_SESSION_STATUSES.includes(
                booking.session.status,
              ),
          );

        const sessionId =
          current?.session?.id;

        if (!sessionId) {
          setLiveSession(null);
          return;
        }

        const sessionResponse =
          await getSession(
            authSession.accessToken,
            sessionId,
          );

        setLiveSession(
          sessionResponse.data,
        );

        if (
          sessionResponse.data
            .status !==
          'CT_ARRIVED'
        ) {
          setStartPin(null);
          setPinExpiresAt(null);
        }
      } catch (e: any) {
        setError(
          e?.message ||
            'We could not load your care activity.',
        );
      } finally {
        setLoading(false);
      }
    },
    [authSession?.accessToken],
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);

      void load();

      const timer =
        setInterval(() => {
          void load();
        }, 5000);

      return () =>
        clearInterval(timer);
    }, [load]),
  );

  async function showStartPin() {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    try {
      setBusy(true);
      setError(null);

      const response =
        await issueSessionStartPin(
          authSession.accessToken,
          liveSession.id,
        );

      setStartPin(
        response.data.pin,
      );

      setPinExpiresAt(
        response.data.expiresAt,
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not create the session PIN.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmCompletion() {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    try {
      setBusy(true);
      setError(null);

      await confirmSessionCompletion(
        authSession.accessToken,
        liveSession.id,
      );

      await load();
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not confirm completion.',
      );
    } finally {
      setBusy(false);
    }
  }

  function continueDraft() {
    router.replace(
      getResumeRoute(),
    );
  }

  if (
    loading ||
    !draftReady
  ) {
    return (
      <SafeAreaView
        style={styles.safe}
      >
        <View style={styles.center}>
          <ActivityIndicator
            color={
              theme.colors.primary
            }
          />

          <Text
            style={
              styles.loadingText
            }
          >
            Checking your care activity…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  /*
   * Server-side activity is authoritative.
   * If a booking has already been submitted
   * or a live session exists, it takes
   * priority over any local draft.
   */
  if (
    !activeBooking ||
    !liveSession
  ) {
    if (pendingBooking) {
      return (
        <SafeAreaView
          style={styles.safe}
        >
          <ScrollView
            contentContainerStyle={
              styles.scroll
            }
          >
            <Text style={styles.title}>
              Care in progress
            </Text>

            <Text
              style={
                styles.status
              }
            >
              {pendingBooking.status ===
              'MATCHING'
                ? 'FINDING A CARETAKER'
                : 'BOOKING SUBMITTED'}
            </Text>

            <Text
              style={
                styles.reference
              }
            >
              {pendingBooking.publicCode}
            </Text>

            {error ? (
              <ErrorCard
                message={error}
              />
            ) : null}

            <Pressable
              onPress={() =>
                setShowPendingBookingDetails(
                  true,
                )
              }
              style={({ pressed }) => [
                styles.pendingCard,
                styles.pendingCardOpenable,
                pressed &&
                  styles.pendingCardPressed,
              ]}
            >
              <View
                style={
                  styles.pendingPulse
                }
              >
                <ActivityIndicator
                  color={
                    theme.colors.primary
                  }
                />
              </View>

              <Text
                style={
                  styles.pendingTitle
                }
              >
                {pendingBooking.status ===
                'MATCHING'
                  ? 'We’re finding the right caretaker'
                  : 'Your booking is being prepared'}
              </Text>

              <Text
                style={
                  styles.pendingBody
                }
              >
                Keep this page available.
                It updates automatically
                when your booking moves
                forward.
              </Text>

              <View
                style={
                  styles.pendingOpenRow
                }
              >
                <Text
                  style={
                    styles.pendingOpenText
                  }
                >
                  View booking
                </Text>

                <Text
                  style={
                    styles.pendingOpenArrow
                  }
                >
                  ›
                </Text>
              </View>
            </Pressable>
          </ScrollView>

          <Modal
            visible={
              showPendingBookingDetails
            }
            transparent
            animationType="fade"
            onRequestClose={() =>
              setShowPendingBookingDetails(
                false,
              )
            }
          >
            <Pressable
              style={
                styles.bookingModalBackdrop
              }
              onPress={() =>
                setShowPendingBookingDetails(
                  false,
                )
              }
            >
              <Pressable
                style={
                  styles.bookingModalCard
                }
                onPress={(event) =>
                  event.stopPropagation()
                }
              >
                <View
                  style={
                    styles.bookingModalTop
                  }
                >
                  <View
                    style={
                      styles.bookingModalHeading
                    }
                  >
                    <Text
                      style={
                        styles.bookingModalTitle
                      }
                    >
                      {serviceLabel(
                        pendingBooking.serviceType,
                      )}
                    </Text>

                    <Text
                      style={
                        styles.bookingModalReference
                      }
                    >
                      {
                        pendingBooking.publicCode
                      }
                    </Text>
                  </View>

                  <Pressable
                    onPress={() =>
                      setShowPendingBookingDetails(
                        false,
                      )
                    }
                    hitSlop={12}
                    style={
                      styles.bookingModalClose
                    }
                  >
                    <Text
                      style={
                        styles.bookingModalCloseText
                      }
                    >
                      ×
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={
                    styles.bookingModalStatusRow
                  }
                >
                  <View
                    style={
                      styles.bookingModalStatusDot
                    }
                  />

                  <Text
                    style={
                      styles.bookingModalStatus
                    }
                  >
                    {pendingBooking.status ===
                    'MATCHING'
                      ? 'FINDING A CARETAKER'
                      : 'BOOKING SUBMITTED'}
                  </Text>
                </View>

                <View
                  style={
                    styles.bookingModalInfo
                  }
                >
                  <Row
                    label="When"
                    value={formatDateTime(
                      pendingBooking.requestedStartAt,
                    )}
                  />

                  <Row
                    label="Duration"
                    value={formatDurationMinutes(
                      pendingBooking.requestedDurationMinutes,
                    )}
                  />

                  {pendingBooking.serviceLocation ? (
                    <Row
                      label="Location"
                      value={
                        pendingBooking
                          .serviceLocation
                          .label ||
                        pendingBooking
                          .serviceLocation
                          .addressText
                      }
                    />
                  ) : null}

                  {pendingBooking.careRecipient ? (
                    <Row
                      label="For"
                      value={[
                        pendingBooking
                          .careRecipient
                          .firstName,
                        pendingBooking
                          .careRecipient
                          .lastName,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    />
                  ) : null}
                </View>

                <Text
                  style={
                    styles.bookingModalBody
                  }
                >
                  {pendingBooking.status ===
                  'MATCHING'
                    ? 'Caretake is currently looking for an eligible caretaker for this booking.'
                    : 'Your booking has been submitted and is being prepared for matching.'}
                </Text>

                <Pressable
                  onPress={() =>
                    setShowPendingBookingDetails(
                      false,
                    )
                  }
                  style={
                    styles.bookingModalDone
                  }
                >
                  <Text
                    style={
                      styles.bookingModalDoneText
                    }
                  >
                    Close
                  </Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>
        </SafeAreaView>
      );
    }

    if (hasDraft) {
      return (
        <SafeAreaView
          style={styles.safe}
        >
          <ScrollView
            contentContainerStyle={
              styles.scroll
            }
          >
            <Text style={styles.title}>
              Continue booking
            </Text>

            <Text
              style={
                styles.status
              }
            >
              BOOKING IN PROGRESS
            </Text>

            {error ? (
              <ErrorCard
                message={error}
              />
            ) : null}

            <View
              style={
                styles.draftCard
              }
            >
              <View
                style={
                  styles.circle
                }
              >
                <Text
                  style={
                    styles.plus
                  }
                >
                  +
                </Text>
              </View>

              <Text
                style={
                  styles.draftTitle
                }
              >
                Your booking is saved
              </Text>

              <Text
                style={
                  styles.draftBody
                }
              >
                You can leave the booking
                flow and return here
                without losing the
                information you already
                entered.
              </Text>

              <View
                style={
                  styles.draftSummary
                }
              >
                <Row
                  label="Service"
                  value={
                    draft.serviceType
                      ? serviceLabel(
                          draft.serviceType,
                        )
                      : 'Not selected'
                  }
                />

                <Row
                  label="When"
                  value={
                    draft.bookingMode
                      ? bookingModeLabel(
                          draft.bookingMode,
                        )
                      : 'Not selected'
                  }
                />

                <Row
                  label="Duration"
                  value={`${draft.requestedDurationHours} hrs`}
                />
              </View>

              <Pressable
                onPress={
                  continueDraft
                }
                style={
                  styles.primary
                }
              >
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  Continue booking
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  resetDraft();

                  router.replace(
                    '/(client)/caretake',
                  );
                }}
                style={
                  styles.secondaryButton
                }
              >
                <Text
                  style={
                    styles.secondaryText
                  }
                >
                  Discard booking
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView
        style={styles.safe}
      >
        <View style={styles.screen}>
          <Text style={styles.title}>
            Care
          </Text>

          {error ? (
            <ErrorCard
              message={error}
            />
          ) : null}

          <View style={styles.center}>
            <View style={styles.circle}>
              <Text style={styles.plus}>
                +
              </Text>
            </View>

            <Text
              style={
                styles.emptyTitle
              }
            >
              Nothing active yet
            </Text>

            <Text
              style={
                styles.emptyBody
              }
            >
              Start a new booking or
              return here whenever you
              have a booking or live care
              session in progress.
            </Text>

            <Pressable
              onPress={() =>
                router.replace(
                  '/(client)/caretake',
                )
              }
              style={
                styles.primaryEmpty
              }
            >
              <Text
                style={
                  styles.primaryText
                }
              >
                Start care booking
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const caretakerName =
    [
      liveSession.caretaker.user
        .firstName,
      liveSession.caretaker.user
        .lastName,
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <SafeAreaView
      style={styles.safe}
    >
      <ScrollView
        contentContainerStyle={
          styles.scroll
        }
      >
        <Text style={styles.title}>
          Active Session
        </Text>

        <Text style={styles.status}>
          {statusLabel(
            liveSession.status,
          )}
        </Text>

        <Text
          style={
            styles.reference
          }
        >
          {liveSession.publicCode}
        </Text>

        {error ? (
          <ErrorCard
            message={error}
          />
        ) : null}

        <View
          style={
            styles.caretakerCard
          }
        >
          <View style={styles.avatar}>
            <Text
              style={
                styles.avatarText
              }
            >
              {caretakerName
                .charAt(0)
                .toUpperCase()}
            </Text>
          </View>

          <View
            style={
              styles.caretakerCopy
            }
          >
            <Text
              style={
                styles.caretakerName
              }
            >
              {caretakerName}
            </Text>

            <Text
              style={
                styles.caretakerCode
              }
            >
              {
                liveSession.caretaker
                  .publicCode
              }
            </Text>
          </View>
        </View>

        {liveSession.status ===
        'UPCOMING' ? (
          <View
            style={
              styles.infoCard
            }
          >
            <Text
              style={
                styles.infoTitle
              }
            >
              Your caretaker is confirmed
            </Text>

            <Text
              style={
                styles.infoBody
              }
            >
              We’ll update this screen
              when your caretaker begins
              the journey.
            </Text>
          </View>
        ) : null}

        {liveSession.status ===
        'CT_EN_ROUTE' ? (
          <View
            style={
              styles.mapCard
            }
          >
            <View
              style={
                styles.mapPlaceholder
              }
            >
              <Text
                style={
                  styles.mapMark
                }
              >
                ◎
              </Text>

              <Text
                style={
                  styles.mapTitle
                }
              >
                Your caretaker is on the way
              </Text>

              <Text
                style={
                  styles.mapBody
                }
              >
                Approximate live location
                will appear here when CT
                tracking is connected.
              </Text>
            </View>
          </View>
        ) : null}

        {liveSession.status ===
        'CT_ARRIVED' ? (
          <View
            style={
              styles.pinCard
            }
          >
            <Text
              style={
                styles.pinEyebrow
              }
            >
              CARETAKER ARRIVED
            </Text>

            <Text
              style={
                styles.pinTitle
              }
            >
              Start your care session
            </Text>

            <Text
              style={
                styles.pinBody
              }
            >
              Share this 4-digit PIN with
              {caretakerName
                ? ` ${caretakerName}`
                : ' your caretaker'}
              . They must enter it before
              care begins.
            </Text>

            {startPin ? (
              <>
                <View
                  style={
                    styles.pinDigits
                  }
                >
                  {startPin
                    .split('')
                    .map(
                      (
                        digit,
                        index,
                      ) => (
                        <View
                          key={`${digit}-${index}`}
                          style={
                            styles.pinDigit
                          }
                        >
                          <Text
                            style={
                              styles.pinDigitText
                            }
                          >
                            {digit}
                          </Text>
                        </View>
                      ),
                    )}
                </View>

                <Text
                  style={
                    styles.pinExpiry
                  }
                >
                  {pinExpiryText(
                    pinExpiresAt,
                  )}
                </Text>

                <Pressable
                  disabled={busy}
                  onPress={() =>
                    void showStartPin()
                  }
                  style={
                    styles.secondaryButton
                  }
                >
                  <Text
                    style={
                      styles.secondaryText
                    }
                  >
                    Generate a new PIN
                  </Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                disabled={busy}
                onPress={() =>
                  void showStartPin()
                }
                style={
                  styles.primary
                }
              >
                {busy ? (
                  <ActivityIndicator
                    color={
                      theme.colors.midnight
                    }
                  />
                ) : (
                  <Text
                    style={
                      styles.primaryText
                    }
                  >
                    Show Start PIN
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        ) : null}

        {liveSession.status ===
        'IN_PROGRESS' ? (
          <>
            <View
              style={
                styles.timerCard
              }
            >
              <Text
                style={
                  styles.timerLabel
                }
              >
                CARE IN PROGRESS
              </Text>

              <Text
                style={
                  styles.timer
                }
              >
                {elapsedTime(
                  liveSession.startedAt,
                )}
              </Text>

              <Text
                style={
                  styles.timerCaption
                }
              >
                Started{' '}
                {liveSession.startedAt
                  ? formatTime(
                      liveSession.startedAt,
                    )
                  : '—'}
              </Text>
            </View>

            {liveSession.activities
              .length > 0 ? (
              <>
                <Text
                  style={
                    styles.sectionTitle
                  }
                >
                  Activities
                </Text>

                {liveSession.activities.map(
                  (
                    activity,
                  ) => (
                    <View
                      key={
                        activity.id
                      }
                      style={
                        styles.activity
                      }
                    >
                      <View
                        style={
                          styles.activityDot
                        }
                      >
                        <Text
                          style={
                            styles.activityDotText
                          }
                        >
                          {activity.status ===
                          'COMPLETED'
                            ? '✓'
                            : '•'}
                        </Text>
                      </View>

                      <View
                        style={
                          styles.activityCopy
                        }
                      >
                        <Text
                          style={
                            styles.activityTitle
                          }
                        >
                          {activity.title}
                        </Text>

                        <Text
                          style={
                            styles.activityStatus
                          }
                        >
                          {activityStatusLabel(
                            activity.status,
                          )}
                        </Text>
                      </View>
                    </View>
                  ),
                )}
              </>
            ) : null}
          </>
        ) : null}

        {liveSession.status ===
        'COMPLETION_REQUESTED' ? (
          <View
            style={
              styles.completionCard
            }
          >
            <Text
              style={
                styles.completionEyebrow
              }
            >
              CARETAKER FINISHED
            </Text>

            <Text
              style={
                styles.completionTitle
              }
            >
              Confirm completion
            </Text>

            <Text
              style={
                styles.completionBody
              }
            >
              The caretaker has finished
              this session. The work timer
              has already stopped.
            </Text>

            {typeof liveSession
              .actualWorkedSeconds ===
            'number' ? (
              <View
                style={
                  styles.workedBox
                }
              >
                <Text
                  style={
                    styles.workedLabel
                  }
                >
                  Worked time
                </Text>

                <Text
                  style={
                    styles.workedTime
                  }
                >
                  {formatSeconds(
                    liveSession
                      .actualWorkedSeconds,
                  )}
                </Text>
              </View>
            ) : null}

            <Pressable
              disabled={busy}
              onPress={() =>
                void confirmCompletion()
              }
              style={
                styles.primary
              }
            >
              {busy ? (
                <ActivityIndicator
                  color={
                    theme.colors.midnight
                  }
                />
              ) : (
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  Confirm Completion
                </Text>
              )}
            </Pressable>
          </View>
        ) : null}

        <View
          style={
            styles.detailsCard
          }
        >
          <Row
            label="Starts"
            value={formatDateTime(
              liveSession.scheduledStartAt,
            )}
          />

          <Row
            label="Ends"
            value={formatDateTime(
              liveSession.scheduledEndAt,
            )}
          />

          <Row
            label="Location"
            value={
              liveSession.booking
                .serviceLocation
                .label ||
              liveSession.booking
                .serviceLocation
                .addressText
            }
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ErrorCard({
  message,
}: {
  message: string;
}) {
  return (
    <View
      style={
        styles.errorBox
      }
    >
      <Text
        style={
          styles.error
        }
      >
        {message}
      </Text>
    </View>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.row}>
      <Text
        style={
          styles.rowLabel
        }
      >
        {label}
      </Text>

      <Text
        style={
          styles.rowValue
        }
      >
        {value}
      </Text>
    </View>
  );
}

function serviceLabel(
  serviceType: string,
) {
  switch (serviceType) {
    case 'BABY_CARE':
      return 'Baby Care';

    case 'ELDERLY_CARE':
      return 'Elderly Care';

    case 'SPECIAL_NEEDS_CARE':
      return 'Special Needs Care';

    case 'HOME_CARE':
      return 'Home Care';

    default:
      return 'Care';
  }
}

function bookingModeLabel(
  mode: string,
) {
  switch (mode) {
    case 'NOW':
      return 'Now';

    case 'SOON':
      return 'Soon';

    case 'SCHEDULED':
      return 'Scheduled';

    default:
      return mode;
  }
}

function statusLabel(
  status: string,
) {
  switch (status) {
    case 'UPCOMING':
      return 'UPCOMING';

    case 'CT_EN_ROUTE':
      return 'CARETAKER ON THE WAY';

    case 'CT_ARRIVED':
      return 'CARETAKER ARRIVED';

    case 'IN_PROGRESS':
      return 'CARE IN PROGRESS';

    case 'COMPLETION_REQUESTED':
      return 'COMPLETION REQUESTED';

    default:
      return status;
  }
}

function activityStatusLabel(
  status: string,
) {
  switch (status) {
    case 'PENDING':
      return 'Not started';

    case 'IN_PROGRESS':
      return 'In progress';

    case 'COMPLETED':
      return 'Completed';

    case 'CANNOT_PERFORM':
      return 'Cannot perform';

    case 'REQUIRES_REVIEW':
      return 'Needs review';

    default:
      return status;
  }
}

function pinExpiryText(
  expiresAt: string | null,
) {
  if (!expiresAt) {
    return '';
  }

  const seconds = Math.max(
    0,
    Math.ceil(
      (
        new Date(
          expiresAt,
        ).getTime() -
        Date.now()
      ) / 1000,
    ),
  );

  if (seconds <= 0) {
    return 'PIN expired — generate a new one';
  }

  const minutes =
    Math.floor(
      seconds / 60,
    );

  const remaining =
    seconds % 60;

  return `PIN expires in ${minutes}:${String(
    remaining,
  ).padStart(2, '0')}`;
}

function elapsedTime(
  startedAt?: string | null,
) {
  if (!startedAt) {
    return '00:00:00';
  }

  return formatSeconds(
    Math.max(
      0,
      Math.floor(
        (
          Date.now() -
          new Date(
            startedAt,
          ).getTime()
        ) / 1000,
      ),
    ),
  );
}

function formatSeconds(
  seconds: number,
) {
  const hours =
    Math.floor(
      seconds / 3600,
    );

  const minutes =
    Math.floor(
      (seconds % 3600) / 60,
    );

  const remainder =
    seconds % 60;

  return [
    hours,
    minutes,
    remainder,
  ]
    .map((value) =>
      String(value).padStart(
        2,
        '0',
      ),
    )
    .join(':');
}

function formatTime(
  value: string,
) {
  return new Date(
    value,
  ).toLocaleTimeString(
    [],
    {
      hour: 'numeric',
      minute: '2-digit',
    },
  );
}

function formatDurationMinutes(
  minutes: number,
) {
  const hours =
    Math.floor(minutes / 60);

  const remainder =
    minutes % 60;

  if (!remainder) {
    return `${hours} ${
      hours === 1
        ? 'hour'
        : 'hours'
    }`;
  }

  if (!hours) {
    return `${remainder} minutes`;
  }

  return `${hours}h ${remainder}m`;
}

function formatDateTime(
  value: string,
) {
  return new Date(
    value,
  ).toLocaleString(
    [],
    {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    },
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
      flex: 1,
      padding: 20,
    },

    scroll: {
      padding: 20,
      paddingBottom: 50,
    },

    title: {
      color:
        theme.colors.white,
      fontSize: 28,
      fontWeight: '800',
    },

    status: {
      marginTop: 8,
      color:
        theme.colors.primaryLight,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.4,
    },

    reference: {
      marginTop: 4,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent:
        'center',
      paddingBottom: 80,
    },

    loadingText: {
      marginTop: 10,
      color:
        theme.colors.muted,
    },

    circle: {
      width: 66,
      height: 66,
      borderRadius: 33,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        'rgba(35,169,189,.12)',
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    plus: {
      color:
        theme.colors.primaryLight,
      fontSize: 34,
    },

    emptyTitle: {
      marginTop: 16,
      color:
        theme.colors.white,
      fontSize: 18,
      fontWeight: '800',
    },

    emptyBody: {
      marginTop: 8,
      maxWidth: 300,
      color:
        theme.colors.muted,
      textAlign: 'center',
      lineHeight: 21,
    },

    primaryEmpty: {
      marginTop: 22,
      minHeight: 52,
      minWidth: 220,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    errorBox: {
      marginTop: 16,
      padding: 14,
      borderRadius: 14,
      backgroundColor:
        'rgba(231,76,60,.08)',
      borderWidth: 1,
      borderColor:
        'rgba(231,76,60,.4)',
    },

    error: {
      color: '#FF9C91',
      fontSize: 12,
    },

    pendingCard: {
      marginTop: 22,
      padding: 22,
      borderRadius: 20,
      alignItems: 'center',
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    pendingPulse: {
      width: 58,
      height: 58,
      borderRadius: 29,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        'rgba(35,169,189,.10)',
    },

    pendingTitle: {
      marginTop: 16,
      color:
        theme.colors.white,
      fontSize: 18,
      fontWeight: '800',
      textAlign: 'center',
    },

    pendingBody: {
      marginTop: 8,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 19,
      textAlign: 'center',
    },

    pendingCardOpenable: {
      borderColor:
        'rgba(35,169,189,.55)',
    },

    pendingCardPressed: {
      opacity: 0.76,
    },

    pendingOpenRow: {
      width: '100%',
      marginTop: 18,
      paddingTop: 14,
      borderTopWidth:
        StyleSheet.hairlineWidth,
      borderTopColor:
        theme.colors.divider,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
    },

    pendingOpenText: {
      color:
        theme.colors.primaryLight,
      fontSize: 12,
      fontWeight: '900',
    },

    pendingOpenArrow: {
      color:
        theme.colors.primaryLight,
      fontSize: 22,
      lineHeight: 22,
    },

    bookingModalBackdrop: {
      flex: 1,
      padding: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        'rgba(0,0,0,.68)',
    },

    bookingModalCard: {
      width: '100%',
      maxWidth: 470,
      padding: 20,
      borderRadius: 24,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        'rgba(35,169,189,.38)',
    },

    bookingModalTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent:
        'space-between',
    },

    bookingModalHeading: {
      flex: 1,
    },

    bookingModalTitle: {
      color:
        theme.colors.white,
      fontSize: 22,
      fontWeight: '900',
    },

    bookingModalReference: {
      marginTop: 4,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    bookingModalClose: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        'rgba(255,255,255,.06)',
    },

    bookingModalCloseText: {
      color:
        theme.colors.white,
      fontSize: 25,
      lineHeight: 27,
    },

    bookingModalStatusRow: {
      marginTop: 18,
      flexDirection: 'row',
      alignItems: 'center',
    },

    bookingModalStatusDot: {
      width: 8,
      height: 8,
      marginRight: 8,
      borderRadius: 4,
      backgroundColor:
        theme.colors.primaryLight,
    },

    bookingModalStatus: {
      color:
        theme.colors.primaryLight,
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 1.1,
    },

    bookingModalInfo: {
      marginTop: 18,
      padding: 16,
      paddingBottom: 6,
      borderRadius: 16,
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    bookingModalBody: {
      marginTop: 16,
      color:
        theme.colors.textSecondary,
      fontSize: 13,
      lineHeight: 20,
    },

    bookingModalDone: {
      marginTop: 20,
      minHeight: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primary,
    },

    bookingModalDoneText: {
      color:
        theme.colors.midnight,
      fontSize: 13,
      fontWeight: '900',
    },

    draftCard: {
      marginTop: 22,
      padding: 22,
      borderRadius: 20,
      alignItems: 'center',
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    draftTitle: {
      marginTop: 16,
      color:
        theme.colors.white,
      fontSize: 19,
      fontWeight: '800',
    },

    draftBody: {
      marginTop: 7,
      maxWidth: 330,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 19,
      textAlign: 'center',
    },

    draftSummary: {
      width: '100%',
      marginTop: 20,
      padding: 16,
      borderRadius: 16,
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    caretakerCard: {
      marginTop: 20,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderRadius: 18,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        'rgba(35,169,189,.14)',
    },

    avatarText: {
      color:
        theme.colors.primaryLight,
      fontSize: 18,
      fontWeight: '900',
    },

    caretakerCopy: {
      marginLeft: 13,
      flex: 1,
    },

    caretakerName: {
      color:
        theme.colors.white,
      fontSize: 16,
      fontWeight: '800',
    },

    caretakerCode: {
      marginTop: 3,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    infoCard: {
      marginTop: 16,
      padding: 17,
      borderRadius: 18,
      backgroundColor:
        'rgba(35,169,189,.08)',
      borderWidth: 1,
      borderColor:
        'rgba(35,169,189,.25)',
    },

    infoTitle: {
      color:
        theme.colors.white,
      fontSize: 14,
      fontWeight: '800',
    },

    infoBody: {
      marginTop: 6,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 18,
    },

    mapCard: {
      marginTop: 16,
      overflow: 'hidden',
      borderRadius: 20,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    mapPlaceholder: {
      minHeight: 210,
      alignItems: 'center',
      justifyContent:
        'center',
      padding: 24,
      backgroundColor:
        'rgba(35,169,189,.05)',
    },

    mapMark: {
      color:
        theme.colors.primaryLight,
      fontSize: 35,
    },

    mapTitle: {
      marginTop: 10,
      color:
        theme.colors.white,
      fontSize: 16,
      fontWeight: '800',
    },

    mapBody: {
      marginTop: 6,
      maxWidth: 290,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 18,
      textAlign: 'center',
    },

    pinCard: {
      marginTop: 16,
      padding: 20,
      borderRadius: 20,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    pinEyebrow: {
      color:
        theme.colors.success,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.3,
    },

    pinTitle: {
      marginTop: 8,
      color:
        theme.colors.white,
      fontSize: 21,
      fontWeight: '800',
    },

    pinBody: {
      marginTop: 7,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 19,
    },

    pinDigits: {
      marginTop: 22,
      flexDirection: 'row',
      justifyContent:
        'center',
      gap: 9,
    },

    pinDigit: {
      width: 56,
      height: 64,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        'rgba(46,204,113,.10)',
      borderWidth: 1,
      borderColor:
        'rgba(46,204,113,.30)',
    },

    pinDigitText: {
      color:
        theme.colors.success,
      fontSize: 30,
      fontWeight: '900',
    },

    pinExpiry: {
      marginTop: 12,
      color:
        theme.colors.muted,
      fontSize: 11,
      textAlign: 'center',
    },

    primary: {
      width: '100%',
      marginTop: 18,
      minHeight: 54,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    primaryText: {
      color:
        theme.colors.midnight,
      fontSize: 14,
      fontWeight: '900',
    },

    secondaryButton: {
      width: '100%',
      marginTop: 10,
      minHeight: 46,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent:
        'center',
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    secondaryText: {
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '800',
    },

    timerCard: {
      marginTop: 18,
      padding: 22,
      alignItems: 'center',
      borderRadius: 20,
      backgroundColor:
        'rgba(46,204,113,.07)',
      borderWidth: 1,
      borderColor:
        'rgba(46,204,113,.30)',
    },

    timerLabel: {
      color:
        theme.colors.success,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.3,
    },

    timer: {
      marginTop: 8,
      color:
        theme.colors.success,
      fontSize: 33,
      fontWeight: '900',
    },

    timerCaption: {
      marginTop: 4,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    sectionTitle: {
      marginTop: 24,
      marginBottom: 10,
      color:
        theme.colors.white,
      fontSize: 17,
      fontWeight: '800',
    },

    activity: {
      marginBottom: 9,
      minHeight: 62,
      padding: 13,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    activityDot: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        'rgba(35,169,189,.12)',
    },

    activityDotText: {
      color:
        theme.colors.primaryLight,
      fontWeight: '900',
    },

    activityCopy: {
      marginLeft: 11,
      flex: 1,
    },

    activityTitle: {
      color:
        theme.colors.white,
      fontSize: 13,
      fontWeight: '700',
    },

    activityStatus: {
      marginTop: 3,
      color:
        theme.colors.muted,
      fontSize: 10,
    },

    completionCard: {
      marginTop: 18,
      padding: 20,
      borderRadius: 20,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        'rgba(241,196,15,.35)',
    },

    completionEyebrow: {
      color:
        theme.colors.warning,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.3,
    },

    completionTitle: {
      marginTop: 8,
      color:
        theme.colors.white,
      fontSize: 21,
      fontWeight: '800',
    },

    completionBody: {
      marginTop: 7,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 19,
    },

    workedBox: {
      marginTop: 18,
      padding: 16,
      alignItems: 'center',
      borderRadius: 15,
      backgroundColor:
        theme.colors.card,
    },

    workedLabel: {
      color:
        theme.colors.muted,
      fontSize: 10,
    },

    workedTime: {
      marginTop: 5,
      color:
        theme.colors.white,
      fontSize: 27,
      fontWeight: '900',
    },

    detailsCard: {
      marginTop: 16,
      padding: 18,
      borderRadius: 18,
      backgroundColor:
        theme.colors.card,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    row: {
      flexDirection: 'row',
      marginBottom: 10,
    },

    rowLabel: {
      width: 76,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    rowValue: {
      flex: 1,
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
  });
