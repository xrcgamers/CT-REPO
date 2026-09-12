import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';
import {
  ServiceBookingScreen,
} from '@/features/client/booking/ServiceBookingScreen';
import {
  useClientBookingDrafts,
} from '@/features/client/drafts/ClientBookingDrafts';
import {
  CLIENT_SERVICES,
} from '@/features/client/services';
import type {
  DraftServiceType,
} from '@/features/client/drafts/ClientBookingDrafts';

export default function CareScreen() {
  const params =
    useLocalSearchParams<{
      serviceType?: string;
      draftId?: string;
      recipientId?: string;
      recipientName?: string;
      mode?: string;
      preferredCaretakerId?: string;
    }>();

  const {
    createDraft,
    getDraft,
    updateDraft,
  } = useClientBookingDrafts();

  const serviceType =
    CLIENT_SERVICES.some(
      item =>
        item.type ===
        params.serviceType,
    )
      ? (params.serviceType as
          DraftServiceType)
      : undefined;

  function chooseService(
    nextService:
      DraftServiceType,
  ) {
    const existing =
      params.draftId
        ? getDraft(params.draftId)
        : undefined;

    const draft =
      existing ??
      createDraft(
        nextService,
        params.mode === 'SCHEDULED'
          ? 'SCHEDULED'
          : 'NOW',
      );

    updateDraft(draft.id, {
      serviceType: nextService,
      ...(existing
        ? {
            activities: [],
            preferredCaretakerId: undefined,
            quotedBookingId: undefined,
            quoteSnapshot: undefined,
            step: 3,
          }
        : {}),
      ...(params.recipientId || params.recipientName
        ? {
            careRecipientId: params.recipientId,
            recipientName: params.recipientName ?? '',
          }
        : {}),
    });

    router.replace({
      pathname: '/(client)/care' as any,
      params: {
        serviceType: nextService,
        draftId: draft.id,
        mode: params.mode,
        preferredCaretakerId: params.preferredCaretakerId,
      },
    });
  }

  if (serviceType) {
    return (
      <ServiceBookingScreen
        serviceType={
          serviceType
        }
      />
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
    >
      <View style={styles.header}>
        <Text
          style={styles.eyebrow}
        >
          CARE
        </Text>

        <Text
          style={styles.title}
        >
          What care do you need?
        </Text>

        <Text
          style={styles.subtitle}
        >
          We’ll keep everything
          in one workspace as you
          choose who, where, when
          and who you’d prefer.
        </Text>
      </View>

      <View
        style={styles.services}
      >
        {CLIENT_SERVICES.map(
          service => (
            <Pressable
              key={service.type}
              accessibilityRole="button"
              onPress={() =>
                chooseService(
                  service.type,
                )
              }
              style={
                styles.service
              }
            >
              <View
                style={
                  styles.serviceCopy
                }
              >
                <Text
                  style={
                    styles.serviceTitle
                  }
                >
                  {service.title}
                </Text>

                <Text
                  style={
                    styles.serviceBody
                  }
                >
                  {service.subtitle}
                </Text>
              </View>

              <Text
                style={
                  styles.chevron
                }
              >
                →
              </Text>
            </Pressable>
          ),
        )}
      </View>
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
      paddingHorizontal:
        theme.spacing.lg,
      paddingTop:
        theme.spacing.xl,
      paddingBottom: 128,
    },

    header: {
      maxWidth: 360,
    },

    eyebrow: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.pageTitle,
      color: theme.colors.text,
      marginTop:
        theme.spacing.xs,
    },

    subtitle: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.sm,
    },

    services: {
      marginTop:
        theme.spacing.xl,
      gap:
        theme.spacing.sm,
    },

    service: {
      minHeight: 82,
      padding:
        theme.spacing.md,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap:
        theme.spacing.md,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    serviceCopy: {
      flex: 1,
    },

    serviceTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },

    serviceBody: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.xxs,
    },

    chevron: {
      ...theme.typography.cardTitle,
      color:
        theme.colors.primary,
    },

    note: {
      marginTop:
        theme.spacing.xl,
      padding:
        theme.spacing.lg,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    noteTitle: {
      ...theme.typography.headline,
      color:
        theme.colors.primary,
    },

    noteBody: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.xs,
    },
  });
