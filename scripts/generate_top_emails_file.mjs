import fs from 'fs';
import path from 'path';

// Target users
const targets = [
  { rawName: "VEDANT", cleanName: "Vedant", email: "vkcodes7@gmail.com", uid: "7d3a8a21-9c8b-429f-8db6-d0b14d3e036e" },
  { rawName: "Tanishq Goyal", cleanName: "Tanishq", email: "tanishq2248@gmail.com", uid: "2f40e837-f130-49ab-a543-f776ec3f38a5" },
  { rawName: "Rohan Babhale", cleanName: "Rohan", email: "babhale.rohan6@gmail.com", uid: "a2c507d0-217d-4ed5-9361-ac37dd9700b2" },
  { rawName: "Shashank Nalkande", cleanName: "Shashank", email: "shashanknalkande1@gmail.com", uid: "d2b4b04a-c36a-453f-935f-b19113fdaf67" },
  { rawName: "Kushagra Verma", cleanName: "Kushagra", email: "hericulum@gmail.com", uid: "2f605596-b795-49c0-931b-27c04caa5da8" },
  { rawName: "Subhrodip Patra", cleanName: "Subhrodip", email: "patrasubhrodip@gmail.com", uid: "02cb9573-46f7-465e-9868-32ddcfd9c4a1" },
  { rawName: "User", cleanName: "there", email: "klawchop1@gmail.com", uid: "5a560c0b-64d3-4927-832f-88b07be5fd8a" },
  { rawName: "SHASHANK NALKANDE", cleanName: "Shashank", email: "shashank.nalkandecse2022@indoreinstitute.com", uid: "02485f50-1873-4d91-8748-101aa431cff8" },
  { rawName: "H Lewis", cleanName: "Lewis", email: "hammerhope44@gmail.com", uid: "201cd167-219b-4855-8326-d87f773894b2" },
  { rawName: "blank", cleanName: "there", email: "b7849298@gmail.com", uid: "f6c2becd-295b-43c0-8a77-760cd0747f16" },
  { rawName: "Dev Pandey", cleanName: "Dev", email: "devpandey495@yahoo.com", uid: "8ad976d7-80d3-4b33-982a-b0cfadca6323" },
  { rawName: "Shri Sai Ram M", cleanName: "Sai Ram", email: "127003247@sastra.ac.in", uid: "d438727f-a239-41bc-bd80-c117e0ac44af" },
  { rawName: "168_Neeraj", cleanName: "Neeraj", email: "neeraj.kore24@pccoepune.org", uid: "53222748-2517-4089-b0b5-8d05d0ab2857" },
  { rawName: "frizvi", cleanName: "Frizvi", email: "frizvi7212@gmail.com", uid: "840d2d6d-5c14-4142-8ff9-22fc701136b7" },
  { rawName: "MD ABU ZAR", cleanName: "Abu Zar", email: "25071a67a5@vnrvjiet.in", uid: "4b3c9879-701f-43de-b1cd-9a447badf76f" },
  { rawName: "Pattan Abrar Malik", cleanName: "Abrar", email: "pattanabrarmalik@gmail.com", uid: "769da501-eff7-4f03-b0d1-2222a5c87643" },
  { rawName: "AMAN TIWARI", cleanName: "Aman", email: "elamantiwari@gmail.com", uid: "619cded1-1eb6-48ad-b42f-3b5892cfa543" },
  { rawName: "MOHAMMAD ABU ZAR", cleanName: "Abu Zar", email: "mdabuzarsaad@gmail.com", uid: "4e87287f-8733-49af-9000-85f411ad289a" },
  { rawName: "Anu Vadla", cleanName: "Anu", email: "vadlaanjali426@gmail.com", uid: "cbee8c3b-19d7-419a-a655-5de31a9d742d" },
  { rawName: "Yug", cleanName: "Yug", email: "iyugx23@gmail.com", uid: "a3bd795f-e24e-4f18-99a4-45acbc333a0b" },
  // Bonus extra
  { rawName: "Alt1", cleanName: "there", email: "dmittal00100@gmail.com", uid: "77ab5e0b-b370-4017-952d-f9c54ac6edb4" },
  { rawName: "Thanh Phúc Nguyễn", cleanName: "Phúc", email: "phucs12t34@gmail.com", uid: "efacf1ce-44f0-436e-abf2-1bf7390637f4" },
  { rawName: "Prithvi Raj Banik", cleanName: "Prithvi", email: "prithvirajbanik900@gmail.com", uid: "05c64efd-7868-4c5a-ba68-73d677b9d78e" },
  { rawName: "Varun Bhupathi", cleanName: "Varun", email: "varunbhupathi745@gmail.com", uid: "02086453-f0e7-49c9-863b-6ddcf0b0ce89" },
  { rawName: "Abhinav Agrawal", cleanName: "Abhinav", email: "agrawalabhinav372005@gmail.com", uid: "ac236957-e27a-44ce-801e-49eefca10cdc" },
  { rawName: "Kriti Juneja", cleanName: "Kriti", email: "junejakriti2003@gmail.com", uid: "e57b52ce-86e2-4fee-9af7-1da71f92af2b" }
];

