'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  StaffShell,
} from '@/components/staff-shell';

import {
  StatusBadge,
} from '@/components/status-badge';

import {
  CaretakerProfilePhotoPanel,
} from '@/components/caretaker-profile-photo-panel';

import {
  missingCaretakerPhotos,
} from '@/lib/direct-caretaker-api';

type MissingPhotoCaretaker = {
  id: string;
  publicCode: string;
  operationalStatus: string;
  availabilityStatus: string;
  rating: number;
  totalJobs: number;
  yearsOfExperience?: number | null;
  residentialLocation?: string | null;
  registeredAt?: string | null;
  user?: {
    firstName?: string | null;
    lastName?: string | null;
    phone?: string | null;
    email?: string | null;
    status?: string | null;
  };
  services?: Array<{
    serviceType: string;
  }>;
  languages?: Array<{
    languageCode: string;
    languageName: string;
  }>;
};

function label(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(
      /\b\w/g,
      character =>
        character.toUpperCase(),
    );
}

export default function CaretakersMissingPhotosPage() {
  const [rows, setRows] =
    useState<MissingPhotoCaretaker[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const load =
    useCallback(async () => {
      setLoading(true);
      setError('');

      try {
        const response =
          await missingCaretakerPhotos();

        setRows(
          response?.data ?? [],
        );
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load caretakers without profile photos.',
        );
      } finally {
        setLoading(false);
      }
    }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <StaffShell
      title="Caretakers without profile photos"
      subtitle="Photo follow-up is separate from caretaker activation. Managers and administrators can add photos here when they become available."
    >
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              Photo follow-up queue
            </h2>
            <p className="muted">
              Caretakers may be activated without a photo. This queue keeps missing photos visible until staff adds one.
            </p>
          </div>

          <span className="count-pill">
            {rows.length}
          </span>
        </div>

        {loading ? (
          <p>
            Loading...
          </p>
        ) : error ? (
          <p role="alert">
            {error}
          </p>
        ) : rows.length === 0 ? (
          <p className="muted">
            Every registered caretaker currently has a profile photo.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gap: 18,
              marginTop: 18,
            }}
          >
            {rows.map(
              caretaker => (
                <article
                  className="panel"
                  key={caretaker.id}
                  style={{
                    margin: 0,
                  }}
                >
                  <div className="panel-heading">
                    <div>
                      <h3>
                        {caretaker.publicCode}
                        {' · '}
                        {[
                          caretaker.user?.firstName,
                          caretaker.user?.lastName,
                        ]
                          .filter(Boolean)
                          .join(' ') ||
                          'Caretaker'}
                      </h3>

                      <p className="muted">
                        {caretaker.user?.phone ??
                          'No phone'}
                        {' · '}
                        {caretaker.user?.email ??
                          'No email'}
                      </p>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <StatusBadge
                        value={
                          caretaker.operationalStatus
                        }
                      />
                      <StatusBadge
                        value={
                          caretaker.availabilityStatus
                        }
                      />
                    </div>
                  </div>

                  <div className="detail-grid">
                    <div className="detail-item">
                      <span>
                        Location
                      </span>
                      <strong>
                        {caretaker.residentialLocation ||
                          'Not added'}
                      </strong>
                    </div>

                    <div className="detail-item">
                      <span>
                        Experience
                      </span>
                      <strong>
                        {caretaker.yearsOfExperience ??
                          0}{' '}
                        years
                      </strong>
                    </div>

                    <div className="detail-item">
                      <span>
                        Jobs
                      </span>
                      <strong>
                        {caretaker.totalJobs ??
                          0}
                      </strong>
                    </div>

                    <div className="detail-item">
                      <span>
                        Rating
                      </span>
                      <strong>
                        {Number(
                          caretaker.rating ??
                          0,
                        ).toFixed(1)}
                      </strong>
                    </div>
                  </div>

                  <p className="muted">
                    Services:{' '}
                    {(caretaker.services ?? [])
                      .map(item =>
                        label(
                          item.serviceType,
                        ),
                      )
                      .join(', ') ||
                      'Not added'}
                  </p>

                  <p className="muted">
                    Languages:{' '}
                    {(caretaker.languages ?? [])
                      .map(item =>
                        item.languageName,
                      )
                      .join(', ') ||
                      'Not added'}
                  </p>

                  <div
                    style={{
                      marginBottom: 16,
                    }}
                  >
                    <Link
                      className="button"
                      href={
                        `/caretakers/${caretaker.id}`
                      }
                    >
                      Edit full caretaker information
                    </Link>
                  </div>

                  <CaretakerProfilePhotoPanel
                    caretakerId={
                      caretaker.id
                    }
                    operationalStatus={
                      caretaker.operationalStatus
                    }
                    onChanged={load}
                  />
                </article>
              ),
            )}
          </div>
        )}
      </section>
    </StaffShell>
  );
}
