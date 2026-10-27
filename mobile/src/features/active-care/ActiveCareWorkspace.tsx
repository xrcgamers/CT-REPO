import {
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { mobileTheme as theme } from '@/design';
import { CareTakeMapPreview } from '@/components/care/CareTakeMapPreview';
import type {
  MobileSession,
  MobileSessionEvent,
  MobileSessionEventType,
} from '@/lib/session-api';

type Props = {
  session: MobileSession;
  caretakerName: string;
  caretakerPhoto?: string | null;
  busy?: boolean;
  startPin?: string | null;
  pinExpiresAt?: string | null;
  onCallCaretaker(): void;
  onShowStartPin(): void;
  onManageActivities(): void;
  onReportProblem(): void;
  onConfirmCompletion(): void;
};

type Stage = {
  label: string;
  detail: string;
  tone: 'neutral' | 'active' | 'success';
};

function stageFor(
  session: MobileSession,
): Stage {
  switch (session.status) {
    case 'UPCOMING':
      return {
        label: 'Caretaker assigned',
        detail:
          'Your Caretaker is preparing for this care session.',
        tone: 'neutral',
      };
    case 'CT_EN_ROUTE':
      return {
        label: 'Caretaker approaching',
        detail:
          'Your Caretaker is on the way to the care location.',
        tone: 'active',
      };
    case 'CT_ARRIVED':
      return {
        label: 'Caretaker arrived',
        detail:
          'Confirm they are physically present before sharing the verification code.',
        tone: 'active',
      };
    case 'IN_PROGRESS':
      return {
        label: 'Care in progress',
        detail:
          'The paid care session started when the verification code was confirmed.',
        tone: 'active',
      };
    case 'COMPLETION_REQUESTED':
      return {
        label: 'Care completion requested',
        detail:
          'Review the care activities before confirming completion.',
        tone: 'active',
      };
    case 'COMPLETION_CONFIRMED':
      return {
        label: 'Payment due to Caretaker',
        detail:
          'Care is complete. Pay your Caretaker directly; the booking closes after the Caretaker confirms receiving the full amount.',
        tone: 'success',
      };
    case 'COMPLETED':
    case 'COMPLETED_AUTO':
      return {
        label: 'Session completed',
        detail:
          'This care session is complete.',
        tone: 'success',
      };
    case 'CANCELLED':
      return {
        label: 'Session cancelled',
        detail:
          'This care session is no longer active.',
        tone: 'neutral',
      };
  }
}

function formatElapsed(
  seconds: number,
) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(
    (seconds % 3600) / 60,
  );

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}

function useElapsedSeconds(
  startedAt?: string | null,
) {
  const [seconds, setSeconds] =
    useState(0);

  useEffect(() => {
    if (!startedAt) {
      setSeconds(0);
      return;
    }

    const update = () => {
      const start =
        new Date(startedAt).getTime();

      setSeconds(
        Math.max(
          0,
          Math.floor(
            (Date.now() - start) /
              1000,
          ),
        ),
      );
    };

    update();

    const timer = setInterval(
      update,
      30_000,
    );

    return () =>
      clearInterval(timer);
  }, [startedAt]);

  return seconds;
}

