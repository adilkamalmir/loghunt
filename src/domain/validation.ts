import { z } from 'zod';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_OUTCOMES,
  APP_IDENTIFIER,
  BACKUP_LIMITS,
  CONTACT_METHODS,
  EMPLOYER_FACING_CATEGORIES,
  FIELD_LIMITS,
  MIN_ACTIVITY_DATE,
  SCHEMA_VERSION,
} from './constants';
import type { AuditExportRequest, JobSearchEntryInput, PortableBackupEnvelope } from './types';

// Matches 9-digit Canadian SIN formats (123456789, 123-456-789, 123 456 789)
// with digit-boundary assertions so 10-digit phone numbers (416-555-0199) are not flagged.
const SIN_PATTERN = /(?<!\d)\d{3}(?:[\s-]\d{3}[\s-]\d{3}|\d{6})(?!\d)/;

export const SIN_PRIVACY_WARNING =
  'Possible Social Insurance Number (SIN) detected. Never enter your SIN into LogHunt.';

export function containsSinPattern(value: string): boolean {
  return SIN_PATTERN.test(value);
}

export function getTodayLocalDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isSafeHttpUrl(value: string): boolean {
  if (value === '') {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function noSinString(maxLength: number, fieldLabel: string) {
  return z
    .string()
    .transform((v) => v.trim())
    .pipe(
      z
        .string()
        .max(maxLength, `${fieldLabel} must be ${maxLength} characters or fewer.`)
        .refine((v) => !containsSinPattern(v), { message: SIN_PRIVACY_WARNING }),
    );
}

const activityDateSchema = z
  .string()
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .refine(isValidCalendarDate, { message: 'Enter a valid date in YYYY-MM-DD format.' })
      .refine((v) => v >= MIN_ACTIVITY_DATE, {
        message: `Date must be on or after ${MIN_ACTIVITY_DATE}.`,
      })
      .refine((v) => v <= getTodayLocalDate(), {
        message: 'Activity date cannot be in the future.',
      }),
  );

const safeJobUrlSchema = z
  .string()
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .max(FIELD_LIMITS.jobUrlMax, `Job URL must be ${FIELD_LIMITS.jobUrlMax} characters or fewer.`)
      .refine(isSafeHttpUrl, { message: 'Job URL must start with http:// or https://.' })
      .refine((v) => !containsSinPattern(v), { message: SIN_PRIVACY_WARNING }),
  );

const entryBaseSchema = z.object({
  activityDate: activityDateSchema,
  category: z.enum(ACTIVITY_CATEGORIES),
  organization: noSinString(FIELD_LIMITS.organizationMax, 'Employer / Organization'),
  position: noSinString(FIELD_LIMITS.positionMax, 'Position / Work Sought'),
  contactMethod: z.enum(CONTACT_METHODS),
  contactMethodDetail: noSinString(
    FIELD_LIMITS.contactMethodDetailMax,
    'Other Contact Method Detail',
  ),
  contactInfo: noSinString(FIELD_LIMITS.contactInfoMax, 'Contact Info / Reference'),
  jobUrl: safeJobUrlSchema,
  outcome: z.enum(ACTIVITY_OUTCOMES),
  notes: noSinString(FIELD_LIMITS.notesMax, 'Notes'),
});

function applyEntryConditionalRules<
  T extends z.ZodType<JobSearchEntryInput>,
>(schema: T) {
  return schema.superRefine((data, ctx) => {
    if (EMPLOYER_FACING_CATEGORIES.has(data.category)) {
      if (data.organization.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['organization'],
          message: 'Employer / Organization is required for this activity category.',
        });
      }
      if (data.position.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['position'],
          message: 'Position / Role is required for this activity category.',
        });
      }
    }
    if (data.contactMethod === 'other' && data.contactMethodDetail.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contactMethodDetail'],
        message: 'Please describe the contact method when "Other" is selected.',
      });
    }
  });
}

export const entryInputSchema = applyEntryConditionalRules(entryBaseSchema.strict());

const storedEntryBaseSchema = entryBaseSchema
  .extend({
    id: z.string().uuid('Entry ID must be a valid UUID.'),
    organization: noSinString(FIELD_LIMITS.organizationMax, 'Employer / Organization').default(''),
    position: noSinString(FIELD_LIMITS.positionMax, 'Position / Work Sought').default(''),
    contactMethodDetail: noSinString(
      FIELD_LIMITS.contactMethodDetailMax,
      'Other Contact Method Detail',
    ).default(''),
    contactInfo: noSinString(FIELD_LIMITS.contactInfoMax, 'Contact Info / Reference').default(''),
    jobUrl: safeJobUrlSchema.default(''),
    notes: noSinString(FIELD_LIMITS.notesMax, 'Notes').default(''),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export const storedEntrySchema = applyEntryConditionalRules(storedEntryBaseSchema).superRefine(
  (data, ctx) => {
    if (data.updatedAt < data.createdAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['updatedAt'],
        message: 'updatedAt cannot precede createdAt.',
      });
    }
  },
);

export const auditExportRequestSchema: z.ZodType<AuditExportRequest> = z
  .object({
    claimantName: noSinString(FIELD_LIMITS.claimantNameMax, 'Claimant Name'),
    startDate: z
      .string()
      .nullable()
      .refine((v) => v === null || v === '' || isValidCalendarDate(v), {
        message: 'Start date must be a valid YYYY-MM-DD date.',
      })
      .transform((v) => (v === '' ? null : v)),
    endDate: z
      .string()
      .nullable()
      .refine((v) => v === null || v === '' || isValidCalendarDate(v), {
        message: 'End date must be a valid YYYY-MM-DD date.',
      })
      .transform((v) => (v === '' ? null : v)),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.startDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'End date must be on or after start date.',
      });
    }
  });

export const portableBackupSchema: z.ZodType<PortableBackupEnvelope> = z
  .object({
    app: z.literal(APP_IDENTIFIER),
    schemaVersion: z.literal(SCHEMA_VERSION),
    exportedAt: z.string().datetime({ offset: true }),
    entries: z
      .array(storedEntrySchema)
      .max(BACKUP_LIMITS.maxEntries, `Backup cannot exceed ${BACKUP_LIMITS.maxEntries} entries.`),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.entries.length; i += 1) {
      const id = data.entries[i].id;
      if (seen.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['entries', i, 'id'],
          message: 'Backup contains duplicate entry identifiers.',
        });
      }
      seen.add(id);
    }
  });
