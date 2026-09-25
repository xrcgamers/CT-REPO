import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import React, {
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
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  ACTIVITIES,
} from '@/features/client/services';

type RecipientOption = {
  id: string;
  firstName: string;
  lastName?: string | null;
};

type LocationOption = {
  id: string;
  label?: string | null;
  addressText: string;
  latitude: number;
  longitude: number;
  providerPlaceId?: string | null;
  updatedAt?: string;
};

function normalizedText(
  value?: string | null,
) {
  return (
    value ?? ''
  )
    .trim()
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ');
}

function distanceMeters(
  a: LocationOption,
  b: LocationOption,
) {
  const earthRadius =
    6_371_000;

  const radians =
    (value: number) =>
      value *
      Math.PI /
      180;

  const latitudeDelta =
    radians(
      b.latitude -
      a.latitude,
    );

  const longitudeDelta =
    radians(
      b.longitude -
      a.longitude,
    );

  const latitudeA =
    radians(a.latitude);

  const latitudeB =
    radians(b.latitude);

  const haversine =
    Math.sin(
      latitudeDelta / 2,
    ) ** 2 +
    Math.cos(latitudeA) *
      Math.cos(latitudeB) *
      Math.sin(
        longitudeDelta / 2,
      ) ** 2;

  return (
    2 *
    earthRadius *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(haversine),
      ),
    )
  );
}

function samePresentedLocation(
  left: LocationOption,
  right: LocationOption,
) {
  if (
    left.providerPlaceId &&
    right.providerPlaceId &&
    left.providerPlaceId ===
      right.providerPlaceId
  ) {
    return true;
  }

  if (
    normalizedText(
      left.addressText,
    ) !==
    normalizedText(
      right.addressText,
    )
  ) {
    return false;
  }

  return (
    distanceMeters(
      left,
      right,
    ) <= 2_000
  );
}

const DAYS: Array<{
  code: ContractDay;
  label: string;
}> = [
  {
    code: 'MONDAY',
    label: 'Mon',
  },
  {
    code: 'TUESDAY',
    label: 'Tue',
  },
  {
    code: 'WEDNESDAY',
    label: 'Wed',
  },
  {
    code: 'THURSDAY',
    label: 'Thu',
  },
  {
    code: 'FRIDAY',
    label: 'Fri',
  },
  {
    code: 'SATURDAY',
    label: 'Sat',
  },
  {
    code: 'SUNDAY',
    label: 'Sun',
  },
];

const SERVICES = [
  {
    code: 'BABY_CARE',
    label: 'Baby care',
  },
  {
    code: 'ELDERLY_CARE',
    label: 'Elderly care',
  },
  {
    code: 'SPECIAL_NEEDS_CARE',
    label: 'Special needs care',
  },
  {
    code: 'HOME_CARE',
    label: 'Home care',
  },
] as const;

