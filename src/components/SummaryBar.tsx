import { ACTIVITY_CATEGORIES, ACTIVITY_CATEGORY_LABELS } from '../domain/constants';
import type { ActivitySummary, BackupReminderState } from '../domain/types';

interface SummaryBarProps {
  summary: ActivitySummary;
  backupReminder: BackupReminderState;
  changesSinceBackup: number;
  onDownloadBackup: () => Promise<void>;
}

export function SummaryBar({
  summary,
  backupReminder,
  changesSinceBackup,
  onDownloadBackup,
}: SummaryBarProps) {
  const activeCategories = ACTIVITY_CATEGORIES.filter(
    (cat) => summary.countsByCategory[cat] > 0,
  );

  return (
    <section aria-labelledby="summary-heading" className="space-y-3">
      <h2 id="summary-heading" className="sr-only">
        Activity Summary
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-xs font-medium text-slate-600">Past 7 Days</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{summary.last7DaysCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-xs font-medium text-slate-600">Past 14 Days (EI Period)</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{summary.last14DaysCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-xs font-medium text-slate-600">Total Logged</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{summary.totalCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-xs font-medium text-slate-600">Days Since Last Log</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {summary.daysSinceLastActivity === null ? '—' : summary.daysSinceLastActivity}
          </div>
        </div>
      </div>

      {activeCategories.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <span className="font-medium text-slate-600">By Qualifying Category:</span>
          {activeCategories.map((cat) => (
            <span
              key={cat}
              className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-800"
            >
              {ACTIVITY_CATEGORY_LABELS[cat]}: {summary.countsByCategory[cat]}
            </span>
          ))}
        </div>
      )}

      {(backupReminder === 'unbacked-up' || backupReminder === 'stale-backup') && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          <span>
            {backupReminder === 'unbacked-up'
              ? 'You have logged activities not yet backed up. Download a portable backup to protect your 6-year EI record.'
              : `${changesSinceBackup} change(s) since your last backup.`}
          </span>
          <button
            type="button"
            onClick={onDownloadBackup}
            className="rounded-md bg-amber-900 px-3 py-1 font-medium text-white hover:bg-amber-800"
          >
            Download Backup
          </button>
        </div>
      )}
    </section>
  );
}