function buildPlainTextEmail(cleanName, url) {
  return `Hi ${cleanName},

I'm Debjyoti, founder of ErithX. I saw you've been using it for your weekly coding review, and I'd like to know if it's actually helping.

It takes 20 seconds, and your answers help me build what you actually need.

Give quick feedback →
${url}

Blunt answers are welcome. I read every response, and what you say decides what gets built next.

Thanks,
Debjyoti
Founder, ErithX`;
}

// 1. Generate Markdown file: TOP_20_RETURNING_USERS_EMAILS.md
let md = `# Top 20 Returning Users — Ready-to-Send Feedback Emails\n\n`;
md += `**Subject Line to use:** \`quick question about ErithX\`\n\n`;
md += `> [!NOTE]\n`;
md += `> **In Zoho Mail / Webmail:**\n`;
md += `> If you want **Give quick feedback →** to be a single blue clickable link without the long URL showing:\n`;
md += `> 1. In Zoho Mail, highlight the words **Give quick feedback →**\n`;
md += `> 2. Press **Ctrl + K** (or click the Link icon in Zoho toolbar)\n`;
md += `> 3. Paste the user's survey link and press Enter.\n`;
md += `> \n`;
md += `> Alternatively, paste the email with the link on its own line below **Give quick feedback →**. Zoho Mail will automatically render it as a clickable blue link when received!\n\n`;
md += `---\n\n`;

targets.slice(0, 20).forEach((t, index) => {
  const url = `https://erithx.dev/survey?uid=${t.uid}&email=${encodeURIComponent(t.email)}`;
  md += `### ${index + 1}. ${t.cleanName} (\`${t.email}\`)\n`;
  md += `- **To:** \`${t.email}\`\n`;
  md += `- **Subject:** \`quick question about ErithX\`\n`;
  md += `- **Survey Link:** \`${url}\`\n\n`;
  md += `\`\`\`text\n${buildPlainTextEmail(t.cleanName, url)}\n\`\`\`\n\n---\n\n`;
});

fs.writeFileSync('TOP_20_RETURNING_USERS_EMAILS.md', md, 'utf8');

