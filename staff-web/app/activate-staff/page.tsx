'use client';

import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartHandshake,
  LockKeyhole,
} from 'lucide-react';

import { useSearchParams } from 'next/navigation';

import {
  Suspense,
  useMemo,
  useState,
} from 'react';

import { ApiError } from '@/lib/api';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  'http://localhost:3000/api/v1';

type ActivateResponse = {
  success?: boolean;
  message?: string;
};

function utf8ByteLength(value: string) {
  return new TextEncoder().encode(value).length;
}

export default function ActivateStaffPage() {
  return (
    <Suspense fallback={<ActivationLoadingState />}>
      <ActivateStaffContent />
    </Suspense>
  );
}

function ActivateStaffContent() {
  const searchParams = useSearchParams();

  const email =
    searchParams.get('email')?.trim() ?? '';

  const code =
    searchParams.get('code')?.trim() ?? '';

  const [password, setPassword] =
    useState('');

  const [confirmPassword, setConfirmPassword] =
    useState('');

  const [showPassword, setShowPassword] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState(false);

  const validation = useMemo(() => {
    if (!email || !code) {
      return {
        valid: false,
        message:
          'This activation link is incomplete or invalid.',
      };
    }

    if (password.length < 15) {
      return {
        valid: false,
        message:
          'Password must be at least 15 characters.',
      };
    }

    if (password.length > 128) {
      return {
        valid: false,
        message:
          'Password must be 128 characters or fewer.',
      };
    }

    if (utf8ByteLength(password) > 72) {
      return {
        valid: false,
        message:
          'This password is too long for the current password system. Use fewer characters.',
      };
    }

    if (password !== confirmPassword) {
      return {
        valid: false,
        message:
          'Passwords do not match.',
      };
    }

    return {
      valid: true,
      message: null,
    };
  }, [
    email,
    code,
    password,
    confirmPassword,
  ]);

  async function activate(
    event: React.FormEvent,
  ) {
    event.preventDefault();

    setError(null);

    if (!validation.valid) {
      setError(validation.message);
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch(
        `${API_BASE}/auth/staff/activate-invite`,
        {
          method: 'POST',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            email,
            code,
            password,
          }),
          cache: 'no-store',
        },
      );

      const text =
        await response.text();

      let body: ActivateResponse | any =
        null;

      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = {
            message: text,
          };
        }
      }

      if (!response.ok) {
        const message =
          Array.isArray(body?.message)
            ? body.message.join(', ')
            : body?.message?.message ??
              body?.message ??
              body?.error ??
              'Unable to activate staff account.';

        throw new ApiError(
          message,
          response.status,
          body,
        );
      }

      setSuccess(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(
          'Unable to activate staff account.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <main className="staff-activation-page">
        <section className="staff-activation-card">
          <div className="staff-activation-brand">
            <HeartHandshake size={34} />

            <div>
              <strong>Caretake</strong>
              <span>Care. Connected.</span>
            </div>
          </div>

          <div className="staff-activation-success-icon">
            <CheckCircle2 size={34} />
          </div>

          <h1>Account activated</h1>

          <p>
            Your staff account is ready.
            You can now sign in using
            your email and password.
          </p>

          <a
            href="/login"
            className="staff-activation-primary"
          >
            Continue to staff login
          </a>
        </section>
      </main>
    );
  }

  return (
    <main className="staff-activation-page">
      <section className="staff-activation-card">
        <div className="staff-activation-brand">
          <HeartHandshake size={34} />

          <div>
            <strong>Caretake</strong>
            <span>Care. Connected.</span>
          </div>
        </div>

        <div className="staff-activation-heading">
          <div className="staff-activation-icon">
            <LockKeyhole size={22} />
          </div>

          <div>
            <h1>
              Activate staff account
            </h1>

            <p>
              Create your password to
              finish setting up your
              Caretake staff account.
            </p>
          </div>
        </div>

        <div className="staff-activation-email">
          <span>Staff email</span>
          <strong>
            {email || 'Invalid link'}
          </strong>
        </div>

        <form
          onSubmit={activate}
          className="staff-activation-form"
        >
          <label>
            <span>Password</span>

            <div className="staff-password-field">
              <input
                type={
                  showPassword
                    ? 'text'
                    : 'password'
                }
                value={password}
                onChange={(event) =>
                  setPassword(
                    event.target.value,
                  )
                }
                autoComplete="new-password"
                placeholder="Create a secure password"
              />

              <button
                type="button"
                onClick={() =>
                  setShowPassword(
                    (current) =>
                      !current,
                  )
                }
                aria-label={
                  showPassword
                    ? 'Hide password'
                    : 'Show password'
                }
              >
                {showPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>

            <small>
              Use at least 15
              characters. Passphrases
              are encouraged.
            </small>
          </label>

          <label>
            <span>
              Confirm password
            </span>

            <div className="staff-password-field">
              <input
                type={
                  showPassword
                    ? 'text'
                    : 'password'
                }
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(
                    event.target.value,
                  )
                }
                autoComplete="new-password"
                placeholder="Enter the password again"
              />
            </div>
          </label>

          {error && (
            <div className="staff-activation-message error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="staff-activation-primary"
            disabled={submitting}
          >
            {submitting
              ? 'Activating...'
              : 'Activate account'}
          </button>
        </form>
      </section>
    </main>
  );
}

function ActivationLoadingState() {
  return (
    <main className="staff-activation-page">
      <section className="staff-activation-card">
        <div className="staff-activation-brand">
          <HeartHandshake size={34} />

          <div>
            <strong>Caretake</strong>
            <span>Care. Connected.</span>
          </div>
        </div>

        <div className="staff-activation-heading">
          <div className="staff-activation-icon">
            <LockKeyhole size={22} />
          </div>

          <div>
            <h1>
              Loading activation
            </h1>

            <p>
              Preparing your secure
              staff activation form.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
