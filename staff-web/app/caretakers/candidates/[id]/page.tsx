'use client';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';
import {
  useParams,
} from 'next/navigation';

import {
  StaffShell,
} from '@/components/staff-shell';
import {
  CaretakerIntakeNav,
} from '@/components/caretaker-intake-nav';
import {
  CompanyAgreementPanel,
} from '@/components/company-agreement-panel';
import {
  caretakerIntakeApi,
} from '@/lib/caretaker-intake-api';

const SERVICES = [
  'BABY_CARE',
  'ELDERLY_CARE',
  'SPECIAL_NEEDS_CARE',
  'HOME_CARE',
];

function label(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(
      /\b\w/g,
      (character) =>
        character.toUpperCase(),
    );
}

export default function CandidateDetailPage() {
  const params =
    useParams<{
      id: string;
    }>();

  const id =
    params.id;

  const [
    candidate,
    setCandidate,
  ] =
    useState<any>(
      null,
    );

  const [
    readiness,
    setReadiness,
  ] =
    useState<any>(
      null,
    );

  const [
    services,
    setServices,
  ] =
    useState<string[]>(
      [],
    );

  const [
    busy,
    setBusy,
  ] =
    useState(false);

  const [
    error,
    setError,
  ] =
    useState('');

  const load =
    useCallback(
      async () => {
        setError('');

        try {
          const result =
            await caretakerIntakeApi.getCandidate(
              id,
            );

          setCandidate(
            result.data,
          );

          setReadiness(
            result.readiness,
          );

          setServices(
            (
              result.data
                ?.serviceEligibilities ??
              []
            ).map(
              (
                item: any,
              ) =>
                item.serviceType,
            ),
          );
        } catch (
          error
        ) {
          setError(
            error instanceof
              Error
              ? error.message
              : 'Failed to load candidate',
          );
        }
      },
      [
        id,
      ],
    );

  useEffect(
    () => {
      void load();
    },
    [
      load,
    ],
  );

  async function saveServices() {
    setBusy(
      true,
    );

    setError(
      '',
    );

    try {
      await caretakerIntakeApi.setServices(
        id,
        services,
      );

      await load();
    } catch (
      error
    ) {
      setError(
        error instanceof
          Error
          ? error.message
          : 'Failed to save services',
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  async function register() {
    if (
      !confirm(
        'Register this candidate as a Caretake caretaker and send activation instructions?',
      )
    ) {
      return;
    }

    setBusy(
      true,
    );

    setError(
      '',
    );

    try {
      const result =
        await caretakerIntakeApi.registerCandidate(
          id,
        );

      alert(
        `Registered successfully. Caretaker number: ${result.data.publicCode}`,
      );

      await load();
    } catch (
      error
    ) {
      setError(
        error instanceof
          Error
          ? error.message
          : 'Registration failed',
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  function toggleService(
    service: string,
  ) {
    setServices(
      (
        current,
      ) =>
        current.includes(
          service,
        )
          ? current.filter(
              (
                item,
              ) =>
                item !==
                service,
            )
          : [
              ...current,
              service,
            ],
    );
  }

  return (
    <StaffShell
      title="Candidate Profile"
      subtitle="Review registration readiness before creating the caretaker account."
    >
      <CaretakerIntakeNav />

      {error ? (
        <p
          style={{
            color:
              'crimson',
          }}
        >
          {error}
        </p>
      ) : null}

      {!candidate ? (
        <p>
          Loading
          candidate…
        </p>
      ) : (
        <div
          style={{
            display:
              'grid',
            gap:
              16,
          }}
        >
          <section
            style={{
              border:
                '1px solid #e5e7eb',
              borderRadius:
                10,
              padding:
                16,
            }}
          >
            <h3
              style={{
                marginTop:
                  0,
              }}
            >
              {
                candidate.firstName
              }{' '}
              {
                candidate.lastName
              }
            </h3>

            <p>
              <strong>
                Interview
                reference:
              </strong>{' '}
              {
                candidate.interviewReference
              }
            </p>

            <p>
              <strong>
                Interview
                date:
              </strong>{' '}
              {new Date(
                candidate.interviewAt,
              ).toLocaleDateString()}
            </p>

            <p>
              <strong>
                Phone:
              </strong>{' '}
              {
                candidate.phone
              }
            </p>

            <p>
              <strong>
                Email:
              </strong>{' '}
              {
                candidate.email ||
                'Missing'
              }
            </p>

            <p>
              <strong>
                Candidate
                status:
              </strong>{' '}
              {label(
                candidate.status,
              )}
            </p>

            <p>
              <strong>
                Duplicate
                review:
              </strong>{' '}
              {label(
                candidate.duplicateReviewStatus,
              )}
            </p>
          </section>

          <section
            style={{
              border:
                '1px solid #e5e7eb',
              borderRadius:
                10,
              padding:
                16,
            }}
          >
            <h3
              style={{
                marginTop:
                  0,
              }}
            >
              Approved
              Services
            </h3>

            <div
              style={{
                display:
                  'flex',
                gap:
                  12,
                flexWrap:
                  'wrap',
              }}
            >
              {SERVICES.map(
                (
                  service,
                ) => (
                  <label
                    key={
                      service
                    }
                  >
                    <input
                      type="checkbox"
                      checked={services.includes(
                        service,
                      )}
                      onChange={() =>
                        toggleService(
                          service,
                        )
                      }
                    />{' '}
                    {label(
                      service,
                    )}
                  </label>
                ),
              )}
            </div>

            <button
              type="button"
              disabled={
                busy ||
                services.length ===
                  0
              }
              onClick={
                saveServices
              }
              style={{
                marginTop:
                  12,
              }}
            >
              {busy
                ? 'Saving…'
                : 'Save Services'}
            </button>
          </section>

          <CompanyAgreementPanel
            candidateId={
              id
            }
            onChanged={
              load
            }
          />

          <section
            style={{
              border:
                '1px solid #e5e7eb',
              borderRadius:
                10,
              padding:
                16,
            }}
          >
            <h3
              style={{
                marginTop:
                  0,
              }}
            >
              Readiness
            </h3>

            <p>
              {readiness?.ready
                ? 'Ready to register'
                : `${readiness?.completed ?? 0}/${readiness?.required ?? 0} checks complete`}
            </p>

            {(
              readiness?.blockers ??
              []
            ).length >
            0 ? (
              <ul>
                {readiness.blockers.map(
                  (
                    blocker: any,
                  ) => (
                    <li
                      key={
                        blocker.code
                      }
                    >
                      <strong>
                        {label(
                          blocker.code,
                        )}
                        :
                      </strong>{' '}
                      {
                        blocker.message
                      }
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <p>
                No
                blockers.
              </p>
            )}

            <button
              type="button"
              disabled={
                busy ||
                !readiness?.ready ||
                candidate.status ===
                  'REGISTERED'
              }
              onClick={
                register
              }
            >
              {candidate.status ===
              'REGISTERED'
                ? 'Already Registered'
                : busy
                  ? 'Registering…'
                  : 'Register Caretaker'}
            </button>
          </section>
        </div>
      )}
    </StaffShell>
  );
}