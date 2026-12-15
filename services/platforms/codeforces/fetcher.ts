export interface CodeforcesUserInfo {
  rating?: number;
  maxRating?: number;
  rank?: string;
  maxRank?: string;
  contribution?: number;
}

export interface CodeforcesSubmissionRaw {
  problem?: {
    name?: string;
    rating?: number;
  };
  verdict?: string;
  contestId?: number;
  creationTimeSeconds?: number;
}

export interface CodeforcesFetchResult {
  info: CodeforcesUserInfo;
  ratingHistory: unknown[];
  recentSubmissions: CodeforcesSubmissionRaw[];
}

export async function fetchCodeforcesStats(handle: string): Promise<CodeforcesFetchResult | null> {
  try {
    const [infoRes, ratingRes, statusRes] = await Promise.all([
      fetch(`https://codeforces.com/api/user.info?handles=${handle}`),
      fetch(`https://codeforces.com/api/user.rating?handle=${handle}`),
      fetch(`https://codeforces.com/api/user.status?handle=${handle}&from=1&count=20`),
    ]);

    const info = infoRes.ok ? await infoRes.json() : null;
    const rating = ratingRes.ok ? await ratingRes.json() : null;
    const status = statusRes.ok ? await statusRes.json() : null;

    if (!info || info.status !== 'OK') return null;

    return {
      info: info.result[0],
      ratingHistory: rating?.status === 'OK' ? rating.result : [],
      recentSubmissions: status?.status === 'OK' ? status.result : [],
    };
  } catch (error) {
    console.error('Error fetching Codeforces stats:', error);
    return null;
  }
}
