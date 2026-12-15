import { LeetCodeStats, CodeforcesStats, GithubStats, CodeChefStats } from '@/models/PlatformStats';
import { UserActivity } from '@/models/UserActivity';
import { detectPatterns } from './patternDetector';
import { getLeetCodeMetrics, type LeetCodeStatsDoc } from '@/services/platforms/leetcode/metrics';
import {
  getCodeforcesMetrics,
  type CodeforcesStatsDoc,
} from '@/services/platforms/codeforces/metrics';
import { getCodeChefMetrics, type CodeChefStatsDoc } from '@/services/platforms/codechef/metrics';
import { getGithubMetrics, type GithubStatsDoc } from '@/services/platforms/github/metrics';

export { getLeetCodeMetrics };

export interface UserFilterConfig {
  id: string; // The user's ID
  is_pro: boolean; // Is the user a paid subscriber?
  admin_note?: string; // Optional note from Superadmin
  previous_recommendation?: string; // Last week's LLM advice to track compliance
  roy_factor?: number; // LLM-decided escalation score (absolute)
  career_target?: string; // User selected career path (FAANG, Startup, etc)
  user_focus?: string; // What the user wants the AI to focus on
  strictness?: string; // Tone of the review
  mentor_id?: string; // Optional mentor ID for progress tracking
  isBaselineReview?: boolean; // True for a user's first-ever review
  leetcodeFetchFailed?: boolean; // True when live LeetCode API fetch failed in this run
}

/**
 * Builds the deterministic weekly AI review context payload by combining each isolated
 * platform metrics module, on-platform activity, pattern detection, and degradation rules.
 */
export async function generateAIContext(userConfig: UserFilterConfig) {
  const [lcStats, cfStats, ghStats, ccStats] = await Promise.all([
    LeetCodeStats.findOne({ userId: userConfig.id }).lean<LeetCodeStatsDoc>(),
    CodeforcesStats.findOne({ userId: userConfig.id }).lean<CodeforcesStatsDoc>(),
    GithubStats.findOne({ userId: userConfig.id }).lean<GithubStatsDoc>(),
    CodeChefStats.findOne({ userId: userConfig.id }).lean<CodeChefStatsDoc>(),
  ]);

  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
  const recentActivities = await UserActivity.find({
    userId: userConfig.id,
    createdAt: { $gt: oneWeekAgo },
  }).lean<Array<{ type?: string }>>();

  const filteredJSON: Record<string, unknown> & {
    calculations: Record<string, number>;
  } = {
    user_id: userConfig.id,
    roy_factor: userConfig.roy_factor ?? 0,
    career_target: userConfig.career_target || 'I want to balance everything',
    user_focus: userConfig.user_focus || '',
    strictness: userConfig.strictness || 'Normal',
    generated_at: new Date().toISOString(),
    calculations: {},
  };

  if (userConfig.isBaselineReview) {
    filteredJSON.is_baseline_review = true;
  }

  if (userConfig.admin_note && userConfig.admin_note.trim() !== '') {
    filteredJSON.admin_note = userConfig.admin_note;
  }

  if (userConfig.previous_recommendation) {
    filteredJSON.previous_recommendation = userConfig.previous_recommendation;
  }

  const totalDegradeScore = { value: 0 };
  const degradeSeverity: string[] = [];

  // Isolated platform metrics calculators (each can be disabled independently)
  const leetcode = getLeetCodeMetrics(lcStats, degradeSeverity, totalDegradeScore, userConfig.is_pro, {
    leetcodeFetchFailed: userConfig.leetcodeFetchFailed,
  });
  const codeforces = getCodeforcesMetrics(cfStats, degradeSeverity, totalDegradeScore);
  const codechef = getCodeChefMetrics(ccStats);
  const github = getGithubMetrics(ghStats, degradeSeverity, totalDegradeScore);

  filteredJSON.leetcode = leetcode;
  filteredJSON.codeforces = codeforces;
  filteredJSON.codechef = codechef;
  filteredJSON.github = github;

  const activePlatforms = [leetcode, codeforces, codechef, github].filter(Boolean).length;

  if (activePlatforms === 0) {
    filteredJSON.calculations.overall_progress_score = 0;
    filteredJSON.calculations.active_platforms = 0;
  } else {
    filteredJSON.calculations.overall_progress_score = Math.max(0, 100 - totalDegradeScore.value);
    filteredJSON.calculations.active_platforms = activePlatforms;
  }

  if (recentActivities.length > 0) {
    const activityTypes = [...new Set(recentActivities.map((a) => a.type))];
    filteredJSON.erithx_activity = {
      activities_count: recentActivities.length,
      activity_types: activityTypes,
    };
  }

  const patterns = await detectPatterns(userConfig.id);
  if (patterns) {
    filteredJSON.historical_patterns = patterns;
  }

  if (degradeSeverity.length > 0) {
    filteredJSON.degrade_report = {
      severity_score: totalDegradeScore.value,
      severity: degradeSeverity,
    };
  }

  const weekNum = getISOWeekNumber(new Date());
  const focusTypes = ['velocity_trends', 'platform_behavior', 'historical_patterns'] as const;
  filteredJSON.review_focus_this_week = focusTypes[weekNum % 3];

  return filteredJSON;
}

function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
