'use client';

import Link from 'next/link';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

import { StaffShell } from '@/components/staff-shell';
import { CaretakerIntakeNav } from '@/components/caretaker-intake-nav';
import { CompanyAgreementPanel } from '@/components/company-agreement-panel';
import { CaretakerProfilePhotoPanel } from '@/components/caretaker-profile-photo-panel';
import { caretakerIntakeApi } from '@/lib/caretaker-intake-api';
import { getStaffSession } from '@/lib/auth';

const SERVICES = ['BABY_CARE', 'ELDERLY_CARE', 'SPECIAL_NEEDS_CARE', 'HOME_CARE'];

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

type Draft = { status: string; reference: string; notes: string };

export default function CandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [candidate, setCandidate] = useState<any>(null);
  const [readiness, setReadiness] = useState<any>(null);
  const [v2Readiness, setV2Readiness] = useState<any>(null);
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [registration, setRegistration] = useState({
    nationality: '',
    emergencyContact: '',
    emergencyPhone: '',
    nationalIdNumber: '',
    tinNumber: '',
    professionalBio: '',
    internalNotes: '',
  });

  const canOverride =
    getStaffSession()?.user.permissions?.includes('CT_OVERRIDE') ?? false;

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await caretakerIntakeApi.getCandidate(id);
      setCandidate(result.data);
      setReadiness(result.readiness);
      setV2Readiness(result.v2Readiness);
      setDefinitions(Array.isArray(result.requirementDefinitions) ? result.requirementDefinitions : []);

      const requested = result.data?.requestedServices ?? [];
      setServices(
        (requested.length ? requested : result.data?.serviceEligibilities ?? [])
          .map((item: any) => item.serviceType),
      );

      const next: Record<string, Draft> = {};
      for (const item of result.data?.reviewCycles?.[0]?.assessments ?? []) {
        const key = `${item.requirement.code}:${item.serviceType ?? 'CORE'}`;
        next[key] = {
          status: item.status ?? 'PENDING',
          reference: item.reference ?? '',
          notes: item.notes ?? '',
        };
      }
      setDrafts(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load candidate');
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const isV2 =
    (candidate?.requestedServices?.length ?? 0) > 0 ||
    (candidate?.reviewCycles?.length ?? 0) > 0 ||
    ['DRAFT', 'IN_REVIEW', 'READY_FOR_DECISION', 'ACCEPTED', 'REJECTED'].includes(candidate?.status);

  const cycle = candidate?.reviewCycles?.[0] ?? null;
  const requestedServices: string[] =
    candidate?.requestedServices?.map((item: any) => item.serviceType) ?? [];

  function patchDraft(key: string, patch: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [key]: {
        status: current[key]?.status ?? 'PENDING',
        reference: current[key]?.reference ?? '',
        notes: current[key]?.notes ?? '',
        ...patch,
      },
    }));
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  async function saveServices() {
    await run(() => caretakerIntakeApi.setServices(id, services), 'Failed to save services');
  }

  async function registerLegacy() {
    if (!confirm('Register this candidate as a CareTake caretaker? A profile photo must be added before activation instructions are sent.')) return;
    await run(async () => {
      const result = await caretakerIntakeApi.registerCandidate(id);
      alert(`Caretaker account created. Add the profile photo before activation. Caretaker number: ${result.data.publicCode}`);
    }, 'Registration failed');
  }

  async function saveAssessment(definition: any, serviceType?: string) {
    const key = `${definition.code}:${serviceType ?? 'CORE'}`;
    const draft = drafts[key] ?? { status: 'PENDING', reference: '', notes: '' };
    await run(
      () => caretakerIntakeApi.assessV2Requirement(id, definition.code, {
        status: draft.status,
        serviceType,
        reference: draft.reference.trim() || undefined,
        notes: draft.notes.trim() || undefined,
      }),
      'Failed to save assessment',
    );
  }

  async function acceptCandidate() {
    if (!confirm('Accept this candidate and create the caretaker account? Add the mandatory profile photo before sending activation.')) return;
    await run(async () => {
      const body = Object.fromEntries(
        Object.entries(registration)
          .map(([key, value]) => [key, value.trim()])
          .filter(([, value]) => Boolean(value)),
      );
      const result = await caretakerIntakeApi.acceptV2Candidate(id, body);
      alert(
        result.data?.activationDelivery === 'FAILED'
          ? `Caretaker ${result.data.publicCode} was registered, but activation email delivery failed. Use Resend Activation.`
          : `Caretaker account created. Add the profile photo before activation. Caretaker number: ${result.data.publicCode}`,
      );
    }, 'Candidate acceptance failed');
  }

  async function clearDuplicateReview() {
    const reason = prompt(
      'Why are you confirming this is a different person? This reason is saved in the audit log.',
    )?.trim();
    if (!reason) return;
    if (!confirm('Confirm that this candidate is a different person from the possible duplicate?')) return;
    await run(
      () => caretakerIntakeApi.clearDuplicateReview(id, reason),
      'Failed to clear duplicate review',
    );
  }

  async function rejectCandidate() {
    const reason = prompt('Reason for rejecting this candidate?')?.trim();
    if (!reason) return;
    await run(() => caretakerIntakeApi.rejectV2Candidate(id, reason), 'Failed to reject candidate');
  }

  async function grantOverride(serviceType: string, requirementCode?: string) {
    const reason = prompt(`Reason for overriding ${label(serviceType)} eligibility?`)?.trim();
    if (!reason) return;
    await run(
      () => caretakerIntakeApi.grantV2Override(id, { serviceType, requirementCode, reason }),
      'Failed to grant override',
    );
  }

  async function revokeOverride(overrideId: string) {
    const reason = prompt('Reason for revoking this override?')?.trim();
    if (!reason) return;
    await run(
      () => caretakerIntakeApi.revokeV2Override(id, overrideId, reason),
      'Failed to revoke override',
    );
  }

  function toggleService(service: string) {
    setServices((current) =>
      current.includes(service) ? current.filter((x) => x !== service) : [...current, service],
    );
  }

  return (
    <StaffShell title="Candidate Profile" subtitle="Review recruitment evidence, eligibility and caretaker activation.">
      <CaretakerIntakeNav />
      {error ? <p style={{ color: 'crimson' }}>{error}</p> : null}

      {!candidate ? <p>Loading candidate...</p> : (
        <div style={{ display: 'grid', gap: 16 }}>
          <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>{candidate.firstName} {candidate.lastName}</h3>
            <p><strong>Interview reference:</strong> {candidate.interviewReference}</p>
            <p><strong>Interview date:</strong> {new Date(candidate.interviewAt).toLocaleDateString()}</p>
            <p><strong>Phone:</strong> {candidate.phone}</p>
            <p><strong>Email:</strong> {candidate.email || 'Missing'}</p>
            <p><strong>Candidate status:</strong> {label(candidate.status)}</p>
            <p><strong>Duplicate review:</strong> {label(candidate.duplicateReviewStatus)}</p>
            {candidate.duplicateReviewStatus === 'POSSIBLE_DUPLICATE' ? (
              <div style={{ marginTop: 12, padding: 12, border: '1px solid #f59e0b', borderRadius: 8 }}>
                <strong>Possible duplicate requires review</strong>
                <p>
                  Confirm this is a different person only after comparing the candidate records.
                  Your reason is recorded in the audit log.
                </p>
                <button disabled={busy} onClick={() => void clearDuplicateReview()}>
                  Confirm Different Person
                </button>
              </div>
            ) : null}
          </section>

          {isV2 ? (
            <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
              <h3 style={{ marginTop: 0 }}>Services to assess</h3>
              <p>{requestedServices.length ? requestedServices.map(label).join(', ') : 'No requested services recorded.'}</p>
              <p>These are review inputs. Final approved services are created by the backend on acceptance.</p>
            </section>
          ) : (
            <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
              <h3 style={{ marginTop: 0 }}>Approved Services (legacy candidate)</h3>
              {SERVICES.map((service) => (
                <label key={service} style={{ marginRight: 12 }}>
                  <input type="checkbox" checked={services.includes(service)} onChange={() => toggleService(service)} /> {label(service)}
                </label>
              ))}
              <div><button disabled={busy || !services.length} onClick={saveServices}>Save Services</button></div>
            </section>
          )}

          <CompanyAgreementPanel candidateId={id} onChanged={load} />

          {candidate.status === 'REGISTERED' &&
          candidate.convertedCaretaker?.id && (
            <CaretakerProfilePhotoPanel
              caretakerId={
                candidate.convertedCaretaker.id
              }
              operationalStatus={
                candidate.convertedCaretaker.operationalStatus
              }
              onChanged={
                load
              }
            />
          )}

          {isV2 ? (
            <>
              <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
                <h3 style={{ marginTop: 0 }}>Candidate v2 Review</h3>
                {!cycle ? (
                  <>
                    <p>No formal review cycle has been opened.</p>
                    <button
                      disabled={busy || candidate.status === 'REGISTERED'}
                      onClick={() => run(() => caretakerIntakeApi.startV2Review(id), 'Failed to start review')}
                    >
                      Start Review
                    </button>
                  </>
                ) : (
                  <>
                    <p><strong>Cycle:</strong> {cycle.cycleNumber} &middot; <strong>Status:</strong> {label(cycle.status)}</p>
                    {definitions.map((definition: any) => {
                      const scopes = definition.scope === 'CORE' ? [undefined] : requestedServices;
                      return (
                        <div key={definition.id} style={{ marginTop: 18 }}>
                          <strong>{definition.label}</strong>
                          {definition.description ? <p>{definition.description}</p> : null}
                          {definition.nonOverridable ? <p>Required - cannot be overridden.</p> : null}
                          {scopes.map((serviceType) => {
                            const key = `${definition.code}:${serviceType ?? 'CORE'}`;
                            const draft = drafts[key] ?? { status: 'PENDING', reference: '', notes: '' };
                            const locked = ['ACCEPTED', 'REJECTED'].includes(cycle.status);
                            return (
                              <div key={key} style={{ display: 'grid', gap: 8, padding: 12, marginTop: 8, border: '1px solid #e5e7eb', borderRadius: 8 }}>
                                <strong>{serviceType ? label(serviceType) : 'Candidate-wide'}</strong>
                                <select disabled={busy || locked} value={draft.status} onChange={(e) => patchDraft(key, { status: e.target.value })}>
                                  <option value="PENDING">Pending</option>
                                  <option value="PASSED">Passed</option>
                                  <option value="FAILED">Failed</option>
                                  {!definition.nonOverridable ? <option value="NOT_APPLICABLE">Not applicable</option> : null}
                                </select>
                                <input
                                  disabled={busy || locked}
                                  placeholder="Reference / evidence ID (optional)"
                                  value={draft.reference}
                                  onChange={(e) => patchDraft(key, { reference: e.target.value })}
                                />
                                <textarea
                                  disabled={busy || locked}
                                  placeholder="Assessment notes (optional)"
                                  value={draft.notes}
                                  onChange={(e) => patchDraft(key, { notes: e.target.value })}
                                />
                                <button disabled={busy || locked} onClick={() => saveAssessment(definition, serviceType)}>Save Assessment</button>
                                {canOverride && serviceType && !definition.nonOverridable && draft.status === 'FAILED' && !locked ? (
                                  <button disabled={busy} onClick={() => grantOverride(serviceType, definition.code)}>
                                    Override This Requirement
                                  </button>
                                ) : null}
                              
                  {candidate.status === 'REGISTERED' &&
                  candidate.convertedCaretaker?.id ? (
                    <Link
                      href={`/caretakers/${candidate.convertedCaretaker.id}`}
                      className="primary-button"
                    >
                      Open Registered Caretaker
                    </Link>
                  ) : null}
</div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </>
                )}
              </section>

              <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
                <h3 style={{ marginTop: 0 }}>Registration details</h3>
                <p>Optional profile details copied into the caretaker account on acceptance.</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  {[
                    ['nationality', 'Nationality'],
                    ['emergencyContact', 'Emergency contact name'],
                    ['emergencyPhone', 'Emergency contact phone'],
                    ['nationalIdNumber', 'National ID number'],
                    ['tinNumber', 'TIN number'],
                  ].map(([key, placeholder]) => (
                    <input
                      key={key}
                      disabled={busy || candidate.status === 'REGISTERED'}
                      placeholder={placeholder}
                      value={(registration as any)[key]}
                      onChange={(e) => setRegistration((current) => ({ ...current, [key]: e.target.value }))}
                    />
                  ))}
                  <textarea
                    disabled={busy || candidate.status === 'REGISTERED'}
                    placeholder="Professional bio (optional)"
                    value={registration.professionalBio}
                    onChange={(e) => setRegistration((current) => ({ ...current, professionalBio: e.target.value }))}
                  />
                  <textarea
                    disabled={busy || candidate.status === 'REGISTERED'}
                    placeholder="Internal registration notes (optional)"
                    value={registration.internalNotes}
                    onChange={(e) => setRegistration((current) => ({ ...current, internalNotes: e.target.value }))}
                  />
                </div>
              </section>

              <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
                <h3 style={{ marginTop: 0 }}>Eligibility and decision</h3>
                <p>{v2Readiness?.ready ? 'Ready for acceptance' : 'Not ready for acceptance'}</p>

                {(v2Readiness?.blockers ?? []).length ? (
                  <ul>
                    {v2Readiness.blockers.map((b: any, i: number) => (
                      <li key={`${b.code ?? 'blocker'}-${i}`}>
                        <strong>{label(b.code ?? 'BLOCKER')}:</strong> {b.message ?? 'Requirement is not satisfied'}
                      </li>
                    ))}
                  </ul>
                ) : <p>No readiness blockers.</p>}

                {(v2Readiness?.services ?? []).map((service: any) => (
                  <div key={service.serviceType} style={{ marginBottom: 8 }}>
                    <strong>{label(service.serviceType)}:</strong> {label(service.status)}
                    {canOverride && service.status === 'BLOCKED' && cycle && candidate.status !== 'REGISTERED' ? (
                      <button style={{ marginLeft: 10 }} disabled={busy} onClick={() => grantOverride(service.serviceType)}>
                        Grant Override
                      </button>
                    ) : null}
                  </div>
                ))}

                {canOverride && (cycle?.overrides ?? []).filter((o: any) => !o.revokedAt).length ? (
                  <div style={{ marginTop: 16 }}>
                    <strong>Active overrides</strong>
                    {(cycle.overrides ?? []).filter((o: any) => !o.revokedAt).map((o: any) => (
                      <div key={o.id}>
                        {label(o.serviceType)} - {o.reason}{' '}
                        <button disabled={busy} onClick={() => revokeOverride(o.id)}>Revoke</button>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                  {candidate.status === 'REJECTED' ? (
                    <button
                      disabled={busy}
                      onClick={() => run(() => caretakerIntakeApi.reopenV2Candidate(id), 'Failed to reopen candidate')}
                    >
                      Reopen Candidate
                    </button>
                  ) : candidate.status !== 'REGISTERED' ? (
                    <>
                      <button disabled={busy || !v2Readiness?.ready || !cycle} onClick={acceptCandidate}>Accept & Register</button>
                      <button disabled={busy || !cycle} onClick={rejectCandidate}>Reject Candidate</button>
                    </>
                  ) : null}

                  {candidate.status === 'REGISTERED' && candidate.convertedCaretaker?.operationalStatus === 'INCOMPLETE_ACTIVATION' ? (
                    <button
                      disabled={busy}
                      onClick={() => run(
                        () => caretakerIntakeApi.resendActivation(candidate.convertedCaretaker.id),
                        'Failed to resend activation',
                      )}
                    >
                      Resend Activation
                    </button>
                  ) : null}
                </div>
              </section>
            </>
          ) : (
            <section style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 16 }}>
              <h3 style={{ marginTop: 0 }}>Readiness (legacy candidate)</h3>
              <p>
                {readiness?.ready
                  ? 'Ready to register'
                  : `${readiness?.completed ?? 0}/${readiness?.required ?? 0} checks complete`}
              </p>
              {(readiness?.blockers ?? []).length ? (
                <ul>
                  {readiness.blockers.map((b: any) => (
                    <li key={b.code}><strong>{label(b.code)}:</strong> {b.message}</li>
                  ))}
                </ul>
              ) : <p>No blockers.</p>}
              <button
                disabled={busy || !readiness?.ready || candidate.status === 'REGISTERED'}
                onClick={registerLegacy}
              >
                {candidate.status === 'REGISTERED' ? 'Already Registered' : 'Register Caretaker'}
              </button>
            </section>
          )}
        </div>
      )}
    </StaffShell>
  );
}
