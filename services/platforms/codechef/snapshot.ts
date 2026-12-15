import { CodeChefStats } from '@/models/PlatformStats';
import type { CodeChefFetchResult } from './fetcher';

/**
 * Persists a scraped CodeChef rating & star snapshot into CodeChefStats for a user.
 */
export async function saveCodeChefSnapshot(
  userId: string,
  handle: string,
  ccData: CodeChefFetchResult
) {
  await CodeChefStats.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId,
        handle,
        lastUpdated: new Date(),
        rating: ccData.rating || 0,
        stars: ccData.stars || '1★',
      },
    },
    { upsert: true }
  );
}