function eventCopy(
  event: MobileSessionEvent,
  activities: MobileSession['activities'],
): {
  title: string;
  detail?: string;
} {
  const activityId =
    typeof event.metadata?.activityId === 'string'
      ? event.metadata.activityId
      : null;

  const metadataTitle =
    typeof event.metadata?.title === 'string'
      ? event.metadata.title.trim()
      : '';

  const activityTitle =
    metadataTitle ||
    (activityId
      ? activities.find(
          activity =>
            activity.id === activityId,
        )?.title?.trim() ?? ''
      : '');

  if (activityTitle) {
    switch (event.type) {
      case 'ACTIVITY_STARTED':
        return {
          title: `${activityTitle} started`,
        };

      case 'ACTIVITY_COMPLETED':
        return {
          title: `${activityTitle} completed`,
        };

      case 'ACTIVITY_ADDED':
        return {
          title: `${activityTitle} added`,
        };

      case 'ACTIVITY_REMOVED':
        return {
          title: `${activityTitle} removed`,
        };

      case 'ACTIVITY_FLAGGED': {
        const status =
          typeof event.metadata?.status === 'string'
            ? event.metadata.status
            : '';

        return {
          title:
            status === 'CANNOT_PERFORM'
              ? `${activityTitle} could not be performed`
              : `${activityTitle} needs attention`,
        };
      }
    }
  }

  const labels: Partial<
    Record<
      MobileSessionEventType,
      string
    >
  > = {
    CT_EN_ROUTE:
      'Caretaker started the journey',
    CT_ARRIVED:
      'Caretaker arrived',
    PIN_VERIFIED:
      'Verification code confirmed',
    SESSION_STARTED:
      'Care started',
    ACTIVITY_STARTED:
      'Care activity started',
    ACTIVITY_COMPLETED:
      'Care activity completed',
    ACTIVITY_ADDED:
      'Care activity added',
    ACTIVITY_REMOVED:
      'Care activity removed',
    ACTIVITY_FLAGGED:
      'Care activity needs attention',
    EXTENSION_REQUESTED:
      'Extra care time requested',
    EXTENSION_ACCEPTED:
      'Extra care time accepted',
    EXTENSION_DECLINED:
      'Extra care time declined',
    OVERTIME_STARTED:
      'Additional care time started',
    FINISH_REQUESTED:
      'Caretaker requested completion',
    CLIENT_CONFIRMED_COMPLETION:
      'Client confirmed completion',
    SESSION_AUTO_COMPLETED:
      'Care completion confirmed automatically',
    PHYSICAL_PAYMENT_DECLARED:
      'Payment receipt declared',
    PHYSICAL_PAYMENT_CONFIRMED:
      'Payment receipt confirmed',
    STAFF_OVERRIDE:
      'CareTake support updated the session',
  };

  return {
    title:
      labels[event.type] ??
      event.type
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/^./, value =>
          value.toUpperCase(),
        ),
  };
}

function statusLabel(
  status: MobileSession['activities'][number]['status'],
) {
  switch (status) {
    case 'PENDING':
      return 'Not started';
    case 'IN_PROGRESS':
      return 'In progress';
    case 'COMPLETED':
      return 'Completed';
    case 'CANNOT_PERFORM':
      return 'Unable to complete';
    case 'REQUIRES_REVIEW':
      return 'Needs review';
    case 'REMOVED':
      return 'Removed';
  }
}

