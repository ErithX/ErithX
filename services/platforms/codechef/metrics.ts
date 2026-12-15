import { computeTrend } from '@/services/core/trendAnalyzer';

export interface CodeChefStatsDoc {
  rating?: number;
  maxRating?: number;
  stars?: string;
  globalRank?: number;
  recentSubmissions?: Array<{ timestamp?: Date | string; status?: string }>;
  history?: Array<Record<string, unknown>>;
}

/**
 * Computes weekly CodeChef submission counts and rating trend summary.
 */
export function getCodeChefMetrics(ccStats: CodeChefStatsDoc | null | undefined) {
  if (!ccStats) return null;

  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  let problemsSolvedThisWeek = 0;
  const recentSubs = ccStats.recentSubmissions || [];
  for (const sub of recentSubs) {
    if (sub.timestamp && new Date(sub.timestamp) > oneWeekAgo && sub.status === 'AC') {
      problemsSolvedThisWeek++;
    }
  }

  const history = ccStats.history || [];
  const trend_3_weeks = computeTrend(history, {}, { rating_per_week: 'rating' });

  return {
    current_rating: ccStats.rating || 0,
    max_rating: ccStats.maxRating || 0,
    stars: ccStats.stars || '1★',
    global_rank: ccStats.globalRank || 0,
    problems_solved_this_week: problemsSolvedThisWeek,
    trend_3_weeks,
    status: problemsSolvedThisWeek > 0 ? 'Active' : 'No problems solved this week',
  };
}
