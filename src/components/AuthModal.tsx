import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  CONSENT_POLICY_VERSION,
  type AuthClient,
  type AuthSessionUser,
} from '../storage/authClient';

type AuthTab = 'signin' | 'register' | 'magic-link' | 'reset';

interface AuthModalProps {
  open: boolean;
  inline?: boolean;
  auth: AuthClient;
  onClose: () => void;
  onAuthenticated: (user: AuthSessionUser) => Promise<void> | void;
}

function readInitialTokenParams(): {
  tab: AuthTab;
  token: string;
  awaitingTokenVerify: boolean;
} {
  if (typeof window === 'undefined') {
    return { tab: 'signin', token: '', awaitingTokenVerify: false };
  }
  const params = new URLSearchParams(window.location.search);
  const verifyEmailToken = params.get('verifyEmailToken');
  if (verifyEmailToken) {
    return { tab: 'register', token: verifyEmailToken, awaitingTokenVerify: true };
  }
  const magicToken = params.get('magicToken');
  if (magicToken) {
    return { tab: 'magic-link', token: magicToken, awaitingTokenVerify: true };
  }
  const resetToken = params.get('resetToken');
  if (resetToken) {
    return { tab: 'reset', token: resetToken, awaitingTokenVerify: true };
  }
  return { tab: 'signin', token: '', awaitingTokenVerify: false };
}

