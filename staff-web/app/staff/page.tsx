'use client';

import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Mail,
  MoreHorizontal,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { StaffShell } from '@/components/staff-shell';
import { ApiError, apiFetch, postJson } from '@/lib/api';
import { getStaffSession } from '@/lib/auth';

type StaffRole = 'MANAGER' | 'ADMIN' | 'SUPER_ADMIN';

type UserStatus =
  | 'ACTIVE'
  | 'DEACTIVATED'
  | 'PENDING_DELETION'
  | 'SUSPENDED'
  | 'BANNED';

type StaffProfileStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

type StaffPermission =
  | 'CT_REGISTER'
  | 'CT_EDIT'
  | 'CT_SUSPEND'
  | 'BOOKING_OVERRIDE'
  | 'MATCHING_MANAGE'
  | 'INCIDENT_REVIEW'
  | 'COMPLAINT_MANAGE'
  | 'CONTRACT_MANAGE'
  | 'PAYMENT_DISPUTE_MANAGE'
  | 'COMPENSATION_MANAGE'
  | 'PRICING_MANAGE'
  | 'STAFF_MANAGE'
  | 'SERVICE_REGION_MANAGE'
  | 'SYSTEM_CONFIG_MANAGE'
  | 'AUDIT_VIEW';

type StaffMember = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  role: StaffRole;
  userStatus: UserStatus;
  emailVerified: boolean;
  lastLoginAt: string | null;
  staffProfile: {
    id: string;
    status: StaffProfileStatus;
    jobTitle: string | null;
    requiresMfa: boolean;
    permissions: string[];
  } | null;
};

type StaffListResponse = {
  success: true;
  data: StaffMember[];
};

type StaffDetailResponse = {
  success: true;
  data: StaffMember;
};

type InviteForm = {
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  role: 'MANAGER' | 'ADMIN';
  permissions: StaffPermission[];
};

const MANAGER_PERMISSIONS: StaffPermission[] = [
  'CT_REGISTER',
  'CT_EDIT',
  'CT_SUSPEND',
  'BOOKING_OVERRIDE',
  'MATCHING_MANAGE',
  'INCIDENT_REVIEW',
  'COMPLAINT_MANAGE',
  'CONTRACT_MANAGE',
  'PAYMENT_DISPUTE_MANAGE',
  'COMPENSATION_MANAGE',
];

const ADMIN_PERMISSIONS: StaffPermission[] = [
  ...MANAGER_PERMISSIONS,
  'PRICING_MANAGE',
  'STAFF_MANAGE',
  'SERVICE_REGION_MANAGE',
  'SYSTEM_CONFIG_MANAGE',
  'AUDIT_VIEW',
];

const PERMISSION_LABELS: Record<
  StaffPermission,
  { title: string; description: string }
> = {
  CT_REGISTER: {
    title: 'Register caretakers',
    description: 'Create candidates and complete caretaker registration.',
  },
  CT_EDIT: {
    title: 'Edit caretakers',
    description: 'Update caretaker profiles, documents and operational details.',
  },
  CT_SUSPEND: {
    title: 'Suspend caretakers',
    description: 'Suspend or reactivate caretaker service access.',
  },
  BOOKING_OVERRIDE: {
    title: 'Booking overrides',
    description: 'Perform authorized booking corrections and overrides.',
  },
  MATCHING_MANAGE: {
    title: 'Matching management',
    description: 'Manage matching exceptions and manual assignment.',
  },
  INCIDENT_REVIEW: {
    title: 'Incident review',
    description: 'Review reported safety and operational incidents.',
  },
  COMPLAINT_MANAGE: {
    title: 'Complaint management',
    description: 'Review and resolve formal complaints.',
  },
  CONTRACT_MANAGE: {
    title: 'Contract management',
    description: 'Manage contracts, schedules and relief workflows.',
  },
  PAYMENT_DISPUTE_MANAGE: {
    title: 'Payment disputes',
    description: 'Review physical-payment and financial disputes.',
  },
  COMPENSATION_MANAGE: {
    title: 'Compensation management',
    description: 'Manage compensation, credits and related adjustments.',
  },
  PRICING_MANAGE: {
    title: 'Pricing & commission',
    description: 'Create and activate pricing and commission policies.',
  },
  STAFF_MANAGE: {
    title: 'Staff management',
    description: 'Invite and manage staff within allowed authority.',
  },
  SERVICE_REGION_MANAGE: {
    title: 'Service regions',
    description: 'Configure operational service areas.',
  },
  SYSTEM_CONFIG_MANAGE: {
    title: 'System policies',
    description: 'Manage operational and system configuration.',
  },
  AUDIT_VIEW: {
    title: 'Audit logs',
    description: 'View security and operational audit history.',
  },
};

