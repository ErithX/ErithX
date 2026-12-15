import { CodeforcesStats } from '@/models/PlatformStats';
import type { CodeforcesFetchResult } from './fetcher';

/**
 * Persists a fresh Codeforces API payload into CodeforcesStats for a user.
 */
export async function saveCodeforcesSnapshot(
  userId: string,
  handle: string,
  cfData: CodeforcesFetchResult
) {
  const userStats = cfData.info;
  await CodeforcesStats.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId,
        handle,
        lastUpdated: new Date(),
        rating: userStats.rating || 0,
        maxRating: userStats.maxRating || 0,
        rank: userStats.rank || 'unrated',
        maxRank: userStats.maxRank || 'unrated',
        contribution: userStats.contribution || 0,
        recentSubmissions: (cfData.recentSubmissions || []).map((s) => ({
          title: s.problem?.name || '',
          difficulty: s.problem?.rating ? String(s.problem.rating) : '',
          status: s.verdict || '',
          contestId: s.contestId || 0,
          timestamp: new Date((s.creationTimeSeconds || 0) * 1000),
        })),
      },
    },
    { upsert: true }
  );
}
