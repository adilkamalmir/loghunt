import type { ReactNode } from 'react';
import type { AuthSessionUser } from '../storage/authClient';
import type { StorageMode } from '../storage/entryStore';

interface LayoutProps {
  storageMode: StorageMode;
  isOffline: boolean;
  authUser?: AuthSessionUser | null;
  isAuthenticated?: boolean;
  adminViewOpen?: boolean;
  onOpenExport: () => void;
  onOpenBackup: () => void;
  onOpenGuide: () => void;
  onOpenAuth?: () => void;
  onOpenAccount?: () => void;
  onToggleAdmin?: () => void;
  children: ReactNode;
}

export function Layout({
  storageMode,
  isOffline,
  authUser = null,
  isAuthenticated,
  adminViewOpen = false,
  onOpenExport,
  onOpenBackup,
  onOpenGuide,
  onOpenAuth,
  onOpenAccount,
  onToggleAdmin,
  children,
}: LayoutProps) {
  const signedIn = isAuthenticated ?? Boolean(authUser);
  const isAdmin = Boolean(authUser?.roles.includes('admin'));
  const isClaimant = signedIn && (!authUser || authUser.roles.includes('claimant'));
  const modeBadgeLabel =
    isAdmin && !isClaimant
      ? 'Admin Console'
      : signedIn && storageMode === 'cloud-api'
        ? 'Cloud Sync (Encrypted)'
        : 'EI Job Search Record';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-t-4 border-b border-t-[#AF3C43] border-b-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#26374A]">LogHunt</h1>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-[#26374A] ring-1 ring-slate-300">
                {modeBadgeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Service Canada EI Job Search Effort Logger — encrypted cloud records, never stores
              your SIN.
            </p>
          </div>

          <nav className="flex flex-wrap gap-2" aria-label="Primary actions">
            {isClaimant && (
              <>
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="rounded-md bg-[#26374A] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1c2a38]"
                >
                  Audit Export (PDF / CSV)
                </button>
                <button
                  type="button"
                  onClick={onOpenBackup}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Backup &amp; Restore
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onOpenGuide}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              EI Guide
            </button>
            {isAdmin && onToggleAdmin && (
              <button
                type="button"
                onClick={onToggleAdmin}
                className={`rounded-md px-3.5 py-2 text-sm font-medium ${
                  adminViewOpen
                    ? 'bg-[#26374A] text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Admin
              </button>
            )}
            {!authUser && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-md bg-[#26374A] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1c2a38]"
              >
                Sign In
              </button>
            )}
            {authUser && onOpenAccount && (
              <button
                type="button"
                onClick={onOpenAccount}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Account
              </button>
            )}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-4">
        {isOffline && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900"
          >
            <strong>Connection Lost:</strong> Unable to reach LogHunt Cloud Sync. Check your
            internet connection before saving changes.
          </div>
        )}
      </div>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            LogHunt is a free, open-source utility and is not affiliated with Service Canada or the
            Government of Canada. Not legal advice.
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://github.com/adilkamalmir/loghunt"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#26374A] underline underline-offset-2 hover:text-[#1c2a38]"
            >
              Source Code
            </a>
            <span>Retain your EI job search records for 6 years.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
