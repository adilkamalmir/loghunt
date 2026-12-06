import {
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_OUTCOME_LABELS,
  CONTACT_METHOD_LABELS,
} from '../domain/constants';
import type { JobSearchEntry } from '../domain/types';

export const AUDIT_CSV_HEADERS = [
  'Date',
  'Activity Category',
  'Employer / Organization',
  'Position / Work Sought',
  'Method',
  'Contact / Reference',
  'Job Posting URL',
  'Outcome',
  'Notes',
] as const;

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(rawValue: string): string {
  let value = rawValue;
  const trimmed = value.trimStart();
  if (FORMULA_PREFIX_RE.test(value) || FORMULA_PREFIX_RE.test(trimmed)) {
    value = `'${value}`;
  }
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function sortEntriesChronologically(entries: JobSearchEntry[]): JobSearchEntry[] {
  return [...entries].sort((a, b) => {
    const dateCmp = a.activityDate.localeCompare(b.activityDate);
    if (dateCmp !== 0) return dateCmp;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function filterEntriesByDateRange(
  entries: JobSearchEntry[],
  startDate: string | null,
  endDate: string | null,
): JobSearchEntry[] {
  return entries.filter((e) => {
    if (startDate && e.activityDate < startDate) return false;
    if (endDate && e.activityDate > endDate) return false;
    return true;
  });
}

export function formatExportRangeFilename(
  entries: JobSearchEntry[],
  startDate: string | null,
  endDate: string | null,
  ext: 'pdf' | 'csv',
): string {
  const sorted = sortEntriesChronologically(entries);
  const effectiveStart = startDate ?? sorted[0]?.activityDate ?? 'all';
  const effectiveEnd = endDate ?? sorted[sorted.length - 1]?.activityDate ?? 'all';
  return `ei-job-search-record-${effectiveStart}-to-${effectiveEnd}.${ext}`;
}

export function generateAuditCsv(entries: JobSearchEntry[]): string {
  const sorted = sortEntriesChronologically(entries);
  const rows: string[] = [AUDIT_CSV_HEADERS.map(sanitizeCsvCell).join(',')];

  for (const entry of sorted) {
    const methodLabel =
      entry.contactMethod === 'other' && entry.contactMethodDetail
        ? `Other: ${entry.contactMethodDetail}`
        : CONTACT_METHOD_LABELS[entry.contactMethod];

    const cells = [
      entry.activityDate,
      ACTIVITY_CATEGORY_LABELS[entry.category],
      entry.organization,
      entry.position,
      methodLabel,
      entry.contactInfo,
      entry.jobUrl,
      ACTIVITY_OUTCOME_LABELS[entry.outcome],
      entry.notes,
    ];
    rows.push(cells.map((cell) => sanitizeCsvCell(cell)).join(','));
  }

  return `${rows.join('\r\n')}\r\n`;
}
