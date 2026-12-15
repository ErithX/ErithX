import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Read returning_users_survey_links.csv
const rawCsv = fs.readFileSync('returning_users_survey_links.csv', 'utf8');
const lines = rawCsv.split('\n').map(l => l.trim()).filter(Boolean);

const csvMap = new Map();
for (let i = 1; i < lines.length; i++) {
  const parts = lines[i].split('","').map(s => s.replace(/^"|"$/g, ''));
  if (parts.length >= 4) {
    const [name, email, lastActive, url] = parts;
    csvMap.set(email.toLowerCase().trim(), { name, email: email.trim(), lastActive, url });
  }
}

// Fetch all Supabase users to have fallback UIDs for any missing emails
const { data: supaData } = await supabase.auth.admin.listUsers({ perPage: 1000 });
const supaUserMap = new Map();
(supaData?.users || []).forEach(u => {
  if (u.email) {
    supaUserMap.set(u.email.toLowerCase().trim(), u);
  }
});

// The list provided by user:
const rawUserList = [
  { rawName: "VEDANT", email: "vkcodes7@gmail.com" },
  { rawName: "Tanishq Goyal", email: "tanishq2248@gmail.com" },
  { rawName: "Rohan Babhale", email: "babhale.rohan6@gmail.com" },
  { rawName: "Shashank Nalkande", email: "shashanknalkande1@gmail.com" },
  { rawName: "Kushagra Verma", email: "hericulum@gmail.com" },
  { rawName: "Subhrodip Patra", email: "patrasubhrodip@gmail.com" },
  { rawName: "User", email: "klawchop1@gmail.com" },
  { rawName: "SHASHANK NALKANDE", email: "shashank.nalkandecse2022@indoreinstitute.com" },
  { rawName: "H Lewis", email: "hammerhope44@gmail.com" },
  { rawName: "blank", email: "b7849298@gmail.com" },
  { rawName: "Dev Pandey", email: "devpandey495@yahoo.com" },
  { rawName: "Shri Sai Ram M", email: "127003247@sastra.ac.in" },
  { rawName: "168_Neeraj", email: "neeraj.kore24@pccoepune.org" },
  { rawName: "frizvi", email: "frizvi7212@gmail.com" },
  { rawName: "MD ABU ZAR", email: "25071a67a5@vnrvjiet.in" },
  { rawName: "Pattan Abrar Malik", email: "pattanabrarmalik@gmail.com" },
  { rawName: "AMAN TIWARI", email: "elamantiwari@gmail.com" },
  { rawName: "MOHAMMAD ABU ZAR", email: "mdabuzarsaad@gmail.com" },
  { rawName: "Anu Vadla", email: "vadlaanjali426@gmail.com" },
  { rawName: "Yug", email: "iyugx23@gmail.com" },
  { rawName: "Alt1", email: "dmittal00100@gmail.com" },
  { rawName: "Thanh Phúc Nguyễn", email: "phucs12t34@gmail.com" },
  { rawName: "Prithvi Raj Banik", email: "prithvirajbanik900@gmail.com" },
  { rawName: "Varun Bhupathi", email: "varunbhupathi745@gmail.com" },
  { rawName: "Abhinav Agrawal", email: "agrawalabhinav372005@gmail.com" },
  { rawName: "Kriti Juneja", email: "junejakriti2003@gmail.com" }
];

console.log("Checking users...");
for (const u of rawUserList) {
  const inCsv = csvMap.get(u.email.toLowerCase());
  const inSupa = supaUserMap.get(u.email.toLowerCase());
  const uid = inCsv ? inCsv.url.match(/uid=([^&]+)/)?.[1] : inSupa?.id;
  const url = `https://erithx.dev/survey?uid=${uid}&email=${encodeURIComponent(u.email)}`;
  console.log(`${u.email} -> UID: ${uid} | Available: ${Boolean(uid)}`);
}
