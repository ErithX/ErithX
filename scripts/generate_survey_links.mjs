import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Helper to manually parse env file without external dotenv dependency
function loadEnv() {
  const envFiles = ['.env.production.local', '.env.local', '.env'];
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
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      });
      break;
    }
  }
}

loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function generate() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Error: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: { users }, error } = await supabase.auth.admin.listUsers({ perPage: 1000 });

  if (error) {
    console.error('Error listing users from Supabase:', error);
    process.exit(1);
  }

  // Filter returning users (users who signed in at least once, or recently active)
  const returningUsers = (users || []).filter(u => u.last_sign_in_at);

  // Sort by most recently active
  returningUsers.sort((a, b) => new Date(b.last_sign_in_at).getTime() - new Date(a.last_sign_in_at).getTime());

  console.log(`\nFound ${returningUsers.length} returning users (out of ${users.length} total registered users).\n`);

  const csvRows = ['Name,Email,LastActive,PersonalizedSurveyUrl'];

  returningUsers.forEach((u, i) => {
    const email = u.email || '';
    const rawName = u.user_metadata?.full_name || u.user_metadata?.name || email.split('@')[0] || 'Coder';
    const firstName = rawName.split(' ')[0] || rawName;
    const lastActive = u.last_sign_in_at ? u.last_sign_in_at.split('T')[0] : 'N/A';
    const link = `https://erithx.dev/survey?uid=${u.id}&email=${encodeURIComponent(email)}`;

    if (i < 10) {
      console.log(`[${i + 1}] ${firstName} (${email}) - Last active: ${lastActive}\n    👉 ${link}\n`);
    }

    csvRows.push(`"${rawName}","${email}","${lastActive}","${link}"`);
  });

  const outPath = path.resolve(process.cwd(), 'returning_users_survey_links.csv');
  fs.writeFileSync(outPath, csvRows.join('\n'), 'utf8');

  console.log(`Saved all ${returningUsers.length} personalized links to:`);
  console.log(`file:///${outPath.replace(/\\/g, '/')}\n`);
}

generate().catch(console.error);

