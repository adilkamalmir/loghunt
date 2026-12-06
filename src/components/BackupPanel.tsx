import { useEffect, useState, type ChangeEvent } from 'react';
import { BACKUP_LIMITS } from '../domain/constants';
import type { JobSearchEntry, WorkspaceMeta } from '../domain/types';
import {
  deriveBackupReminderState,
  parseAndValidateBackup,
  type ParsedBackupResult,
} from '../export/portableBackup';
import type { ImportResult } from '../storage/entryStore';
import { ConfirmDialog } from './ConfirmDialog';

interface BackupPanelProps {
  open: boolean;
  entries: JobSearchEntry[];
  workspaceMeta: WorkspaceMeta | null;
  onDownloadBackup: () => Promise<void>;
  onImportBackup: (
    entries: JobSearchEntry[],
    mode: 'merge' | 'replace',
  ) => Promise<ImportResult>;
  onClearAll: () => Promise<void>;
  onClose: () => void;
}

export function BackupPanel({
  open,
  entries,
  workspaceMeta,
  onDownloadBackup,
  onImportBackup,
  onClearAll,
  onClose,
}: BackupPanelProps) {
  const [preview, setPreview] = useState<ParsedBackupResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmReplaceOpen && !confirmClearOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmReplaceOpen, confirmClearOpen, onClose]);

  if (!open) {
    return null;
  }

  const reminderState = deriveBackupReminderState(entries.length, workspaceMeta);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setPreview(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > BACKUP_LIMITS.maxFileBytes) {
      setErrorMsg(
        'Backup file exceeds the 5 MB maximum upload limit. Existing records were not changed.',
      );
      return;
    }

    const text =
      typeof file.text === 'function'
        ? await file.text()
        : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'));
            reader.readAsText(file);
          });
    const parsed = parseAndValidateBackup(text, file.size, entries);
    if (!parsed.ok) {
      setErrorMsg(parsed.error);
      return;
    }
    setPreview(parsed);
  };

  const executeImport = async (mode: 'merge' | 'replace') => {
    if (!preview) return;
    const result = await onImportBackup(preview.envelope.entries, mode);
    setPreview(null);
    setStatusMsg(
      mode === 'merge'
        ? `Merged backup: ${result.addedCount} added, ${result.skippedDuplicateCount} duplicate(s) skipped. Total entries: ${result.totalCount}.`
        : `Replaced local log with ${result.totalCount} backup entries.`,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-panel-heading"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="backup-panel-heading" className="text-lg font-semibold text-slate-900">
              Portable Backup &amp; 6-Year Archive
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Service Canada requires keeping EI job search records for 6 years. Download a
              versioned JSON backup to store safely or transfer to another device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                <div>
                  <strong>Entries on this device:</strong> {entries.length}
                </div>
                <div>
                  <strong>Last backed up:</strong>{' '}
                  {workspaceMeta?.lastBackupAt
                    ? new Date(workspaceMeta.lastBackupAt).toLocaleString()
                    : 'Never'}
                </div>
                {reminderState === 'stale-backup' && workspaceMeta && (
                  <div className="mt-0.5 font-medium text-amber-800">
                    {workspaceMeta.changesSinceBackup} change(s) since last backup
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  setErrorMsg(null);
                  await onDownloadBackup();
                  setStatusMsg('Portable backup downloaded.');
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Download Backup
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <label htmlFor="backup-file-input" className="block text-sm font-medium text-slate-900">
              Restore or Import Portable Backup (.json)
            </label>
            <p className="mt-0.5 text-xs text-slate-600">
              Validated strictly before making any changes. Maximum file size: 5 MB.
            </p>
            <input
              id="backup-file-input"
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="mt-3 block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50"
            />

            {preview && (
              <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                <p>
                  <strong>Valid Backup Preview:</strong> {preview.envelope.entries.length} entries
                  found ({preview.newCount} new, {preview.duplicateCount} already on this device).
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => executeImport('merge')}
                    className="rounded-lg bg-emerald-700 px-3.5 py-1.5 font-medium text-white hover:bg-emerald-800"
                  >
                    Merge (Skip Duplicates)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReplaceOpen(true)}
                    className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Replace Existing Log
                  </button>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
            >
              {statusMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <span className="text-xs text-slate-600">
              Using a shared computer? Download a backup before clearing local data.
            </span>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="rounded-lg border border-rose-300 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              Clear All Local Data
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReplaceOpen}
        title="Replace Existing Local Log?"
        message={`This will overwrite all ${entries.length} existing entries on this device with the ${
          preview?.envelope.entries.length ?? 0
        } entries from your backup file.`}
        confirmLabel="Replace All Entries"
        destructive
        onCancel={() => setConfirmReplaceOpen(false)}
        onConfirm={async () => {
          setConfirmReplaceOpen(false);
          await executeImport('replace');
        }}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Local Data?"
        message="This will permanently remove all logged EI job search entries and backup status from this browser. Make sure you have downloaded a portable backup first."
        confirmLabel="Clear All Local Data"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={async () => {
          setConfirmClearOpen(false);
          await onClearAll();
          setPreview(null);
          setStatusMsg('All local job search records have been cleared from this device.');
        }}
      />
    </div>
  );
}
