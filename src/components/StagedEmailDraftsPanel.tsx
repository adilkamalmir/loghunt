import { useState, type FormEvent } from 'react';
import type { StagedEmailDraft } from '../domain/types';
import { containsSinPattern, SIN_PRIVACY_WARNING } from '../domain/validation';
import type { EmailForwardingClient } from '../storage/emailForwardingClient';

interface StagedEmailDraftsPanelProps {
  drafts: StagedEmailDraft[];
  client: EmailForwardingClient;
  onDraftResolved: () => Promise<void>;
}

export function StagedEmailDraftsPanel({
  drafts,
  client,
  onDraftResolved,
}: StagedEmailDraftsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [organization, setOrganization] = useState('');
  const [position, setPosition] = useState('');
  const [activityDate, setActivityDate] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (drafts.length === 0) {
    return null;
  }

  const startReview = (draft: StagedEmailDraft) => {
    setEditingId(draft.id);
    setOrganization(draft.organization);
    setPosition(draft.position);
    setActivityDate(draft.activityDate);
    setJobUrl(draft.jobUrl);
    setNotes(draft.notes);
    setError(null);
  };

  const handleConfirm = async (e: FormEvent, draft: StagedEmailDraft) => {
    e.preventDefault();
    setError(null);

    if ([organization, position, jobUrl, notes].some((v) => containsSinPattern(v))) {
      setError(SIN_PRIVACY_WARNING);
      return;
    }

    setBusy(true);
    try {
      await client.confirmDraft(draft.id, {
        activityDate,
        category: 'job_application',
        organization,
        position,
        contactMethod: draft.contactMethod,
        outcome: draft.outcome,
        contactMethodDetail: '',
        contactInfo: draft.contactInfo,
        jobUrl,
        notes,
      });
      setEditingId(null);
      await onDraftResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async (draftId: string) => {
    setBusy(true);
    setError(null);
    try {
      await client.dismissDraft(draftId);
      if (editingId === draftId) setEditingId(null);
      await onDraftResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dismiss draft.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Staged Email Confirmations"
      className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-amber-950">
            Forwarded Emails Needing Review ({drafts.length})
          </h2>
          <p className="text-xs text-amber-800">
            Incomplete, duplicate-flagged, or SIN-redacted forwards wait here for up to 30 days.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}

      <div className="mt-3 space-y-3">
        {drafts.map((draft) => {
          const isEditing = editingId === draft.id;
          return (
            <div
              key={draft.id}
              className="rounded-lg border border-amber-200 bg-white p-3 text-sm shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900">
                    {draft.position || '(Missing position)'} —{' '}
                    {draft.organization || '(Missing employer)'}
                  </p>
                  <p className="text-xs text-slate-500">Date: {draft.activityDate}</p>
                </div>
                <div className="flex gap-2">
                  {!isEditing && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startReview(draft)}
                      className="rounded-md bg-[#26374A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1c2a38]"
                    >
                      Review & Save
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDismiss(draft.id)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>

              {draft.sinRedactedWarning && (
                <p className="mt-2 rounded bg-rose-50 px-2.5 py-1 text-xs text-rose-800">
                  Privacy notice: A 9-digit SIN pattern was detected in this email and stripped.
                  Verify no SIN remains before saving.
                </p>
              )}

              {draft.duplicateWarning && (
                <p className="mt-2 rounded bg-amber-100 px-2.5 py-1 text-xs text-amber-900">
                  Possible duplicate: An entry with the same employer, position, and date already
                  exists in your log.
                </p>
              )}

              {isEditing && (
                <form onSubmit={(e) => handleConfirm(e, draft)} className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="text-xs font-medium text-slate-700">
                      Employer *
                      <input
                        type="text"
                        required
                        maxLength={150}
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Position *
                      <input
                        type="text"
                        required
                        maxLength={150}
                        value={position}
                        onChange={(e) => setPosition(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Date *
                      <input
                        type="date"
                        required
                        value={activityDate}
                        onChange={(e) => setActivityDate(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </label>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="text-xs font-medium text-slate-700">
                      Job URL
                      <input
                        type="url"
                        maxLength={500}
                        value={jobUrl}
                        onChange={(e) => setJobUrl(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Notes
                      <input
                        type="text"
                        maxLength={1000}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded border border-slate-300 px-3 py-1 text-xs text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-[#26374A] px-3 py-1 text-xs font-medium text-white hover:bg-[#1c2a38] disabled:opacity-60"
                    >
                      {busy ? 'Saving...' : 'Confirm & Save Entry'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
