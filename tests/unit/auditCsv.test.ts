import { describe, expect, it } from 'vitest';
import {
  AUDIT_CSV_HEADERS,
  generateAuditCsv,
  sanitizeCsvCell,
} from '../../src/export/auditCsv';
import type { JobSearchEntry } from '../../src/domain/types';

function makeEntry(overrides: Partial<JobSearchEntry> = {}): JobSearchEntry {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    activityDate: '2026-12-01',
    category: 'job_application',
    organization: 'Acme Corp',
    position: 'Coordinator',
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: 'hr@acme.ca',
    jobUrl: 'https://acme.ca/jobs/1',
    outcome: 'submitted',
    notes: 'Sent resume',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('auditCsv', () => {
  it('neutralizes formula injection prefixes per OWASP', () => {
    expect(sanitizeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeCsvCell('+1234')).toBe("'+1234");
    expect(sanitizeCsvCell('-SUM(A1)')).toBe("'-SUM(A1)");
    expect(sanitizeCsvCell('@mention')).toBe("'@mention");
    expect(sanitizeCsvCell('  =1+1')).toBe("'  =1+1");
    expect(sanitizeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
  });

  it('orders entries chronologically oldest-to-newest with exact headers', () => {
    const csv = generateAuditCsv([
      makeEntry({ id: '2', activityDate: '2026-12-05', organization: 'Second Corp' }),
      makeEntry({ id: '1', activityDate: '2026-12-01', organization: 'First Corp' }),
    ]);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(AUDIT_CSV_HEADERS.join(','));
    expect(lines[1]).toContain('2026-12-01,Job Application,First Corp');
    expect(lines[2]).toContain('2026-12-05,Job Application,Second Corp');
  });
});
