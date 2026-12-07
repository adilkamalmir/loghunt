import { z } from 'zod';

export const SCHEMA_VERSION = '1.0.0' as const;
export const APP_IDENTIFIER = 'loghunt' as const;
export const MIN_ACTIVITY_DATE = '2000-01-01';
export const CONSENT_POLICY_VERSION = '2026-12-v1' as const;

export const FIELD_LIMITS = {
  organizationMax: 150,
  positionMax: 150,
  contactMethodDetailMax: 60,
  contactInfoMax: 200,
  jobUrlMax: 500,
  notesMax: 1000,
  claimantNameMax: 120,
} as const;

export const BACKUP_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxEntries: 10_000,
} as const;

export const ACTIVITY_CATEGORIES = [
  'job_application',
  'employer_contact',
  'interview_evaluation',
  'networking',
  'job_fair_workshop',
  'job_bank_registration',
  'resume_cover_letter',
  'assessing_opportunities',
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const EMPLOYER_FACING_CATEGORIES: ReadonlySet<ActivityCategory> = new Set([
  'job_application',
  'employer_contact',
  'interview_evaluation',
]);

export const CONTACT_METHODS = [
  'online_portal',
  'company_website',
  'job_bank',
  'email',
  'in_person',
  'phone',
  'video_call',
  'self_directed',
  'other',
] as const;

export type ContactMethod = (typeof CONTACT_METHODS)[number];

export const ACTIVITY_OUTCOMES = [
  'submitted',
  'waiting',
  'follow_up_needed',
  'interview_scheduled',
  'completed',
  'offer_received',
  'not_selected',
  'no_response',
] as const;

export type ActivityOutcome = (typeof ACTIVITY_OUTCOMES)[number];

export interface JobSearchEntry {
  id: string;
  activityDate: string;
  category: ActivityCategory;
  organization: string;
  position: string;
  contactMethod: ContactMethod;
  contactMethodDetail: string;
  contactInfo: string;
  jobUrl: string;
  outcome: ActivityOutcome;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobSearchEntryInput {
  activityDate: string;
  category: ActivityCategory;
  organization: string;
  position: string;
  contactMethod: ContactMethod;
  contactMethodDetail: string;
  contactInfo: string;
  jobUrl: string;
  outcome: ActivityOutcome;
  notes: string;
}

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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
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
  if (value === '') return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function noSinString(maxLength: number, fieldLabel: string) {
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

export const entryBaseSchema = z.object({
  activityDate: activityDateSchema,
  category: z.enum(ACTIVITY_CATEGORIES),
  organization: noSinString(FIELD_LIMITS.organizationMax, 'Employer / Organization').default(''),
  position: noSinString(FIELD_LIMITS.positionMax, 'Position / Work Sought').default(''),
  contactMethod: z.enum(CONTACT_METHODS),
  contactMethodDetail: noSinString(
    FIELD_LIMITS.contactMethodDetailMax,
    'Other Contact Method Detail',
  ).default(''),
  contactInfo: noSinString(FIELD_LIMITS.contactInfoMax, 'Contact Info / Reference').default(''),
  jobUrl: safeJobUrlSchema.default(''),
  outcome: z.enum(ACTIVITY_OUTCOMES),
  notes: noSinString(FIELD_LIMITS.notesMax, 'Notes').default(''),
});

export function applyEntryConditionalRules<T extends z.ZodType<JobSearchEntryInput>>(schema: T) {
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

export const entryPayloadSchema = applyEntryConditionalRules(entryBaseSchema.strict());

export const storedEntrySchema = applyEntryConditionalRules(
  entryBaseSchema
    .extend({
      id: z.string().uuid('Entry ID must be a valid UUID.'),
      createdAt: z.string().datetime({ offset: true }),
      updatedAt: z.string().datetime({ offset: true }),
    })
    .strict(),
).superRefine((data, ctx) => {
  if (data.updatedAt < data.createdAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['updatedAt'],
      message: 'updatedAt cannot precede createdAt.',
    });
  }
});

export const entriesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    startDate: z
      .string()
      .optional()
      .refine((v) => !v || isValidCalendarDate(v), { message: 'Invalid startDate.' }),
    endDate: z
      .string()
      .optional()
      .refine((v) => !v || isValidCalendarDate(v), { message: 'Invalid endDate.' }),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.startDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'endDate must be on or after startDate.',
      });
    }
  });

export const authEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254)
  .refine((v) => !containsSinPattern(v), { message: SIN_PRIVACY_WARNING });

export const resendVerificationSchema = z
  .object({
    email: authEmailSchema,
    password: z.string().min(1).max(128).optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: z.string().min(12, 'New password must be at least 12 characters.').max(128),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.currentPassword === data.newPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPassword'],
        message: 'New password must be different from your current password.',
      });
    }
  });

export const INBOUND_EMAIL_LIMITS = {
  maxPayloadBytes: 1024 * 1024, // 1 MB
  maxPendingDrafts: 50,
  draftTtlDays: 30,
} as const;

export const forwardingAliasResponseSchema = z
  .object({
    enabled: z.boolean(),
    forwardingAddress: z.string().nullable(),
    createdAt: z.string().datetime({ offset: true }).nullable(),
  })
  .strict();

export type ForwardingAliasResponse = z.infer<typeof forwardingAliasResponseSchema>;

export const inboundEmailPayloadSchema = z
  .object({
    recipientAlias: z.string().trim().min(1).max(128),
    senderEmail: authEmailSchema,
    spfPass: z.boolean(),
    dkimPass: z.boolean(),
    subject: z.string().trim().max(500).default(''),
    receivedAt: z.string().datetime({ offset: true }),
    textBody: z.string().max(INBOUND_EMAIL_LIMITS.maxPayloadBytes).optional(),
    htmlBody: z.string().max(INBOUND_EMAIL_LIMITS.maxPayloadBytes).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((!data.textBody || data.textBody.trim().length === 0) && (!data.htmlBody || data.htmlBody.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['textBody'],
        message: 'Either textBody or htmlBody must be non-empty.',
      });
    }
  });

export type InboundEmailPayload = z.infer<typeof inboundEmailPayloadSchema>;

export const stagedEmailDraftSchema = z
  .object({
    id: z.string().uuid(),
    activityDate: activityDateSchema,
    organization: noSinString(FIELD_LIMITS.organizationMax, 'Employer / Organization').default(''),
    position: noSinString(FIELD_LIMITS.positionMax, 'Position / Work Sought').default(''),
    contactMethod: z.enum(CONTACT_METHODS),
    outcome: z.enum(ACTIVITY_OUTCOMES),
    jobUrl: safeJobUrlSchema.default(''),
    contactInfo: noSinString(FIELD_LIMITS.contactInfoMax, 'Contact Info / Reference').default(''),
    notes: noSinString(FIELD_LIMITS.notesMax, 'Notes').default(''),
    duplicateWarning: z.boolean(),
    sinRedactedWarning: z.boolean(),
    missingFields: z.array(z.enum(['organization', 'position', 'activityDate'])),
    createdAt: z.string().datetime({ offset: true }),
    expiresAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type StagedEmailDraft = z.infer<typeof stagedEmailDraftSchema>;

export const confirmDraftRequestSchema = applyEntryConditionalRules(
  entryBaseSchema
    .extend({
      category: z.literal('job_application'),
    })
    .strict(),
);

export type ConfirmDraftRequest = z.infer<typeof confirmDraftRequestSchema>;
