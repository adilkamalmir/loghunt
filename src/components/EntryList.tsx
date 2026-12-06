import { useMemo, useState } from 'react';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_OUTCOMES,
  ACTIVITY_OUTCOME_LABELS,
  CONTACT_METHOD_LABELS,
} from '../domain/constants';
import type { ActivityCategory, ActivityOutcome, JobSearchEntry } from '../domain/types';
import { isSafeHttpUrl } from '../domain/validation';
import { ConfirmDialog } from './ConfirmDialog';

interface EntryListProps {
  entries: JobSearchEntry[];
  onEdit: (entry: JobSearchEntry) => void;
  onDelete: (id: string) => Promise<void>;
}

export function EntryList({ entries, onEdit, onDelete }: EntryListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ActivityCategory | 'all'>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<ActivityOutcome | 'all'>('all');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [pendingDelete, setPendingDelete] = useState<JobSearchEntry | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) {
        return false;
      }
      if (outcomeFilter !== 'all' && entry.outcome !== outcomeFilter) {
        return false;
      }
      if (startDateFilter && entry.activityDate < startDateFilter) {
        return false;
      }
      if (endDateFilter && entry.activityDate > endDateFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          entry.organization,
          entry.position,
          entry.contactInfo,
          entry.notes,
          entry.jobUrl,
          ACTIVITY_CATEGORY_LABELS[entry.category],
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      const dateCmp = a.activityDate.localeCompare(b.activityDate);
      if (dateCmp !== 0) {
        return sortOrder === 'newest' ? -dateCmp : dateCmp;
      }
      const createdCmp = a.createdAt.localeCompare(b.createdAt);
      return sortOrder === 'newest' ? -createdCmp : createdCmp;
    });

    return list;
  }, [entries, searchQuery, categoryFilter, outcomeFilter, startDateFilter, endDateFilter, sortOrder]);

  const hasFilters =
    searchQuery !== '' ||
    categoryFilter !== 'all' ||
    outcomeFilter !== 'all' ||
    startDateFilter !== '' ||
    endDateFilter !== '';

  return (
    <section
      aria-labelledby="entry-list-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="entry-list-heading" className="text-lg font-semibold text-slate-900">
            Job Search Log ({filteredEntries.length}
            {filteredEntries.length !== entries.length ? ` of ${entries.length}` : ''})
          </h2>
          <p className="text-xs text-slate-600">
            Saved locally on this device. Use Audit Export to generate your Service Canada PDF or CSV.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sort-order" className="text-xs font-medium text-slate-600">
            Sort:
          </label>
          <select
            id="sort-order"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="search"
          aria-label="Search entries"
          placeholder="Search employer, role, notes..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 lg:col-span-2"
        />
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as ActivityCategory | 'all')}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          <option value="all">All Categories</option>
          {ACTIVITY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {ACTIVITY_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by outcome"
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value as ActivityOutcome | 'all')}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          <option value="all">All Outcomes</option>
          {ACTIVITY_OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {ACTIVITY_OUTCOME_LABELS[o]}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            aria-label="Filter from date"
            value={startDateFilter}
            onChange={(e) => setStartDateFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs text-slate-900"
          />
          <input
            type="date"
            aria-label="Filter to date"
            value={endDateFilter}
            onChange={(e) => setEndDateFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      {hasFilters && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCategoryFilter('all');
              setOutcomeFilter('all');
              setStartDateFilter('');
              setEndDateFilter('');
            }}
            className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
          >
            Clear filters
          </button>
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
          {entries.length === 0
            ? 'No job search activities logged yet. Add your first activity above to start building your 6-year EI record.'
            : 'No logged activities match your current search or filters.'}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-200">
          {filteredEntries.map((entry) => {
            const methodLabel =
              entry.contactMethod === 'other' && entry.contactMethodDetail
                ? `Other: ${entry.contactMethodDetail}`
                : CONTACT_METHOD_LABELS[entry.contactMethod];
            const safeLink = entry.jobUrl && isSafeHttpUrl(entry.jobUrl) ? entry.jobUrl : null;

            return (
              <li key={entry.id} className="py-4 first:pt-2 last:pb-2">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{entry.activityDate}</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {ACTIVITY_CATEGORY_LABELS[entry.category]}
                      </span>
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-800">
                        {ACTIVITY_OUTCOME_LABELS[entry.outcome]}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 break-words">
                      {entry.organization || 'Self-Directed EI Effort'}
                      {entry.position ? ` — ${entry.position}` : ''}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>Method: {methodLabel}</span>
                      {entry.contactInfo && <span>Contact: {entry.contactInfo}</span>}
                      {safeLink && (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-700 underline break-all hover:text-sky-900"
                        >
                          Job Posting Link
                        </a>
                      )}
                    </div>

                    {entry.notes && (
                      <p className="text-xs text-slate-700 whitespace-pre-wrap break-words">
                        {entry.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit(entry)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(entry)}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete Activity Entry?"
        message={
          pendingDelete
            ? `Permanently delete the ${pendingDelete.activityDate} "${
                pendingDelete.organization || ACTIVITY_CATEGORY_LABELS[pendingDelete.category]
              }" entry from this device?`
            : ''
        }
        confirmLabel="Delete Entry"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const id = pendingDelete.id;
          setPendingDelete(null);
          await onDelete(id);
        }}
      />
    </section>
  );
}
