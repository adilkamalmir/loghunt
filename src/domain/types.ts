export interface ForwardingAliasResponse {
  enabled: boolean;
  forwardingAddress: string | null;
  createdAt: string | null;
}

export interface StagedEmailDraft {
  id: string;
  activityDate: string;
  organization: string;
  position: string;
  contactMethod: ContactMethod;
  outcome: ActivityOutcome;
  jobUrl: string;
  contactInfo: string;
  notes: string;
  duplicateWarning: boolean;
  sinRedactedWarning: boolean;
  missingFields: Array<'organization' | 'position' | 'activityDate'>;
  createdAt: string;
  expiresAt: string;
}

export interface ConfirmDraftRequest {
  activityDate: string;
  category: 'job_application';
  organization: string;
  position: string;
  contactMethod: ContactMethod;
  outcome: ActivityOutcome;
  contactMethodDetail: string;
  contactInfo: string;
  jobUrl: string;
  notes: string;
}

export type ActivityCategory =
  | 'job_application'
  | 'employer_contact'
  | 'interview_evaluation'
  | 'networking'
  | 'job_fair_workshop'
  | 'job_bank_registration'
  | 'resume_cover_letter'
  | 'assessing_opportunities';

export type ContactMethod =
  | 'online_portal'
  | 'company_website'
  | 'job_bank'
  | 'email'
  | 'in_person'
  | 'phone'
  | 'video_call'
  | 'self_directed'
  | 'other';

export type ActivityOutcome =
  | 'submitted'
  | 'waiting'
  | 'follow_up_needed'
  | 'interview_scheduled'
  | 'completed'
  | 'offer_received'
  | 'not_selected'
  | 'no_response';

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

export interface WorkspaceMeta {
  key: 'singleton';
  lastBackupAt: string | null;
  changesSinceBackup: number;
  schemaVersion: '1.0.0';
}

export interface AuditExportRequest {
  claimantName: string;
  startDate: string | null;
  endDate: string | null;
}

export interface PortableBackupEnvelope {
  app: 'loghunt';
  schemaVersion: '1.0.0';
  exportedAt: string;
  entries: JobSearchEntry[];
}

export interface ActivitySummary {
  totalCount: number;
  last7DaysCount: number;
  last14DaysCount: number;
  daysSinceLastActivity: number | null;
  countsByCategory: Record<ActivityCategory, number>;
}

export type BackupReminderState =
  | 'clean'
  | 'unbacked-up'
  | 'stale-backup'
  | 'up-to-date';
