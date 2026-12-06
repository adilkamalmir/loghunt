import type { ActivityCategory, ActivityOutcome, ContactMethod } from './types';

export const SCHEMA_VERSION = '1.0.0' as const;
export const APP_IDENTIFIER = 'loghunt' as const;

export const MIN_ACTIVITY_DATE = '2000-01-01';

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
  maxFileBytes: 5 * 1024 * 1024, // 5 MB
  maxEntries: 10_000,
} as const;

export const MSCA_PDF_LIMITS = {
  cautionBytes: 4.5 * 1024 * 1024,
  maxBytes: 5 * 1024 * 1024, // 5 MB
} as const;

export const ACTIVITY_CATEGORIES: readonly ActivityCategory[] = [
  'job_application',
  'employer_contact',
  'interview_evaluation',
  'networking',
  'job_fair_workshop',
  'job_bank_registration',
  'resume_cover_letter',
  'assessing_opportunities',
] as const;

export const EMPLOYER_FACING_CATEGORIES: ReadonlySet<ActivityCategory> = new Set([
  'job_application',
  'employer_contact',
  'interview_evaluation',
]);

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  job_application: 'Job Application',
  employer_contact: 'Contacting a Prospective Employer',
  interview_evaluation: 'Interview / Competency Evaluation',
  networking: 'Networking',
  job_fair_workshop: 'Job Fair / Workshop / Employment Event',
  job_bank_registration: 'Registering with Job Bank / Job Board / Agency',
  resume_cover_letter: 'Preparing Resume / Cover Letter',
  assessing_opportunities: 'Assessing Employment Opportunities',
};

export const ACTIVITY_CATEGORY_HINTS: Record<
  ActivityCategory,
  { orgLabel: string; orgPlaceholder: string; positionLabel: string; positionPlaceholder: string }
> = {
  job_application: {
    orgLabel: 'Employer / Organization *',
    orgPlaceholder: 'e.g., Maple Leaf Logistics',
    positionLabel: 'Position Sought *',
    positionPlaceholder: 'e.g., Warehouse Coordinator',
  },
  employer_contact: {
    orgLabel: 'Employer / Organization *',
    orgPlaceholder: 'e.g., Northern Health Clinic',
    positionLabel: 'Position / Role Discussed *',
    positionPlaceholder: 'e.g., Administrative Assistant',
  },
  interview_evaluation: {
    orgLabel: 'Employer / Organization *',
    orgPlaceholder: 'e.g., Civic Tech Services',
    positionLabel: 'Position / Assessment *',
    positionPlaceholder: 'e.g., Customer Support Specialist',
  },
  networking: {
    orgLabel: 'Organization / Contact / Group (optional)',
    orgPlaceholder: 'e.g., Local Tech Meetup or Former Colleague',
    positionLabel: 'Target Role / Topic (optional)',
    positionPlaceholder: 'e.g., Informational chat about analyst openings',
  },
  job_fair_workshop: {
    orgLabel: 'Event / Host Organization (optional)',
    orgPlaceholder: 'e.g., City Employment Centre Job Fair',
    positionLabel: 'Focus / Target Role (optional)',
    positionPlaceholder: 'e.g., Trades & Manufacturing Hiring Event',
  },
  job_bank_registration: {
    orgLabel: 'Job Board / Agency / Platform (optional)',
    orgPlaceholder: 'e.g., Government of Canada Job Bank',
    positionLabel: 'Target Role / Alert Setup (optional)',
    positionPlaceholder: 'e.g., Created profile & daily job alerts',
  },
  resume_cover_letter: {
    orgLabel: 'Target Organization / Subject (optional)',
    orgPlaceholder: 'e.g., General Resume Update or Retail Roles',
    positionLabel: 'Target Position / Focus (optional)',
    positionPlaceholder: 'e.g., Tailored resume for office administration',
  },
  assessing_opportunities: {
    orgLabel: 'Platform / Sector Reviewed (optional)',
    orgPlaceholder: 'e.g., Job Bank, Indeed, Local Classifieds',
    positionLabel: 'Target Role / Area (optional)',
    positionPlaceholder: 'e.g., Reviewed 12 regional postings',
  },
};

export const CONTACT_METHODS: readonly ContactMethod[] = [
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

export const CONTACT_METHOD_LABELS: Record<ContactMethod, string> = {
  online_portal: 'Online Portal (Indeed, LinkedIn, etc.)',
  company_website: 'Company Website',
  job_bank: 'Government of Canada Job Bank',
  email: 'Email',
  in_person: 'In-Person',
  phone: 'Phone',
  video_call: 'Video Call',
  self_directed: 'Self-Directed',
  other: 'Other',
};

export const ACTIVITY_OUTCOMES: readonly ActivityOutcome[] = [
  'submitted',
  'waiting',
  'follow_up_needed',
  'interview_scheduled',
  'completed',
  'offer_received',
  'not_selected',
  'no_response',
] as const;

export const ACTIVITY_OUTCOME_LABELS: Record<ActivityOutcome, string> = {
  submitted: 'Submitted / Applied',
  waiting: 'Waiting for Response',
  follow_up_needed: 'Follow-Up Needed',
  interview_scheduled: 'Interview Scheduled',
  completed: 'Completed',
  offer_received: 'Offer Received',
  not_selected: 'Position Filled / Not Selected',
  no_response: 'No Response',
};
