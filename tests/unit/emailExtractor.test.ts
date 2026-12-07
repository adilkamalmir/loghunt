import { describe, expect, it } from 'vitest';
import { extractEmailConfirmation, stripHtmlToText } from '../../services/records-service/src/emailExtractor';

describe('emailExtractor', () => {
  it('extracts organization, position, date, contactMethod, and safe jobUrl from ATS confirmation', () => {
    const result = extractEmailConfirmation({
      recipientAlias: 'abc123',
      senderEmail: 'claimant@example.ca',
      spfPass: true,
      dkimPass: true,
      subject: 'Thank you for applying to Software Engineer at Acme Corp',
      receivedAt: '2026-12-06T12:00:00Z',
      textBody:
        'We received your application via LinkedIn. View posting: https://jobs.example.com/123',
    });

    expect(result.organization).toBe('Acme Corp');
    expect(result.position).toBe('Software Engineer');
    expect(result.activityDate).toBe('2026-12-06');
    expect(result.contactMethod).toBe('online_portal');
    expect(result.jobUrl).toBe('https://jobs.example.com/123');
    expect(result.missingFields).toEqual([]);
    expect(result.sinRedactedWarning).toBe(false);
  });

  it('strips HTML scripts/tags and rejects unsafe URL schemes', () => {
    const text = stripHtmlToText(
      '<div><script>alert(1)</script><p>Company: Maple Tech</p><p>Position: QA Analyst</p></div>',
    );
    expect(text).not.toContain('alert(1)');
    expect(text).toContain('Company: Maple Tech');

    const result = extractEmailConfirmation({
      recipientAlias: 'abc123',
      senderEmail: 'claimant@example.ca',
      spfPass: true,
      dkimPass: true,
      subject: 'Application confirmation',
      receivedAt: '2026-12-06T12:00:00Z',
      htmlBody:
        '<script>evil()</script><p>Company: Maple Tech</p><p>Role: QA Analyst</p><a href="javascript:alert(1)">link</a>',
    });

    expect(result.organization).toBe('Maple Tech');
    expect(result.position).toBe('QA Analyst');
    expect(result.jobUrl).toBe('');
  });

  it('strips 9-digit SIN patterns from extracted fields and sets sinRedactedWarning', () => {
    const result = extractEmailConfirmation({
      recipientAlias: 'abc123',
      senderEmail: 'claimant@example.ca',
      spfPass: true,
      dkimPass: true,
      subject: 'Thank you for applying to Analyst 123-456-789 at Northwind',
      receivedAt: '2026-12-06T12:00:00Z',
      textBody: 'Thank you for applying.',
    });

    expect(result.sinRedactedWarning).toBe(true);
    expect(result.position).not.toContain('123-456-789');
    expect(result.notes).not.toContain('123-456-789');
  });
});
