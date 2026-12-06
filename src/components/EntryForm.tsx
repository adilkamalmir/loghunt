import { useEffect, useState, type FormEvent } from 'react';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_CATEGORY_HINTS,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_OUTCOMES,
  ACTIVITY_OUTCOME_LABELS,
  CONTACT_METHODS,
  CONTACT_METHOD_LABELS,
  EMPLOYER_FACING_CATEGORIES,
  FIELD_LIMITS,
} from '../domain/constants';
import type {
  ActivityCategory,
  ActivityOutcome,
  ContactMethod,
  JobSearchEntry,
  JobSearchEntryInput,
} from '../domain/types';
import {
  containsSinPattern,
  entryInputSchema,
  getTodayLocalDate,
  SIN_PRIVACY_WARNING,
} from '../domain/validation';
import type { StorageMode } from '../storage/entryStore';

interface EntryFormProps {
  editingEntry: JobSearchEntry | null;
  storageMode?: StorageMode;
  onSave: (input: JobSearchEntryInput, existingEntry: JobSearchEntry | null) => Promise<void>;
  onCancelEdit: () => void;
}

function emptyFormState(): JobSearchEntryInput {
  return {
    activityDate: getTodayLocalDate(),
    category: 'job_application',
    organization: '',
    position: '',
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: '',
    jobUrl: '',
    outcome: 'submitted',
    notes: '',
  };
}

function entryToFormState(entry: JobSearchEntry): JobSearchEntryInput {
  return {
    activityDate: entry.activityDate,
    category: entry.category,
    organization: entry.organization,
    position: entry.position,
    contactMethod: entry.contactMethod,
    contactMethodDetail: entry.contactMethodDetail,
    contactInfo: entry.contactInfo,
    jobUrl: entry.jobUrl,
    outcome: entry.outcome,
    notes: entry.notes,
  };
}

