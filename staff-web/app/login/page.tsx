'use client';

import {
  HeartHandshake,
  KeyRound,
  Mail,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  ApiError,
  postJson,
} from '@/lib/api';
import {
  saveStaffSession,
} from '@/lib/auth';
import type {
  StaffSession,
} from '@/types/staff';

type LoginResponse = {
  success: boolean;
  challengeId?: string;
  mfaRequired?: boolean;
  expiresAt?: string;
  message?: string;
};

type VerifyResponse = {
  success: true;
  mfaRequired: false;
  data: StaffSession;
};

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] =
    useState<'password' | 'mfa'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] =
    useState('');
  const [code, setCode] = useState('');
  const [challengeId, setChallengeId] =
    useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitPassword(
    event: FormEvent,
  ) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const result =
        await postJson<LoginResponse>(
          '/auth/staff/login',
          {
            email,
            password,
          },
        );

      const challenge =
        result.challengeId;

      if (!challenge) {
        throw new Error(
          'MFA challenge was not returned by the server',
        );
      }

      setChallengeId(challenge);
      setStep('mfa');
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Login failed',
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(
    event: FormEvent,
  ) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const result =
        await postJson<VerifyResponse>(
          '/auth/staff/verify-mfa',
          {
            challengeId,
            code,
          },
        );

      saveStaffSession(
        result.data,
      );
      router.replace('/dashboard');
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Verification failed',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <HeartHandshake size={34} />
          <div>
            <h1>Caretake</h1>
            <p>Staff Operations</p>
          </div>
        </div>

        <div className="login-heading">
          <h2>
            {step === 'password'
              ? 'Staff sign in'
              : 'Verify your identity'}
          </h2>
          <p>
            {step === 'password'
              ? 'Managers and administrators only.'
              : 'Enter the one-time code sent to your approved staff email.'}
          </p>
        </div>

        {error && (
          <div className="alert error-panel">
            {error}
          </div>
        )}

        {step === 'password' ? (
          <form onSubmit={submitPassword}>
            <label>
              Email
              <div className="input-shell">
                <Mail size={17} />
                <input
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) =>
                    setEmail(e.target.value)
                  }
                  required
                />
              </div>
            </label>

            <label>
              Password
              <div className="input-shell">
                <KeyRound size={17} />
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) =>
                    setPassword(e.target.value)
                  }
                  required
                />
              </div>
            </label>

            <button
              className="primary-button full"
              disabled={busy}
            >
              {busy
                ? 'Signing in…'
                : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitMfa}>
            <label>
              MFA code
              <input
                className="otp-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) =>
                  setCode(
                    e.target.value.replace(
                      /\D/g,
                      '',
                    ),
                  )
                }
                required
              />
            </label>

            <button
              className="primary-button full"
              disabled={busy || code.length !== 6}
            >
              {busy
                ? 'Verifying…'
                : 'Verify & open dashboard'}
            </button>

            <button
              type="button"
              className="link-button"
              onClick={() => {
                setStep('password');
                setCode('');
                setError('');
              }}
            >
              Use a different account
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