function isoDate(
  date: Date,
) {
  const year =
    date.getFullYear();

  const month =
    String(
      date.getMonth() + 1,
    ).padStart(2, '0');

  const day =
    String(
      date.getDate(),
    ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function addMonths(
  value: string,
  months: number,
) {
  const [
    year,
    month,
    day,
  ] = value
    .split('-')
    .map(Number);

  const date =
    new Date(
      year,
      month - 1,
      day,
    );

  date.setMonth(
    date.getMonth() +
      months,
  );

  return isoDate(date);
}

function money(
  currency: string,
  value: number,
) {
  return `${currency} ${Math.round(
    value,
  ).toLocaleString()}`;
}

export default function NewClientContractScreen() {
  const theme =
    useCaretakeTheme();

  const params =
    useLocalSearchParams<{
      serviceType?: string;
      careRecipientId?: string;
      preferredCaretakerId?: string;
    }>();

  const [options, setOptions] =
    useState<ContractPricingOptions | null>(
      null,
    );

  const [recipients, setRecipients] =
    useState<RecipientOption[]>([]);

  const [locations, setLocations] =
    useState<LocationOption[]>([]);

  const [
    selectedActivities,
    setSelectedActivities,
  ] =
    useState<string[]>([]);

  const [favourites, setFavourites] =
    useState<FavouriteCaretaker[]>([]);

  const [
    preferredCaretakerId,
    setPreferredCaretakerId,
  ] = useState('');

  const [loading, setLoading] =
    useState(true);

  const [submitting, setSubmitting] =
    useState(false);

  const [quoteLoading, setQuoteLoading] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [
    actionError,
    setActionError,
  ] =
    useState<string | null>(null);

  const [quote, setQuote] =
    useState<ContractPriceQuote | null>(
      null,
    );

  const [serviceType, setServiceType] =
    useState<
      typeof SERVICES[number]['code']
    >('BABY_CARE');

  const [recipientId, setRecipientId] =
    useState('');

  const [locationId, setLocationId] =
    useState('');

  const [frequency, setFrequency] =
    useState<ContractFrequency | null>(
      null,
    );

  const [duration, setDuration] =
    useState<ContractDuration | null>(
      null,
    );

  const [startDate, setStartDate] =
    useState(
      isoDate(
        new Date(
          Date.now() +
            24 * 60 * 60 * 1000,
        ),
      ),
    );

  const [selectedDays, setSelectedDays] =
    useState<ContractDay[]>([]);

  const [startTime, setStartTime] =
    useState('08:00');

  const [endTime, setEndTime] =
    useState('12:00');

  const [notes, setNotes] =
    useState('');

  const requiredDays =
    options?.frequencies.find(
      (item) =>
        item.code ===
        frequency,
    )?.daysPerWeek ?? 0;

  const durationMonths =
    options?.durations.find(
      (item) =>
        item.code ===
        duration,
    )?.months ?? 0;

  const endDate =
    durationMonths > 0
      ? addMonths(
          startDate,
          durationMonths,
        )
      : '';

  const selectedRecipient =
    recipients.find(
      (item) =>
        item.id ===
        recipientId,
    );

  const visibleLocations =
    useMemo(
      () => {
        const result:
          LocationOption[] = [];

        for (
          const location
          of locations
        ) {
          if (
            !result.some(
              existing =>
                samePresentedLocation(
                  existing,
                  location,
                ),
            )
          ) {
            result.push(
              location,
            );
          }
        }

        return result;
      },
      [locations],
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
        selectedDays.map(
          (dayOfWeek) => ({
            dayOfWeek,
            startTime,
            endTime,
          }),
        ),
      [
        selectedDays,
        startTime,
        endTime,
      ],
    );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      setLoading(true);
      setError(null);

      try {
        const [
          pricingResponse,
          recipientResponse,
          locationResponse,
          favouriteResponse,
        ] = await Promise.all([
          getContractPricingOptions(),
          listCareRecipients(''),
          listServiceLocations(''),
          listFavouriteCaretakers(),
        ]);

        if (!active) {
          return;
        }

        setOptions(
          pricingResponse.data,
        );

        setRecipients(
          recipientResponse.data as RecipientOption[],
        );

        setLocations(
          locationResponse.data as LocationOption[],
        );

        setFavourites(
          favouriteResponse.data ?? [],
        );

        const requestedService =
          SERVICES.find(
            item =>
              item.code ===
              params.serviceType,
          );

        if (requestedService) {
          setServiceType(
            requestedService.code,
          );
        }

        if (
          params.preferredCaretakerId &&
          favouriteResponse.data.some(
            item =>
              item.caretakerId ===
              params.preferredCaretakerId,
          )
        ) {
          setPreferredCaretakerId(
            params.preferredCaretakerId,
          );
        }

        const firstFrequency =
          pricingResponse
            .data
            .frequencies[0];

        const firstDuration =
          pricingResponse
            .data
            .durations[0];

        if (firstFrequency) {
          setFrequency(
            firstFrequency.code,
          );
        }

        if (firstDuration) {
          setDuration(
            firstDuration.code,
          );
        }

        const requestedRecipient =
          recipientResponse.data.find(
            item =>
              item.id ===
              params.careRecipientId,
          );

        if (requestedRecipient) {
          setRecipientId(
            requestedRecipient.id,
          );
        } else if (
          recipientResponse
            .data[0]
        ) {
          setRecipientId(
            recipientResponse
              .data[0].id,
          );
        }

        if (
          locationResponse
            .data[0]
        ) {
          setLocationId(
            locationResponse
              .data[0].id,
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
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [
    params.serviceType,
    params.careRecipientId,
    params.preferredCaretakerId,
  ]);

  useEffect(() => {
    setQuote(null);
    setActionError(null);
  }, [
    frequency,
    duration,
    startDate,
    selectedDays,
    startTime,
    endTime,
    selectedActivities,
  ]);

  useEffect(() => {
    if (
      !visibleLocations.length
    ) {
      return;
    }

    if (
      selectedLocation &&
      visibleLocations.some(
        item =>
          item.id ===
          selectedLocation.id,
      )
    ) {
      return;
    }

    if (selectedLocation) {
      const representative =
        visibleLocations.find(
          item =>
            samePresentedLocation(
              item,
              selectedLocation,
            ),
        );

      if (representative) {
        setLocationId(
          representative.id,
        );
        return;
      }
    }

    setLocationId(
      visibleLocations[0].id,
    );
  }, [
    visibleLocations,
    selectedLocation,
  ]);

  useEffect(() => {
    setSelectedActivities([]);
  }, [serviceType]);

  const eligibleFavourites =
    favourites.filter(
      favourite =>
        favourite.verificationStatus ===
          'CARETAKE_APPROVED' &&
        favourite.serviceTypes.includes(
          serviceType,
        ),
    );

  useEffect(() => {
    if (
      preferredCaretakerId &&
      !eligibleFavourites.some(
        favourite =>
          favourite.caretakerId ===
          preferredCaretakerId,
      )
    ) {
      setPreferredCaretakerId('');
    }
  }, [
    serviceType,
    preferredCaretakerId,
    favourites,
  ]);

  function toggleActivity(
    title: string,
  ) {
    setSelectedActivities(
      current =>
        current.includes(
          title,
        )
          ? current.filter(
              item =>
                item !==
                title,
            )
          : [
              ...current,
              title,
            ],
    );
  }

  function toggleDay(
    day: ContractDay,
  ) {
    setSelectedDays(
      (current) => {
        if (
          current.includes(day)
        ) {
          return current.filter(
            (item) =>
              item !== day,
          );
        }

        if (
          requiredDays > 0 &&
          current.length >=
            requiredDays
        ) {
          return current;
        }

        return [
          ...current,
          day,
        ];
      },
    );
  }

  function validateSchedule() {
    const expectedDays =
      frequency === 'FIVE_DAYS_WEEK'
        ? 5
        : 3;
    if (!frequency) {
      return 'Choose how often care should happen.';
    }

    if (!duration) {
      return 'Choose how long the recurring-care arrangement should run.';
    }

    if (!startDate.trim()) {
      return 'Enter a start date.';
    }

    if (!selectedDays.length) {
      return 'Choose the recurring care days.';
    }

    if (
      selectedDays.length !==
      expectedDays
    ) {
      return `Choose exactly ${expectedDays} care days for this frequency.`;
    }

    if (
      !startTime.trim() ||
      !endTime.trim()
    ) {
      return 'Enter the start and end time.';
    }

    return null;
  }

  function validateForQuote() {
    return validateSchedule();
  }

  function validateForSubmit() {
    if (!recipientId) {
      return 'Choose who needs care.';
    }

    if (!locationId) {
      return 'Choose a saved care location.';
    }

    if (
      selectedActivities.length < 1
    ) {
      return 'Choose at least one care activity.';
    }

    return validateSchedule();
  }

  async function previewPrice() {
    setActionError(null);

    const problem =
      validateForQuote();

    if (problem) {
      setActionError(problem);
      return;
    }

    setQuoteLoading(true);
    setError(null);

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
      setActionError(
        getUserErrorMessage(
          cause,
          'We could not calculate the recurring-care price.',
        ),
      );
    } finally {
      setQuoteLoading(false);
    }
  }

  async function submit() {
    setActionError(null);

    const problem =
      validateForSubmit();

    if (problem) {
      setActionError(problem);
      return;
    }

    if (!quote) {
      setActionError(
        'Check the recurring-care price before submitting the request.',
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      /*
       * Refresh the authoritative quote immediately
       * before submission. The backend remains the
       * pricing authority.
       */
      await getContractPriceQuote({
        frequency:
          frequency!,
        startDate,
        endDate,
        scheduleDays,
      });

      const response =
        await createClientContract({
          serviceType,
          recipientName:
            [
              selectedRecipient
                ?.firstName,
              selectedRecipient
                ?.lastName,
            ]
              .filter(Boolean)
              .join(' ')
              .trim(),
          serviceLocationId:
            locationId,
          frequency:
            frequency!,
          startDate,
          endDate,
          activityNames:
            selectedActivities,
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
      setActionError(
        getUserErrorMessage(
          cause,
          'We could not submit the recurring-care request.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const background =
    theme.colors.background;

  const surface =
    theme.colors.surface;

  const text =
    theme.colors.text;

  const muted =
    theme.colors.textSecondary;

  const border =
    theme.colors.border;

  const primary =
    theme.colors.primary;

  const inputStyle = [
    styles.input,
    {
      color: text,
      backgroundColor:
        surface,
      borderColor:
        border,
    },
  ];

  if (loading) {
    return (
      <View
        style={[
          styles.loadingScreen,
          {
            backgroundColor:
              background,
          },
        ]}
      >
        <ActivityIndicator
          color={primary}
        />

        <Text
          style={{
            color: muted,
          }}
        >
          Preparing recurring care…
        </Text>
      </View>
    );
  }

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
            router.back()
          }
        >
          <Text
            style={[
              styles.back,
              {
                color: primary,
              },
            ]}
          >
            Back
          </Text>
        </Pressable>

        <Text
          style={[
            styles.headerTitle,
            {
              color: text,
            },
          ]}
        >
          Arrange recurring care
        </Text>

        <View
          style={{
            width: 42,
          }}
        />
      </View>

      <ScrollView
        contentContainerStyle={
          styles.content
        }
        keyboardShouldPersistTaps="handled"
      >
        <Text
          style={[
            styles.intro,
            {
              color: muted,
            },
          ]}
        >
          Choose the regular schedule you need. CareTake reviews the request before a caretaker is confirmed.
        </Text>

        {error ? (
          <View
            style={[
              styles.errorCard,
              {
                backgroundColor:
                  surface,
                borderColor:
                  border,
              },
            ]}
          >
            <Text
              style={{
                color: text,
              }}
            >
              {error}
            </Text>
          </View>
        ) : null}

        <Section
          title="Who needs care?"
          textColor={text}
        >
          {recipients.length ? (
            recipients.map(
              (recipient) => (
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
                    .filter(Boolean)
                    .join(' ')}
                  onPress={() =>
                    setRecipientId(
                      recipient.id,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )
          ) : (
            <Text
              style={{
                color: muted,
              }}
            >
              Add a care recipient from Account before arranging recurring care.
            </Text>
          )}
        </Section>

        <Section
          title="Type of care"
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {SERVICES.map(
              item => (
                <Choice
                  key={
                    item.code
                  }
                  compact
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
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="Where is care needed?"
          textColor={text}
        >
          {visibleLocations.length ? (
            visibleLocations.map(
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
                    location.label?.trim() ||
                    location.addressText
                  }
                  detail={
                    location.label?.trim()
                      ? location.addressText
                      : undefined
                  }
                  onPress={() =>
                    setLocationId(
                      location.id,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )
          ) : (
            <Text
              style={{
                color: muted,
              }}
            >
              Add a saved care location before arranging recurring care.
            </Text>
          )}
        </Section>

        <Section
          title="How often?"
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {options?.frequencies.map(
              item => (
                <Choice
                  key={
                    item.code
                  }
                  compact
                  selected={
                    frequency ===
                    item.code
                  }
                  label={
                    item.label
                  }
                  onPress={() =>
                    setFrequency(
                      item.code,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="For how long?"
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {options?.durations.map(
              item => (
                <Choice
                  key={
                    item.code
                  }
                  compact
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
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="Start date"
          textColor={text}
        >
          <TextInput
            value={startDate}
            onChangeText={
              setStartDate
            }
            placeholder="YYYY-MM-DD"
            placeholderTextColor={
              muted
            }
            autoCapitalize="none"
            style={inputStyle}
          />

          {endDate ? (
            <Text
              style={[
                styles.help,
                {
                  color: muted,
                },
              ]}
            >
              Planned end date: {endDate}
            </Text>
          ) : null}
        </Section>

        <Section
          title={`Care days${requiredDays ? ` — choose ${requiredDays}` : ''}`}
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {DAYS.map(
              day => (
                <Choice
                  key={
                    day.code
                  }
                  compact
                  selected={
                    selectedDays.includes(
                      day.code,
                    )
                  }
                  label={
                    day.label
                  }
                  onPress={() =>
                    toggleDay(
                      day.code,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="Care time"
          textColor={text}
        >
          <View
            style={
              styles.timeRow
            }
          >
            <View
              style={
                styles.timeField
              }
            >
              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: muted,
                  },
                ]}
              >
                Start
              </Text>

              <TextInput
                value={startTime}
                onChangeText={
                  setStartTime
                }
                placeholder="08:00"
                placeholderTextColor={
                  muted
                }
                style={inputStyle}
              />
            </View>

            <View
              style={
                styles.timeField
              }
            >
              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: muted,
                  },
                ]}
              >
                End
              </Text>

              <TextInput
                value={endTime}
                onChangeText={
                  setEndTime
                }
                placeholder="12:00"
                placeholderTextColor={
                  muted
                }
                style={inputStyle}
              />
            </View>
          </View>

          {options ? (
            <Text
              style={[
                styles.help,
                {
                  color: muted,
                },
              ]}
            >
              Daily care must follow CareTake's current recurring-care limits. The backend checks the minimum and maximum duration before accepting the request.
            </Text>
          ) : null}
        </Section>

        <Section
          title="Care activities"
          textColor={text}
        >
          <Text
            style={[
              styles.help,
              {
                color: muted,
              },
            ]}
          >
            Select the activities needed for each recurring care visit.
          </Text>

          <View
            style={
              styles.activityList
            }
          >
            {ACTIVITIES[
              serviceType
            ].map(item => (
              <ToggleChoice
              key={item}
              selected={
                selectedActivities.includes(
                  item,
                )
              }
              label={item}
              onPress={() =>
                toggleActivity(
                  item,
                )
              }
              textColor={text}
              mutedColor={muted}
              borderColor={border}
              primaryColor={primary}
              surfaceColor={surface}
              />
            ))}
          </View>
        </Section>

        <Section
          title="Preferred caretaker"
          textColor={text}
        >
          <Text
            style={[
              styles.help,
              {
                color: muted,
              },
            ]}
          >
            Optional. You can ask CareTake to try one of your eligible favourite caretakers first.
          </Text>

          <Choice
            selected={
              !preferredCaretakerId
            }
            label="No specific caretaker"
            detail="CareTake will match an eligible primary caretaker for the full recurring schedule."
            onPress={() =>
              setPreferredCaretakerId('')
            }
            textColor={text}
            mutedColor={muted}
            borderColor={border}
            primaryColor={primary}
            surfaceColor={surface}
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
                    ? `Favourite caretaker · Rating ${favourite.rating}`
                    : 'Favourite caretaker'
                }
                onPress={() =>
                  setPreferredCaretakerId(
                    favourite.caretakerId,
                  )
                }
                textColor={text}
                mutedColor={muted}
                borderColor={border}
                primaryColor={primary}
                surfaceColor={surface}
              />
            ),
          )}

          {!eligibleFavourites.length ? (
            <View
              style={[
                styles.infoCard,
                {
                  borderColor:
                    border,
                  backgroundColor:
                    surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.infoBody,
                  {
                    color: muted,
                  },
                ]}
              >
                You do not currently have an available favourite caretaker for this service. CareTake can still match another eligible caretaker.
              </Text>
            </View>
          ) : null}

          {preferredCaretakerId ? (
            <View
              style={[
                styles.infoCard,
                {
                  borderColor:
                    border,
                  backgroundColor:
                    surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.infoBody,
                  {
                    color: muted,
                  },
                ]}
              >
                This is a preference, not a direct assignment. CareTake still checks service eligibility, the complete recurring schedule, conflicts and previous declines. If your preferred caretaker cannot take the contract, another eligible caretaker may be matched.
              </Text>
            </View>
          ) : null}
        </Section>

        <Section
          title="Caretaker continuity"
          textColor={text}
        >
          <View
            style={[
              styles.infoCard,
              {
                borderColor:
                  border,
                backgroundColor:
                  surface,
              },
            ]}
          >
            <Text
              style={[
                styles.infoTitle,
                {
                  color: text,
                },
              ]}
            >
              Same caretaker preferred
            </Text>

            <Text
              style={[
                styles.infoBody,
                {
                  color: muted,
                },
              ]}
            >
              CareTake will try to keep one primary caretaker for your recurring schedule. If that caretaker cannot cover the schedule, another eligible caretaker may be matched. Relief can be arranged for individual sessions when needed.
            </Text>
          </View>
        </Section>

        <Section
          title="Anything else?"
          textColor={text}
        >
          <TextInput
            value={notes}
            onChangeText={
              setNotes
            }
            placeholder="Optional notes for the recurring care request"
            placeholderTextColor={
              muted
            }
            multiline
            style={[
              inputStyle,
              styles.notes,
            ]}
          />
        </Section>

        <Text
          style={[
            styles.help,
            {
              color: muted,
              marginBottom: 8,
            },
          ]}
        >
          Complete the schedule to check the price. Recipient, activities and caretaker preference do not change the recurring-care price.
        </Text>

        {actionError ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.actionErrorCard,
              {
                borderColor:
                  '#B42318',
              },
            ]}
          >
            <Text
              style={[
                styles.actionErrorText,
                {
                  color:
                    '#B42318',
                },
              ]}
            >
              {actionError}
            </Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Check recurring-care price"
          disabled={
            quoteLoading ||
            submitting
          }
          onPress={() =>
            void previewPrice()
          }
          style={[
            styles.secondaryButton,
            {
              borderColor:
                primary,
              opacity:
                quoteLoading ||
                submitting
                  ? 0.6
                  : 1,
            },
          ]}
        >
          {quoteLoading ? (
            <ActivityIndicator
              color={primary}
            />
          ) : (
            <Text
              style={[
                styles.secondaryButtonText,
                {
                  color: primary,
                },
              ]}
            >
              {quote
                ? 'Refresh recurring-care price'
                : 'Check recurring-care price'}
            </Text>
          )}
        </Pressable>

        {quote ? (
          <View
            style={[
              styles.quoteCard,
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
                styles.quoteLabel,
                {
                  color: muted,
                },
              ]}
            >
              Current recurring-care quote
            </Text>

            <Text
              style={[
                styles.quoteAmount,
                {
                  color: text,
                },
              ]}
            >
              {money(
                quote.currency,
                quote.finalAmount,
              )}
            </Text>

            <Text
              style={[
                styles.help,
                {
                  color: muted,
                },
              ]}
            >
              {quote.serviceDateCount} planned care days. Pricing is calculated by CareTake using the active pricing policy.
            </Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Submit recurring-care request"
          disabled={
            submitting
          }
          onPress={() =>
            void submit()
          }
          style={[
            styles.submitButton,
            {
              backgroundColor:
                primary,
              opacity:
                submitting
                  ? 0.55
                  : 1,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator
              color="#FFFFFF"
            />
          ) : (
            <Text
              style={
                styles.submitButtonText
              }
            >
              Submit recurring-care request
            </Text>
          )}
        </Pressable>

        <Text
          style={[
            styles.footerNote,
            {
              color: muted,
            },
          ]}
        >
          Submitting does not immediately assign a caretaker. CareTake reviews the request and the selected primary caretaker must accept before the contract becomes active.
        </Text>
      </ScrollView>
    </View>
  );
}

function Section(
  props: {
    title: string;
    textColor: string;
    children:
      React.ReactNode;
  },
) {
  return (
    <View
      style={
        styles.section
      }
    >
      <Text
        style={[
          styles.sectionTitle,
          {
            color:
              props.textColor,
          },
        ]}
      >
        {props.title}
      </Text>

      {props.children}
    </View>
  );
}

function ToggleChoice(
  props: {
    selected: boolean;
    label: string;
    detail?: string;
    onPress: () => void;
    textColor: string;
    mutedColor: string;
    borderColor: string;
    primaryColor: string;
    surfaceColor: string;
  },
) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{
        checked:
          props.selected,
      }}
      onPress={
        props.onPress
      }
      style={[
        styles.activityRow,
        {
          backgroundColor:
            props.surfaceColor,

          borderColor:
            props.selected
              ? props.primaryColor
              : props.borderColor,
        },
      ]}
    >
      <View
        style={[
          styles.checkbox,
          {
            borderColor:
              props.selected
                ? props.primaryColor
                : props.borderColor,

            backgroundColor:
              props.selected
                ? props.primaryColor
                : 'transparent',
          },
        ]}
      >
        {props.selected ? (
          <Text
            style={
              styles.checkmark
            }
          >
            ✓
          </Text>
        ) : null}
      </View>

      <View
        style={
          styles.activityText
        }
      >
        <Text
          style={[
            styles.choiceLabel,
            {
              color:
                props.textColor,
            },
          ]}
        >
          {props.label}
        </Text>

        {props.detail ? (
          <Text
            style={[
              styles.choiceDetail,
              {
                color:
                  props.mutedColor,
              },
            ]}
          >
            {props.detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Choice(
  props: {
    selected: boolean;
    label: string;
    detail?: string;
    compact?: boolean;
    onPress: () => void;
    textColor: string;
    mutedColor: string;
    borderColor: string;
    primaryColor: string;
    surfaceColor: string;
  },
) {
  return (
    <Pressable
      onPress={
        props.onPress
      }
      style={[
        styles.choice,
        props.compact &&
          styles.choiceCompact,
        {
          backgroundColor:
            props.surfaceColor,

          borderColor:
            props.selected
              ? props.primaryColor
              : props.borderColor,
        },
      ]}
    >
      <View
        style={[
          styles.radio,
          {
            borderColor:
              props.selected
                ? props.primaryColor
                : props.borderColor,
          },
        ]}
      >
        {props.selected ? (
          <View
            style={[
              styles.radioDot,
              {
                backgroundColor:
                  props.primaryColor,
              },
            ]}
          />
        ) : null}
      </View>

      <View
        style={{
          flex: 1,
        }}
      >
        <Text
          style={[
            styles.choiceLabel,
            {
              color:
                props.textColor,
            },
          ]}
        >
          {props.label}
        </Text>

        {props.detail ? (
          <Text
            style={[
              styles.choiceDetail,
              {
                color:
                  props.mutedColor,
              },
            ]}
          >
            {props.detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles =
  StyleSheet.create({
    screen: {
      flex: 1,
    },

    loadingScreen: {
      flex: 1,
      alignItems:
        'center',
      justifyContent:
        'center',
      gap: 12,
    },

    header: {
      minHeight: 64,
      paddingHorizontal: 16,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
    },

    back: {
      width: 42,
      fontSize: 15,
      fontWeight: '700',
    },

    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
    },

    content: {
      padding: 16,
      paddingBottom: 48,
    },

    intro: {
      fontSize: 14,
      lineHeight: 21,
      marginBottom: 16,
    },

    errorCard: {
      borderWidth: 1,
      borderRadius: 14,
      padding: 14,
      marginBottom: 16,
    },

    section: {
      marginBottom: 24,
      gap: 10,
    },

    sectionTitle: {
      fontSize: 17,
      fontWeight: '800',
    },

    wrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },

    choice: {
      width: '100%',
      minHeight: 54,
      borderWidth: 1.5,
      borderRadius: 14,
      padding: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },

    choiceCompact: {
      width: 'auto',
      minWidth: 90,
      flexGrow: 1,
      flexBasis: '45%',
    },

    activityList: {
      width: '100%',
      gap: 8,
    },

    activityRow: {
      width: '100%',
      minHeight: 52,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },

    activityText: {
      flex: 1,
      minWidth: 0,
    },

    checkbox: {
      width: 22,
      height: 22,
      borderWidth: 2,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },

    checkmark: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '900',
      lineHeight: 16,
    },

    radio: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },

    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },

    choiceLabel: {
      fontSize: 14,
      fontWeight: '700',
    },

    choiceDetail: {
      marginTop: 3,
      fontSize: 12,
      lineHeight: 17,
    },

    input: {
      minHeight: 48,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 13,
      paddingVertical: 10,
      fontSize: 15,
    },

    timeRow: {
      flexDirection: 'row',
      gap: 12,
    },

    timeField: {
      flex: 1,
    },

    fieldLabel: {
      fontSize: 12,
      marginBottom: 6,
      fontWeight: '700',
    },

    help: {
      marginTop: 5,
      fontSize: 12,
      lineHeight: 18,
    },

    infoCard: {
      borderWidth: 1,
      borderRadius: 14,
      padding: 14,
    },

    infoTitle: {
      fontSize: 15,
      fontWeight: '800',
    },

    infoBody: {
      marginTop: 5,
      fontSize: 13,
      lineHeight: 19,
    },

    notes: {
      minHeight: 96,
      textAlignVertical:
        'top',
    },

    secondaryButton: {
      minHeight: 50,
      borderWidth: 1.5,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      marginBottom: 12,
    },

    secondaryButtonText: {
      fontSize: 15,
      fontWeight: '800',
    },

    quoteCard: {
      borderWidth: 1,
      borderRadius: 16,
      padding: 16,
      marginBottom: 16,
    },

    quoteLabel: {
      fontSize: 12,
      fontWeight: '700',
    },

    quoteAmount: {
      marginTop: 4,
      fontSize: 25,
      fontWeight: '900',
    },

    submitButton: {
      minHeight: 52,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },

    submitButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },

    footerNote: {
      marginTop: 12,
      fontSize: 12,
      lineHeight: 18,
      textAlign: 'center',
    },
  
  actionErrorCard: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },

  actionErrorText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
});
