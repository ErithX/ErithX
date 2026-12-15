import { computeTrend } from '@/services/core/trendAnalyzer';

export interface CodeforcesStatsDoc {
  rating?: number;
  maxRating?: number;
  rank?: string;
  contribution?: number;
  recentSubmissions?: Array<{
    timestamp?: Date | string;
    status?: string;
    verdict?: string;
    contestId?: number;
  }>;
  history?: Array<Record<string, unknown>>;
}

/**
 * Computes weekly Codeforces submissions, contests entered, and rating degradation checks.
 */
export function getCodeforcesMetrics(
  cfStats: CodeforcesStatsDoc | null | undefined,
  degradeSeverity: string[],
  totalDegradeScore: { value: number }
) {
  if (!cfStats) return null;

  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  let problemsSolvedThisWeek = 0;
  const contestsEnteredThisWeek = new Set<number>();

  const recentSubs = cfStats.recentSubmissions || [];
  for (const sub of recentSubs) {
    if (
      sub.timestamp &&
      new Date(sub.timestamp) > oneWeekAgo &&
      (sub.status === 'OK' || sub.verdict === 'OK')
    ) {
      problemsSolvedThisWeek++;
      if (sub.contestId) contestsEnteredThisWeek.add(sub.contestId);
    }
  }

  const rating = cfStats.rating || 0;
  const maxRating = cfStats.maxRating || 0;
  if (rating > 0 && rating < maxRating - 100) {
    degradeSeverity.push(`Codeforces rating (${rating}) is significantly below peak (${maxRating}).`);
    totalDegradeScore.value += 10;
  }

  const history = cfStats.history || [];
  const trend_3_weeks = computeTrend(history, {}, { rating_per_week: 'rating' });

  return {
    current_rating: rating,
    max_rating: maxRating,
    rank: cfStats.rank || 'unrated',
    contribution: cfStats.contribution || 0,
    problems_solved_this_week: problemsSolvedThisWeek,
    contests_entered_this_week: contestsEnteredThisWeek.size,
    trend_3_weeks,
    status: problemsSolvedThisWeek > 0 ? 'Active' : 'No problems solved this week',
  };
}
