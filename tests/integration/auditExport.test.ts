import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { generateAuditPdf } from '../../src/export/auditPdf';
import type { JobSearchEntry } from '../../src/domain/types';

function extractPdfTextContent(arrayBuffer: ArrayBuffer): string {
  const buf = Buffer.from(arrayBuffer);
  const latin1 = buf.toString('latin1');
  const parts: string[] = [latin1];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(latin1)) !== null) {
    try {
      const rawStream = Buffer.from(match[1], 'latin1');
      parts.push(inflateSync(rawStream).toString('latin1'));
    } catch {
      // Non-deflated stream; already included in latin1
    }
  }
  return parts.join('\n');
}

function makeEntry(index: number): JobSearchEntry {
  const day = String((index % 28) + 1).padStart(2, '0');
  const month = String(((index >> 5) % 11) + 1).padStart(2, '0');
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    activityDate: `2026-${month}-${day}`,
    category: index % 3 === 0 ? 'resume_cover_letter' : 'job_application',
    organization: `Employer ${index} Logistics Inc.`,
    position: `Operations Specialist ${index}`,
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: `recruiter${index}@example.ca`,
    jobUrl: `https://example.ca/jobs/${index}`,
    outcome: 'submitted',
    notes: `Submitted tailored application #${index} via online portal.`,
    createdAt: `2026-${month}-${day}T10:00:00.000Z`,
    updatedAt: `2026-${month}-${day}T10:00:00.000Z`,
  };
}

describe('auditPdf', () => {
  it('generates an unencrypted PDF containing Service Canada header and blank SIN box', () => {
    const result = generateAuditPdf([makeEntry(1), makeEntry(2)], {
      claimantName: 'Jordan Taylor',
      startDate: '2026-01-01',
      endDate: '2026-12-06',
    });

    expect(result.entryCount).toBe(2);
    expect(result.sizeStatus).toBe('ok');
    expect(result.byteSize).toBeLessThan(5 * 1024 * 1024);

    const rawPdf = Buffer.from(result.arrayBuffer).toString('latin1');
    const decodedPdf = extractPdfTextContent(result.arrayBuffer);
    expect(rawPdf.startsWith('%PDF-')).toBe(true);
    expect(rawPdf).not.toContain('/Encrypt');
    expect(decodedPdf).toContain('Employment Insurance');
    expect(decodedPdf).toContain('Jordan Taylor');
    expect(decodedPdf).toContain('Social Insurance Number');
  });

  it('generates a 500-entry Audit Template PDF under 5 MB in under 3 seconds', () => {
    const entries = Array.from({ length: 500 }, (_, i) => makeEntry(i + 1));
    const started = performance.now();
    const result = generateAuditPdf(entries, {
      claimantName: '',
      startDate: null,
      endDate: null,
    });
    const elapsedMs = performance.now() - started;

    expect(result.entryCount).toBe(500);
    expect(result.byteSize).toBeLessThan(5 * 1024 * 1024);
    expect(result.sizeStatus).toBe('ok');
    expect(elapsedMs).toBeLessThan(3000);
  });
});
