import { computeTrend } from '@/services/core/trendAnalyzer';

export interface GithubStatsDoc {
  overview?: {
    totalContributionsLastYear?: number;
    totalStars?: number;
    followers?: number;
    publicRepos?: number;
  };
  topLanguages?: Array<{ language?: string; percentage?: number }>;
  topRepos?: Array<{ name?: string; updated_at?: string | Date; pushedAt?: string | Date }>;
  recentEvents?: Array<{ createdAt?: string | Date; created_at?: string | Date }>;
  history?: Array<Record<string, unknown>>;
}

/**
 * Computes weekly GitHub commit activity, repository freshness, and builder consistency flags.
 */
export function getGithubMetrics(
  ghStats: GithubStatsDoc | null | undefined,
  degradeSeverity: string[],
  totalDegradeScore: { value: number }
) {
  if (!ghStats) return null;

  const topLang =
    ghStats.topLanguages && ghStats.topLanguages.length > 0
      ? ghStats.topLanguages[0].language
      : 'None';
  const totalContributions = ghStats.overview?.totalContributionsLastYear || 0;

  const recentEvents = ghStats.recentEvents || [];
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  let contributionsThisWeek = 0;

  for (const event of recentEvents) {
    const rawDate = event.createdAt || event.created_at;
    if (!rawDate) continue;
    const eventDate = new Date(rawDate);
    if (!isNaN(eventDate.getTime()) && eventDate > oneWeekAgo) {
      contributionsThisWeek++;
    }
  }

  // Fallback: if no push events were caught (e.g. public event API limit), check recently updated public repos
  if (contributionsThisWeek === 0 && Array.isArray(ghStats.topRepos)) {
    const activeRepos = ghStats.topRepos.filter((r) => {
      const pushed = r.updated_at || r.pushedAt;
      return Boolean(pushed && new Date(pushed) > oneWeekAgo);
    });
    if (activeRepos.length > 0) {
      contributionsThisWeek = activeRepos.length;
    }
  }

  if (totalContributions === 0 && contributionsThisWeek === 0) {
    degradeSeverity.push('No GitHub contributions in the last year.');
    totalDegradeScore.value += 15;
  } else if (contributionsThisWeek === 0 && totalContributions > 0) {
    degradeSeverity.push('Zero GitHub pushes this week.');
    totalDegradeScore.value += 10;
  }

  const history = ghStats.history || [];
  const trend_3_weeks = computeTrend(
    history,
    {},
    { contributions_per_week: 'totalContributions', repos_per_week: 'publicRepos' }
  );

  return {
    total_stars: ghStats.overview?.totalStars || 0,
    followers: ghStats.overview?.followers || 0,
    total_contributions_annual: totalContributions,
    contributions_this_week: contributionsThisWeek,
    top_language: topLang,
    top_repos: (ghStats.topRepos || []).slice(0, 3).map((r) => r.name),
    public_repos: ghStats.overview?.publicRepos || 0,
    trend_3_weeks,
    status:
      contributionsThisWeek > 0
        ? 'Active Builder'
        : totalContributions > 100
          ? 'Consistent Builder (No activity this week)'
          : 'No activity this week',
  };
}