// 2. Generate Interactive Web Dashboard with 1-click Zoho Mail copier:
let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ErithX Founder Email Dispatcher — Top Returning Users</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 32px 16px; margin: 0; line-height: 1.5; }
    .container { max-width: 860px; margin: 0 auto; }
    h1 { font-size: 24px; font-weight: 700; color: #fff; margin-bottom: 8px; }
    .alert { background: #1e3a8a; border: 1px solid #3b82f6; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px; font-size: 14px; color: #dbeafe; }
    .alert strong { color: #fff; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin-bottom: 24px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #334155; padding-bottom: 12px; margin-bottom: 14px; flex-wrap: wrap; gap: 8px; }
    .user-info { font-weight: 600; font-size: 16px; color: #38bdf8; }
    .email { font-family: monospace; font-size: 13px; color: #cbd5e1; }
    .btn-group { display: flex; gap: 8px; }
    button { background: #2563eb; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 500; transition: all 0.15s; }
    button:hover { background: #1d4ed8; }
    button.secondary { background: #475569; }
    button.secondary:hover { background: #64748b; }
    button.copied { background: #10b981 !important; color: #fff; }
    .email-container { background: #ffffff; color: #1e293b; border-radius: 8px; padding: 20px; font-size: 14px; line-height: 1.6; user-select: text; border: 1px solid #cbd5e1; }
    .email-container p { margin: 0 0 12px 0; }
    .email-container p:last-child { margin-bottom: 0; }
    .email-container a { color: #2563eb; font-weight: 600; text-decoration: underline; }
    .url-chip { font-family: monospace; font-size: 12px; background: #0f172a; color: #38bdf8; padding: 8px 12px; border-radius: 6px; margin-top: 10px; word-break: break-all; display: flex; justify-content: space-between; align-items: center; border: 1px solid #334155; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🚀 ErithX Founder Email Dispatcher — Top Returning Users</h1>
    <div class="alert">
      <strong>Zoho Mail Tip:</strong> Click <strong>"Copy for Zoho Mail"</strong>. It uses native browser text selection so that <strong>Give quick feedback &rarr;</strong> pastes directly into Zoho Mail as a blue clickable link! Alternatively, click <strong>"Copy Link Only"</strong> if you prefer to use <kbd>Ctrl+K</kbd> in Zoho.
    </div>
`;

targets.slice(0, 20).forEach((t, i) => {
  const url = `https://erithx.dev/survey?uid=${t.uid}&email=${encodeURIComponent(t.email)}`;

  html += `
    <div class="card" id="card-${i}">
      <div class="header">
        <div>
          <span class="user-info">${i + 1}. ${t.cleanName}</span>
          <span class="email">(${t.email})</span>
        </div>
        <div class="btn-group">
          <button class="secondary" onclick="copyPlain('${t.email}', this, 'Email Copied!')">Copy Email</button>
          <button class="secondary" onclick="copyPlain('${url}', this, 'Link Copied!')">Copy Link Only</button>
          <button onclick="copyForZoho(${i}, this)">📋 Copy for Zoho Mail</button>
        </div>
      </div>
      
      <div class="email-container" id="email-box-${i}">
        <p>Hi ${t.cleanName},</p>
        <p>I'm Debjyoti, founder of ErithX. I saw you've been using it for your weekly coding review, and I'd like to know if it's actually helping.</p>
        <p>It takes 20 seconds, and your answers help me build what you actually need.</p>
        <p><a href="${url}">Give quick feedback &rarr;</a></p>
        <p>Blunt answers are welcome. I read every response, and what you say decides what gets built next.</p>
        <p>Thanks,<br>Debjyoti<br>Founder, ErithX</p>
      </div>

      <div class="url-chip">
        <span>${url}</span>
      </div>
    </div>
  `;
});

html += `
  </div>
  <script>
    function copyPlain(text, btn, successMsg) {
      navigator.clipboard.writeText(text).then(() => {
        const orig = btn.innerText;
        btn.innerText = successMsg || 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.innerText = orig;
          btn.classList.remove('copied');
        }, 2000);
      });
    }

    function copyForZoho(index, btn) {
      const emailBox = document.getElementById('email-box-' + index);
      
      // Select the rendered DOM element so the browser generates both native text/html and text/plain for Zoho Mail clipboard
      const range = document.createRange();
      range.selectNodeContents(emailBox);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      
      try {
        const successful = document.execCommand('copy');
        if (successful) {
          btn.innerText = 'Copied! Paste in Zoho';
          btn.classList.add('copied');
        } else {
          fallbackCopy(index, btn);
        }
      } catch (err) {
        fallbackCopy(index, btn);
      }
      
      setTimeout(() => {
        selection.removeAllRanges();
        btn.innerText = '📋 Copy for Zoho Mail';
        btn.classList.remove('copied');
      }, 2500);
    }

    function fallbackCopy(index, btn) {
      const emailBox = document.getElementById('email-box-' + index);
      const link = emailBox.querySelector('a').href;
      const text = emailBox.innerText.replace('Give quick feedback →', 'Give quick feedback →\\n' + link);
      navigator.clipboard.writeText(text);
      btn.innerText = 'Copied Plain Text!';
      btn.classList.add('copied');
    }
  </script>
</body>
</html>
`;

fs.writeFileSync('public/email-previews/top_20_survey_emails.html', html, 'utf8');
console.log("Updated files successfully.");