export function AuthModal({ open, inline = false, auth, onClose, onAuthenticated }: AuthModalProps) {
  const [initialParams] = useState(readInitialTokenParams);
  const [tab, setTab] = useState<AuthTab>(initialParams.tab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState(initialParams.token);
  const [newPassword, setNewPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [awaitingTokenVerify, setAwaitingTokenVerify] = useState(
    initialParams.awaitingTokenVerify,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open || inline) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setNotice(null);
    setAwaitingTokenVerify(false);
    setToken('');
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const user = await auth.login({ email, password });
      await onAuthenticated(user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!consentAccepted) {
      setError('Explicit privacy consent is required before creating a cloud account.');
      return;
    }
    setBusy(true);
    try {
      const res = await auth.register({
        email,
        password,
        consentAccepted: true,
        consentPolicyVersion: CONSENT_POLICY_VERSION,
      });
      if (res.autoVerified) {
        setNotice(res.message ?? 'Account created. You can now sign in.');
        setAwaitingTokenVerify(false);
        setTab('signin');
      } else {
        setNotice(res.message ?? 'Verification link sent. Check your email to verify.');
        setAwaitingTokenVerify(true);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await auth.verifyEmail(token.trim());
      setNotice(`${res.message ?? 'Email verified.'} You can now sign in.`);
      setAwaitingTokenVerify(false);
      setTab('signin');
      setToken('');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestMagicLink = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await auth.requestMagicLink({
        email,
        ...(consentAccepted
          ? { consentAccepted: true, consentPolicyVersion: CONSENT_POLICY_VERSION }
          : {}),
      });
      setNotice(res.message ?? 'If this email is eligible, a single-use magic link has been sent.');
      setAwaitingTokenVerify(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send magic link.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMagicLink = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const user = await auth.verifyMagicLink(token.trim());
      await onAuthenticated(user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired magic link.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await auth.requestPasswordReset(email);
      setNotice(res.message ?? 'If an account exists, password reset instructions have been sent.');
      setAwaitingTokenVerify(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to request password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await auth.confirmPasswordReset(token.trim(), newPassword);
      setNotice(res.message ?? 'Password updated. You can now sign in.');
      setAwaitingTokenVerify(false);
      setTab('signin');
      setToken('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={
        inline
          ? 'mx-auto flex w-full max-w-lg items-center justify-center py-6'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4'
      }
      role={inline ? 'region' : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-labelledby="auth-modal-title"
    >
      <div
        className={
          inline
            ? 'w-full rounded-xl border border-slate-300 bg-white p-6 shadow-sm'
            : 'max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl'
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-semibold text-slate-900">
              Sign In or Create Account
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Sign in or create an account to record and export your Service Canada EI job search
              activities.
            </p>
          </div>
          {!inline && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Cloud Sync dialog"
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {(
            [
              ['signin', 'Sign In'],
              ['register', 'Create Account'],
              ['magic-link', 'Magic Link'],
              ['reset', 'Reset Password'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                tab === id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            {notice}
          </div>
        )}

        {tab === 'signin' && (
          <form onSubmit={handleSignIn} className="mt-4 space-y-3">
            <div>
              <label htmlFor="auth-signin-email" className="block text-xs font-medium text-slate-700">
                Email Address
              </label>
              <input
                id="auth-signin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="you@example.ca"
              />
            </div>
            <div>
              <label
                htmlFor="auth-signin-password"
                className="block text-xs font-medium text-slate-700"
              >
                Password
              </label>
              <input
                id="auth-signin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign In with Email'}
            </button>
          </form>
        )}

        {tab === 'register' && (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label
                  htmlFor="auth-register-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="auth-register-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="you@example.ca"
                />
              </div>
              <div>
                <label
                  htmlFor="auth-register-password"
                  className="block text-xs font-medium text-slate-700"
                >
                  Password (min 12 characters)
                </label>
                <input
                  id="auth-register-password"
                  type="password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I explicitly consent (Policy {CONSENT_POLICY_VERSION}) to LogHunt encrypting and
                  storing my job search records in Canada (<code>northamerica-northeast1</code>,
                  Montreal) until I delete them, with zero third-party data sharing, zero
                  telemetry, and no Social Insurance Number (SIN) collection. I can download{' '}
                  <code>1.0.0</code> portable backups anytime for my 6-year Service Canada EI
                  retention obligation.
                </span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? 'Creating account...' : 'Create Cloud Account'}
              </button>
            </form>

            {awaitingTokenVerify && (
              <form
                onSubmit={handleVerifyEmail}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <label
                  htmlFor="auth-verify-token"
                  className="block text-xs font-medium text-slate-700"
                >
                  Email Verification Token
                </label>
                <input
                  id="auth-verify-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  placeholder="Paste verification token from email"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  Verify Email
                </button>
              </form>
            )}
          </div>
        )}

        {tab === 'magic-link' && (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleRequestMagicLink} className="space-y-3">
              <div>
                <label
                  htmlFor="auth-magic-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="auth-magic-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="you@example.ca"
                />
              </div>
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  New account opt-in: I explicitly consent (Policy {CONSENT_POLICY_VERSION}) to
                  encrypted cloud storage in Canada (<code>northamerica-northeast1</code>, Montreal)
                  with zero third-party sharing or telemetry, zero SIN collection, and{' '}
                  <code>1.0.0</code> backup portability for 6-year EI retention.
                </span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? 'Sending...' : 'Send Single-Use Magic Link'}
              </button>
            </form>

            {awaitingTokenVerify && (
              <form
                onSubmit={handleVerifyMagicLink}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <label
                  htmlFor="auth-magic-token"
                  className="block text-xs font-medium text-slate-700"
                >
                  Magic Link Token
                </label>
                <input
                  id="auth-magic-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  placeholder="Paste magic-link token"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  Verify &amp; Sign In
                </button>
              </form>
            )}
          </div>
        )}

        {tab === 'reset' && (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleRequestReset} className="space-y-3">
              <div>
                <label
                  htmlFor="auth-reset-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="auth-reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? 'Sending...' : 'Request Password Reset'}
              </button>
            </form>

            {awaitingTokenVerify && (
              <form
                onSubmit={handleConfirmReset}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <label
                  htmlFor="auth-reset-token"
                  className="block text-xs font-medium text-slate-700"
                >
                  Reset Token
                </label>
                <input
                  id="auth-reset-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <label
                  htmlFor="auth-reset-new-password"
                  className="block text-xs font-medium text-slate-700"
                >
                  New Password (min 12 characters)
                </label>
                <input
                  id="auth-reset-new-password"
                  type="password"
                  required
                  minLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  Confirm Password Reset
                </button>
              </form>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4">
          <a
            href={auth.getGoogleStartUrl()}
            className="flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Continue with Google
          </a>
        </div>
      </div>
    </div>
  );
}
