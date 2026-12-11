import { NextRequest, NextResponse } from 'next/server';
import { getCachedData, setCachedData } from '@/app/api/contests/cache';
import { fetchContests as fetchClist } from '@/app/api/contests/providers/Clist';
import { fetchContests as fetchMultiScraper } from '@/app/api/contests/providers/MultiScraper';
import { applyContestRules } from '@/app/api/contests/algorithm';
import { mapApiContests } from '@/app/utils/contestFetch';
import type { Contest } from '@/components/DsaContestCard';
import connectToDatabase from '@/app/lib/mongodb';
import { PlatformMetric } from '@/models/PlatformMetric';
import { UserActivity } from '@/models/UserActivity';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RawContestInput = Parameters<typeof mapApiContests>[0][number];

interface TodayContestAggRow {
  _id?: { title?: string; platform?: string };
  clicks?: number;
  calendarSyncs?: number;
  registeredUserIds?: string[];
  guestClicks?: number;
}

interface TodayPlatformAggRow {
  _id?: string;
  clicks?: number;
  calendarSyncs?: number;
  registeredUserIds?: string[];
  guestClicks?: number;
}

interface DailyAggRow {
  _id?: { date?: string; type?: string };
  count?: number;
  registeredUserIds?: string[];
  guestCount?: number;
}

interface PlatformMetricDoc {
  metricKey: string;
  count?: number;
  platformBreakdown?: unknown;
}

type ViewerContext =
  | { type: 'guest' }
  | { type: 'registered'; userId: string; userName: string };

function parseViewerParams(searchParams: URLSearchParams):
  | { ok: true; viewer: ViewerContext }
  | { ok: false; error: string } {
  const typeParam = searchParams.get('type')?.trim();
  const userName = searchParams.get('userName')?.trim();
  const userId = searchParams.get('userId')?.trim();

  if (typeParam === 'guest') {
    if (userName || userId) {
      return {
        ok: false,
        error: 'Cannot combine type=guest with userName or userId.',
      };
    }
    return { ok: true, viewer: { type: 'guest' } };
  }

  if (typeParam && typeParam !== 'registered') {
    return {
      ok: false,
      error: 'Invalid type parameter. Use type=guest or omit it for registered users.',
    };
  }

  if (userName && userId) {
    return {
      ok: true,
      viewer: { type: 'registered', userId, userName },
    };
  }

  return {
    ok: false,
    error: 'Missing required query parameters. Pass ?type=guest or both ?userName=...&userId=...',
  };
}

async function getContestsFromExistingPipeline() {
  const cachedData = getCachedData();
  if (cachedData && Array.isArray(cachedData.contests)) {
    return {
      cached: true,
      source: typeof cachedData.source === 'string' ? cachedData.source : 'Clist',
      lastUpdated:
        typeof cachedData.lastUpdated === 'string'
          ? cachedData.lastUpdated
          : new Date().toISOString(),
      rawContests: cachedData.contests as RawContestInput[],
      rawLongTermContests: Array.isArray(cachedData.longTermContests)
        ? (cachedData.longTermContests as RawContestInput[])
        : [],
    };
  }

  let contests = await fetchClist();
  let source = 'Clist';

  if (!contests || contests.length === 0) {
    contests = await fetchMultiScraper();
    source = 'MultiScraper';
  }

  const processed = applyContestRules(contests);
  const lastUpdated = new Date().toISOString();

  setCachedData({
    success: true,
    source,
    contests: processed.contests,
    longTermContests: processed.longTermContests,
    categories: processed.categories,
    filterStats: processed.filterStats,
    lastUpdated,
  });

  return {
    cached: false,
    source,
    lastUpdated,
    rawContests: processed.contests as RawContestInput[],
    rawLongTermContests: (processed.longTermContests || []) as RawContestInput[],
  };
}

function formatPlatformBreakdown(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return result;

  const entries =
    raw instanceof Map ? Array.from(raw.entries()) : Object.entries(raw);
  for (const [key, val] of entries) {
    if (typeof val === 'number') {
      result[key] = val;
    } else if (typeof val === 'object' && val !== null) {
      const nestedEntries =
        val instanceof Map ? Array.from(val.entries()) : Object.entries(val);
      for (const [nKey, nVal] of nestedEntries) {
        if (typeof nVal === 'number') {
          result[`${key}.${nKey}`] = nVal;
        }
      }
    }
  }
  return result;
}

