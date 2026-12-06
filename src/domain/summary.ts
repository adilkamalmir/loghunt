import { ACTIVITY_CATEGORIES } from './constants';
import type { ActivityCategory, ActivitySummary, JobSearchEntry } from './types';
import { getTodayLocalDate } from './validation';

function parseUtcMidnightMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

const MS_PER_DAY = 86_400_000;

export function computeActivitySummary(
  entries: JobSearchEntry[],
  todayYmd: string = getTodayLocalDate(),
): ActivitySummary {
  const countsByCategory = {} as Record<ActivityCategory, number>;
  for (const category of ACTIVITY_CATEGORIES) {
    countsByCategory[category] = 0;
  }

  const todayMs = parseUtcMidnightMs(todayYmd);
  const window7StartMs = todayMs - 6 * MS_PER_DAY;
  const window14StartMs = todayMs - 13 * MS_PER_DAY;

  let last7DaysCount = 0;
  let last14DaysCount = 0;
  let latestEntryMs: number | null = null;

  for (const entry of entries) {
    countsByCategory[entry.category] += 1;
    const entryMs = parseUtcMidnightMs(entry.activityDate);

    if (entryMs >= window7StartMs && entryMs <= todayMs) {
      last7DaysCount += 1;
    }
    if (entryMs >= window14StartMs && entryMs <= todayMs) {
      last14DaysCount += 1;
    }
    if (latestEntryMs === null || entryMs > latestEntryMs) {
      latestEntryMs = entryMs;
    }
  }

  const daysSinceLastActivity =
    latestEntryMs === null
      ? null
      : Math.max(0, Math.round((todayMs - latestEntryMs) / MS_PER_DAY));

  return {
    totalCount: entries.length,
    last7DaysCount,
    last14DaysCount,
    daysSinceLastActivity,
    countsByCategory,
  };
}