export function ActiveCareWorkspace({
  session,
  caretakerName,
  caretakerPhoto,
  busy = false,
  startPin,
  pinExpiresAt,
  onCallCaretaker,
  onShowStartPin,
  onManageActivities,
  onReportProblem,
  onConfirmCompletion,
}: Props) {
  const stage =
    useMemo(
      () => stageFor(session),
      [session],
    );

  const elapsedSeconds =
    useElapsedSeconds(
      session.startedAt,
    );

  const timeline =
    useMemo(
      () =>
        [...(session.events ?? [])]
          .filter(
            event =>
              event.type !==
              'LOCATION_UPDATE',
          )
          .sort(
            (a, b) =>
              new Date(
                b.occurredAt,
              ).getTime() -
              new Date(
                a.occurredAt,
              ).getTime(),
          ),
      [session.events],
    );

  const active =
    ![
      'COMPLETED',
      'COMPLETED_AUTO',
      'CANCELLED',
    ].includes(session.status);

  const completed =
    ['COMPLETED', 'COMPLETED_AUTO'].includes(
      session.status,
    );

  return (
    <View style={styles.workspace}>
      <View style={styles.hero}>
        <View
          style={[
            styles.stageDot,
            stage.tone === 'active' &&
              styles.stageDotActive,
            stage.tone === 'success' &&
              styles.stageDotSuccess,
          ]}
        />

        <View style={styles.flex}>
          <Text style={styles.eyebrow}>
            {completed
              ? 'CARE HISTORY'
              : 'ACTIVE CARE'}
          </Text>

          <Text style={styles.title}>
            {stage.label}
          </Text>

          <Text style={styles.subtitle}>
            {stage.detail}
          </Text>
        </View>
      </View>

      <CareTakeMapPreview
        coordinate={{
          latitude: Number(session.booking.serviceLocation.latitude),
          longitude: Number(session.booking.serviceLocation.longitude),
        }}
        label={session.booking.serviceLocation.label || 'Care location'}
        address={session.booking.serviceLocation.addressText}
        height={220}
      />

      <View style={styles.caretakerCard}>
        {caretakerPhoto ? (
          <Image
            source={{
              uri: caretakerPhoto,
            }}
            style={styles.avatar}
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
                styles.avatarFallbackText
              }
            >
              {caretakerName
                .trim()
                .slice(0, 1)
                .toUpperCase()}
            </Text>
          </View>
        )}

        <View style={styles.flex}>
          <Text style={styles.label}>
            YOUR CARETAKER
          </Text>
          <Text
            style={styles.caretakerName}
          >
            {caretakerName}
          </Text>
          <Text style={styles.small}>
            CareTake assigned Caretaker
          </Text>
        </View>

        {active ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Call Caretaker"
            disabled={busy}
            onPress={onCallCaretaker}
            style={styles.compactButton}
          >
            <Text
              style={
                styles.compactButtonText
              }
            >
              Call
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.infoGrid}>
        <Info
          label="Care location"
          value={
            session.booking
              .serviceLocation
              ?.label ||
            session.booking
              .serviceLocation
              ?.addressText ||
            'Saved care location'
          }
        />

        <Info
          label={
            session.startedAt
              ? 'Care started'
              : 'Scheduled start'
          }
          value={new Date(
            session.startedAt ??
              session.scheduledStartAt,
          ).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        />

        {session.startedAt &&
        session.status ===
          'IN_PROGRESS' ? (
          <Info
            label="Care duration"
            value={formatElapsed(
              elapsedSeconds,
            )}
          />
        ) : null}

        <Info
          label="Session"
          value={session.publicCode}
        />
      </View>

      {session.status ===
      'CT_ARRIVED' ? (
        <View style={styles.pinCard}>
          <Text style={styles.sectionTitle}>
            Start care safely
          </Text>

          <Text style={styles.body}>
            Only share the verification
            code after you can confirm the
            Caretaker has arrived. Your
            paid care time begins when the
            code is successfully verified.
          </Text>

          {startPin ? (
            <>
              <Text style={styles.pin}>
                {startPin}
              </Text>

              {pinExpiresAt ? (
                <Text
                  style={styles.small}
                >
                  Expires at{' '}
                  {new Date(
                    pinExpiresAt,
                  ).toLocaleTimeString(
                    [],
                    {
                      hour: '2-digit',
                      minute:
                        '2-digit',
                    },
                  )}
                </Text>
              ) : null}
            </>
          ) : (
            <PrimaryButton
              label="Show verification code"
              busy={busy}
              onPress={onShowStartPin}
            />
          )}
        </View>
      ) : null}

      {[
        'IN_PROGRESS',
        'COMPLETION_REQUESTED',
        'COMPLETION_CONFIRMED',
        'COMPLETED',
        'COMPLETED_AUTO',
      ].includes(session.status) ? (
        <View style={styles.section}>
          <View
            style={styles.sectionHeader}
          >
            <View style={styles.flex}>
              <Text
                style={styles.sectionTitle}
              >
                Care activities
              </Text>
              <Text style={styles.small}>
                {completed
                  ? 'Activities from this care session'
                  : 'Live progress from this care session'}
              </Text>
            </View>

            {session.status ===
            'IN_PROGRESS' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Manage care activities"
                onPress={
                  onManageActivities
                }
              >
                <Text
                  style={
                    styles.textAction
                  }
                >
                  Manage
                </Text>
              </Pressable>
            ) : null}
          </View>

          {session.activities.length ? (
            session.activities
              .filter(
                item =>
                  item.status !==
                  'REMOVED',
              )
              .map(item => (
                <View
                  key={item.id}
                  style={
                    styles.activityRow
                  }
                >
                  <View
                    style={[
                      styles.activityDot,
                      item.status ===
                        'COMPLETED' &&
                        styles.activityDotDone,
                      item.status ===
                        'IN_PROGRESS' &&
                        styles.activityDotActive,
                      [
                        'CANNOT_PERFORM',
                        'REQUIRES_REVIEW',
                      ].includes(
                        item.status,
                      ) &&
                        styles.activityDotWarning,
                    ]}
                  />

                  <View
                    style={styles.flex}
                  >
                    <Text
                      style={
                        styles.activityTitle
                      }
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={styles.small}
                    >
                      {statusLabel(
                        item.status,
                      )}
                    </Text>
                  </View>
                </View>
              ))
          ) : (
            <Text style={styles.body}>
              No care activities were
              added to this session.
            </Text>
          )}
        </View>
      ) : null}

      {timeline.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {completed
              ? 'Care timeline'
              : 'Live care timeline'}
          </Text>

          <View
            style={styles.timelineList}
          >
            {timeline
              .slice(0, 12)
              .map(
                (
                  event,
                  index,
                ) => {
                  const copy =
                    eventCopy(
                      event,
                      session.activities,
                    );

                  return (
                    <View
                      key={event.id}
                      style={
                        styles.timelineRow
                      }
                    >
                      <View
                        style={
                          styles.timelineRail
                        }
                      >
                        <View
                          style={
                            styles.timelineDot
                          }
                        />

                        {index <
                        Math.min(
                          timeline.length,
                          12,
                        ) -
                          1 ? (
                          <View
                            style={
                              styles.timelineLine
                            }
                          />
                        ) : null}
                      </View>

                      <View
                        style={
                          styles.timelineCopy
                        }
                      >
                        <Text
                          style={
                            styles.activityTitle
                          }
                        >
                          {copy.title}
                        </Text>

                        <Text
                          style={
                            styles.small
                          }
                        >
                          {new Date(
                            event.occurredAt,
                          ).toLocaleString(
                            [],
                            {
                              hour:
                                '2-digit',
                              minute:
                                '2-digit',
                              day: 'numeric',
                              month:
                                'short',
                            },
                          )}
                        </Text>
                      </View>
                    </View>
                  );
                },
              )}
          </View>
        </View>
      ) : null}

      {session.status ===
      'COMPLETION_REQUESTED' ? (
        <View style={styles.completionCard}>
          <Text style={styles.sectionTitle}>
            Review care completion
          </Text>

          <Text style={styles.body}>
            The Caretaker has requested to
            finish the session. Review the
            activity summary before
            confirming.
          </Text>

          <SecondaryButton
            label="Report a problem"
            onPress={onReportProblem}
          />

          <PrimaryButton
            label="Confirm completion"
            busy={busy}
            onPress={
              onConfirmCompletion
            }
          />
        </View>
      ) : null}

      {session.status === 'COMPLETION_CONFIRMED' ? (
        <View style={styles.paymentCard}>
          <Text style={styles.sectionTitle}>
            Pay your Caretaker
          </Text>
          <Text style={styles.paymentAmount}>
            {formatMoney(
              session.billing?.expectedAmount ??
                session.booking.pricingSnapshot?.finalAmount ??
                0,
              session.billing?.currency ??
                session.booking.pricingSnapshot?.currency ??
                'UGX',
            )}
          </Text>
          <Text style={styles.body}>
            Pay this amount directly to {caretakerName}. CareTake does not collect this client payment.
            Once the Caretaker confirms receiving the full amount, the booking will close and their CareTake fee is handled separately.
          </Text>
          <Text style={styles.paymentNote}>
            If there is a payment problem, use Safety & support instead of asking the Caretaker to confirm an amount they did not receive.
          </Text>
          <SecondaryButton
            label="Safety & support"
            onPress={onReportProblem}
          />
        </View>
      ) : null}

      {completed && session.paymentConfirmedAt ? (
        <View style={styles.paymentSettledCard}>
          <Text style={styles.sectionTitle}>Payment confirmed</Text>
          <Text style={styles.body}>
            The Caretaker confirmed receiving the client payment. This booking is financially closed on the client side.
          </Text>
        </View>
      ) : null}

      {session.status ===
      'IN_PROGRESS' ? (
        <View style={styles.supportCard}>
          <Text style={styles.sectionTitle}>
            Need help?
          </Text>

          <Text style={styles.body}>
            If anything about the active
            care session feels wrong,
            report it to CareTake without
            ending the session yourself.
          </Text>

          <SecondaryButton
            label="Safety & support"
            onPress={onReportProblem}
          />
        </View>
      ) : null}
    </View>
  );
}