export function EntryForm({
  editingEntry,
  storageMode = 'indexeddb',
  onSave,
  onCancelEdit,
}: EntryFormProps) {
  const [form, setForm] = useState<JobSearchEntryInput>(() =>
    editingEntry ? entryToFormState(editingEntry) : emptyFormState(),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm(editingEntry ? entryToFormState(editingEntry) : emptyFormState());
    setErrors({});
    setSubmitError(null);
  }, [editingEntry]);

  const hints = ACTIVITY_CATEGORY_HINTS[form.category];
  const isEmployerFacing = EMPLOYER_FACING_CATEGORIES.has(form.category);

  const hasLiveSin =
    containsSinPattern(form.organization) ||
    containsSinPattern(form.position) ||
    containsSinPattern(form.contactMethodDetail) ||
    containsSinPattern(form.contactInfo) ||
    containsSinPattern(form.jobUrl) ||
    containsSinPattern(form.notes);

  const updateField = <K extends keyof JobSearchEntryInput>(
    field: K,
    value: JobSearchEntryInput[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSubmitError(null);
  };

  const handleCategoryChange = (nextCategory: ActivityCategory) => {
    setForm((prev) => {
      const next: JobSearchEntryInput = { ...prev, category: nextCategory };
      if (
        !EMPLOYER_FACING_CATEGORIES.has(nextCategory) &&
        prev.outcome === 'submitted' &&
        (nextCategory === 'resume_cover_letter' ||
          nextCategory === 'assessing_opportunities' ||
          nextCategory === 'job_fair_workshop')
      ) {
        next.outcome = 'completed';
      }
      return next;
    });
    setErrors({});
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const payload: JobSearchEntryInput = {
      ...form,
      contactMethodDetail: form.contactMethod === 'other' ? form.contactMethodDetail : '',
    };

    const parsed = entryInputSchema.safeParse(payload);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    setIsSaving(true);
    try {
      await onSave(parsed.data, editingEntry);
      if (!editingEntry) {
        setForm({
          ...emptyFormState(),
          activityDate: parsed.data.activityDate,
        });
      }
      setErrors({});
    } catch {
      setSubmitError(
        storageMode === 'cloud-api'
          ? 'Unable to reach Cloud Sync. Your unsaved form text has been preserved—check your connection and retry, or switch to Local-Only mode in Account.'
          : 'Unable to save entry locally. Please try again or download a backup.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="entry-form-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="entry-form-heading" className="text-lg font-semibold text-slate-900">
            {editingEntry ? 'Edit Job Search Activity' : 'Log Job Search Activity'}
          </h2>
          <p className="text-xs text-slate-600">
            Covers all Service Canada &ldquo;reasonable and customary efforts&rdquo;. Never enter
            your Social Insurance Number (SIN).
          </p>
        </div>
        {editingEntry && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {hasLiveSin && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
        >
          {SIN_PRIVACY_WARNING}
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="activityDate" className="block text-sm font-medium text-slate-700">
              Activity Date *
            </label>
            <input
              id="activityDate"
              name="activityDate"
              type="date"
              max={getTodayLocalDate()}
              value={form.activityDate}
              onChange={(e) => updateField('activityDate', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {errors.activityDate && (
              <p className="mt-1 text-xs text-rose-600">{errors.activityDate}</p>
            )}
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-slate-700">
              Service Canada Activity Category *
            </label>
            <select
              id="category"
              name="category"
              value={form.category}
              onChange={(e) => handleCategoryChange(e.target.value as ActivityCategory)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {ACTIVITY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {ACTIVITY_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            {errors.category && <p className="mt-1 text-xs text-rose-600">{errors.category}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="organization" className="block text-sm font-medium text-slate-700">
              {hints.orgLabel}
            </label>
            <input
              id="organization"
              name="organization"
              type="text"
              maxLength={FIELD_LIMITS.organizationMax}
              required={isEmployerFacing}
              placeholder={hints.orgPlaceholder}
              value={form.organization}
              onChange={(e) => updateField('organization', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {errors.organization && (
              <p className="mt-1 text-xs text-rose-600">{errors.organization}</p>
            )}
          </div>

          <div>
            <label htmlFor="position" className="block text-sm font-medium text-slate-700">
              {hints.positionLabel}
            </label>
            <input
              id="position"
              name="position"
              type="text"
              maxLength={FIELD_LIMITS.positionMax}
              required={isEmployerFacing}
              placeholder={hints.positionPlaceholder}
              value={form.position}
              onChange={(e) => updateField('position', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {errors.position && <p className="mt-1 text-xs text-rose-600">{errors.position}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contactMethod" className="block text-sm font-medium text-slate-700">
              Method of Contact / Channel *
            </label>
            <select
              id="contactMethod"
              name="contactMethod"
              value={form.contactMethod}
              onChange={(e) => updateField('contactMethod', e.target.value as ContactMethod)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {CONTACT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {CONTACT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
            {errors.contactMethod && (
              <p className="mt-1 text-xs text-rose-600">{errors.contactMethod}</p>
            )}
          </div>

          <div>
            <label htmlFor="outcome" className="block text-sm font-medium text-slate-700">
              Outcome / Status *
            </label>
            <select
              id="outcome"
              name="outcome"
              value={form.outcome}
              onChange={(e) => updateField('outcome', e.target.value as ActivityOutcome)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {ACTIVITY_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {ACTIVITY_OUTCOME_LABELS[o]}
                </option>
              ))}
            </select>
            {errors.outcome && <p className="mt-1 text-xs text-rose-600">{errors.outcome}</p>}
          </div>
        </div>

        {form.contactMethod === 'other' && (
          <div>
            <label
              htmlFor="contactMethodDetail"
              className="block text-sm font-medium text-slate-700"
            >
              Specify Contact Method *
            </label>
            <input
              id="contactMethodDetail"
              name="contactMethodDetail"
              type="text"
              maxLength={FIELD_LIMITS.contactMethodDetailMax}
              placeholder="e.g., Recruiter LinkedIn message"
              value={form.contactMethodDetail}
              onChange={(e) => updateField('contactMethodDetail', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {errors.contactMethodDetail && (
              <p className="mt-1 text-xs text-rose-600">{errors.contactMethodDetail}</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contactInfo" className="block text-sm font-medium text-slate-700">
              Contact Person / Phone / Email (optional)
            </label>
            <input
              id="contactInfo"
              name="contactInfo"
              type="text"
              maxLength={FIELD_LIMITS.contactInfoMax}
              placeholder="e.g., hr@company.ca or 416-555-0199"
              value={form.contactInfo}
              onChange={(e) => updateField('contactInfo', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {errors.contactInfo && (
              <p className="mt-1 text-xs text-rose-600">{errors.contactInfo}</p>
            )}
          </div>

          <div>
            <label htmlFor="jobUrl" className="block text-sm font-medium text-slate-700">
              Job Posting Link (optional)
            </label>
            <input
              id="jobUrl"
              name="jobUrl"
              type="url"
              maxLength={FIELD_LIMITS.jobUrlMax}
              placeholder="https://www.jobbank.gc.ca/..."
              value={form.jobUrl}
              onChange={(e) => updateField('jobUrl', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {errors.jobUrl && <p className="mt-1 text-xs text-rose-600">{errors.jobUrl}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="notes" className="block text-sm font-medium text-slate-700">
            Notes / Details (optional)
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            maxLength={FIELD_LIMITS.notesMax}
            placeholder="Confirmation number, resume version used, or follow-up reminder (do not enter your SIN)"
            value={form.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
          {errors.notes && <p className="mt-1 text-xs text-rose-600">{errors.notes}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {!editingEntry && (
            <button
              type="button"
              onClick={() => {
                setForm(emptyFormState());
                setErrors({});
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Form
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {isSaving ? 'Saving...' : editingEntry ? 'Save Changes' : 'Save Activity'}
          </button>
        </div>
      </form>
    </section>
  );
}
