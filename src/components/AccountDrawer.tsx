import { useEffect, useState, type FormEvent } from 'react';
import { authClient, type AuthSessionUser } from '../storage/authClient';
import { EmailForwardingClient } from '../storage/emailForwardingClient';
import type { ImportResult } from '../storage/entryStore';
import { ConfirmDialog } from './ConfirmDialog';
import { ForwardingAliasSettings } from './ForwardingAliasSettings';

interface AccountDrawerProps {
  open: boolean;
  user: AuthSessionUser | null;
  onClose: () => void;
  onMigrateLocalToCloud: () => Promise<ImportResult>;
  onChangePassword?: (input: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<{ changed: boolean }>;
  onLogout: () => Promise<void>;
  onLogoutAll: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export function AccountDrawer({
  open,
  user,
  onClose,
  onMigrateLocalToCloud,
  onChangePassword,
  onLogout,
  onLogoutAll,
  onDeleteAccount,
}: AccountDrawerProps) {
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [forwardingClient] = useState(() => new EmailForwardingClient(authClient));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDeleteOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmDeleteOpen, onClose]);

  if (!open || !user) {
    return null;
  }

  const isClaimant = user.roles.includes('claimant');

  const handleMigrate = async () => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await onMigrateLocalToCloud();
      setStatusMessage(
        `Migration complete: ${result.addedCount} added, ${result.skippedDuplicateCount} duplicates skipped (${result.totalCount} total in cloud).`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to migrate local entries.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    setBusy(true);
    setErrorMessage(null);
    try {
      await onDeleteAccount();
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete cloud account.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChangeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onChangePassword) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (newPassword.length < 12) {
      setErrorMessage('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('New password and confirmation do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      setErrorMessage('New password must be different from your current password.');
      return;
    }
    setBusy(true);
    try {
      await onChangePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStatusMessage('Password updated successfully.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex justify-end bg-slate-900/50"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-drawer-title"
      >
        <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto bg-white p-6 shadow-xl">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 id="account-drawer-title" className="text-lg font-semibold text-slate-900">
                  Cloud Account &amp; Privacy
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Active storage: <strong>Cloud Sync (Encrypted)</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-900">Assigned Roles:</span>
                {user.roles.map((role) => (
                  <span
                    key={role}
                    className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white"
                  >
                    {role}
                  </span>
                ))}
              </div>
              <p className="mt-2">
                Consent Policy Version: <strong>{user.consentPolicyVersion ?? '2026-01'}</strong>
                {user.consentGrantedAt
                  ? ` (granted ${new Date(user.consentGrantedAt).toLocaleDateString()})`
                  : ''}
              </p>
            </div>

            {statusMessage && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
              >
                {statusMessage}
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                {errorMessage}
              </div>
            )}

            {isClaimant && (
              <div className="space-y-2 rounded-lg border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">Import Legacy Browser Data</h3>
                <p className="text-xs text-slate-600">
                  Import any existing browser IndexedDB entries from earlier versions into your
                  encrypted cloud account without creating duplicates.
                </p>
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleMigrate}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    Migrate Local Entries to Cloud
                  </button>
                </div>
              </div>
            )}

            {isClaimant && <ForwardingAliasSettings client={forwardingClient} />}

            {onChangePassword && (
              <form
                onSubmit={handlePasswordChangeSubmit}
                className="space-y-3 rounded-lg border border-slate-200 p-4"
              >
                <h3 className="text-sm font-semibold text-slate-900">Change Password</h3>
                <div>
                  <label
                    htmlFor="account-current-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Current Password
                  </label>
                  <input
                    id="account-current-password"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="account-new-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    New Password (min 12 chars)
                  </label>
                  <input
                    id="account-new-password"
                    type="password"
                    required
                    minLength={12}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="account-confirm-new-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="account-confirm-new-password"
                    type="password"
                    required
                    minLength={12}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#26374A] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1c2a38] disabled:opacity-60"
                >
                  {busy ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}

            <div className="space-y-2 rounded-lg border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Session Security</h3>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onLogout();
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Sign Out
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onLogoutAll();
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                >
                  Sign Out All Devices
                </button>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/60 p-4">
              <h3 className="text-sm font-semibold text-rose-900">Permanent Deletion</h3>
              <p className="text-xs text-rose-800">
                Download a 1.0.0 portable backup first to preserve your 6-year Service Canada EI
                audit history. Deleting your cloud account permanently purges all cloud records and
                credentials.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDeleteOpen(true)}
                className="w-full rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                Delete My Cloud Account &amp; Data
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Permanently Delete Cloud Account & Records?"
        message="This permanently removes your cloud account, active sessions, and all encrypted cloud job search entries. Have you downloaded your 6-year portable backup?"
        confirmLabel="Yes, Permanently Delete"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
