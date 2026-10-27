// CARETAKE_CONTRACT_NEW_JSX_FIX_V1
import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import {
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  listCareRecipients,
  listServiceLocations,
} from '@/lib/booking-api';
import {
  listFavouriteCaretakers,
  type FavouriteCaretaker,
} from '@/lib/care-circle-retention-api';
import {
  createClientContract,
  getContractPriceQuote,
  getContractPricingOptions,
  type ContractDay,
  type ContractDuration,
  type ContractFrequency,
  type ContractPricingOptions,
  type ContractPriceQuote,
  type ContractScheduleDayInput,
} from '@/lib/contracts-api';
import {
  getClientServiceWorkspace,
  type ClientServiceWorkspace,
  type WorkspaceServiceType,
} from '@/lib/service-workspace-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  ContractAmbientBackground,
} from '@/components/care/ContractAmbientBackground';
import {
  CareWorkspaceNotice,
} from '@/components/care/CareWorkspaceNotice';
import {
  CareTakeCalendarSheet,
} from '@/components/date/CareTakeCalendarSheet';
import {
  CareTakeTimeSheet,
} from '@/components/date/CareTakeTimeSheet';
import {
  WorkspaceNeedsSection,
} from '@/features/client/booking/WorkspaceNeedsSection';
import {
  typography as careTypography,
} from '@/design/typography';
import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

const PURPLE = '#7C3AED';
const PURPLE_SOFT = '#F3E8FF';

const SERVICES: Array<{
  code: WorkspaceServiceType;
  label: string;
}> = [
  {
    code: 'BABY_CARE',
    label: 'Baby Care',
  },
  {
    code: 'ELDERLY_CARE',
    label: 'Elderly Care',
  },
  {
    code: 'SPECIAL_NEEDS_CARE',
    label: 'Special Needs Care',
  },
  {
    code: 'HOME_CARE',
    label: 'Home Care',
  },
];

const DAYS: Array<{
  code: ContractDay;
  label: string;
}> = [
  { code: 'MONDAY', label: 'Mon' },
  { code: 'TUESDAY', label: 'Tue' },
  { code: 'WEDNESDAY', label: 'Wed' },
  { code: 'THURSDAY', label: 'Thu' },
  { code: 'FRIDAY', label: 'Fri' },
  { code: 'SATURDAY', label: 'Sat' },
  { code: 'SUNDAY', label: 'Sun' },
];

const STEPS = [
  'Care',
  'People & place',
  'Schedule',
  'Care plan',
  'Caretaker',
  'Review',
] as const;

type RecipientOption = {
  id: string;
  firstName: string;
  lastName?: string | null;
};

type LocationOption = {
  id: string;
  label?: string | null;
  addressText: string;
  latitude?: number | null;
  longitude?: number | null;
};

function isoDate(date: Date) {
  const y = date.getFullYear();
  const m = String(
    date.getMonth() + 1,
  ).padStart(2, '0');
  const d = String(
    date.getDate(),
  ).padStart(2, '0');

  return `${y}-${m}-${d}`;
}

function dateFromIso(value: string) {
  const [
    year,
    month,
    day,
  ] = value
    .split('-')
    .map(Number);

  const date =
    new Date();

  date.setFullYear(
    year || date.getFullYear(),
    (month || date.getMonth() + 1) - 1,
    day || date.getDate(),
  );

  date.setHours(12, 0, 0, 0);

  return date;
}

function addMonths(
  value: string,
  months: number,
) {
  const date =
    dateFromIso(value);

  date.setMonth(
    date.getMonth() +
      months,
  );

  return isoDate(date);
}

function timeDate(value: string) {
  const [
    hours,
    minutes,
  ] = value
    .split(':')
    .map(Number);

  const date =
    new Date();

  date.setHours(
    Number.isFinite(hours)
      ? hours
      : 8,
    Number.isFinite(minutes)
      ? minutes
      : 0,
    0,
    0,
  );

  return date;
}

