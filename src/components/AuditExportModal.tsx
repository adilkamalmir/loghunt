import { useEffect, useMemo, useState } from 'react';
import { FIELD_LIMITS } from '../domain/constants';
import type { JobSearchEntry } from '../domain/types';
import {
  auditExportRequestSchema,
  containsSinPattern,
  SIN_PRIVACY_WARNING,
} from '../domain/validation';
import {
  filterEntriesByDateRange,
  formatExportRangeFilename,
  generateAuditCsv,
} from '../export/auditCsv';
import { formatBytes, generateAuditPdf, type PdfSizeStatus } from '../export/auditPdf';

interface AuditExportModalProps {
  open: boolean;
  entries: JobSearchEntry[];
  onClose: () => void;
}

export function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AuditExportModal({ open, entries, onClose }: AuditExportModalProps) {
  const [claimantName, setClaimantName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPdfInfo, setLastPdfInfo] = useState<{
    byteSize: number;
    sizeStatus: PdfSizeStatus;
    filename: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const matchingEntries = useMemo(
    () => filterEntriesByDateRange(entries, startDate || null, endDate || null),
    [entries, startDate, endDate],
  );

  if (!open) {
    return null;
  }

  const validateAndPrepare = () => {
    setErrorMsg(null);
    const parsed = auditExportRequestSchema.safeParse({
      claimantName,
      startDate: startDate || null,
      endDate: endDate || null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid export options.');
      return null;
    }
    const filtered = filterEntriesByDateRange(
      entries,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    if (filtered.length === 0) {
      setErrorMsg('No matching job search activities exist for the selected date range.');
      return null;
    }
    return { request: parsed.data, filtered };
  };

  const handleExportPdf = () => {
    const prepared = validateAndPrepare();
    if (!prepared) return;
    const result = generateAuditPdf(prepared.filtered, prepared.request);
    setLastPdfInfo({
      byteSize: result.byteSize,
      sizeStatus: result.sizeStatus,
      filename: result.filename,
    });
    triggerFileDownload(result.blob, result.filename);
  };

  const handleExportCsv = () => {
    const prepared = validateAndPrepare();
    if (!prepared) return;
    const csvText = generateAuditCsv(prepared.filtered);
    const filename = formatExportRangeFilename(
      prepared.filtered,
      prepared.request.startDate,
      prepared.request.endDate,
      'csv',
    );
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    triggerFileDownload(blob, filename);
  };

  const liveSinWarning = containsSinPattern(claimantName);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-export-heading"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="audit-export-heading" className="text-lg font-semibold text-slate-900">
              Service Canada Audit Template Export
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Generates an unencrypted, chronological PDF (&lt;5 MB for My Service Canada Account)
              or formula-safe CSV spreadsheet.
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

        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="export-claimant-name" className="block text-sm font-medium text-slate-700">
              Claimant Name for PDF Header (optional — not saved locally)
            </label>
            <input
              id="export-claimant-name"
              type="text"
              maxLength={FIELD_LIMITS.claimantNameMax}
              placeholder="Leave blank to fill by hand later (never enter your SIN)"
              value={claimantName}
              onChange={(e) => {
                setClaimantName(e.target.value);
                setErrorMsg(null);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            {liveSinWarning && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-700">
                {SIN_PRIVACY_WARNING}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="export-start-date" className="block text-sm font-medium text-slate-700">
                Start Date (optional)
              </label>
              <input
                id="export-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setErrorMsg(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="export-end-date" className="block text-sm font-medium text-slate-700">
                End Date (optional)
              </label>
              <input
                id="export-end-date"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setErrorMsg(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            Matching entries for export: <strong>{matchingEntries.length}</strong> of{' '}
            {entries.length} total logged activities.
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          {lastPdfInfo && (
            <div
              role="status"
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                lastPdfInfo.sizeStatus === 'over-limit'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : lastPdfInfo.sizeStatus === 'caution'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <strong>Generated {lastPdfInfo.filename}</strong> ({formatBytes(lastPdfInfo.byteSize)})
              {lastPdfInfo.sizeStatus === 'over-limit' &&
                ' — Exceeds Service Canada’s 5 MB MSCA upload limit. Please export narrower date ranges.'}
              {lastPdfInfo.sizeStatus === 'caution' &&
                ' — Approaching Service Canada’s 5 MB MSCA upload limit.'}
              {lastPdfInfo.sizeStatus === 'ok' &&
                ' — Unencrypted and within Service Canada’s 5 MB MSCA upload limit.'}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Download CSV
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Download Audit PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
