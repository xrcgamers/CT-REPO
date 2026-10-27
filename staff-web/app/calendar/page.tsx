'use client';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  OperationsCalendar,
  type StaffCalendarEvent,
} from '@/components/operations-calendar';

import {
  StaffShell,
} from '@/components/staff-shell';

import {
  apiFetch,
} from '@/lib/api';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type Booking = {
  id: string;
  publicCode: string;
  serviceType?: string;
  status: string;
  requestedStartAt: string;
  requestedDurationMinutes?: number;

  client?: {
    firstName?: string;
    lastName?: string;
  } | null;

  assignments?: Array<{
    status?: string;

    caretaker?: {
      publicCode?: string;

      user?: {
        firstName?: string;
        lastName?: string;
      } | null;
    } | null;
  }>;
};

type LiveSession = {
  id: string;
  publicCode: string;
  status: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;

  booking?: {
    id?: string;
    publicCode?: string;
    serviceType?: string;

    client?: {
      firstName?: string;
      lastName?: string;
    } | null;
  } | null;

  caretaker?: {
    publicCode?: string;

    user?: {
      firstName?: string;
      lastName?: string;
    } | null;
  } | null;
};

type ContractSession = {
  id: string;
  status: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;

  assignedCaretaker?: {
    publicCode?: string;

    user?: {
      firstName?: string;
      lastName?: string;
    } | null;
  } | null;
};

type Contract = {
  id: string;
  publicCode?: string;
  serviceType?: string;
  recipientName?: string;

  client?: {
    firstName?: string;
    lastName?: string;
  } | null;

  primaryCaretaker?: {
    publicCode?: string;

    user?: {
      firstName?: string;
      lastName?: string;
    } | null;
  } | null;

  sessions?: ContractSession[];
};

type ReliefSession = {
  id: string;
  status?: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;

  contractId?: string;

  contract?: {
    id?: string;
    publicCode?: string;
    serviceType?: string;
    recipientName?: string;
  } | null;

  assignedCaretaker?: {
    publicCode?: string;

    user?: {
      firstName?: string;
      lastName?: string;
    } | null;
  } | null;
};

function fullName(
  user?:
    | {
        firstName?: string;
        lastName?: string;
      }
    | null,
) {
  return [
    user?.firstName,
    user?.lastName,
  ]
    .filter(
      Boolean,
    )
    .join(' ')
    .trim();
}

function addMinutes(
  iso: string,
  minutes?: number,
) {
  if (
    !minutes ||
    !Number.isFinite(
      minutes,
    )
  ) {
    return null;
  }

  const date =
    new Date(iso);

  date.setMinutes(
    date.getMinutes() +
      minutes,
  );

  return date.toISOString();
}

function activeCaretaker(
  booking:
    Booking,
) {
  const assignment =
    booking.assignments?.find(
      item =>
        [
          'ACTIVE',
          'ACCEPTED',
          'CONFIRMED',
        ].includes(
          String(
            item.status,
          ),
        ),
    ) ??
    booking.assignments?.[0];

  return (
    fullName(
      assignment
        ?.caretaker
        ?.user,
    ) ||
    assignment
      ?.caretaker
      ?.publicCode ||
    ''
  );
}

function normalizePayload<T>(
  payload:
    ApiEnvelope<T[]> |
    T[] |
    null |
    undefined,
) {
  if (
    Array.isArray(
      payload,
    )
  ) {
    return payload;
  }

  if (
    payload &&
    Array.isArray(
      payload.data,
    )
  ) {
    return payload.data;
  }

  return [];
}