function displayName(member: StaffMember) {
  const value = [member.firstName, member.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();

  return value || member.email || 'Staff member';
}

function roleLabel(role: StaffRole) {
  if (role === 'SUPER_ADMIN') return 'Super Admin';
  if (role === 'ADMIN') return 'Administrator';
  return 'Manager';
}

function statusLabel(member: StaffMember) {
  if (!member.emailVerified && member.userStatus === 'DEACTIVATED') {
    return 'Invitation pending';
  }

  if (
    member.userStatus === 'SUSPENDED' ||
    member.staffProfile?.status === 'SUSPENDED'
  ) {
    return 'Suspended';
  }

  if (
    member.userStatus === 'ACTIVE' &&
    member.staffProfile?.status === 'ACTIVE'
  ) {
    return 'Active';
  }

  return 'Inactive';
}

function statusClass(member: StaffMember) {
  const status = statusLabel(member);

  if (status === 'Active') return 'staff-status-active';
  if (status === 'Invitation pending') return 'staff-status-pending';
  if (status === 'Suspended') return 'staff-status-danger';

  return 'staff-status-neutral';
}

function formatLastLogin(value: string | null) {
  if (!value) return 'Never';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Never';

  return new Intl.DateTimeFormat('en-UG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function emptyForm(role: 'MANAGER' | 'ADMIN' = 'MANAGER'): InviteForm {
  return {
    firstName: '',
    lastName: '',
    email: '',
    jobTitle: '',
    role,
    permissions: role === 'MANAGER' ? [...MANAGER_PERMISSIONS] : [],
  };
}

function memberPermissions(member: StaffMember | null): StaffPermission[] {
  if (!member?.staffProfile?.permissions) return [];

  return member.staffProfile.permissions.filter((permission) =>
    ADMIN_PERMISSIONS.includes(permission as StaffPermission),
  ) as StaffPermission[];
}

export default function StaffPage() {
  const session = getStaffSession();

  const currentRole = session?.user.role ?? 'MANAGER';
  const currentUserId = session?.user.id ?? null;
  const isSuperAdmin = currentRole === 'SUPER_ADMIN';

  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState<InviteForm>(() =>
    emptyForm('MANAGER'),
  );
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [selected, setSelected] = useState<StaffMember | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<
    StaffPermission[]
  >([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const loadStaff = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await apiFetch<StaffListResponse>(
        '/staff/staff-members',
      );

      setMembers(response.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load staff members.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const stats = useMemo(
    () => ({
      total: members.length,
      active: members.filter((member) => statusLabel(member) === 'Active')
        .length,
      pending: members.filter(
        (member) => statusLabel(member) === 'Invitation pending',
      ).length,
      administrators: members.filter(
        (member) =>
          member.role === 'ADMIN' || member.role === 'SUPER_ADMIN',
      ).length,
    }),
    [members],
  );

  const availableInvitePermissions =
    inviteForm.role === 'MANAGER'
      ? MANAGER_PERMISSIONS
      : ADMIN_PERMISSIONS;

  const selectedAvailablePermissions =
    selected?.role === 'MANAGER'
      ? MANAGER_PERMISSIONS
      : ADMIN_PERMISSIONS;

  const isSelf = Boolean(selected && currentUserId === selected.id);
  const isProtectedSuperAdmin = selected?.role === 'SUPER_ADMIN';

  const canManageSelected =
    Boolean(selected) &&
    !isSelf &&
    !isProtectedSuperAdmin &&
    (isSuperAdmin || selected?.role === 'MANAGER');

  function openInvite() {
    setInviteError(null);
    setInviteSuccess(null);
    setInviteForm(emptyForm('MANAGER'));
    setInviteOpen(true);
  }

  function closeInvite() {
    if (inviteSubmitting) return;
    setInviteOpen(false);
    setInviteError(null);
  }

  function changeRole(role: 'MANAGER' | 'ADMIN') {
    setInviteForm((current) => ({
      ...current,
      role,
      permissions:
        role === 'MANAGER' ? [...MANAGER_PERMISSIONS] : [],
    }));
  }

  function toggleInvitePermission(permission: StaffPermission) {
    setInviteForm((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((value) => value !== permission)
        : [...current.permissions, permission],
    }));
  }

  async function submitInvite(event: React.FormEvent) {
    event.preventDefault();
    setInviteError(null);
    setInviteSuccess(null);

    const firstName = inviteForm.firstName.trim();
    const lastName = inviteForm.lastName.trim();
    const email = inviteForm.email.trim().toLowerCase();
    const jobTitle = inviteForm.jobTitle.trim();

    if (!firstName) return setInviteError('First name is required.');
    if (!lastName) return setInviteError('Last name is required.');
    if (!email) return setInviteError('Email address is required.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setInviteError('Enter a valid staff email address.');
    }
    if (inviteForm.role === 'ADMIN' && !isSuperAdmin) {
      return setInviteError(
        'Only a Super Admin can invite an Administrator.',
      );
    }

    try {
      setInviteSubmitting(true);

      await postJson('/staff/staff-members/invite', {
        email,
        firstName,
        lastName,
        jobTitle: jobTitle || undefined,
        role: inviteForm.role,
        permissions: inviteForm.permissions,
      });

      setInviteSuccess(`Invitation sent to ${email}.`);
      await loadStaff();

      setTimeout(() => {
        setInviteOpen(false);
        setInviteSuccess(null);
        setInviteForm(emptyForm('MANAGER'));
      }, 1000);
    } catch (err) {
      setInviteError(
        err instanceof ApiError
          ? err.message
          : 'Unable to send staff invitation.',
      );
    } finally {
      setInviteSubmitting(false);
    }
  }

  async function openMember(member: StaffMember) {
    setSelected(member);
    setSelectedPermissions(memberPermissions(member));
    setDetailError(null);
    setActionError(null);
    setActionSuccess(null);
    setReason('');

    try {
      setDetailLoading(true);

      const response = await apiFetch<StaffDetailResponse>(
        `/staff/staff-members/${member.id}`,
      );

      setSelected(response.data);
      setSelectedPermissions(memberPermissions(response.data));
    } catch (err) {
      setDetailError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load staff details.',
      );
    } finally {
      setDetailLoading(false);
    }
  }

  function closeMember() {
    if (actionLoading) return;
    setSelected(null);
    setDetailError(null);
    setActionError(null);
    setActionSuccess(null);
    setReason('');
  }

  function toggleSelectedPermission(permission: StaffPermission) {
    if (!canManageSelected) return;

    setSelectedPermissions((current) =>
      current.includes(permission)
        ? current.filter((value) => value !== permission)
        : [...current, permission],
    );
  }

  async function refreshSelected() {
    if (!selected) return;

    const response = await apiFetch<StaffDetailResponse>(
      `/staff/staff-members/${selected.id}`,
    );

    setSelected(response.data);
    setSelectedPermissions(memberPermissions(response.data));
    await loadStaff();
  }

  async function savePermissions() {
    if (!selected || !canManageSelected) return;

    try {
      setActionLoading(true);
      setActionError(null);
      setActionSuccess(null);

      await postJson(`/staff/staff-members/${selected.id}/permissions`, {
        permissions: selectedPermissions,
      });

      await refreshSelected();
      setActionSuccess('Permissions updated.');
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Unable to update permissions.',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function resendInvite() {
    if (!selected || !canManageSelected) return;

    try {
      setActionLoading(true);
      setActionError(null);
      setActionSuccess(null);

      await postJson(
        `/staff/staff-members/${selected.id}/resend-invite`,
        {},
      );

      await refreshSelected();
      setActionSuccess('A new invitation email has been sent.');
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Unable to resend invitation.',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function changeStatus(action: 'suspend' | 'reactivate') {
    if (!selected || !canManageSelected) return;

    const cleanReason = reason.trim();

    if (cleanReason.length < 3) {
      setActionError('Enter a reason of at least 3 characters.');
      return;
    }

    if (cleanReason.length > 500) {
      setActionError('Reason must be 500 characters or fewer.');
      return;
    }

    try {
      setActionLoading(true);
      setActionError(null);
      setActionSuccess(null);

      await postJson(`/staff/staff-members/${selected.id}/${action}`, {
        reason: cleanReason,
      });

      await refreshSelected();
      setReason('');
      setActionSuccess(
        action === 'suspend'
          ? 'Staff account suspended. Existing sessions were revoked.'
          : 'Staff account reactivated. The staff member must sign in again.',
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : `Unable to ${action} staff account.`,
      );
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <StaffShell
      title="Staff"
      subtitle="Manage Caretake administrators, managers and staff access."
    >
      <div className="staff-management-page">
        <section className="staff-summary-grid">
          <article className="staff-summary-card">
            <div className="staff-summary-icon">
              <Users size={20} />
            </div>
            <div>
              <span>Total staff</span>
              <strong>{loading ? '—' : stats.total}</strong>
            </div>
          </article>

          <article className="staff-summary-card">
            <div className="staff-summary-icon">
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span>Active</span>
              <strong>{loading ? '—' : stats.active}</strong>
            </div>
          </article>

          <article className="staff-summary-card">
            <div className="staff-summary-icon">
              <Clock3 size={20} />
            </div>
            <div>
              <span>Pending invites</span>
              <strong>{loading ? '—' : stats.pending}</strong>
            </div>
          </article>

          <article className="staff-summary-card">
            <div className="staff-summary-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <span>Administrators</span>
              <strong>{loading ? '—' : stats.administrators}</strong>
            </div>
          </article>
        </section>

        <section className="staff-directory-card">
          <div className="staff-directory-header">
            <div>
              <h2>Staff directory</h2>
              <p>
                Select a staff member to review access, permissions and account
                status.
              </p>
            </div>

            <button
              type="button"
              className="staff-primary-button"
              onClick={openInvite}
            >
              <Plus size={17} />
              Invite staff
            </button>
          </div>

          {loading && (
            <div className="staff-state">
              <div className="staff-loader" />
              <strong>Loading staff...</strong>
            </div>
          )}

          {!loading && error && (
            <div className="staff-state staff-state-error">
              <AlertCircle size={24} />
              <strong>Could not load staff</strong>
              <span>{error}</span>
            </div>
          )}

          {!loading && !error && members.length > 0 && (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>Staff member</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Job title</th>
                    <th>Security</th>
                    <th>Last login</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>

                <tbody>
                  {members.map((member) => (
                    <tr
                      key={member.id}
                      className="staff-clickable-row"
                      onClick={() => void openMember(member)}
                    >
                      <td>
                        <div className="staff-person-cell">
                          <div className="staff-avatar">
                            {(
                              member.firstName?.[0] ??
                              member.email?.[0] ??
                              'S'
                            ).toUpperCase()}
                          </div>

                          <div>
                            <strong>{displayName(member)}</strong>
                            <span>
                              <Mail size={13} />
                              {member.email ?? 'No email'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className="staff-role-badge">
                          {roleLabel(member.role)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`staff-status-badge ${statusClass(member)}`}
                        >
                          {statusLabel(member)}
                        </span>
                      </td>

                      <td>{member.staffProfile?.jobTitle ?? '—'}</td>

                      <td>
                        <div className="staff-security-cell">
                          <ShieldCheck size={15} />
                          <span>
                            {member.emailVerified
                              ? 'Email verified'
                              : 'Email pending'}
                          </span>
                          <small>
                            {member.staffProfile?.requiresMfa
                              ? 'MFA required'
                              : 'MFA unavailable'}
                          </small>
                        </div>
                      </td>

                      <td>{formatLastLogin(member.lastLoginAt)}</td>

                      <td>
                        <MoreHorizontal size={18} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {inviteOpen && (
        <div className="staff-modal-backdrop">
          <section className="staff-invite-modal" role="dialog" aria-modal="true">
            <header className="staff-modal-header">
              <div>
                <div className="staff-modal-icon">
                  <UserCog size={20} />
                </div>
                <div>
                  <h2>Invite staff member</h2>
                  <p>
                    The recipient sets their own password from the email invite.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="staff-modal-close"
                onClick={closeInvite}
                disabled={inviteSubmitting}
              >
                <X size={18} />
              </button>
            </header>

            <form className="staff-invite-form" onSubmit={submitInvite}>
              <div className="staff-form-grid">
                <label className="staff-field">
                  <span>First name *</span>
                  <input
                    value={inviteForm.firstName}
                    maxLength={100}
                    onChange={(event) =>
                      setInviteForm((current) => ({
                        ...current,
                        firstName: event.target.value,
                      }))
                    }
                  />
                </label>

                <label className="staff-field">
                  <span>Last name *</span>
                  <input
                    value={inviteForm.lastName}
                    maxLength={100}
                    onChange={(event) =>
                      setInviteForm((current) => ({
                        ...current,
                        lastName: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>

              <label className="staff-field">
                <span>Email *</span>
                <input
                  type="email"
                  value={inviteForm.email}
                  maxLength={254}
                  onChange={(event) =>
                    setInviteForm((current) => ({
                      ...current,
                      email: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="staff-field">
                <span>Job title</span>
                <input
                  value={inviteForm.jobTitle}
                  maxLength={120}
                  onChange={(event) =>
                    setInviteForm((current) => ({
                      ...current,
                      jobTitle: event.target.value,
                    }))
                  }
                />
              </label>

              <div className="staff-field">
                <span>Role *</span>

                <div className="staff-role-options">
                  <button
                    type="button"
                    className={`staff-role-option ${
                      inviteForm.role === 'MANAGER' ? 'selected' : ''
                    }`}
                    onClick={() => changeRole('MANAGER')}
                  >
                    <UserCog size={18} />
                    <div>
                      <strong>Manager</strong>
                      <span>Operational access with assigned permissions.</span>
                    </div>
                  </button>

                  {isSuperAdmin && (
                    <button
                      type="button"
                      className={`staff-role-option ${
                        inviteForm.role === 'ADMIN' ? 'selected' : ''
                      }`}
                      onClick={() => changeRole('ADMIN')}
                    >
                      <ShieldCheck size={18} />
                      <div>
                        <strong>Administrator</strong>
                        <span>
                          Administrative access with selected permissions.
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div className="staff-permissions-section">
                <div className="staff-permissions-heading">
                  <div>
                    <strong>Permissions</strong>
                    <p>Select only the capabilities this person needs.</p>
                  </div>
                  <span>{inviteForm.permissions.length} selected</span>
                </div>

                <div className="staff-permission-grid">
                  {availableInvitePermissions.map((permission) => {
                    const checked =
                      inviteForm.permissions.includes(permission);

                    return (
                      <label
                        key={permission}
                        className={`staff-permission-option ${
                          checked ? 'selected' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleInvitePermission(permission)
                          }
                        />
                        <div>
                          <strong>
                            {PERMISSION_LABELS[permission].title}
                          </strong>
                          <span>
                            {PERMISSION_LABELS[permission].description}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {inviteError && (
                <div className="staff-form-message error">
                  <AlertCircle size={18} />
                  <span>{inviteError}</span>
                </div>
              )}

              {inviteSuccess && (
                <div className="staff-form-message success">
                  <CheckCircle2 size={18} />
                  <span>{inviteSuccess}</span>
                </div>
              )}

              <footer className="staff-modal-footer">
                <button
                  type="button"
                  className="staff-secondary-button"
                  onClick={closeInvite}
                  disabled={inviteSubmitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="staff-primary-button"
                  disabled={inviteSubmitting || Boolean(inviteSuccess)}
                >
                  {inviteSubmitting ? 'Sending invite...' : 'Send invitation'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {selected && (
        <div
          className="staff-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeMember();
          }}
        >
          <section className="staff-manage-modal" role="dialog" aria-modal="true">
            <header className="staff-modal-header">
              <div>
                <div className="staff-modal-icon">
                  <UserCog size={20} />
                </div>

                <div>
                  <h2>{displayName(selected)}</h2>
                  <p>
                    {selected.email} · {roleLabel(selected.role)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="staff-modal-close"
                onClick={closeMember}
                disabled={actionLoading}
              >
                <X size={18} />
              </button>
            </header>

            <div className="staff-manage-body">
              {detailLoading && (
                <div className="staff-state compact">
                  <div className="staff-loader" />
                  <strong>Loading staff details...</strong>
                </div>
              )}

              {detailError && (
                <div className="staff-form-message error">
                  <AlertCircle size={18} />
                  <span>{detailError}</span>
                </div>
              )}

              {!detailLoading && !detailError && (
                <>
                  <div className="staff-detail-summary">
                    <div>
                      <span>Status</span>
                      <strong>{statusLabel(selected)}</strong>
                    </div>
                    <div>
                      <span>Job title</span>
                      <strong>{selected.staffProfile?.jobTitle ?? '—'}</strong>
                    </div>
                    <div>
                      <span>Email</span>
                      <strong>
                        {selected.emailVerified ? 'Verified' : 'Pending'}
                      </strong>
                    </div>
                    <div>
                      <span>MFA</span>
                      <strong>
                        {selected.staffProfile?.requiresMfa
                          ? 'Required'
                          : 'Not required'}
                      </strong>
                    </div>
                  </div>

                  {(isSelf || isProtectedSuperAdmin) && (
                    <div className="staff-protection-note">
                      <ShieldCheck size={18} />
                      <div>
                        <strong>Protected staff account</strong>
                        <span>
                          {isSelf
                            ? 'You cannot modify your own staff access from this screen.'
                            : 'Super Admin accounts cannot be modified through normal Staff Management.'}
                        </span>
                      </div>
                    </div>
                  )}

                  {!isSuperAdmin &&
                    selected.role !== 'MANAGER' &&
                    !isSelf && (
                      <div className="staff-protection-note">
                        <ShieldCheck size={18} />
                        <div>
                          <strong>Outside your authority</strong>
                          <span>
                            Administrators can manage Manager accounts only.
                          </span>
                        </div>
                      </div>
                    )}

                  {statusLabel(selected) === 'Invitation pending' && (
                    <section className="staff-manage-section">
                      <div className="staff-manage-section-heading">
                        <div>
                          <h3>Pending invitation</h3>
                          <p>
                            Send a fresh one-time activation link. Any previous
                            unused invite becomes invalid.
                          </p>
                        </div>

                        <button
                          type="button"
                          className="staff-secondary-button"
                          disabled={!canManageSelected || actionLoading}
                          onClick={() => void resendInvite()}
                        >
                          <RefreshCw size={16} />
                          Resend invite
                        </button>
                      </div>
                    </section>
                  )}

                  <section className="staff-manage-section">
                    <div className="staff-manage-section-heading">
                      <div>
                        <h3>Permissions</h3>
                        <p>
                          Permissions are enforced by the backend in addition
                          to these UI controls.
                        </p>
                      </div>
                    </div>

                    <div className="staff-permission-grid">
                      {selectedAvailablePermissions.map((permission) => {
                        const checked =
                          selectedPermissions.includes(permission);

                        return (
                          <label
                            key={permission}
                            className={`staff-permission-option ${
                              checked ? 'selected' : ''
                            } ${
                              !canManageSelected ? 'disabled' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canManageSelected || actionLoading}
                              onChange={() =>
                                toggleSelectedPermission(permission)
                              }
                            />

                            <div>
                              <strong>
                                {PERMISSION_LABELS[permission].title}
                              </strong>
                              <span>
                                {PERMISSION_LABELS[permission].description}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    <div className="staff-manage-actions">
                      <button
                        type="button"
                        className="staff-primary-button"
                        disabled={!canManageSelected || actionLoading}
                        onClick={() => void savePermissions()}
                      >
                        Save permissions
                      </button>
                    </div>
                  </section>

                  <section className="staff-manage-section staff-danger-zone">
                    <div className="staff-manage-section-heading">
                      <div>
                        <h3>Account status</h3>
                        <p>
                          A reason is required and will be retained in the audit
                          history.
                        </p>
                      </div>
                    </div>

                    <label className="staff-field">
                      <span>Reason *</span>
                      <textarea
                        value={reason}
                        maxLength={500}
                        disabled={!canManageSelected || actionLoading}
                        placeholder="Explain why this status change is required."
                        onChange={(event) => setReason(event.target.value)}
                      />
                      <small>{reason.length}/500</small>
                    </label>

                    <div className="staff-manage-actions">
                      {statusLabel(selected) === 'Suspended' ? (
                        <button
                          type="button"
                          className="staff-primary-button"
                          disabled={!canManageSelected || actionLoading}
                          onClick={() => void changeStatus('reactivate')}
                        >
                          Reactivate staff
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="staff-danger-button"
                          disabled={
                            !canManageSelected ||
                            actionLoading ||
                            statusLabel(selected) === 'Invitation pending'
                          }
                          onClick={() => void changeStatus('suspend')}
                        >
                          Suspend staff
                        </button>
                      )}
                    </div>
                  </section>

                  {actionError && (
                    <div className="staff-form-message error">
                      <AlertCircle size={18} />
                      <span>{actionError}</span>
                    </div>
                  )}

                  {actionSuccess && (
                    <div className="staff-form-message success">
                      <CheckCircle2 size={18} />
                      <span>{actionSuccess}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </StaffShell>
  );
}