async function getContestAnalytics(polishedContests: Contest[]) {
  try {
    await connectToDatabase();

    const now = new Date();
    const startOfTodayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const thirtyDaysAgoUtc = new Date(startOfTodayUtc);
    thirtyDaysAgoUtc.setUTCDate(thirtyDaysAgoUtc.getUTCDate() - 29);

    const contestTypes = ['contest_platform_click', 'contest_calendar_sync'];

    const [todayByContestAgg, todayByPlatformAgg, dailyAgg, platformMetrics] =
      await Promise.all([
        UserActivity.aggregate([
          {
            $match: {
              type: { $in: contestTypes },
              createdAt: { $gte: startOfTodayUtc },
            },
          },
          {
            $group: {
              _id: { title: '$title', platform: '$platform' },
              clicks: {
                $sum: {
                  $cond: [{ $eq: ['$type', 'contest_platform_click'] }, 1, 0],
                },
              },
              calendarSyncs: {
                $sum: {
                  $cond: [{ $eq: ['$type', 'contest_calendar_sync'] }, 1, 0],
                },
              },
              registeredUserIds: {
                $addToSet: {
                  $cond: [{ $ne: ['$userId', null] }, '$userId', '$$REMOVE'],
                },
              },
              guestClicks: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$type', 'contest_platform_click'] },
                        { $eq: ['$userId', null] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          { $sort: { clicks: -1, calendarSyncs: -1 } },
        ]),
        UserActivity.aggregate([
          {
            $match: {
              type: { $in: contestTypes },
              createdAt: { $gte: startOfTodayUtc },
            },
          },
          {
            $group: {
              _id: '$platform',
              clicks: {
                $sum: {
                  $cond: [{ $eq: ['$type', 'contest_platform_click'] }, 1, 0],
                },
              },
              calendarSyncs: {
                $sum: {
                  $cond: [{ $eq: ['$type', 'contest_calendar_sync'] }, 1, 0],
                },
              },
              registeredUserIds: {
                $addToSet: {
                  $cond: [{ $ne: ['$userId', null] }, '$userId', '$$REMOVE'],
                },
              },
              guestClicks: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$type', 'contest_platform_click'] },
                        { $eq: ['$userId', null] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          { $sort: { clicks: -1, calendarSyncs: -1 } },
        ]),
        UserActivity.aggregate([
          {
            $match: {
              type: { $in: contestTypes },
              createdAt: { $gte: thirtyDaysAgoUtc },
            },
          },
          {
            $group: {
              _id: {
                date: {
                  $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
                },
                type: '$type',
              },
              count: { $sum: 1 },
              registeredUserIds: {
                $addToSet: {
                  $cond: [{ $ne: ['$userId', null] }, '$userId', '$$REMOVE'],
                },
              },
              guestCount: {
                $sum: { $cond: [{ $eq: ['$userId', null] }, 1, 0] },
              },
            },
          },
          { $sort: { '_id.date': 1 } },
        ]),
        PlatformMetric.find({ metricKey: { $in: contestTypes } }).lean(),
      ]);

    const contestStatusByTitle = new Map<string, Contest['status']>();
    for (const contest of polishedContests) {
      if (contest.title) {
        contestStatusByTitle.set(contest.title.trim().toLowerCase(), contest.status);
      }
    }

    const byContest = (todayByContestAgg as TodayContestAggRow[]).map((item) => {
      const title = item._id?.title || 'Unknown Contest';
      const status = contestStatusByTitle.get(title.trim().toLowerCase()) ?? null;
      return {
        title,
        platform: item._id?.platform || 'General',
        contestStatus: status,
        clicks: item.clicks || 0,
        calendarSyncs: item.calendarSyncs || 0,
        uniqueRegisteredUsers: Array.isArray(item.registeredUserIds)
          ? item.registeredUserIds.length
          : 0,
        guestClicks: item.guestClicks || 0,
      };
    });

    const byPlatform = (todayByPlatformAgg as TodayPlatformAggRow[]).map((item) => ({
      platform: item._id || 'General',
      clicks: item.clicks || 0,
      calendarSyncs: item.calendarSyncs || 0,
      uniqueRegisteredUsers: Array.isArray(item.registeredUserIds)
        ? item.registeredUserIds.length
        : 0,
      guestClicks: item.guestClicks || 0,
    }));

    const dayMap: Record<
      string,
      {
        date: string;
        displayDate: string;
        contestClicks: number;
        calendarSyncs: number;
        uniqueRegisteredUsers: number;
        guestActions: number;
        _userSet: Set<string>;
      }
    > = {};

    for (let i = 29; i >= 0; i--) {
      const d = new Date(startOfTodayUtc);
      d.setUTCDate(d.getUTCDate() - i);
      const key = d.toISOString().split('T')[0];
      dayMap[key] = {
        date: key,
        displayDate: d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }),
        contestClicks: 0,
        calendarSyncs: 0,
        uniqueRegisteredUsers: 0,
        guestActions: 0,
        _userSet: new Set<string>(),
      };
    }

    for (const row of dailyAgg as DailyAggRow[]) {
      const day = row._id?.date;
      if (!day || !dayMap[day]) continue;
      const cnt = row.count || 0;
      if (row._id?.type === 'contest_platform_click') {
        dayMap[day].contestClicks += cnt;
      } else if (row._id?.type === 'contest_calendar_sync') {
        dayMap[day].calendarSyncs += cnt;
      }
      dayMap[day].guestActions += row.guestCount || 0;
      if (Array.isArray(row.registeredUserIds)) {
        for (const uid of row.registeredUserIds) {
          if (uid) dayMap[day]._userSet.add(uid);
        }
      }
    }

    let totalClicks30d = 0;
    let totalCalendarSyncs30d = 0;
    const daily = Object.values(dayMap).map(({ _userSet, ...rest }) => {
      totalClicks30d += rest.contestClicks;
      totalCalendarSyncs30d += rest.calendarSyncs;
      return {
        ...rest,
        uniqueRegisteredUsers: _userSet.size,
      };
    });

    const todayKey = startOfTodayUtc.toISOString().split('T')[0];
    const todayTotals = dayMap[todayKey];

    const metricsMap = new Map<string, PlatformMetricDoc>(
      (platformMetrics as PlatformMetricDoc[]).map((m) => [m.metricKey, m])
    );
    const clicksMetric: PlatformMetricDoc = metricsMap.get('contest_platform_click') ?? {
      metricKey: 'contest_platform_click',
      count: 0,
      platformBreakdown: {},
    };
    const syncsMetric: PlatformMetricDoc = metricsMap.get('contest_calendar_sync') ?? {
      metricKey: 'contest_calendar_sync',
      count: 0,
      platformBreakdown: {},
    };

    return {
      today: {
        date: todayKey,
        totalClicks: todayTotals?.contestClicks || 0,
        totalCalendarSyncs: todayTotals?.calendarSyncs || 0,
        uniqueRegisteredUsers: todayTotals?._userSet.size || 0,
        byContest,
        byPlatform,
      },
      historicalTrend: {
        windowDays: 30,
        totalClicks30d,
        totalCalendarSyncs30d,
        daily,
        allTimePlatformTotals: {
          clicksTotal: clicksMetric.count || 0,
          calendarSyncsTotal: syncsMetric.count || 0,
          clicksByPlatform: formatPlatformBreakdown(clicksMetric.platformBreakdown),
          calendarSyncsByPlatform: formatPlatformBreakdown(
            syncsMetric.platformBreakdown
          ),
        },
      },
    };
  } catch (error) {
    console.warn('[/contest-details] Analytics fetch skipped:', error);
    return null;
  }
}

export async function GET(request: NextRequest) {
  const parsed = parseViewerParams(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, error: parsed.error },
      { status: 400 }
    );
  }

  try {
    const {
      cached,
      source,
      lastUpdated,
      rawContests,
      rawLongTermContests,
    } = await getContestsFromExistingPipeline();

    const polishedContests = mapApiContests(rawContests);
    const polishedLongTerm = mapApiContests(rawLongTermContests);

    const liveContests = polishedContests.filter((c) => c.status === 'live');
    const todayContests = polishedContests.filter((c) => c.status === 'today');
    const upcomingContests = polishedContests.filter((c) => c.status === 'upcoming');

    const categories = Array.from(
      new Set(polishedContests.map((c) => c.category).filter(Boolean))
    ) as string[];
    const platforms = Array.from(
      new Set(polishedContests.map((c) => c.platform).filter(Boolean))
    );

    const analytics = await getContestAnalytics(polishedContests);

    return NextResponse.json({
      success: true,
      cached,
      source,
      lastUpdated,
      viewer: parsed.viewer,
      summary: {
        total: polishedContests.length,
        live: liveContests.length,
        today: todayContests.length,
        upcoming: upcomingContests.length,
        longTerm: polishedLongTerm.length,
      },
      filters: {
        categories,
        platforms,
      },
      contests: {
        all: polishedContests,
        live: liveContests,
        today: todayContests,
        upcoming: upcomingContests,
      },
      longTermContests: polishedLongTerm,
      analytics,
    });
  } catch (error) {
    console.error('[/contest-details] Failed to build contest details:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to load contest details',
      },
      { status: 500 }
    );
  }
}
