import { useEffect } from 'react';
import { ACTIVITY_CATEGORIES, ACTIVITY_CATEGORY_LABELS } from '../domain/constants';

interface GuidanceDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function GuidanceDrawer({ open, onClose }: GuidanceDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guidance-heading"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="guidance-heading" className="text-lg font-semibold text-slate-900">
              Service Canada EI Job Search Record-Keeping Guide
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Plain-language summary of Service Canada&apos;s published expectations for regular EI
              claimants.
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

        <div className="mt-4 space-y-4 text-sm text-slate-700">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <strong>Disclaimer:</strong> LogHunt is an independent, free, open-source utility and is{' '}
            <strong>not affiliated with Service Canada</strong> or the Government of Canada. This
            guide is informational only and does <strong>not</strong> constitute legal advice.
          </div>

          <div>
            <h3 className="font-semibold text-slate-900">
              1. Qualifying &ldquo;Reasonable and Customary Efforts&rdquo;
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Service Canada expects sustained, continuous job search efforts—not just direct
              applications. LogHunt supports all recognized categories:
            </p>
            <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
              {ACTIVITY_CATEGORIES.map((cat) => (
                <li key={cat} className="rounded-md bg-slate-100 px-2.5 py-1.5 text-slate-800">
                  {ACTIVITY_CATEGORY_LABELS[cat]}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-slate-900">2. What Your Log Should Capture</h3>
            <p className="mt-1 text-xs text-slate-600">
              Include the <strong>date</strong>, <strong>employer or organization</strong> (or job
              board/platform), <strong>position or work sought</strong>,{' '}
              <strong>method of contact</strong>, <strong>contact info or posting link</strong>, and{' '}
              <strong>outcome</strong>. Employers are not required to sign your job search log.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-slate-900">
              3. 6-Year Retention &amp; Audit Submission (MSCA)
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600">
              <li>
                <strong>Keep records for 6 years:</strong> Service Canada may review or audit past
                claims retroactively. Download portable backups regularly and save exported PDFs.
              </li>
              <li>
                <strong>My Service Canada Account (MSCA) uploads:</strong> Uploaded PDFs must be{' '}
                <strong>unencrypted</strong> (not password-protected) and under{' '}
                <strong>5 MB</strong> per file.
              </li>
              <li>
                <strong>Never store your SIN in LogHunt:</strong> Our Audit PDF includes a blank
                handwritten SIN box if you ever need to mail physical copies.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
