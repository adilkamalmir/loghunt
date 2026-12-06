import { describe, expect, it } from 'vitest';
import {
  auditExportRequestSchema,
  containsSinPattern,
  entryInputSchema,
  getTodayLocalDate,
  isSafeHttpUrl,
  isValidCalendarDate,
  portableBackupSchema,
  SIN_PRIVACY_WARNING,
} from '../../src/domain/validation';
import type { JobSearchEntryInput, PortableBackupEnvelope } from '../../src/domain/types';

function makeValidInput(overrides: Partial<JobSearchEntryInput> = {}): JobSearchEntryInput {
  return {
    activityDate: getTodayLocalDate(),
    category: 'job_application',
    organization: 'Acme Logistics',
    position: 'Warehouse Associate',
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: '416-555-0199',
    jobUrl: 'https://example.com/jobs/123',
    outcome: 'submitted',
    notes: 'Applied online with tailored resume.',
    ...overrides,
  };
}

describe('SIN pattern detection', () => {
  it('flags 9-digit Canadian SIN formats', () => {
    expect(containsSinPattern('123456789')).toBe(true);
    expect(containsSinPattern('123-456-789')).toBe(true);
    expect(containsSinPattern('123 456 789')).toBe(true);
    expect(containsSinPattern('My SIN is 123-456-789 thanks')).toBe(true);
  });

  it('does not flag 10-digit North American phone numbers', () => {
    expect(containsSinPattern('416-555-0199')).toBe(false);
    expect(containsSinPattern('416 555 0199')).toBe(false);
    expect(containsSinPattern('4165550199')).toBe(false);
    expect(containsSinPattern('(416) 555-0199')).toBe(false);
  });
});

describe('date and URL helpers', () => {
  it('validates real calendar dates and rejects impossible ones', () => {
    expect(isValidCalendarDate('2026-02-28')).toBe(true);
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-13-01')).toBe(false);
    expect(isValidCalendarDate('06-12-2026')).toBe(false);
  });

  it('allows only empty or http/https URLs', () => {
    expect(isSafeHttpUrl('')).toBe(true);
    expect(isSafeHttpUrl('https://jobbank.gc.ca/job/1')).toBe(true);
    expect(isSafeHttpUrl('http://example.org')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,hi')).toBe(false);
    expect(isSafeHttpUrl('file:///etc/passwd')).toBe(false);
  });
});

describe('entryInputSchema', () => {
  it('accepts valid employer-facing and non-application entries', () => {
    expect(entryInputSchema.safeParse(makeValidInput()).success).toBe(true);
    expect(
      entryInputSchema.safeParse(
        makeValidInput({
          category: 'resume_cover_letter',
          organization: '',
          position: '',
          contactMethod: 'self_directed',
          jobUrl: '',
          outcome: 'completed',
        }),
      ).success,
    ).toBe(true);
  });

  it('requires organization and position for employer-facing categories', () => {
    const res = entryInputSchema.safeParse(
      makeValidInput({ category: 'job_application', organization: '', position: '' }),
    );
    expect(res.success).toBe(false);
  });

  it('requires contactMethodDetail when contactMethod is other', () => {
    const res = entryInputSchema.safeParse(
      makeValidInput({ contactMethod: 'other', contactMethodDetail: '' }),
    );
    expect(res.success).toBe(false);
  });

  it('rejects future dates and unsafe URLs', () => {
    const futureRes = entryInputSchema.safeParse(makeValidInput({ activityDate: '2099-01-01' }));
    expect(futureRes.success).toBe(false);

    const urlRes = entryInputSchema.safeParse(
      makeValidInput({ jobUrl: 'javascript:alert(1)' }),
    );
    expect(urlRes.success).toBe(false);
  });

  it('rejects SIN-like sequences with privacy warning', () => {
    const res = entryInputSchema.safeParse(makeValidInput({ notes: 'SIN: 123-456-789' }));
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues.some((i) => i.message === SIN_PRIVACY_WARNING)).toBe(true);
    }
  });
});

describe('auditExportRequestSchema & portableBackupSchema', () => {
  it('rejects inverted export date ranges and SIN in claimantName', () => {
    expect(
      auditExportRequestSchema.safeParse({
        claimantName: 'Alex Mercer',
        startDate: '2026-12-01',
        endDate: '2026-12-05',
      }).success,
    ).toBe(true);

    expect(
      auditExportRequestSchema.safeParse({
        claimantName: 'Alex Mercer',
        startDate: '2026-12-05',
        endDate: '2026-12-01',
      }).success,
    ).toBe(false);

    expect(
      auditExportRequestSchema.safeParse({
        claimantName: '123 456 789',
        startDate: null,
        endDate: null,
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate entry IDs in portable backup', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const entry = {
      ...makeValidInput(),
      id,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const payload: PortableBackupEnvelope = {
      app: 'loghunt',
      schemaVersion: '1.0.0',
      exportedAt: '2026-12-01T12:00:00.000Z',
      entries: [entry, entry],
    };
    expect(portableBackupSchema.safeParse(payload).success).toBe(false);
  });
});
