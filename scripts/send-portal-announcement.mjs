import fs from 'node:fs';
import path from 'node:path';
import { Resend } from 'resend';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Auto-load .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let val = m[2];
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

const args = process.argv.slice(2);
const isTest = args.includes('--test');
const isDryRun = args.includes('--dry-run');
const isSendAll = args.includes('--send-all');
const customTo = args.find((a) => a.startsWith('--to='))?.split('=')[1]?.trim().toLowerCase();

const RESEND_API_KEY = process.env.RESEND_API_KEY;
if (!RESEND_API_KEY && !isDryRun) {
  console.error('Error: Missing RESEND_API_KEY environment variable.');
  process.exit(1);
}

const PORTAL_URL = 'https://indevasa.com/portal';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPortalEmailHtml({ name, email, domains }) {
  const displayName = (name || 'Valued Partner').trim() || 'Valued Partner';
  const safeName = escapeHtml(displayName);
  const safeEmail = escapeHtml(email);
  const domainList = Array.isArray(domains) && domains.length > 0 ? domains : ['yourwebsite.com'];
  const domainsDisplay = domainList.map((d) => escapeHtml(d)).join(', ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your New Indeva Client Portal Is Ready</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, p, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <!-- Preview Text -->
  <div style="display: none; max-height: 0px; overflow: hidden; opacity: 0; font-size: 1px; line-height: 1px; color: #fff; mso-hide: all;">
    Manage your business email, website files, backups, and hosting renewals in one place—no password needed.
  </div>

  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);">

          <!-- Brand Header -->
          <tr>
            <td style="background-color: #0B1220; padding: 36px 32px 30px 32px; text-align: center; border-bottom: 4px solid #ff8f26;">
              <p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 700; letter-spacing: 1.6px; text-transform: uppercase; color: #ff8f26;">
                New · Client Portal Access
              </p>
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 800; letter-spacing: -0.5px; line-height: 1.2;">
                indeva<span style="color: #ff8f26;">.</span>
              </h1>
              <p style="margin: 10px 0 0 0; color: #94a3b8; font-size: 14px; font-weight: 500;">
                Your Website, Email &amp; Hosting — All in One Place
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 36px 32px 28px 32px;">
              <p style="margin: 0 0 16px 0; font-size: 18px; font-weight: 700; color: #0f172a;">
                Hello ${safeName},
              </p>

              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.65; color: #334155;">
                We&apos;ve launched your private <strong>Indeva Client Portal</strong> so you have direct, effortless access to your hosting account for <strong style="color: #0f172a;">${domainsDisplay}</strong> anytime you need it.
              </p>

              <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.65; color: #334155;">
                Instead of navigating a cluttered legacy control panel, everything you need for your website and business email is now organized in one clean dashboard:
              </p>

              <!-- Feature Highlights -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; margin-bottom: 26px;">
                <tr>
                  <td style="padding: 20px 22px;">
                    <p style="margin: 0 0 12px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #64748b;">
                      What You Can Do Inside Your Portal
                    </p>
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding: 6px 0; font-size: 14px; line-height: 1.55; color: #334155;">
                          <strong style="color: #0f172a;">Business Email &amp; Webmail:</strong> Open Webmail in one click, create new email accounts, reset mailbox passwords, set up forwarders, or download a 1-click iPhone/Mac Mail profile.
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 14px; line-height: 1.55; color: #334155;">
                          <strong style="color: #0f172a;">Website Files &amp; Backups:</strong> Browse your protected website files and download a full backup archive anytime.
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 14px; line-height: 1.55; color: #334155;">
                          <strong style="color: #0f172a;">Hosting &amp; Renewals:</strong> View your active hosting plan, upcoming renewal date, payment history, and renew online securely.
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 14px; line-height: 1.55; color: #334155;">
                          <strong style="color: #0f172a;">Direct Support &amp; Updates:</strong> Send website update requests or DNS changes straight to our engineering team.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- How to Sign In Card -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fff8f2; border: 1px solid #fed7aa; border-radius: 12px; margin-bottom: 28px;">
                <tr>
                  <td style="padding: 18px 22px;">
                    <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #9a3412;">
                      No Password to Remember — Sign In in Seconds:
                    </p>
                    <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #7c2d12;">
                      1. Click the button below to open your portal.<br>
                      2. Enter your account email: <strong style="color: #0f172a;">${safeEmail}</strong><br>
                      3. Enter the 6-digit login code sent straight to your inbox.
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Primary CTA -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 28px;">
                <tr>
                  <td align="center">
                    <a href="${PORTAL_URL}" target="_blank" style="display: inline-block; background-color: #ff8f26; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 12px; letter-spacing: 0.2px;">
                      Open Your Client Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                You can also reach the portal anytime by clicking <strong>Client Admin</strong> in the top menu of <a href="https://indevasa.com" target="_blank" style="color: #ff8f26; font-weight: 600; text-decoration: none;">indevasa.com</a>. If you&apos;d like to add another email address to your account or need any help, just reply directly to this email.
              </p>

              <!-- Sign-off -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border-top: 1px solid #f1f5f9; padding-top: 20px;">
                <tr>
                  <td>
                    <p style="margin: 0 0 2px 0; font-size: 15px; font-weight: 700; color: #0f172a;">Carlos Diaz</p>
                    <p style="margin: 0; font-size: 13px; color: #ff8f26; font-weight: 600;">Indeva Websites</p>
                    <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">
                      <a href="https://indevasa.com" style="color: #64748b; text-decoration: none;">indevasa.com</a> · web@indevasa.com · (209) 286-6546
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 28px; text-align: center; border-top: 1px solid #f1f5f9;">
              <p style="margin: 0 0 4px 0; font-size: 12px; color: #64748b;">
                12828 Willow Centre Dr Ste D, Houston, TX 77066
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                &copy; ${new Date().getFullYear()} Indeva Websites. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildPortalEmailText({ name, email, domains }) {
  const displayName = (name || 'Valued Partner').trim() || 'Valued Partner';
  const domainsDisplay = Array.isArray(domains) && domains.length > 0 ? domains.join(', ') : 'your website';

  return `Hello ${displayName},

We've launched your private Indeva Client Portal so you have direct access to your hosting account for ${domainsDisplay} anytime you need it.

What you can do inside your portal:
- Business Email & Webmail: Open Webmail in one click, create new email accounts, reset mailbox passwords, set up forwarders, or download a 1-click iPhone/Mac Mail profile.
- Website Files & Backups: Browse your protected website files and download a full backup archive anytime.
- Hosting & Renewals: View your active hosting plan, upcoming renewal date, payment history, and renew online securely.
- Direct Support & Updates: Send website update requests or DNS changes straight to our engineering team.

How to sign in (no password needed):
1. Visit ${PORTAL_URL}
2. Enter your account email: ${email}
3. Enter the 6-digit login code sent straight to your inbox.

You can also reach the portal anytime by clicking "Client Admin" in the top menu of https://indevasa.com.

If you need any help or want to update your account email, simply reply directly to this email.

Best regards,
Carlos Diaz
Indeva Websites
https://indevasa.com · web@indevasa.com · (209) 286-6546`;
}

function initDb() {
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
      }),
    });
  }
  return getFirestore();
}

