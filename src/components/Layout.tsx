import type { ReactNode } from 'react';
import type { StorageMode } from '../storage/entryStore';

interface LayoutProps {
  storageMode: StorageMode;
  isOffline: boolean;
  onOpenExport: () => void;
  onOpenBackup: () => void;
  onOpenGuide: () => void;
  children: ReactNode;
}

export function Layout({
  storageMode,
  isOffline,
  onOpenExport,
  onOpenBackup,
  onOpenGuide,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">LogHunt</h1>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                Local-Only &amp; Private
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Service Canada EI Job Search Effort Logger — stays on your device, never stores your SIN.
            </p>
          </div>

          <nav className="flex flex-wrap gap-2" aria-label="Primary actions">
            <button
              type="button"
              onClick={onOpenExport}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Audit Export (PDF / CSV)
            </button>
            <button
              type="button"
              onClick={onOpenBackup}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Backup &amp; Restore
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              EI Guide
            </button>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-4">
        {storageMode === 'memory-fallback' && (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <strong>Temporary Memory Mode:</strong> Browser local storage (IndexedDB) is unavailable
            or restricted in this session. Your entries will not persist after closing this tab—use{' '}
            <strong>Backup &amp; Restore</strong> to download a copy before leaving.
          </div>
        )}

        {isOffline && (
          <div
            role="status"
            className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900"
          >
            <strong>Offline Mode:</strong> You are currently offline. Logging, filtering, PDF/CSV
            exports, and portable backups continue to work locally on your device.
          </div>
        )}
      </div>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            LogHunt is a free, open-source utility and is not affiliated with Service Canada. Not legal
            advice.
          </span>
          <span>Retain your EI job search records for 6 years.</span>
        </div>
      </footer>
    </div>
  );
}
