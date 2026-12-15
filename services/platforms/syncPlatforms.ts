import {
  fetchLeetCodeStats,
  fetchCodeforcesStats,
  fetchGithubStats,
  fetchCodeChefStats,
} from '@/app/lib/platform-fetchers';
import { saveLeetCodeSnapshot } from './leetcode/snapshot';
import { saveCodeforcesSnapshot } from './codeforces/snapshot';
import { saveGithubSnapshot } from './github/snapshot';
import { saveCodeChefSnapshot } from './codechef/snapshot';

export interface UserPlatformsInput {
  leetcode?: { handle?: string | null };
  codeforces?: { handle?: string | null };
  github?: { handle?: string | null };
  codechef?: { handle?: string | null };
}

export interface SyncPlatformsOptions {
  cycleKey: string;
  includeCodeChef?: boolean;
  includeGithub?: boolean;
  logPrefix?: string;
}

export interface SyncPlatformsResult {
  leetcodeFetchFailed: boolean;
}

/**
 * Concurrently fetches and saves snapshots for each connected coding platform.
 * Each platform is isolated so any platform (e.g., GitHub) can be disabled independently.
 */
export async function syncUserPlatformSnapshots(
  userId: string,
  platforms: UserPlatformsInput | undefined,
  options: SyncPlatformsOptions
): Promise<SyncPlatformsResult> {
  const {
    cycleKey,
    includeCodeChef = true,
    includeGithub = true,
    logPrefix = '[PlatformSync]',
  } = options;

  const tasks: Promise<void>[] = [];
  let leetcodeFetchFailed = false;

  // 1. LeetCode
  const lcHandle = platforms?.leetcode?.handle;
  if (lcHandle) {
    tasks.push(
      fetchLeetCodeStats(lcHandle)
        .then(async (lcData) => {
          if (lcData?.matchedUser) {
            await saveLeetCodeSnapshot(userId, lcHandle, lcData, cycleKey);
          } else {
            leetcodeFetchFailed = true;
            console.warn(
              `${logPrefix} LeetCode fetch returned no matchedUser for ${userId} (${lcHandle})`
            );
          }
        })
        .catch((err) => {
          leetcodeFetchFailed = true;
          console.error(`LeetCode fetch error for ${userId}:`, err);
        })
    );
  }

  // 2. Codeforces
  const cfHandle = platforms?.codeforces?.handle;
  if (cfHandle) {
    tasks.push(
      fetchCodeforcesStats(cfHandle)
        .then(async (cfData) => {
          if (cfData?.info) {
            await saveCodeforcesSnapshot(userId, cfHandle, cfData);
          }
        })
        .catch((err) => console.error(`Codeforces fetch error for ${userId}:`, err))
    );
  }

  // 3. CodeChef
  const ccHandle = platforms?.codechef?.handle;
  if (includeCodeChef && ccHandle) {
    tasks.push(
      fetchCodeChefStats(ccHandle)
        .then(async (ccData) => {
          if (ccData) {
            await saveCodeChefSnapshot(userId, ccHandle, ccData);
          }
        })
        .catch((err) => console.error(`CodeChef fetch error for ${userId}:`, err))
    );
  }

  // 4. GitHub (isolated; comment out or toggle includeGithub=false to decouple)
  const ghHandle = platforms?.github?.handle;
  if (includeGithub && ghHandle) {
    tasks.push(
      fetchGithubStats(ghHandle)
        .then(async (ghData) => {
          if (ghData?.user) {
            await saveGithubSnapshot(userId, ghHandle, ghData);
          }
        })
        .catch((err) => console.error(`GitHub fetch error for ${userId}:`, err))
    );
  }

  await Promise.allSettled(tasks);

  return { leetcodeFetchFailed };
}
