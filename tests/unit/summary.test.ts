import { describe, expect, it } from 'vitest';
import { computeActivitySummary } from '../../src/domain/summary';
import type { JobSearchEntry } from '../../src/domain/types';

function makeEntry(id: string, activityDate: string, category: JobSearchEntry['category']): JobSearchEntry {
  return {
    id,
    activityDate,
    category,
    organization: 'Org',
    position: 'Role',
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: '',
    jobUrl: '',
    outcome: 'submitted',
    notes: '',
    createdAt: `${activityDate}T10:00:00.000Z`,
    updatedAt: `${activityDate}T10:00:00.000Z`,
  };
}

describe('computeActivitySummary', () => {
  it('handles empty logs cleanly', () => {
    const summary = computeActivitySummary([], '2026-12-06');
    expect(summary.totalCount).toBe(0);
    expect(summary.last7DaysCount).toBe(0);
    expect(summary.last14DaysCount).toBe(0);
    expect(summary.daysSinceLastActivity).toBeNull();
  });

  it('computes inclusive 7-day, 14-day, days-since-last, and category counts', () => {
    const entries = [
      makeEntry('1', '2026-12-06', 'job_application'), // today (in 7d and 14d)
      makeEntry('2', '2026-11-30', 'networking'), // today - 6 days (inclusive boundary of 7d)
      makeEntry('3', '2026-11-23', 'resume_cover_letter'), // today - 13 days (inclusive boundary of 14d)
      makeEntry('4', '2026-11-22', 'job_application'), // today - 14 days (outside 14d window)
    ];

    const summary = computeActivitySummary(entries, '2026-12-06');
    expect(summary.totalCount).toBe(4);
    expect(summary.last7DaysCount).toBe(2);
    expect(summary.last14DaysCount).toBe(3);
    expect(summary.daysSinceLastActivity).toBe(0);
    expect(summary.countsByCategory.job_application).toBe(2);
    expect(summary.countsByCategory.networking).toBe(1);
    expect(summary.countsByCategory.resume_cover_letter).toBe(1);
  });
});