async function getEligiblePortalClients() {
  const db = initDb();
  const snap = await db.collection('hosting_accounts').get();
  const byEmail = new Map();

  for (const doc of snap.docs) {
    const d = doc.data();
    const email = (d.customerEmail || '').trim().toLowerCase();
    if (!email || !email.includes('@')) continue;
    if (d.portalEnabled === false) continue;
    if (d.status === 'cancelled' || d.status === 'suspended') continue;

    const domain = (d.domain || '').trim().toLowerCase();
    const name = (d.customerName || '').trim();
    const githubRepo = (d.githubRepo || '').trim();
    const cloudProjectId = (d.cloudProjectId || '').trim();

    if (!githubRepo || !cloudProjectId) continue;

    if (!byEmail.has(email)) {
      byEmail.set(email, {
        email,
        name: name || 'Valued Partner',
        domains: domain ? [domain] : [],
      });
    } else {
      const existing = byEmail.get(email);
      if (domain && !existing.domains.includes(domain)) {
        existing.domains.push(domain);
      }
    }
  }

  return [...byEmail.values()].sort((a, b) => a.email.localeCompare(b.email));
}

async function main() {
  if (!isTest && !isDryRun && !isSendAll && !customTo) {
    console.log('Usage:');
    console.log('  node scripts/send-portal-announcement.mjs --test');
    console.log('  node scripts/send-portal-announcement.mjs --dry-run');
    console.log('  node scripts/send-portal-announcement.mjs --to=client@example.com');
    console.log('  node scripts/send-portal-announcement.mjs --send-all');
    process.exit(0);
  }

  const clients = await getEligiblePortalClients();

  if (isDryRun) {
    console.log(`Found ${clients.length} unique eligible client emails in hosting_accounts:\n`);
    for (const c of clients) {
      console.log(`- ${c.name} <${c.email}> — ${c.domains.join(', ')}`);
    }
    return;
  }

  const resend = new Resend(RESEND_API_KEY);

  if (isTest) {
    const testEmail = 'cgdiazv@gmail.com';
    const matched = clients.find((c) => c.email === testEmail) || {
      name: 'Carlos Diaz',
      email: testEmail,
      domains: ['indevasa.com'],
    };

    const { data, error } = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      to: [testEmail],
      replyTo: 'web@indevasa.com',
      subject: '[TEST] Your New Indeva Client Portal Is Ready',
      html: buildPortalEmailHtml(matched),
      text: buildPortalEmailText(matched),
    });

    if (error) {
      console.error('Failed to send test email:', error);
      process.exit(1);
    }

    console.log(`Test email sent to ${testEmail} (domains: ${matched.domains.join(', ')})`);
    console.log(`Resend Message ID: ${data?.id}`);
    return;
  }

  if (customTo) {
    const matched = clients.find((c) => c.email === customTo);
    if (!matched) {
      console.error(`No active hosting account found for ${customTo}`);
      process.exit(1);
    }

    const { data, error } = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      to: [matched.email],
      replyTo: 'web@indevasa.com',
      subject: 'Your New Indeva Client Portal Is Ready',
      html: buildPortalEmailHtml(matched),
      text: buildPortalEmailText(matched),
    });

    if (error) {
      console.error(`Failed to send to ${matched.email}:`, error);
      process.exit(1);
    }

    console.log(`Sent to ${matched.name} <${matched.email}> (Message ID: ${data?.id})`);
    return;
  }

  if (isSendAll) {
    console.log(`Sending Client Portal announcement to ${clients.length} clients...\n`);
    let sent = 0;
    let failed = 0;

    for (const c of clients) {
      try {
        const { data, error } = await resend.emails.send({
          from: 'Indeva Websites <web@indevasa.com>',
          to: [c.email],
          replyTo: 'web@indevasa.com',
          subject: 'Your New Indeva Client Portal Is Ready',
          html: buildPortalEmailHtml(c),
          text: buildPortalEmailText(c),
        });

        if (error) {
          failed++;
          console.error(`FAIL  ${c.email}: ${error.message || JSON.stringify(error)}`);
        } else {
          sent++;
          console.log(`SENT  ${c.name} <${c.email}> (${c.domains.join(', ')}) — ID: ${data?.id}`);
        }
      } catch (err) {
        failed++;
        console.error(`FAIL  ${c.email}:`, err);
      }

      // Pace requests gently to stay well within Resend rate limits
      await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`\nDone. Sent: ${sent}, Failed: ${failed}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
