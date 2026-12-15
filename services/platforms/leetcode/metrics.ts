import { computeTrend } from '@/services/core/trendAnalyzer';

const MIN_PRIOR_SNAPSHOT_AGE_MS = 5 * 24 * 60 * 60 * 1000;

function parseCalendarDate(key: string): Date | null {
  const timestampSec = parseInt(key, 10);
  const d = isNaN(timestampSec) ? new Date(key) : new Date(timestampSec * 1000);
  return isNaN(d.getTime()) ? null : d;
}

export interface LeetCodeHistoryItem {
  date?: Date | string;
  cycleKey?: string;
  totalSolved?: number;
  easy?: number;
  medium?: number;
  hard?: number;
  activeDays?: number;
  contestRating?: number;
}

export interface LeetCodeStatsDoc {
  overview?: {
    totalSolved?: number;
    easy?: number;
    medium?: number;
    hard?: number;
    contestRating?: number;
    ranking?: number;
    acceptanceRate?: number;
  };
  history?: LeetCodeHistoryItem[];
  recentSubmissions?: Array<{ title?: string; timestamp?: Date | string }>;
  calendar?: Record<string, number>;
  topTags?: Array<{ tag?: string; count?: number }>;
  lastUpdated?: Date | string;
}

/**
 * Computes weekly LeetCode progress deltas, calendar/recent fallback, and degradation flags.
 */
export function getLeetCodeMetrics(
  lcStats: LeetCodeStatsDoc | null | undefined,
  degradeSeverity: string[],
  totalDegradeScore: { value: number },
  is_pro: boolean,
  options: { leetcodeFetchFailed?: boolean; now?: Date } = {}
) {
  if (!lcStats) return null;

  const now = options.now ?? new Date();
  const history = lcStats.history || [];
  const latest = history[history.length - 1] || null;

  // Pick the most recent snapshot from an earlier week (>= 5 days prior or different cycleKey)
  // so same-week re-runs never produce a false 0 delta.
  let previous: LeetCodeHistoryItem | null = null;
  if (latest && history.length > 1) {
    const latestTime = latest.date ? new Date(latest.date).getTime() : NaN;
    for (let i = history.length - 2; i >= 0; i--) {
      const candidate = history[i];
      if (latest.cycleKey && candidate.cycleKey) {
        if (candidate.cycleKey !== latest.cycleKey) {
          previous = candidate;
          break;
        }
        continue;
      }
      const candTime = candidate.date ? new Date(candidate.date).getTime() : NaN;
      if (
        Number.isFinite(latestTime) &&
        Number.isFinite(candTime) &&
        latestTime - candTime >= MIN_PRIOR_SNAPSHOT_AGE_MS
      ) {
        previous = candidate;
        break;
      }
    }
  }

  let deltaSolved = 0;
  let ratingDelta = 0;

  if (latest && previous) {
    deltaSolved = Math.max(0, (latest.totalSolved || 0) - (previous.totalSolved || 0));
    ratingDelta = (latest.contestRating || 0) - (previous.contestRating || 0);
  }

  const oneWeekAgo = new Date(now);
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  const recentSubmissions = lcStats.recentSubmissions || [];
  const recentSubsThisWeek = recentSubmissions.filter((sub) => {
    return sub.timestamp && new Date(sub.timestamp) > oneWeekAgo;
  });

  // Fallback: inspect both recentSubmissions and submissionCalendar counts over the past 7 days
  const calendar = lcStats.calendar || {};
  let activeDays = 0;
  let calendarSubsThisWeek = 0;
  for (const [timestampStr, rawCount] of Object.entries(calendar)) {
    const count = Number(rawCount) || 0;
    if (count <= 0) continue;
    const d = parseCalendarDate(timestampStr);
    if (d && d > oneWeekAgo) {
      activeDays++;
      calendarSubsThisWeek += count;
    }
  }

  if (deltaSolved === 0) {
    deltaSolved = Math.max(recentSubsThisWeek.length, calendarSubsThisWeek);
  }

  const totalSolved = lcStats.overview?.totalSolved || 0;
  const hardCount = lcStats.overview?.hard || 0;
  const hardRatio = totalSolved > 0 ? ((hardCount / totalSolved) * 100).toFixed(1) : '0.0';

  // Detect if the user is predominantly solving Easy problems at high volume
  const easyCount = lcStats.overview?.easy || 0;
  const easyRatio = totalSolved > 0 ? ((easyCount / totalSolved) * 100).toFixed(1) : '0.0';

  const topTopics = (lcStats.topTags || []).slice(0, 5).map((t) => t.tag);
  const isDataStale = Boolean(options.leetcodeFetchFailed);

  // Degradation rules (never penalize when live LeetCode fetch failed)
  if (!isDataStale && history.length > 1) {
    if (deltaSolved === 0) {
      degradeSeverity.push('0 LeetCode problems solved this week.');
      totalDegradeScore.value += 20;
    }
    if (ratingDelta < -10) {
      degradeSeverity.push(`LeetCode rating dropped by ${Math.abs(ratingDelta)} points.`);
      totalDegradeScore.value += 15;
    }
    if (parseFloat(easyRatio) > 80 && deltaSolved > 10) {
      degradeSeverity.push(`High volume of problems solved (${deltaSolved}), but ${easyRatio}% were Easy difficulty.`);
      totalDegradeScore.value += 10;
    }
  }

  const trend_3_weeks = computeTrend(
    history,
    { solves_per_week: 'totalSolved', hard_per_week: 'hard' },
    { rating_per_week: 'contestRating', active_days_per_week: 'activeDays' }
  );

  // Paid gets all history; Free gets only the last 2 weeks
  const rawHistory = is_pro ? history : history.slice(-2);

  return {
    total_solved: totalSolved,
    delta_solved_this_week: deltaSolved,
    easy: easyCount,
    medium: lcStats.overview?.medium || 0,
    hard: hardCount,
    hard_ratio: `${hardRatio}%`,
    easy_ratio: `${easyRatio}%`,
    current_rating: lcStats.overview?.contestRating || 0,
    rating_delta: ratingDelta,
    ranking: lcStats.overview?.ranking || 0,
    acceptance_rate: lcStats.overview?.acceptanceRate || 0,
    active_days_this_week: activeDays,
    top_topics_focus: topTopics,
    recent_solved_problems: recentSubmissions.slice(0, 5).map((s) => s.title),
    trend_3_weeks,
    data_stale: isDataStale,
    status: isDataStale
      ? 'Data refresh unavailable (stale snapshot)'
      : deltaSolved > 5
        ? ratingDelta > 0
          ? 'Thriving'
          : 'High Volume'
        : deltaSolved > 0
          ? 'Active'
          : 'No problems solved this week',
    history: rawHistory,
  };
}
