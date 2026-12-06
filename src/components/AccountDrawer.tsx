import { useEffect, useState } from 'react';
import type { AuthSessionUser } from '../storage/authClient';
import type { ImportResult, StorageMode } from '../storage/entryStore';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountDrawerProps {
  open: boolean;
  user: AuthSessionUser | null;
  storageMode: StorageMode;
  onClose: () => void;
  onMigrateLocalToCloud: () => Promise<ImportResult>;
  onSwitchToLocal: () => Promise<void>;
  onLogout: () => Promise<void>;
  onLogoutAll: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export function AccountDrawer({
  open,
  user,
  storageMode,
  onClose,
  onMigrateLocalToCloud,
  onSwitchToLocal,
  onLogout,
  onLogoutAll,
  onDeleteAccount,
}: AccountDrawerProps) {
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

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
                  Active storage:{' '}
                  <strong>
                    {storageMode === 'cloud-api'
                      ? 'Cloud Sync (Encrypted)'
                      : 'Local-Only (IndexedDB)'}
                  </strong>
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
                <h3 className="text-sm font-semibold text-slate-900">Local &amp; Cloud Sync</h3>
                <p className="text-xs text-slate-600">
                  Import your device&apos;s local IndexedDB entries into your encrypted cloud
                  account without creating duplicates.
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
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onSwitchToLocal();
                        onClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Switch to Local-Only Mode
                  </button>
                </div>
              </div>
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
