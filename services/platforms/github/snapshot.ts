import { GithubStats } from '@/models/PlatformStats';
import type { GithubFetchResult } from './fetcher';

/**
 * Persists a fresh GitHub profile, repo summary, and weekly event snapshot into GithubStats.
 */
export async function saveGithubSnapshot(
  userId: string,
  handle: string,
  ghData: GithubFetchResult
) {
  const repos = ghData.repos || [];
  const totalStars = repos.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);

  const langCounts: Record<string, number> = {};
  repos.forEach((r) => {
    if (r.language) {
      langCounts[r.language] = (langCounts[r.language] || 0) + 1;
    }
  });
  const totalLangs = Object.values(langCounts).reduce((a, b) => a + b, 0);
  const topLanguages = Object.entries(langCounts)
    .map(([language, count]) => ({
      language,
      percentage: Math.round((count / (totalLangs || 1)) * 100),
    }))
    .sort((a, b) => b.percentage - a.percentage);

  const topRepos = repos.slice(0, 5).map((r) => ({
    name: r.name,
    stars: r.stargazers_count || 0,
    language: r.language || '',
    url: `https://github.com/${handle}/${r.name}`,
    description: r.description || '',
  }));

  const recentEvents = (ghData.recentEvents || [])
    .map((e) => ({
      type: e.type || 'PushEvent',
      repoName: e.repoName || e.repo?.name || '',
      createdAt: new Date(e.createdAt || e.created_at || Date.now()),
    }))
    .slice(0, 20);

  const totalContributions =
    ghData.graphqlStats?.totalContributionsLastYear || ghData.recentEvents?.length || 0;

  await GithubStats.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId,
        username: handle,
        lastUpdated: new Date(),
        overview: {
          publicRepos: ghData.user.public_repos || 0,
          followers: ghData.user.followers || 0,
          totalStars,
          totalContributionsLastYear: totalContributions,
        },
        topLanguages,
        topRepos,
        recentEvents,
      },
      $push: {
        history: {
          date: new Date(),
          publicRepos: ghData.user.public_repos || 0,
          followers: ghData.user.followers || 0,
          totalContributions,
        },
      },
    },
    { upsert: true }
  );
}