function hhmm(date: Date) {
  return `${String(
    date.getHours(),
  ).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}

function careWindowMinutes(
  startTime: string,
  endTime: string,
) {
  const [startHour, startMinute] =
    startTime.split(':').map(Number);
  const [endHour, endMinute] =
    endTime.split(':').map(Number);

  const start =
    startHour * 60 + startMinute;

  let end =
    endHour * 60 + endMinute;

  if (end <= start) {
    end += 24 * 60;
  }

  return end - start;
}

function money(
  currency: string,
  value: number,
) {
  return `${currency} ${Math.round(
    value,
  ).toLocaleString()}`;
}

export default function NewRecurringCareWorkspace() {
  const theme =
    useCaretakeTheme();

  const params =
    useLocalSearchParams<{
      serviceType?: string;
      careRecipientId?: string;
      preferredCaretakerId?: string;
    }>();

  const [
    step,
    setStep,
  ] = useState(0);

  const [
    attempted,
    setAttempted,
  ] =
    useState<
      Record<number, boolean>
    >({});

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    busy,
    setBusy,
  ] = useState(false);

  const [
    quoteBusy,
    setQuoteBusy,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState('');

  const [
    options,
    setOptions,
  ] =
    useState<
      ContractPricingOptions | null
    >(null);

  const [
    workspace,
    setWorkspace,
  ] =
    useState<
      ClientServiceWorkspace | null
    >(null);

  const [
    workspaceLoading,
    setWorkspaceLoading,
  ] = useState(false);

  const [
    recipients,
    setRecipients,
  ] =
    useState<
      RecipientOption[]
    >([]);

  const [
    locations,
    setLocations,
  ] =
    useState<
      LocationOption[]
    >([]);

  const [
    favourites,
    setFavourites,
  ] =
    useState<
      FavouriteCaretaker[]
    >([]);

  const [
    serviceType,
    setServiceType,
  ] =
    useState<
      WorkspaceServiceType
    >('BABY_CARE');

  const [
    recipientId,
    setRecipientId,
  ] = useState('');

  const [
    locationId,
    setLocationId,
  ] = useState('');

  const [
    frequency,
    setFrequency,
  ] =
    useState<
      ContractFrequency | null
    >(null);

  const [
    duration,
    setDuration,
  ] =
    useState<
      ContractDuration | null
    >(null);

  const [
    startDate,
    setStartDate,
  ] = useState(
    isoDate(
      new Date(
        Date.now() +
          24 *
            60 *
            60 *
            1000,
      ),
    ),
  );

  const [
    days,
    setDays,
  ] =
    useState<
      ContractDay[]
    >([]);

  const [
    startTime,
    setStartTime,
  ] =
    useState('08:00');

  const [
    endTime,
    setEndTime,
  ] =
    useState('12:00');

  const [
    activities,
    setActivities,
  ] =
    useState<
      string[]
    >([]);

  const [
    preferredCaretakerId,
    setPreferredCaretakerId,
  ] =
    useState('');

  const [
    notes,
    setNotes,
  ] =
    useState('');

  const [
    quote,
    setQuote,
  ] =
    useState<
      ContractPriceQuote | null
    >(null);

  const [
    showDate,
    setShowDate,
  ] =
    useState(false);

  const [
    showStartTime,
    setShowStartTime,
  ] =
    useState(false);

  const [
    showEndTime,
    setShowEndTime,
  ] =
    useState(false);

  const frequencyOption =
    options?.frequencies.find(
      item =>
        item.code ===
        frequency,
    );

  const durationOption =
    options?.durations.find(
      item =>
        item.code ===
        duration,
    );

  const requiredDays =
    frequencyOption?.daysPerWeek ??
    0;

  const endDate =
    durationOption
      ? addMonths(
          startDate,
          durationOption.months,
        )
      : '';

  const selectedRecipient =
    recipients.find(
      item =>
        item.id ===
        recipientId,
    );

  const selectedLocation =
    locations.find(
      item =>
        item.id ===
        locationId,
    );

  const scheduleDays =
    useMemo<
      ContractScheduleDayInput[]
    >(
      () =>
        days.map(
          dayOfWeek => ({
            dayOfWeek,
            startTime,
            endTime,
          }),
        ),
      [
        days,
        startTime,
        endTime,
      ],
    );

  const eligibleFavourites =
    favourites.filter(
      favourite =>
        favourite.verificationStatus ===
          'CARETAKE_APPROVED' &&
        favourite.serviceTypes.includes(
          serviceType,
        ),
    );

  const recipientRequired =
    workspace?.service.recipientMode !==
    'NONE';

  const homeCareEstimatedMinutes =
    useMemo(() => {
      if (
        serviceType !== 'HOME_CARE' ||
        activities.length === 0
      ) {
        return null;
      }

      const selectedCodes =
        new Set(
          (workspace?.service.categories ?? [])
            .flatMap(category => category.items)
            .filter(item =>
              activities.includes(item.displayName),
            )
            .map(item => item.code),
        );

      const factors =
        (workspace?.pricing.factors ?? [])
          .filter(
            factor =>
              factor.serviceItemCode &&
              selectedCodes.has(factor.serviceItemCode),
          );

      if (
        factors.length !== selectedCodes.size ||
        factors.some(
          factor =>
            factor.estimatedMinutes == null ||
            factor.estimatedMinutes <= 0,
        )
      ) {
        return null;
      }

      const raw =
        factors.reduce(
          (total, factor) =>
            total + (factor.estimatedMinutes ?? 0),
          0,
        );

      const increment =
        workspace?.pricing.servicePolicy
          ?.durationIncrementMinutes ?? 30;

      return Math.ceil(raw / increment) * increment;
    }, [
      activities,
      serviceType,
      workspace,
    ]);

  useEffect(() => {
    let active =
      true;

    void (async () => {
      setLoading(true);
      setError('');

      try {
        const [
          pricing,
          recipientResponse,
          locationResponse,
          favouriteResponse,
        ] =
          await Promise.all([
            getContractPricingOptions(),
            listCareRecipients(''),
            listServiceLocations(''),
            listFavouriteCaretakers(),
          ]);

        if (!active) {
          return;
        }

        setOptions(
          pricing.data,
        );

        setRecipients(
          recipientResponse.data as RecipientOption[],
        );

        setLocations(
          locationResponse.data as LocationOption[],
        );

        setFavourites(
          favouriteResponse.data ??
            [],
        );

        const requested =
          SERVICES.find(
            item =>
              item.code ===
              params.serviceType,
          );

        if (requested) {
          setServiceType(
            requested.code,
          );
        }

        setFrequency(
          pricing.data
            .frequencies[0]
            ?.code ?? null,
        );

        setDuration(
          pricing.data
            .durations[0]
            ?.code ?? null,
        );

        const requestedRecipient =
          (
            recipientResponse.data as RecipientOption[]
          ).find(
            item =>
              item.id ===
              params.careRecipientId,
          );

        setRecipientId(
          requestedRecipient?.id ??
            (
              recipientResponse.data as RecipientOption[]
            )[0]?.id ??
            '',
        );

        setLocationId(
          (
            locationResponse.data as LocationOption[]
          )[0]?.id ?? '',
        );

        if (
          params.preferredCaretakerId &&
          (
            favouriteResponse.data ??
            []
          ).some(
            item =>
              item.caretakerId ===
              params.preferredCaretakerId,
          )
        ) {
          setPreferredCaretakerId(
            params.preferredCaretakerId,
          );
        }
      } catch (cause) {
        if (active) {
          setError(
            getUserErrorMessage(
              cause,
              'We could not prepare recurring care right now.',
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active =
        false;
    };
  }, [
    params.serviceType,
    params.careRecipientId,
    params.preferredCaretakerId,
  ]);

  useEffect(() => {
    let active =
      true;

    setWorkspaceLoading(
      true,
    );

    setWorkspace(null);
    setActivities([]);

    void getClientServiceWorkspace(
      serviceType,
    )
      .then(response => {
        if (!active) {
          return;
        }

        if (
          !response.data.service
            .supportsRecurring
        ) {
          throw new Error(
            'Recurring care is not available for this service.',
          );
        }

        setWorkspace(
          response.data,
        );
      })
      .catch(cause => {
        if (active) {
          setError(
            getUserErrorMessage(
              cause,
              'This recurring-care service is not configured yet.',
            ),
          );
        }
      })
      .finally(() => {
        if (active) {
          setWorkspaceLoading(
            false,
          );
        }
      });

    return () => {
      active =
        false;
    };
  }, [
    serviceType,
  ]);

  useEffect(() => {
    setQuote(null);
  }, [
    frequency,
    duration,
    startDate,
    days,
    startTime,
    endTime,
    activities,
    serviceType,
    recipientId,
    locationId,
  ]);

  useEffect(() => {
    if (
      preferredCaretakerId &&
      !eligibleFavourites.some(
        item =>
          item.caretakerId ===
          preferredCaretakerId,
      )
    ) {
      setPreferredCaretakerId(
        '',
      );
    }
  }, [
    serviceType,
    favourites,
    preferredCaretakerId,
  ]);

  function validate(
    currentStep = step,
  ) {
    if (
      currentStep === 0 &&
      (!workspace ||
        !workspace.service
          .supportsRecurring)
    ) {
      return 'This service is not ready for recurring care.';
    }

    if (
      currentStep === 1
    ) {
      if (
        recipientRequired &&
        !recipientId
      ) {
        return 'Choose who needs care.';
      }

      if (!locationId) {
        return 'Choose a saved care location.';
      }
    }

    if (
      currentStep === 2
    ) {
      if (!frequency) {
        return 'Choose how often care should happen.';
      }

      if (!duration) {
        return 'Choose how long the arrangement should run.';
      }

      if (
        days.length !==
        requiredDays
      ) {
        return `Choose exactly ${requiredDays} care days.`;
      }

      if (
        startTime ===
        endTime
      ) {
        return 'Start and end time cannot be the same.';
      }
    }

    if (
      currentStep === 3
    ) {
      const minimum =
        workspace?.pricing
          .servicePolicy
          ?.minimumActivities ??
        1;

      if (
        activities.length <
        minimum
      ) {
        return `Choose at least ${minimum} care ${
          minimum === 1
            ? 'item'
            : 'items'
        }.`;
      }

      if (
        serviceType === 'HOME_CARE' &&
        homeCareEstimatedMinutes != null &&
        careWindowMinutes(
          startTime,
          endTime,
        ) < homeCareEstimatedMinutes
      ) {
        return `The selected Home Care tasks need about ${Math.floor(
          homeCareEstimatedMinutes / 60,
        )}h ${homeCareEstimatedMinutes % 60}m. Increase the daily care window in Schedule.`;
      }
    }

    if (
      currentStep === 5 &&
      !quote
    ) {
      return 'Check the recurring-care price before submitting.';
    }

    return '';
  }

  function next() {
    setAttempted(
      current => ({
        ...current,
        [step]:
          true,
      }),
    );

    const problem =
      validate(step);

    if (problem) {
      setError(problem);
      return;
    }

    setError('');
    setStep(
      current =>
        Math.min(
          STEPS.length - 1,
          current + 1,
        ),
    );
  }

  function previous() {
    setError('');
    setStep(
      current =>
        Math.max(
          0,
          current - 1,
        ),
    );
  }

  function toggleDay(
    day: ContractDay,
  ) {
    setDays(current => {
      if (
        current.includes(
          day,
        )
      ) {
        return current.filter(
          value =>
            value !== day,
        );
      }

      if (
        current.length >=
        requiredDays
      ) {
        return current;
      }

      return [
        ...current,
        day,
      ];
    });
  }

  function toggleActivity(
    item: string,
  ) {
    const maximum =
      workspace?.pricing
        .servicePolicy
        ?.maximumActivities ??
      null;

    setActivities(
      current => {
        if (
          current.includes(
            item,
          )
        ) {
          return current.filter(
            value =>
              value !== item,
          );
        }

        if (
          maximum != null &&
          current.length >=
            maximum
        ) {
          return current;
        }

        return [
          ...current,
          item,
        ];
      },
    );
  }

  async function price() {
    const problem =
      validate(2);

    if (problem) {
      setError(problem);
      setAttempted(
        current => ({
          ...current,
          2: true,
        }),
      );
      return;
    }

    setQuoteBusy(true);
    setError('');

    try {
      const response =
        await getContractPriceQuote({
          frequency:
            frequency!,
          startDate,
          endDate,
          scheduleDays,
        });

      setQuote(
        response.data,
      );
    } catch (cause) {
      setError(
        getUserErrorMessage(
          cause,
          'We could not calculate the recurring-care price.',
        ),
      );
    } finally {
      setQuoteBusy(false);
    }
  }

  async function submit() {
    const problem =
      validate(5);

    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    setError('');

    try {
      await getContractPriceQuote({
        frequency:
          frequency!,
        startDate,
        endDate,
        scheduleDays,
      });

      const recipientName =
        recipientRequired
          ? [
              selectedRecipient?.firstName,
              selectedRecipient?.lastName,
            ]
              .filter(Boolean)
              .join(' ')
              .trim()
          : '';

      const carePlanSnapshot = {
        schemaVersion: 1,
        serviceType,
        serviceDefinitionId:
          workspace?.service.definitionId ??
          null,
        pricingPolicyId:
          workspace?.pricing.policyId ??
          null,

        recipient:
          recipientRequired
            ? {
                careRecipientId:
                  recipientId,
                name:
                  recipientName,
              }
            : null,

        location:
          selectedLocation
            ? {
                serviceLocationId:
                  locationId,
                label:
                  selectedLocation.label ??
                  null,
                addressText:
                  selectedLocation.addressText,
              }
            : {
                serviceLocationId:
                  locationId,
              },

        selectedItems:
          workspace?.service.categories.flatMap(
            category =>
              category.items
                .filter(item =>
                  activities.includes(
                    item.displayName,
                  ),
                )
                .map(item => ({
                  code:
                    item.code,
                  displayName:
                    item.displayName,
                  itemKind:
                    item.itemKind,
                  recipientScope:
                    item.recipientScope,
                  quantityMode:
                    item.quantityMode,
                })),
          ) ??
          activities.map(
            displayName => ({
              displayName,
            }),
          ),

        notes:
          notes.trim() ||
          null,

        capturedAt:
          new Date().toISOString(),
      };

      const response =
        await createClientContract({
          serviceType,
          recipientName:
            recipientRequired
              ? recipientName
              : undefined,
          serviceLocationId:
            locationId,
          frequency:
            frequency!,
          startDate,
          endDate,
          activityNames:
            activities,

          carePlanSnapshot,
          scheduleDays,
          sameCaretakerPreferred:
            true,
          preferredCaretakerId:
            preferredCaretakerId ||
            undefined,
          notes:
            notes.trim() ||
            undefined,
        });

      router.replace(
        `/(client)/contracts/${response.data.id}` as any,
      );
    } catch (cause) {
      setError(
        getUserErrorMessage(
          cause,
          'We could not submit the recurring-care request.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  if (
    loading
  ) {
    return (
      <View
        style={[
          styles.center,
          {
            backgroundColor:
              theme.colors
                .background,
          },
        ]}
      >
        <ActivityIndicator
          color={PURPLE}
        />

        <Text
          style={{
            color:
              theme.colors
                .textSecondary,
          }}
        >
          Preparing recurring care…
        </Text>
      </View>
    );
  }

  const inline =
    attempted[step]
      ? validate(step)
      : '';

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor:
            theme.colors
              .background,
        },
      ]}
    >
      <ContractAmbientBackground />

      <View
        style={[
          styles.header,
          {
            borderBottomColor:
              theme.colors
                .border,
            backgroundColor:
              theme.colors
                .surface,
          },
        ]}
      >
        <Pressable
          onPress={() =>
            router.replace(
              '/(client)/contracts/workspace' as any,
            )
          }
        >
          <Text
            style={
              styles.back
            }
          >
            Workspace
          </Text>
        </Pressable>

        <View
          style={
            styles.headerCenter
          }
        >
          <Text
            style={[
              styles.headerTitle,
              {
                color:
                  theme.colors
                    .text,
              },
            ]}
          >
            Recurring care
          </Text>

          <Text
            style={[
              styles.headerSub,
              {
                color:
                  theme.colors
                    .textSecondary,
              },
            ]}
          >
            Step {step + 1} of{' '}
            {STEPS.length}
          </Text>
        </View>

        <Pressable
          onPress={() =>
            router.replace(
              '/(client)/care' as any,
            )
          }
        >
          <Text
            style={
              styles.close
            }
          >
            Close
          </Text>
        </Pressable>
      </View>

      <View
        style={
          styles.progressWrap
        }
      >
        {STEPS.map(
          (
            label,
            index,
          ) => (
            <View
              key={label}
              style={
                styles.progressItem
              }
            >
              <View
                style={[
                  styles.dot,
                  index <=
                    step &&
                    styles.dotActive,
                ]}
              />

              <Text
                numberOfLines={1}
                style={[
                  styles.progressLabel,
                  {
                    color:
                      index ===
                      step
                        ? PURPLE
                        : theme
                            .colors
                            .textSecondary,
                  },
                ]}
              >
                {label}
              </Text>
            </View>
          ),
        )}
      </View>

      <ScrollView
        contentContainerStyle={
          styles.content
        }
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.stepCard,
            {
              backgroundColor:
                theme.colors
                  .surface,
              borderColor:
                theme.colors
                  .border,
            },
          ]}
        >
          <Text
            style={
              styles.stepEyebrow
            }
          >
            {STEPS[
              step
            ].toUpperCase()}
          </Text>

          {step === 0 ? (
            <>
              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                What regular care
                do you need?
              </Text>

              <Text
                style={[
                  styles.helper,
                  {
                    color:
                      theme.colors
                        .textSecondary,
                  },
                ]}
              >
                Service questions
                and care items come
                from the active
                CareTake workspace.
              </Text>

              {SERVICES.map(
                item => (
                  <Choice
                    key={
                      item.code
                    }
                    selected={
                      serviceType ===
                      item.code
                    }
                    label={
                      item.label
                    }
                    onPress={() =>
                      setServiceType(
                        item.code,
                      )
                    }
                    theme={
                      theme
                    }
                  />
                ),
              )}

              {workspaceLoading ? (
                <View
                  style={
                    styles.loadingRow
                  }
                >
                  <ActivityIndicator
                    size="small"
                    color={
                      PURPLE
                    }
                  />

                  <Text
                    style={[
                      styles.helper,
                      {
                        color:
                          theme
                            .colors
                            .textSecondary,
                      },
                    ]}
                  >
                    Loading service
                    rules…
                  </Text>
                </View>
              ) : workspace ? (
                <View
                  style={
                    styles.policyNote
                  }
                >
                  <Text
                    style={
                      styles.policyTitle
                    }
                  >
                    {
                      workspace
                        .service
                        .displayName
                    }
                  </Text>

                  <Text
                    style={
                      styles.policyBody
                    }
                  >
                    {workspace.service
                      .clientIntroText ||
                      workspace.service
                        .shortDescription ||
                      'Configured by CareTake.'}
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Who and where?
              </Text>

              {recipientRequired ? (
                <>
                  <Text
                    style={[
                      styles.subhead,
                      {
                        color:
                          theme
                            .colors
                            .text,
                      },
                    ]}
                  >
                    Who needs care?
                  </Text>

                  {recipients.length ? (
                    recipients.map(
                      recipient => (
                        <Choice
                          key={
                            recipient.id
                          }
                          selected={
                            recipientId ===
                            recipient.id
                          }
                          label={[
                            recipient.firstName,
                            recipient.lastName,
                          ]
                            .filter(
                              Boolean,
                            )
                            .join(
                              ' ',
                            )}
                          onPress={() =>
                            setRecipientId(
                              recipient.id,
                            )
                          }
                          theme={
                            theme
                          }
                        />
                      ),
                    )
                  ) : (
                    <Text
                      style={[
                        styles.helper,
                        {
                          color:
                            theme
                              .colors
                              .textSecondary,
                        },
                      ]}
                    >
                      Add a person
                      you care for
                      from Account.
                    </Text>
                  )}
                </>
              ) : (
                <View
                  style={
                    styles.policyNote
                  }
                >
                  <Text
                    style={
                      styles.policyTitle
                    }
                  >
                    Home Care
                  </Text>

                  <Text
                    style={
                      styles.policyBody
                    }
                  >
                    No recipient
                    profile is needed.
                  </Text>
                </View>
              )}

              <Text
                style={[
                  styles.subhead,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Care location
              </Text>

              {locations.length ? (
                locations.map(
                  location => (
                    <Choice
                      key={
                        location.id
                      }
                      selected={
                        locationId ===
                        location.id
                      }
                      label={
                        location.label ||
                        location.addressText
                      }
                      detail={
                        location.label
                          ? location.addressText
                          : undefined
                      }
                      onPress={() =>
                        setLocationId(
                          location.id,
                        )
                      }
                      theme={
                        theme
                      }
                    />
                  ),
                )
              ) : (
                <Text
                  style={[
                    styles.helper,
                    {
                      color:
                        theme.colors
                          .textSecondary,
                    },
                  ]}
                >
                  Add a saved
                  location from
                  Account.
                </Text>
              )}

              <Text
                style={[
                  styles.helper,
                  {
                    color:
                      theme.colors
                        .textSecondary,
                  },
                ]}
              >
                The map above shows
                the selected saved
                place. Coordinates
                stay hidden.
              </Text>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Build the schedule
              </Text>

              <Text
                style={[
                  styles.subhead,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Frequency
              </Text>

              {options?.frequencies.map(
                item => (
                  <Choice
                    key={
                      item.code
                    }
                    selected={
                      frequency ===
                      item.code
                    }
                    label={
                      item.label
                    }
                    detail={`${money(
                      options.currency,
                      item.weeklyRate,
                    )} / week`}
                    onPress={() => {
                      setFrequency(
                        item.code,
                      );
                      setDays(
                        [],
                      );
                    }}
                    theme={
                      theme
                    }
                  />
                ),
              )}

              <Text
                style={[
                  styles.subhead,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Contract length
              </Text>

              {options?.durations.map(
                item => (
                  <Choice
                    key={
                      item.code
                    }
                    selected={
                      duration ===
                      item.code
                    }
                    label={
                      item.label
                    }
                    onPress={() =>
                      setDuration(
                        item.code,
                      )
                    }
                    theme={
                      theme
                    }
                  />
                ),
              )}

              <Text
                style={[
                  styles.subhead,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Start date
              </Text>

              <Pressable
                style={[
                  styles.select,
                  {
                    borderColor:
                      theme.colors
                        .border,
                  },
                ]}
                onPress={() =>
                  setShowDate(
                    true,
                  )
                }
              >
                <Text
                  style={[
                    styles.selectText,
                    {
                      color:
                        theme.colors
                          .text,
                    },
                  ]}
                >
                  {startDate}
                </Text>
              </Pressable>

              <Text
                style={[
                  styles.helper,
                  {
                    color:
                      theme.colors
                        .textSecondary,
                  },
                ]}
              >
                Ends{' '}
                {endDate ||
                  'after you choose a duration'}.
              </Text>

              <Text
                style={[
                  styles.subhead,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Care days · choose{' '}
                {requiredDays}
              </Text>

              <View
                style={
                  styles.dayRow
                }
              >
                {DAYS.map(
                  day => (
                    <Pressable
                      key={
                        day.code
                      }
                      onPress={() =>
                        toggleDay(
                          day.code,
                        )
                      }
                      style={[
                        styles.day,
                        days.includes(
                          day.code,
                        ) &&
                          styles.dayActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          days.includes(
                            day.code,
                          ) &&
                            styles.dayTextActive,
                        ]}
                      >
                        {day.label}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>

              <View
                style={
                  styles.timeRow
                }
              >
                <View
                  style={{
                    flex: 1,
                  }}
                >
                  <Text
                    style={[
                      styles.label,
                      {
                        color:
                          theme
                            .colors
                            .textSecondary,
                      },
                    ]}
                  >
                    Starts
                  </Text>

                  <Pressable
                    style={[
                      styles.select,
                      {
                        borderColor:
                          theme
                            .colors
                            .border,
                      },
                    ]}
                    onPress={() =>
                      setShowStartTime(
                        true,
                      )
                    }
                  >
                    <Text
                      style={[
                        styles.selectText,
                        {
                          color:
                            theme
                              .colors
                              .text,
                        },
                      ]}
                    >
                      {startTime}
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={{
                    flex: 1,
                  }}
                >
                  <Text
                    style={[
                      styles.label,
                      {
                        color:
                          theme
                            .colors
                            .textSecondary,
                      },
                    ]}
                  >
                    Ends
                  </Text>

                  <Pressable
                    style={[
                      styles.select,
                      {
                        borderColor:
                          theme
                            .colors
                            .border,
                      },
                    ]}
                    onPress={() =>
                      setShowEndTime(
                        true,
                      )
                    }
                  >
                    <Text
                      style={[
                        styles.selectText,
                        {
                          color:
                            theme
                              .colors
                              .text,
                        },
                      ]}
                    >
                      {endTime}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                disabled={
                  quoteBusy
                }
                onPress={() =>
                  void price()
                }
                style={[
                  styles.quoteButton,
                  quoteBusy &&
                    styles.disabled,
                ]}
              >
                <Text
                  style={
                    styles.quoteText
                  }
                >
                  {quoteBusy
                    ? 'Checking price…'
                    : 'Check recurring-care price'}
                </Text>
              </Pressable>

              {quote ? (
                <View
                  style={
                    styles.quoteCard
                  }
                >
                  <Text
                    style={
                      styles.quoteAmount
                    }
                  >
                    {money(
                      quote.currency,
                      quote.finalAmount,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.quoteMeta
                    }
                  >
                    {
                      quote.serviceDateCount
                    }{' '}
                    care dates
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Build the care plan
              </Text>

              {workspace ? (
                <>
                <WorkspaceNeedsSection
                  categories={
                    workspace
                      .service
                      .categories
                  }
                  pricingFactors={
                    workspace
                      .pricing
                      .factors
                  }
                  currency={
                    workspace
                      .pricing
                      .currency
                  }
                  selected={
                    activities
                  }
                  onToggle={
                    toggleActivity
                  }
                  notes={
                    notes
                  }
                  onNotesChange={
                    setNotes
                  }
                  minimumActivities={
                    workspace
                      .pricing
                      .servicePolicy
                      ?.minimumActivities
                  }
                  maximumActivities={
                    workspace
                      .pricing
                      .servicePolicy
                      ?.maximumActivities
                  }
                  maximumChargeableActivities={
                    workspace
                      .pricing
                      .servicePolicy
                      ?.maximumChargeableActivities
                  }
                />

                {serviceType === 'HOME_CARE' ? (
                  <View style={styles.workloadCard}>
                    <Text style={styles.workloadTitle}>
                      {homeCareEstimatedMinutes != null
                        ? `Estimated daily time: ${Math.floor(homeCareEstimatedMinutes / 60)}h ${homeCareEstimatedMinutes % 60}m`
                        : 'Daily time estimate'}
                    </Text>
                    <Text style={styles.workloadBody}>
                      {homeCareEstimatedMinutes != null
                        ? 'This is based on the Home Care tasks you selected. You can keep this care window or make it longer in Schedule.'
                        : 'Some selected tasks do not have an Admin time estimate yet. Set the daily care window in Schedule.'}
                    </Text>
                  </View>
                ) : null}
                </>
              ) : (
                <View
                  style={
                    styles.loadingRow
                  }
                >
                  <ActivityIndicator
                    size="small"
                    color={
                      PURPLE
                    }
                  />

                  <Text
                    style={[
                      styles.helper,
                      {
                        color:
                          theme
                            .colors
                            .textSecondary,
                      },
                    ]}
                  >
                    Loading care
                    options…
                  </Text>
                </View>
              )}
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Caretaker preference
              </Text>

              <Text
                style={[
                  styles.helper,
                  {
                    color:
                      theme.colors
                        .textSecondary,
                  },
                ]}
              >
                Your preferred
                caretaker is a
                preference, not a
                guarantee. CareTake
                checks the complete
                schedule and
                eligibility.
              </Text>

              <Choice
                selected={
                  !preferredCaretakerId
                }
                label="Match me automatically"
                detail="CareTake finds an eligible primary caretaker."
                onPress={() =>
                  setPreferredCaretakerId(
                    '',
                  )
                }
                theme={
                  theme
                }
              />

              {eligibleFavourites.map(
                favourite => (
                  <Choice
                    key={
                      favourite.caretakerId
                    }
                    selected={
                      preferredCaretakerId ===
                      favourite.caretakerId
                    }
                    label={
                      favourite.firstName
                    }
                    detail={
                      favourite.rating
                        ? `Favourite · ${favourite.rating} rating`
                        : 'Favourite caretaker'
                    }
                    onPress={() =>
                      setPreferredCaretakerId(
                        favourite.caretakerId,
                      )
                    }
                    theme={
                      theme
                    }
                  />
                ),
              )}
            </>
          ) : null}

          {step === 5 ? (
            <>
              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Review recurring care
              </Text>

              <Review
                label="Service"
                value={
                  workspace
                    ?.service
                    .displayName ||
                  SERVICES.find(
                    item =>
                      item.code ===
                      serviceType,
                  )?.label ||
                  serviceType
                }
                theme={
                  theme
                }
              />

              {recipientRequired ? (
                <Review
                  label="Who"
                  value={[
                    selectedRecipient
                      ?.firstName,
                    selectedRecipient
                      ?.lastName,
                  ]
                    .filter(Boolean)
                    .join(' ') ||
                    'Not selected'}
                  theme={
                    theme
                  }
                />
              ) : null}

              <Review
                label="Location"
                value={
                  selectedLocation
                    ?.label ||
                  selectedLocation
                    ?.addressText ||
                  'Not selected'
                }
                theme={
                  theme
                }
              />

              <Review
                label="Frequency"
                value={
                  frequencyOption
                    ?.label ||
                  'Not selected'
                }
                theme={
                  theme
                }
              />

              <Review
                label="Dates"
                value={`${startDate} → ${endDate}`}
                theme={
                  theme
                }
              />

              <Review
                label="Days"
                value={days
                  .map(
                    day =>
                      DAYS.find(
                        value =>
                          value.code ===
                          day,
                      )?.label,
                  )
                  .filter(Boolean)
                  .join(', ')}
                theme={
                  theme
                }
              />

              <Review
                label="Time"
                value={`${startTime}–${endTime}`}
                theme={
                  theme
                }
              />

              <Review
                label="Care plan"
                value={
                  activities.join(
                    ' • ',
                  ) ||
                  'None'
                }
                theme={
                  theme
                }
              />

              <View
                style={
                  styles.operationalNote
                }
              >
                <Text
                  style={
                    styles.operationalTitle
                  }
                >
                  Upcoming care
                </Text>

                <Text
                  style={
                    styles.operationalBody
                  }
                >
                  The recurring
                  arrangement stays
                  here. Each upcoming
                  occurrence becomes
                  a normal CareTake
                  booking inside the
                  operational
                  materialization
                  window.
                </Text>
              </View>

              {!quote ? (
                <Pressable
                  disabled={
                    quoteBusy
                  }
                  onPress={() =>
                    void price()
                  }
                  style={[
                    styles.quoteButton,
                    quoteBusy &&
                      styles.disabled,
                  ]}
                >
                  <Text
                    style={
                      styles.quoteText
                    }
                  >
                    {quoteBusy
                      ? 'Checking price…'
                      : 'Check price before submission'}
                  </Text>
                </Pressable>
              ) : (
                <View
                  style={
                    styles.quoteCard
                  }
                >
                  <Text
                    style={
                      styles.quoteAmount
                    }
                  >
                    {money(
                      quote.currency,
                      quote.finalAmount,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.quoteMeta
                    }
                  >
                    {
                      quote.serviceDateCount
                    }{' '}
                    care dates
                  </Text>
                </View>
              )}
            </>
          ) : null}

          {inline ||
          error ? (
            <CareWorkspaceNotice
              title="Check this detail"
              message={
                error ||
                inline
              }
            />
          ) : null}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor:
              theme.colors
                .surface,
            borderTopColor:
              theme.colors
                .border,
          },
        ]}
      >
        {step > 0 ? (
          <Pressable
            disabled={
              busy
            }
            onPress={
              previous
            }
            style={[
              styles.secondary,
              {
                borderColor:
                  theme.colors
                    .border,
              },
            ]}
          >
            <Text
              style={[
                styles.secondaryText,
                {
                  color:
                    theme.colors
                      .text,
                },
              ]}
            >
              Back
            </Text>
          </Pressable>
        ) : null}

        {step <
        STEPS.length -
          1 ? (
          <Pressable
            disabled={
              busy ||
              workspaceLoading
            }
            onPress={
              next
            }
            style={[
              styles.primary,
              (busy ||
                workspaceLoading) &&
                styles.disabled,
            ]}
          >
            <Text
              style={
                styles.primaryText
              }
            >
              Continue
            </Text>
          </Pressable>
        ) : (
          <Pressable
            disabled={
              busy
            }
            onPress={() =>
              void submit()
            }
            style={[
              styles.primary,
              busy &&
                styles.disabled,
            ]}
          >
            <Text
              style={
                styles.primaryText
              }
            >
              {busy
                ? 'Submitting…'
                : 'Submit recurring care'}
            </Text>
          </Pressable>
        )}
      </View>

      <CareTakeCalendarSheet
        visible={
          showDate
        }
        value={
          dateFromIso(
            startDate,
          )
        }
        onClose={() =>
          setShowDate(
            false,
          )
        }
        onChange={value => {
          setStartDate(
            isoDate(
              value,
            ),
          );
          setShowDate(
            false,
          );
        }}
        title="Recurring care starts"
      />

      <CareTakeTimeSheet
        visible={
          showStartTime
        }
        value={
          timeDate(
            startTime,
          )
        }
        onClose={() =>
          setShowStartTime(
            false,
          )
        }
        onChange={value =>
          setStartTime(
            hhmm(
              value,
            ),
          )
        }
      />

      <CareTakeTimeSheet
        visible={
          showEndTime
        }
        value={
          timeDate(
            endTime,
          )
        }
        onClose={() =>
          setShowEndTime(
            false,
          )
        }
        onChange={value =>
          setEndTime(
            hhmm(
              value,
            ),
          )
        }
      />
    </View>
  );
}

function Choice({
  selected,
  label,
  detail,
  onPress,
  theme,
}: {
  selected: boolean;
  label: string;
  detail?: string;
  onPress: () => void;
  theme: any;
}) {
  return (
    <Pressable
      onPress={
        onPress
      }
      style={[
        styles.choice,
        {
          borderColor:
            selected
              ? PURPLE
              : theme.colors
                  .border,
          backgroundColor:
            selected
              ? PURPLE_SOFT
              : theme.colors
                  .background,
        },
      ]}
    >
      <View
        style={{
          flex: 1,
        }}
      >
        <Text
          style={[
            styles.choiceTitle,
            {
              color:
                theme.colors
                  .text,
            },
          ]}
        >
          {label}
        </Text>

        {detail ? (
          <Text
            style={[
              styles.choiceDetail,
              {
                color:
                  theme.colors
                    .textSecondary,
              },
            ]}
          >
            {detail}
          </Text>
        ) : null}
      </View>

      <View
        style={[
          styles.radio,
          {
            borderColor:
              selected
                ? PURPLE
                : theme.colors
                    .border,
          },
          selected &&
            styles.radioOn,
        ]}
      />
    </Pressable>
  );
}

function Review({
  label,
  value,
  theme,
}: {
  label: string;
  value: string;
  theme: any;
}) {
  return (
    <View
      style={[
        styles.review,
        {
          borderBottomColor:
            theme.colors
              .border,
        },
      ]}
    >
      <Text
        style={[
          styles.reviewLabel,
          {
            color:
              theme.colors
                .textSecondary,
          },
        ]}
      >
        {label}
      </Text>

      <Text
        style={[
          styles.reviewValue,
          {
            color:
              theme.colors
                .text,
          },
        ]}
      >
        {value ||
          '—'}
      </Text>
    </View>
  );
}

const styles =
  StyleSheet.create({
    screen: {
      flex: 1,
    },

    center: {
      flex: 1,
      alignItems:
        'center',
      justifyContent:
        'center',
      gap: 10,
    },

    header: {
      minHeight: 70,
      paddingHorizontal: 16,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      flexDirection: 'row',
      alignItems: 'center',
    },

    back: {
      width: 76,
      color: PURPLE,
      fontWeight: '600',
    },

    close: {
      width: 76,
      textAlign: 'right',
      color: PURPLE,
      fontWeight: '600',
    },

    headerCenter: {
      flex: 1,
      alignItems:
        'center',
    },

    headerTitle: {
      ...careTypography.headline,
    },

    headerSub: {
      fontSize: 11,
      marginTop: 2,
    },

    progressWrap: {
      paddingHorizontal: 10,
      paddingVertical: 9,
      flexDirection: 'row',
      gap: 4,
    },

    progressItem: {
      flex: 1,
      alignItems:
        'center',
    },

    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor:
        '#D1D5DB',
    },

    dotActive: {
      backgroundColor:
        PURPLE,
    },

    progressLabel: {
      fontSize: 8,
      marginTop: 4,
      textAlign:
        'center',
    },

    content: {
      padding: 16,
      paddingBottom: 126,
    },

    stepCard: {
      borderWidth: 1,
      borderRadius: 22,
      padding: 18,
    },

    stepEyebrow: {
      ...careTypography.label,
      letterSpacing: 1,
      color: PURPLE,
    },

    title: {
      ...careTypography.pageTitle,
      marginTop: 7,
      marginBottom: 8,
    },

    helper: {
      fontSize: 14,
      lineHeight: 20,
      marginBottom: 12,
    },

    subhead: {
      ...careTypography.headline,
      marginTop: 14,
      marginBottom: 8,
    },

    choice: {
      minHeight: 58,
      borderWidth: 1,
      borderRadius: 14,
      padding: 13,
      marginBottom: 8,
      flexDirection: 'row',
      alignItems:
        'center',
      gap: 12,
    },

    choiceTitle: {
      ...careTypography.bodyMedium,
    },

    choiceDetail: {
      ...careTypography.caption,
      marginTop: 3,
    },

    radio: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
    },

    radioOn: {
      backgroundColor:
        PURPLE,
      borderWidth: 5,
      borderColor:
        '#DDD6FE',
    },

    select: {
      minHeight: 50,
      borderWidth: 1,
      borderRadius: 13,
      paddingHorizontal: 13,
      alignItems:
        'center',
      flexDirection: 'row',
    },

    selectText: {
      fontSize: 16,
      fontWeight: '600',
    },

    label: {
      fontSize: 12,
      fontWeight: '600',
      marginBottom: 5,
    },

    timeRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 12,
    },

    dayRow: {
      flexDirection: 'row',
      gap: 6,
      flexWrap: 'wrap',
    },

    day: {
      width: 43,
      height: 43,
      borderRadius: 13,
      borderWidth: 1,
      borderColor:
        '#D1D5DB',
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    dayActive: {
      backgroundColor:
        PURPLE,
      borderColor:
        PURPLE,
    },

    dayText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#374151',
    },

    dayTextActive: {
      color: '#FFF',
    },

    quoteButton: {
      minHeight: 50,
      borderRadius: 14,
      marginTop: 16,
      alignItems:
        'center',
      justifyContent:
        'center',
      backgroundColor:
        PURPLE_SOFT,
      borderWidth: 1,
      borderColor:
        '#DDD6FE',
    },

    quoteText: {
      fontWeight: '700',
      color: PURPLE,
    },

    quoteCard: {
      marginTop: 12,
      padding: 14,
      borderRadius: 14,
      backgroundColor:
        '#F5F3FF',
    },

    quoteAmount: {
      ...careTypography.titleLarge,
      color: PURPLE,
    },

    quoteMeta: {
      marginTop: 4,
      fontSize: 12,
      color: '#6D28D9',
    },

    loadingRow: {
      flexDirection: 'row',
      alignItems:
        'center',
      gap: 9,
      marginTop: 8,
    },

    policyNote: {
      marginTop: 12,
      padding: 14,
      borderRadius: 14,
      backgroundColor:
        PURPLE_SOFT,
    },

    policyTitle: {
      ...careTypography.headline,
      color: PURPLE,
    },

    policyBody: {
      ...careTypography.caption,
      color: '#5B21B6',
      marginTop: 4,
    },

    review: {
      paddingVertical: 11,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
    },

    reviewLabel: {
      fontSize: 11,
      fontWeight: '600',
    },

    reviewValue: {
      fontSize: 15,
      lineHeight: 21,
      fontWeight: '700',
      marginTop: 3,
    },

    operationalNote: {
      marginTop: 16,
      padding: 14,
      borderRadius: 14,
      backgroundColor:
        PURPLE_SOFT,
    },

    operationalTitle: {
      fontWeight: '700',
      color: PURPLE,
    },

    operationalBody: {
      ...careTypography.caption,
      color: '#5B21B6',
      marginTop: 4,
    },

    workloadCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: PURPLE_SOFT,
  },

  workloadTitle: {
    ...careTypography.label,
    color: PURPLE,
  },

  workloadBody: {
    ...careTypography.body,
    marginTop: 4,
    color: '#5B5568',
  },

  errorBox: {
      marginTop: 14,
      padding: 12,
      borderRadius: 12,
      backgroundColor:
        '#FEF2F2',
    },

    errorText: {
      color: '#B42318',
      fontSize: 13,
      fontWeight: '700',
    },

    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding: 12,
      paddingBottom: 18,
      borderTopWidth:
        StyleSheet.hairlineWidth,
      flexDirection: 'row',
      gap: 9,
    },

    secondary: {
      minWidth: 92,
      height: 52,
      borderWidth: 1,
      borderRadius: 14,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    secondaryText: {
      fontWeight: '600',
    },

    primary: {
      flex: 1,
      height: 52,
      borderRadius: 14,
      backgroundColor:
        PURPLE,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    primaryText: {
      color: '#FFF',
      fontWeight: '700',
      fontSize: 15,
    },

    disabled: {
      opacity: 0.55,
    },
  });
