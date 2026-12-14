export type SupportedCodingPlatform = 'leetcode' | 'codeforces' | 'github';

export interface SupabaseProfileLinks {
  leetcode_url?: string | null;
  codeforces_url?: string | null;
  github_username?: string | null;
}

export interface StoredPlatformProfile {
  handle?: string | null;
  url?: string | null;
  verified?: boolean;
  lastVerifiedAt?: Date | string;
  avatar?: string;
  displayName?: string;
  statsSummary?: Record<string, unknown>;
}

const PLATFORM_PATTERNS: Record<SupportedCodingPlatform, RegExp> = {
  leetcode: /leetcode\.com\/(?:u\/)?([a-zA-Z0-9_.-]+)/i,
  codeforces: /codeforces\.com\/(?:profile\/)?([a-zA-Z0-9_.-]+)/i,
  github: /github\.com\/([a-zA-Z0-9_.-]+)/i,
};

/**
 * Extracts a normalized username/handle from either a profile URL or a raw handle.
 */
export function extractCoderHandle(
  rawInput: string | null | undefined,
  platform: SupportedCodingPlatform
): string {
  if (!rawInput || typeof rawInput !== 'string') return '';
  let cleaned = rawInput.trim();
  if (!cleaned) return '';

  cleaned = cleaned.split(/[?#]/)[0];
  cleaned = cleaned.replace(/^https?:\/\//i, '').replace(/^www\./i, '');

  const match = cleaned.match(PLATFORM_PATTERNS[platform]);
  if (match?.[1]) {
    return match[1].replace(/\/+$/, '').replace(/^@/, '').trim();
  }

  return cleaned.split('/')[0].replace(/^@/, '').trim();
}

/**
 * Builds canonical profile URL for a given platform and handle.
 */
export function buildPlatformUrl(
  platform: SupportedCodingPlatform,
  handle: string
): string {
  switch (platform) {
    case 'leetcode':
      return `https://leetcode.com/u/${handle}`;
    case 'codeforces':
      return `https://codeforces.com/profile/${handle}`;
    case 'github':
      return `https://github.com/${handle}`;
  }
}

/**
 * Constructs a UserCoderProfile platform subdocument while preserving metadata
 * if the handle has not changed.
 */
export function buildCoderPlatformEntry(
  platform: SupportedCodingPlatform,
  handle: string,
  existing?: StoredPlatformProfile | null
) {
  const sameHandle =
    existing?.handle &&
    existing.handle.toLowerCase() === handle.toLowerCase();

  return {
    ...(sameHandle && existing ? existing : {}),
    handle,
    url: buildPlatformUrl(platform, handle),
    verified: sameHandle && existing?.verified !== undefined ? existing.verified : true,
    lastVerifiedAt:
      sameHandle && existing?.lastVerifiedAt ? existing.lastVerifiedAt : new Date(),
  };
}

/**
 * Fills any missing platform handles on a MongoDB UserCoderProfile from Supabase
 * user_profiles without overwriting already-present MongoDB handles.
 */
export function mergeMissingPlatformsFromSupabase(
  existingPlatforms: Partial<Record<SupportedCodingPlatform, StoredPlatformProfile | null>> | undefined,
  spProfile: SupabaseProfileLinks | null | undefined
): {
  updates: Partial<Record<`platforms.${SupportedCodingPlatform}`, ReturnType<typeof buildCoderPlatformEntry>>>;
  mergedPlatforms: Record<string, unknown>;
  changed: boolean;
} {
  const base: Record<string, unknown> = { ...(existingPlatforms || {}) };
  const updates: Partial<Record<`platforms.${SupportedCodingPlatform}`, ReturnType<typeof buildCoderPlatformEntry>>> = {};
  let changed = false;

  if (!spProfile) {
    return { updates, mergedPlatforms: base, changed };
  }

  const candidates: Array<{
    platform: SupportedCodingPlatform;
    rawValue: string | null | undefined;
  }> = [
    { platform: 'leetcode', rawValue: spProfile.leetcode_url },
    { platform: 'codeforces', rawValue: spProfile.codeforces_url },
    { platform: 'github', rawValue: spProfile.github_username },
  ];

  for (const { platform, rawValue } of candidates) {
    const current = existingPlatforms?.[platform];
    if (current?.handle) continue;

    const handle = extractCoderHandle(rawValue, platform);
    if (!handle) continue;

    const entry = buildCoderPlatformEntry(platform, handle, current);
    updates[`platforms.${platform}`] = entry;
    base[platform] = entry;
    changed = true;
  }

  return { updates, mergedPlatforms: base, changed };
}
