import {
  containsSinPattern,
  FIELD_LIMITS,
  getTodayLocalDate,
  isSafeHttpUrl,
  isValidCalendarDate,
  type ActivityOutcome,
  type ContactMethod,
  type InboundEmailPayload,
} from '@loghunt/contracts';

export interface ExtractedEmailDraft {
  activityDate: string;
  organization: string;
  position: string;
  contactMethod: ContactMethod;
  outcome: ActivityOutcome;
  jobUrl: string;
  contactInfo: string;
  notes: string;
  sinRedactedWarning: boolean;
  missingFields: Array<'organization' | 'position' | 'activityDate'>;
}

const GLOBAL_SIN_PATTERN = /(?<!\d)\d{3}(?:[\s-]\d{3}[\s-]\d{3}|\d{6})(?!\d)/g;

/**
 * Strips HTML tags, script/style blocks, and decodes basic entities into clean plain text.
 */
export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function redactSinIfPresent(value: string): { value: string; redacted: boolean } {
  if (!containsSinPattern(value)) {
    return { value, redacted: false };
  }
  const cleaned = value.replace(GLOBAL_SIN_PATTERN, '').replace(/\s{2,}/g, ' ').trim();
  return { value: cleaned, redacted: true };
}

function clampField(value: string, maxLength: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength).trim() : trimmed;
}

function extractDate(receivedAt: string): string {
  const candidate = receivedAt.slice(0, 10);
  const today = getTodayLocalDate();
  if (isValidCalendarDate(candidate) && candidate >= '2000-01-01') {
    return candidate > today ? today : candidate;
  }
  return today;
}

function extractJobUrl(text: string): string {
  const matches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?]+$/, '');
    if (cleaned.length <= FIELD_LIMITS.jobUrlMax && isSafeHttpUrl(cleaned)) {
      return cleaned;
    }
  }
  return '';
}

function extractOrganizationAndPosition(subject: string, body: string): {
  organization: string;
  position: string;
} {
  const combined = `${subject}\n${body}`;

  // Pattern 1: "Thank you for applying to <Position> at <Organization>"
  const p1 = combined.match(
    /(?:applying|application)\s+(?:for|to)\s+(?:the\s+)?([^\n,.]{2,100}?)\s+(?:at|with)\s+([A-Z][A-Za-z0-9&.,' -]{1,80})/i,
  );
  if (p1) {
    return { position: p1[1].trim(), organization: p1[2].trim() };
  }

  // Pattern 2: "Your application to <Organization> for <Position>"
  const p2 = combined.match(
    /application\s+(?:to|at)\s+([A-Z][A-Za-z0-9&.,' -]{1,80}?)\s+(?:for|-|:)\s+([^\n.]{2,100})/i,
  );
  if (p2) {
    return { organization: p2[1].trim(), position: p2[2].trim() };
  }

  // Pattern 3: Explicit labeled lines ("Company: X", "Role/Position: Y")
  const orgLabel = combined.match(/(?:company|employer|organization)\s*:\s*([^\n]{2,100})/i);
  const posLabel = combined.match(/(?:position|role|job\s*title)\s*:\s*([^\n]{2,100})/i);
  if (orgLabel || posLabel) {
    return {
      organization: orgLabel ? orgLabel[1].trim() : '',
      position: posLabel ? posLabel[1].trim() : '',
    };
  }

  // Pattern 4: Subject fallback "Thank you for applying to <Organization>"
  const orgOnly = subject.match(/(?:applying\s+to|application\s+received\s*(?:at|by|-|:))\s+([A-Za-z0-9&.,' -]{2,80})/i);
  return {
    organization: orgOnly ? orgOnly[1].trim() : '',
    position: '',
  };
}

function inferContactMethod(text: string): ContactMethod {
  const lower = text.toLowerCase();
  if (lower.includes('jobbank.gc.ca') || lower.includes('job bank')) return 'job_bank';
  if (
    lower.includes('linkedin') ||
    lower.includes('indeed') ||
    lower.includes('greenhouse') ||
    lower.includes('workday') ||
    lower.includes('ashby') ||
    lower.includes('lever.co')
  ) {
    return 'online_portal';
  }
  return 'email';
}

/**
 * Extracts job application fields from an inbound confirmation email in memory.
 * Raw email bodies are never persisted; any 9-digit SIN pattern in extracted fields
 * is stripped/redacted and flagged via `sinRedactedWarning`.
 */
export function extractEmailConfirmation(payload: InboundEmailPayload): ExtractedEmailDraft {
  const bodyText =
    payload.textBody && payload.textBody.trim().length > 0
      ? payload.textBody.trim()
      : stripHtmlToText(payload.htmlBody ?? '');

  const rawExtracted = extractOrganizationAndPosition(payload.subject ?? '', bodyText);
  const activityDate = extractDate(payload.receivedAt);
  const rawJobUrl = extractJobUrl(bodyText);
  const contactMethod = inferContactMethod(`${payload.subject}\n${bodyText}`);
  const outcome: ActivityOutcome = 'submitted';

  const orgCheck = redactSinIfPresent(clampField(rawExtracted.organization, FIELD_LIMITS.organizationMax));
  const posCheck = redactSinIfPresent(clampField(rawExtracted.position, FIELD_LIMITS.positionMax));
  const urlCheck = redactSinIfPresent(rawJobUrl);
  const notesCheck = redactSinIfPresent(
    clampField(payload.subject ? `Forwarded: ${payload.subject}` : 'Forwarded confirmation email', FIELD_LIMITS.notesMax),
  );

  const sinRedactedWarning =
    orgCheck.redacted || posCheck.redacted || urlCheck.redacted || notesCheck.redacted;

  const missingFields: Array<'organization' | 'position' | 'activityDate'> = [];
  if (!orgCheck.value) missingFields.push('organization');
  if (!posCheck.value) missingFields.push('position');
  if (!activityDate) missingFields.push('activityDate');

  return {
    activityDate,
    organization: orgCheck.value,
    position: posCheck.value,
    contactMethod,
    outcome,
    jobUrl: urlCheck.value,
    contactInfo: '',
    notes: notesCheck.value,
    sinRedactedWarning,
    missingFields,
  };
}
