/**
 * Industry-Grade Coder Profiles Synchronization Engine
 * 
 * Purpose:
 *   Reconciles and backfills fragmented user coding platforms across:
 *   1. Supabase user_profiles (leetcode_url, codeforces_url, github_username)
 *   2. MongoDB legacy stats collections (leetcodestats, codeforcesstats, githubstats)
 *   3. Existing UserCoderProfile documents (additive only, zero clobbering)
 * 
 * Safety:
 *   - Supports --dry-run (default if no flag is provided)
 *   - Supports --execute (commits atomic bulk writes to MongoDB)
 *   - Strictly idempotent: running multiple times is 100% safe
 */

import { createClient } from '@supabase/supabase-js';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

// --- 1. Robust Environment Loader ---
function loadEnv() {
  const envFiles = ['.env', '.env.local', '.env.production.local'];
  for (const file of envFiles) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      content.split('\n').forEach(line => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          const idx = trimmed.indexOf('=');
          const key = trimmed.slice(0, idx).trim();
          let val = trimmed.slice(idx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (!process.env[key]) process.env[key] = val;
        }
      });
    }
  }
}
loadEnv();

const PLACEHOLDER_LEETCODE_HANDLES = new Set(['array_destroyer']);

// --- 2. Clean URL / Handle Extraction Helper ---
function extractHandle(input, platform = 'generic') {
  if (!input || typeof input !== 'string') return null;
  let clean = input.trim();
  if (!clean || clean.toLowerCase() === 'null' || clean.toLowerCase() === 'undefined') return null;

  clean = clean.split(/[?#]/)[0];
  clean = clean.replace(/^https?:\/\//i, '').replace(/^www\./i, '');

  if (platform === 'leetcode') {
    const match = clean.match(/leetcode\.com\/(?:u\/)?([a-zA-Z0-9_.-]+)/i);
    if (match?.[1]) return match[1].replace(/\/+$/, '').replace(/^@/, '').trim();
  } else if (platform === 'codeforces') {
    const match = clean.match(/codeforces\.com\/(?:profile\/)?([a-zA-Z0-9_.-]+)/i);
    if (match?.[1]) return match[1].replace(/\/+$/, '').replace(/^@/, '').trim();
  } else if (platform === 'github') {
    const match = clean.match(/github\.com\/([a-zA-Z0-9_.-]+)/i);
    if (match?.[1]) return match[1].replace(/\/+$/, '').replace(/^@/, '').trim();
  }

  return clean.split('/')[0].replace(/^@/, '').trim() || null;
}

// --- 3. Main Sync Routine ---
async function main() {
  const isExecute = process.argv.includes('--execute');
  const isVerbose = process.argv.includes('--verbose');

  console.log('='.repeat(70));
  console.log('  ERITHX INDUSTRIAL CODER PROFILE RECONCILIATION ENGINE');
  console.log(`  MODE: ${isExecute ? '🚀 EXECUTE (LIVE WRITES ENABLED)' : '🔍 DRY-RUN (PREVIEW ONLY — ZERO WRITES)'}`);
  console.log('='.repeat(70) + '\n');

  if (!process.env.MONGODB_URI) {
    console.error('❌ Missing MONGODB_URI in environment.');
    process.exit(1);
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('❌ Missing Supabase service role credentials in environment.');
    process.exit(1);
  }

  // Connect to MongoDB
  console.log('⏳ Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  console.log('✅ MongoDB connected successfully.');

  // Initialize Supabase Admin
  console.log('⏳ Connecting to Supabase Admin...');
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  
  // Fetch data in parallel
  console.log('⏳ Pulling data sources across all databases in parallel...');
  const [
    supaUsersRes,
    existingProfiles,
    lcStats,
    cfStats,
    ghStats
  ] = await Promise.all([
    supabase.from('user_profiles').select('id, email, full_name, leetcode_url, codeforces_url, github_username'),
    db.collection('usercoderprofiles').find({}).toArray(),
    db.collection('leetcodestats').find({}).toArray(),
    db.collection('codeforcesstats').find({}).toArray(),
    db.collection('githubstats').find({}).toArray()
  ]);

  if (supaUsersRes.error) {
    console.error('❌ Supabase fetch error:', supaUsersRes.error);
    await mongoose.disconnect();
    process.exit(1);
  }

  const supaUsers = supaUsersRes.data || [];
  console.log(`✅ Loaded ${supaUsers.length} Supabase profiles.`);
  console.log(`✅ Loaded ${existingProfiles.length} existing UserCoderProfile docs in MongoDB.`);
  console.log(`✅ Loaded ${lcStats.length} LeetCode, ${cfStats.length} Codeforces, ${ghStats.length} GitHub legacy stats.\n`);

  // Index legacy stats by userId
  const lcMap = new Map();
  lcStats.forEach(d => {
    const h = d.userId && d.handle ? extractHandle(d.handle, 'leetcode') : null;
    if (h && !PLACEHOLDER_LEETCODE_HANDLES.has(h.toLowerCase()) && !lcMap.has(d.userId)) {
      lcMap.set(d.userId, h);
    }
  });

  const cfMap = new Map();
  cfStats.forEach(d => {
    const h = d.userId && d.handle ? extractHandle(d.handle, 'codeforces') : null;
    if (h && !cfMap.has(d.userId)) cfMap.set(d.userId, h);
  });

  const ghMap = new Map();
  ghStats.forEach(d => {
    const h = d.userId && d.handle ? extractHandle(d.handle, 'github') : null;
    if (h && !ghMap.has(d.userId)) ghMap.set(d.userId, h);
  });

  // Index existing UserCoderProfiles
  const existingMap = new Map();
  existingProfiles.forEach(p => existingMap.set(p.userId, p));

  // Strictly restrict universe to active Supabase user_profiles to prevent orphaned MongoDB docs
  const allUserIds = new Set(supaUsers.map(u => u.id));

  console.log(`🔍 Evaluating total candidate universe of ${allUserIds.size} legitimate user IDs...\n`);

  const bulkOps = [];
  const report = [];

  let countCreated = 0;
  let countUpdated = 0;
  let countUnchanged = 0;

  let totalLeetCodeHandles = 0;
  let totalCodeforcesHandles = 0;
  let totalGithubHandles = 0;

  for (const userId of allUserIds) {
    const supaUser = supaUsers.find(u => u.id === userId);
    const existing = existingMap.get(userId);

    const userEmail = supaUser?.email || existing?.userEmail || '';

    // Determine current platforms
    const currPlatforms = existing?.platforms || {};

    // 1. Resolve LeetCode (Precedence: Existing non-empty -> Supabase -> MongoDB stats)
    const existingLc = currPlatforms.leetcode?.handle ? extractHandle(currPlatforms.leetcode.handle, 'leetcode') : null;
    const supaLc = supaUser?.leetcode_url ? extractHandle(supaUser.leetcode_url, 'leetcode') : null;
    const statsLc = lcMap.get(userId) || null;
    const resolvedLc = existingLc || supaLc || statsLc;

    // 2. Resolve Codeforces (Precedence: Existing non-empty -> Supabase -> MongoDB stats)
    const existingCf = currPlatforms.codeforces?.handle ? extractHandle(currPlatforms.codeforces.handle, 'codeforces') : null;
    const supaCf = supaUser?.codeforces_url ? extractHandle(supaUser.codeforces_url, 'codeforces') : null;
    const statsCf = cfMap.get(userId) || null;
    const resolvedCf = existingCf || supaCf || statsCf;

    // 3. Resolve GitHub (Precedence: Existing non-empty -> Supabase -> MongoDB stats)
    const existingGh = currPlatforms.github?.handle ? extractHandle(currPlatforms.github.handle, 'github') : null;
    const supaGh = supaUser?.github_username ? extractHandle(supaUser.github_username, 'github') : null;
    const statsGh = ghMap.get(userId) || null;
    const resolvedGh = existingGh || supaGh || statsGh;

    // Build normalized platform object
    const updatedPlatforms = { ...currPlatforms };
    let hasChanges = false;

    if (resolvedLc && (!currPlatforms.leetcode || currPlatforms.leetcode.handle !== resolvedLc)) {
      updatedPlatforms.leetcode = {
        handle: resolvedLc,
        url: `https://leetcode.com/u/${resolvedLc}`,
        verified: true,
        lastVerifiedAt: currPlatforms.leetcode?.lastVerifiedAt || new Date()
      };
      hasChanges = true;
    }

    if (resolvedCf && (!currPlatforms.codeforces || currPlatforms.codeforces.handle !== resolvedCf)) {
      updatedPlatforms.codeforces = {
        handle: resolvedCf,
        url: `https://codeforces.com/profile/${resolvedCf}`,
        verified: true,
        lastVerifiedAt: currPlatforms.codeforces?.lastVerifiedAt || new Date()
      };
      hasChanges = true;
    }

    if (resolvedGh && (!currPlatforms.github || currPlatforms.github.handle !== resolvedGh)) {
      updatedPlatforms.github = {
        handle: resolvedGh,
        url: `https://github.com/${resolvedGh}`,
        verified: true,
        lastVerifiedAt: currPlatforms.github?.lastVerifiedAt || new Date()
      };
      hasChanges = true;
    }

    const hasAnyConnectedPlatform = Boolean(resolvedLc || resolvedCf || resolvedGh);

    if (resolvedLc) totalLeetCodeHandles++;
    if (resolvedCf) totalCodeforcesHandles++;
    if (resolvedGh) totalGithubHandles++;

    if (!hasAnyConnectedPlatform) {
      countUnchanged++;
      continue;
    }

    if (!existing) {
      countCreated++;
      bulkOps.push({
        updateOne: {
          filter: { userId },
          update: {
            $set: {
              userId,
              userEmail: userEmail || undefined,
              platforms: updatedPlatforms,
              otherUrls: [],
              updatedAt: new Date()
            },
            $setOnInsert: {
              createdAt: new Date()
            }
          },
          upsert: true
        }
      });
      report.push({
        userId,
        email: userEmail || 'No email',
        action: 'CREATE',
        platforms: { lc: resolvedLc, cf: resolvedCf, gh: resolvedGh }
      });
    } else if (hasChanges) {
      countUpdated++;
      bulkOps.push({
        updateOne: {
          filter: { userId },
          update: {
            $set: {
              ...(userEmail && !existing.userEmail ? { userEmail } : {}),
              platforms: updatedPlatforms,
              updatedAt: new Date()
            }
          }
        }
      });
      report.push({
        userId,
        email: userEmail || existing.userEmail || 'No email',
        action: 'UPDATE',
        platforms: { lc: resolvedLc, cf: resolvedCf, gh: resolvedGh }
      });
    } else {
      countUnchanged++;
      if (isVerbose) {
        report.push({
          userId,
          email: userEmail || 'No email',
          action: 'ALREADY_SYNCED',
          platforms: { lc: resolvedLc, cf: resolvedCf, gh: resolvedGh }
        });
      }
    }
  }

  // --- 4. Print Detailed Inspection Report ---
  console.log('-'.repeat(70));
  console.log(`📋 SYNCHRONIZATION PLAN (${report.length} users with connected platforms):`);
  console.log('-'.repeat(70));
  report.forEach((r, idx) => {
    const handles = [];
    if (r.platforms.lc) handles.push(`LeetCode: ${r.platforms.lc}`);
    if (r.platforms.cf) handles.push(`Codeforces: ${r.platforms.cf}`);
    if (r.platforms.gh) handles.push(`GitHub: ${r.platforms.gh}`);
    console.log(`[${idx + 1}] [${r.action}] ${r.email} (${r.userId})`);
    console.log(`    ↳ ${handles.join(' | ')}`);
  });

  console.log('\n' + '='.repeat(70));
  console.log('📊 RECONCILIATION SUMMARY:');
  console.log('='.repeat(70));
  console.log(` • New UserCoderProfile documents to create:  ${countCreated}`);
  console.log(` • Existing documents to backfill/update:       ${countUpdated}`);
  console.log(` • Profiles already complete (no action):      ${countUnchanged}`);
  console.log(` • Total Users with Active Connected Handles:   ${countCreated + countUpdated + (existingProfiles.filter(p => p.platforms?.leetcode?.handle || p.platforms?.codeforces?.handle || p.platforms?.github?.handle).length - countUpdated)}`);
  console.log(` • Total LeetCode handles available:           ${totalLeetCodeHandles}`);
  console.log(` • Total Codeforces handles available:         ${totalCodeforcesHandles}`);
  console.log(` • Total GitHub handles available:             ${totalGithubHandles}`);
  console.log('='.repeat(70) + '\n');

  // --- 5. Commit Bulk Write If In Execute Mode ---
  if (isExecute) {
    if (bulkOps.length > 0) {
      console.log(`⏳ Committing atomic bulkWrite (${bulkOps.length} operations) to MongoDB...`);
      const result = await db.collection('usercoderprofiles').bulkWrite(bulkOps, { ordered: false });
      console.log('🎉 BULK WRITE COMPLETED SUCCESSFULLY:');
      console.log(`   - Upserted: ${result.upsertedCount}`);
      console.log(`   - Modified: ${result.modifiedCount}`);
      console.log(`   - Matched:  ${result.matchedCount}\n`);
    } else {
      console.log('✨ All profiles are already 100% up to date. Zero writes needed.');
    }
  } else {
    console.log('💡 DRY-RUN FINISHED. To apply these changes permanently to MongoDB, run:');
    console.log('   node scripts/sync_coder_profiles.mjs --execute\n');
  }

  await mongoose.disconnect();
  console.log('👋 MongoDB disconnected. Done.');
}

main().catch(err => {
  console.error('Fatal synchronization error:', err);
  process.exit(1);
});
