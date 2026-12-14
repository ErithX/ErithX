import { LeetCodeStats } from '@/models/PlatformStats';

interface AcSubmissionItem {
  difficulty?: string;
  count?: number;
}

interface TagItem {
  tagName?: string;
  problemsSolved?: number;
}

interface RecentAcItem {
  title?: string;
  timestamp?: string | number;
}

export interface LeetCodeApiPayload {
  matchedUser?: {
    username?: string;
    submitStats?: {
      acSubmissionNum?: AcSubmissionItem[];
    };
    profile?: {
      ranking?: number;
    };
    submissionCalendar?: string;
    tagProblemCounts?: {
      fundamental?: TagItem[];
      intermediate?: TagItem[];
      advanced?: TagItem[];
    };
  };
  userContestRanking?: {
    rating?: number;
  };
  recentAcSubmissionList?: RecentAcItem[];
}

export function countActiveDaysInWindow(
  calendar: Record<string, number>,
  now: Date = new Date()
): number {
  const oneWeekAgo = new Date(now);
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  return Object.entries(calendar).filter(([key, count]) => {
    if (!Number.isFinite(Number(count)) || Number(count) <= 0) return false;
    const timestampSec = parseInt(key, 10);
    const d = Number.isNaN(timestampSec)
      ? new Date(key)
      : new Date(timestampSec * 1000);
    return !Number.isNaN(d.getTime()) && d > oneWeekAgo;
  }).length;
}

/**
 * Persists a fresh LeetCode API payload to LeetCodeStats and updates the
 * history array idempotently (updating the current cycle's entry in-place
 * rather than pushing same-week duplicate snapshots).
 */
export async function saveLeetCodeSnapshot(
  userId: string,
  handle: string,
  lcData: LeetCodeApiPayload,
  cycleKey: string
) {
  if (!lcData?.matchedUser) return;

  const overview = lcData.matchedUser.submitStats?.acSubmissionNum || [];
  const totalSolved = overview.find((s) => s.difficulty === 'All')?.count || 0;
  const easy = overview.find((s) => s.difficulty === 'Easy')?.count || 0;
  const medium = overview.find((s) => s.difficulty === 'Medium')?.count || 0;
  const hard = overview.find((s) => s.difficulty === 'Hard')?.count || 0;
  const contestRating = lcData.userContestRanking?.rating || 0;
  const ranking = lcData.matchedUser.profile?.ranking || 0;

  let parsedCalendar: Record<string, number> = {};
  try {
    if (lcData.matchedUser.submissionCalendar) {
      parsedCalendar = JSON.parse(lcData.matchedUser.submissionCalendar);
    }
  } catch (err) {
    console.error('Failed to parse LeetCode submissionCalendar:', err);
  }

  const activeDays = countActiveDaysInWindow(parsedCalendar);

  const tagCounts = lcData.matchedUser.tagProblemCounts;
  const allTags = [
    ...(tagCounts?.fundamental || []),
    ...(tagCounts?.intermediate || []),
    ...(tagCounts?.advanced || []),
  ];
  const topTags = allTags
    .map((t) => ({
      tag: t.tagName || '',
      count: t.problemsSolved || 0,
    }))
    .filter((t) => t.tag)
    .sort((a, b) => b.count - a.count);

  const now = new Date();
  const snapshotEntry = {
    date: now,
    cycleKey,
    totalSolved,
    easy,
    medium,
    hard,
    activeDays,
    contestRating,
  };

  const setFields: Record<string, unknown> = {
    userId,
    handle,
    lastUpdated: now,
    overview: {
      totalSolved,
      easy,
      medium,
      hard,
      contestRating,
      ranking,
    },
    calendar: parsedCalendar,
    topTags,
    recentSubmissions: (lcData.recentAcSubmissionList || []).map((s) => ({
      title: s.title || '',
      timestamp: new Date(parseInt(String(s.timestamp || '0'), 10) * 1000),
    })),
  };

  const existing = await LeetCodeStats.findOne({ userId })
    .select('history')
    .lean<{ history?: Array<{ cycleKey?: string; date?: Date | string }> } | null>();

  const existingHistory = existing?.history || [];
  const lastIdx = existingHistory.length - 1;
  const lastEntry = lastIdx >= 0 ? existingHistory[lastIdx] : null;
  const sameCycle =
    Boolean(cycleKey && lastEntry?.cycleKey && lastEntry.cycleKey === cycleKey);
  const sameUtcDay =
    Boolean(
      lastEntry?.date &&
        new Date(lastEntry.date).toISOString().slice(0, 10) ===
          now.toISOString().slice(0, 10)
    );

  if (lastEntry && (sameCycle || sameUtcDay)) {
    setFields[`history.${lastIdx}`] = snapshotEntry;
    await LeetCodeStats.findOneAndUpdate(
      { userId },
      { $set: setFields },
      { upsert: true }
    );
  } else {
    await LeetCodeStats.findOneAndUpdate(
      { userId },
      {
        $set: setFields,
        $push: { history: snapshotEntry },
      },
      { upsert: true }
    );
  }
}