export default function StaffCalendarPage() {
  const [
    events,
    setEvents,
  ] =
    useState<
      StaffCalendarEvent[]
    >([]);

  const [
    loading,
    setLoading,
  ] =
    useState(
      true,
    );

  const [
    warnings,
    setWarnings,
  ] =
    useState<
      string[]
    >([]);

  const load =
    useCallback(
      async () => {
        setLoading(
          true,
        );

        setWarnings(
          [],
        );

        const [
          bookingResult,
          liveResult,
          contractResult,
          reliefResult,
        ] =
          await Promise.allSettled([
            apiFetch<
              ApiEnvelope<
                Booking[]
              >
            >(
              '/staff/bookings?limit=50',
            ),

            apiFetch<
              ApiEnvelope<
                LiveSession[]
              >
            >(
              '/staff/live-operations',
            ),

            apiFetch<
              ApiEnvelope<
                Contract[]
              >
            >(
              '/staff/contracts',
            ),

            apiFetch<
              ApiEnvelope<
                ReliefSession[]
              >
            >(
              '/staff/contracts/relief-needed',
            ),
          ]);

        const next:
          StaffCalendarEvent[] =
          [];

        const notes:
          string[] = [];

        if (
          bookingResult.status ===
          'fulfilled'
        ) {
          const rows =
            normalizePayload(
              bookingResult.value,
            );

          for (
            const booking
            of rows
          ) {
            next.push({
              id:
                booking.id,

              source:
                'BOOKING',

              publicCode:
                booking.publicCode,

              scheduledStartAt:
                booking.requestedStartAt,

              scheduledEndAt:
                addMinutes(
                  booking.requestedStartAt,
                  booking.requestedDurationMinutes,
                ),

              serviceType:
                booking.serviceType,

              status:
                booking.status,

              clientName:
                fullName(
                  booking.client,
                ),

              caretakerName:
                activeCaretaker(
                  booking,
                ),

              href:
                '/bookings/' +
                encodeURIComponent(
                  booking.id,
                ),
            });
          }
        } else {
          notes.push(
            'Booking schedule could not be loaded.',
          );
        }

        if (
          liveResult.status ===
          'fulfilled'
        ) {
          const rows =
            normalizePayload(
              liveResult.value,
            );

          for (
            const session
            of rows
          ) {
            next.push({
              id:
                session.id,

              source:
                'LIVE_SESSION',

              publicCode:
                session.publicCode,

              scheduledStartAt:
                session.scheduledStartAt,

              scheduledEndAt:
                session.scheduledEndAt,

              serviceType:
                session.booking
                  ?.serviceType,

              status:
                session.status,

              clientName:
                fullName(
                  session.booking
                    ?.client,
                ),

              caretakerName:
                fullName(
                  session.caretaker
                    ?.user,
                ) ||
                session.caretaker
                  ?.publicCode ||
                '',

              href:
                '/live-operations/' +
                encodeURIComponent(
                  session.id,
                ),
            });
          }
        } else {
          notes.push(
            'Live-session schedule could not be loaded.',
          );
        }

        if (
          contractResult.status ===
          'fulfilled'
        ) {
          const contracts =
            normalizePayload(
              contractResult.value,
            );

          for (
            const contract
            of contracts
          ) {
            for (
              const session
              of contract.sessions ??
              []
            ) {
              next.push({
                id:
                  session.id,

                source:
                  'CONTRACT_SESSION',

                publicCode:
                  contract.publicCode
                    ? contract.publicCode +
                      ' · ' +
                      session.id.slice(
                        -6,
                      )
                    : session.id,

                scheduledStartAt:
                  session.scheduledStartAt,

                scheduledEndAt:
                  session.scheduledEndAt,

                serviceType:
                  contract.serviceType,

                status:
                  session.status,

                clientName:
                  fullName(
                    contract.client,
                  ) ||
                  contract.recipientName ||
                  '',

                caretakerName:
                  fullName(
                    session
                      .assignedCaretaker
                      ?.user,
                  ) ||
                  session
                    .assignedCaretaker
                    ?.publicCode ||
                  fullName(
                    contract
                      .primaryCaretaker
                      ?.user,
                  ) ||
                  contract
                    .primaryCaretaker
                    ?.publicCode ||
                  '',

                contractCode:
                  contract.publicCode,

                href:
                  '/contracts/' +
                  encodeURIComponent(
                    contract.id,
                  ),
              });
            }
          }
        } else {
          notes.push(
            'General contract schedule could not be loaded.',
          );
        }

        /*
         * Relief-needed is an operational contract-session
         * feed. It supplements /staff/contracts and is
         * de-duplicated below.
         */
        if (
          reliefResult.status ===
          'fulfilled'
        ) {
          const rows =
            normalizePayload(
              reliefResult.value,
            );

          for (
            const session
            of rows
          ) {
            const contractId =
              session.contract
                ?.id ??
              session.contractId;

            next.push({
              id:
                session.id,

              source:
                'CONTRACT_SESSION',

              publicCode:
                session.contract
                  ?.publicCode
                  ? session.contract
                      .publicCode +
                    ' · Relief'
                  : 'Contract relief',

              scheduledStartAt:
                session.scheduledStartAt,

              scheduledEndAt:
                session.scheduledEndAt,

              serviceType:
                session.contract
                  ?.serviceType,

              status:
                session.status ??
                'RELIEF_REQUESTED',

              clientName:
                session.contract
                  ?.recipientName ??
                '',

              caretakerName:
                fullName(
                  session
                    .assignedCaretaker
                    ?.user,
                ) ||
                session
                  .assignedCaretaker
                  ?.publicCode ||
                '',

              contractCode:
                session.contract
                  ?.publicCode,

              href:
                contractId
                  ? '/contracts/' +
                    encodeURIComponent(
                      contractId,
                    )
                  : '/contracts',
            });
          }
        }

        const unique =
          new Map<
            string,
            StaffCalendarEvent
          >();

        for (
          const event
          of next
        ) {
          const key =
            event.source +
            ':' +
            event.id;

          /*
           * Prefer a live session over an ordinary booking
           * only when they are naturally separate records;
           * contract-session duplicates from the relief feed
           * collapse here.
           */
          unique.set(
            key,
            event,
          );
        }

        setEvents(
          Array.from(
            unique.values(),
          ),
        );

        setWarnings(
          notes,
        );

        setLoading(
          false,
        );
      },
      [],
    );

  useEffect(
    () => {
      void load();
    },
    [
      load,
    ],
  );

  return (
    <StaffShell
      title="Care calendar"
      subtitle="Bookings, live care and recurring contract sessions in one operational schedule."
    >
      {warnings.length >
      0 ? (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <strong>
            Some schedule feeds are temporarily unavailable.
          </strong>

          <ul className="mt-1 list-disc pl-5">
            {warnings.map(
              warning => (
                <li
                  key={
                    warning
                  }
                >
                  {warning}
                </li>
              ),
            )}
          </ul>

          <button
            type="button"
            onClick={() =>
              void load()
            }
            className="mt-2 font-extrabold text-amber-900 underline underline-offset-2"
          >
            Retry schedule feeds
          </button>
        </div>
      ) : null}

      <OperationsCalendar
        events={
          events
        }
        loading={
          loading
        }
      />
    </StaffShell>
  );
}