function formatMoney(amount: number, currency = 'UGX') {
  return `${currency} ${Math.round(amount).toLocaleString()}`;
}

function Info({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.info}>
      <Text style={styles.label}>
        {label.toUpperCase()}
      </Text>

      <Text style={styles.infoValue}>
        {value}
      </Text>
    </View>
  );
}

function PrimaryButton({
  label,
  busy,
  onPress,
}: {
  label: string;
  busy?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={[
        styles.primaryButton,
        busy && styles.disabled,
      ]}
    >
      {busy ? (
        <ActivityIndicator
          color={
            theme.colors.textInverse
          }
        />
      ) : (
        <Text
          style={
            styles.primaryButtonText
          }
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function SecondaryButton({
  label,
  onPress,
}: {
  label: string;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.secondaryButton}
    >
      <Text
        style={
          styles.secondaryButtonText
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  workspace: {
    gap: 14,
  },

  hero: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    ...(theme.shadow.card as any),
  },

  stageDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 7,
    backgroundColor:
      theme.colors.textTertiary,
  },

  stageDotActive: {
    backgroundColor:
      theme.colors.primary,
  },

  stageDotSuccess: {
    backgroundColor:
      theme.colors.success,
  },

  flex: {
    flex: 1,
    minWidth: 0,
  },

  eyebrow: {
    ...theme.typography.label,
    color: theme.colors.primary,
  },

  title: {
    ...theme.typography.title,
    color: theme.colors.text,
    marginTop: 3,
  },

  subtitle: {
    ...theme.typography.body,
    color:
      theme.colors.textSecondary,
    marginTop: 5,
  },

  caretakerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  avatar: {
    width: 54,
    height: 54,
    borderRadius: 18,
  },

  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primarySoft,
  },

  avatarFallbackText: {
    ...theme.typography.title,
    color: theme.colors.primary,
  },

  label: {
    ...theme.typography.label,
    color:
      theme.colors.textTertiary,
  },

  caretakerName: {
    ...theme.typography.headline,
    color: theme.colors.text,
    marginTop: 2,
  },

  small: {
    ...theme.typography.caption,
    color:
      theme.colors.textSecondary,
    marginTop: 2,
  },

  compactButton: {
    minHeight:
      theme.touch.minimum,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    backgroundColor:
      theme.colors.primarySoft,
  },

  compactButtonText: {
    ...theme.typography.button,
    color: theme.colors.primary,
  },

  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },

  info: {
    flexGrow: 1,
    flexBasis: '46%',
    padding: 14,
    borderRadius: theme.radius.md,
    backgroundColor:
      theme.colors.surfaceMuted,
  },

  infoValue: {
    ...theme.typography.bodyMedium,
    color: theme.colors.text,
    marginTop: 4,
  },

  pinCard: {
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.primarySoft,
    gap: 10,
  },

  section: {
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },

  sectionTitle: {
    ...theme.typography.headline,
    color: theme.colors.text,
  },

  body: {
    ...theme.typography.body,
    color:
      theme.colors.textSecondary,
    marginTop: 5,
  },

  pin: {
    ...theme.typography.display,
    color: theme.colors.primary,
    textAlign: 'center',
    marginVertical: 8,
  },

  textAction: {
    ...theme.typography.button,
    color: theme.colors.primary,
  },

  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor:
      theme.colors.divider,
  },

  activityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor:
      theme.colors.textTertiary,
  },

  activityDotActive: {
    backgroundColor:
      theme.colors.primary,
  },

  activityDotDone: {
    backgroundColor:
      theme.colors.success,
  },

  activityDotWarning: {
    backgroundColor:
      theme.colors.warning,
  },

  activityTitle: {
    ...theme.typography.bodyMedium,
    color: theme.colors.text,
  },

  timelineList: {
    marginTop: 12,
  },

  timelineRow: {
    flexDirection: 'row',
    minHeight: 54,
  },

  timelineRail: {
    width: 22,
    alignItems: 'center',
  },

  timelineDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginTop: 5,
    backgroundColor:
      theme.colors.primary,
  },

  timelineLine: {
    width: 1,
    flex: 1,
    marginVertical: 4,
    backgroundColor:
      theme.colors.divider,
  },

  timelineCopy: {
    flex: 1,
    paddingBottom: 15,
  },

  paymentCard: {
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.successSoft,
    borderWidth: 1,
    borderColor: theme.colors.success,
  },

  paymentSettledCard: {
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.success,
  },

  paymentAmount: {
    ...theme.typography.title,
    color: theme.colors.text,
    marginTop: 8,
  },

  paymentNote: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 10,
  },

  completionCard: {
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.successSoft,
    gap: 10,
  },

  supportCard: {
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.warningSoft,
  },

  primaryButton: {
    minHeight:
      theme.touch.comfortable,
    marginTop: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.md,
    backgroundColor:
      theme.colors.primary,
  },

  primaryButtonText: {
    ...theme.typography.button,
    color:
      theme.colors.textInverse,
  },

  secondaryButton: {
    minHeight:
      theme.touch.comfortable,
    marginTop: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    backgroundColor:
      theme.colors.surface,
  },

  secondaryButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
  },

  disabled: {
    opacity: 0.6,
  },
});
