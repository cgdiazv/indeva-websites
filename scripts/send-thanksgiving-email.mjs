import { Resend } from 'resend';
import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';

// Parse command line arguments
const args = process.argv.slice(2);
const isTest = args.includes('--test');
const isSendAll = args.includes('--send-all');
const isDryRun = args.includes('--dry-run');
const customRecipient = args.find(arg => arg.startsWith('--to='))?.split('=')[1];
const customName = args.find(arg => arg.startsWith('--name='))?.split('=')[1];

const RESEND_API_KEY = process.env.RESEND_API_KEY;
if (!RESEND_API_KEY) {
  console.error('Error: Missing RESEND_API_KEY environment variable.');
  process.exit(1);
}

const resend = new Resend(RESEND_API_KEY);

function generateThanksgivingEmailHtml(clientName = 'Valued Partner') {
  const safeName = clientName && clientName.trim() ? clientName.trim() : 'Valued Partner';
  
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Happy Thanksgiving from Indeva Websites</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, p, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <!-- Preview Text Spacing Hack -->
  <div style="display: none; max-height: 0px; overflow: hidden; opacity: 0; font-size: 1px; line-height: 1px; color: #fff; mso-hide: all;">
    Wishing you, your family, and your team a wonderful, restful Thanksgiving filled with joy and gratitude.
  </div>

  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- Main Container Card -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);">
          
          <!-- Decorative Top Accent Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #c2410c 0%, #ea580c 50%, #f59e0b 100%); padding: 40px 32px; text-align: center;">
              <!-- Festive Subtitle / Badge -->
              <table role="presentation" border="0" cellspacing="0" cellpadding="0" align="center" style="margin-bottom: 12px;">
                <tr>
                  <td style="background-color: rgba(255, 255, 255, 0.2); backdrop-filter: blur(4px); padding: 6px 16px; border-radius: 9999px; font-size: 12px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: #ffffff;">
                    🍂 Season of Gratitude
                  </td>
                </tr>
              </table>
              <h1 style="margin: 0; color: #ffffff; font-size: 32px; font-weight: 800; letter-spacing: -0.5px; line-height: 1.2;">
                Happy Thanksgiving!
              </h1>
              <p style="margin: 10px 0 0 0; color: #ffedd5; font-size: 15px; font-weight: 500;">
                With heartfelt appreciation from Indeva Websites
              </p>
            </td>
          </tr>

          <!-- Main Email Content -->
          <tr>
            <td style="padding: 40px 36px 32px 36px;">
              <p style="margin: 0 0 20px 0; font-size: 18px; font-weight: 700; color: #0f172a;">
                Dear ${safeName},
              </p>

              <p style="margin: 0 0 18px 0; font-size: 16px; line-height: 1.7; color: #334155;">
                As Thanksgiving arrives, we take this special time to pause, reflect, and count our blessings. Above all, we want to express our deepest gratitude for you.
              </p>

              <p style="margin: 0 0 18px 0; font-size: 16px; line-height: 1.7; color: #334155;">
                Supporting your digital presence, website, and business goals is a genuine privilege. We know how much passion, dedication, and effort goes into everything you do, and we are truly grateful for the trust you continue to place in Indeva Websites.
              </p>

              <!-- Highlight Quote Card -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0; background-color: #fff7ed; border-left: 4px solid #ea580c; border-radius: 8px;">
                <tr>
                  <td style="padding: 18px 22px;">
                    <p style="margin: 0; font-size: 15px; line-height: 1.6; color: #9a3412; font-style: italic; font-weight: 500;">
                      “Gratitude turns what we have into enough, and opens the door to greater growth together.”
                    </p>
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.7; color: #334155;">
                May this holiday bring you, your family, and your team warmth, good health, peace, and joyous moments around the table. We are proud to stand alongside you and look forward to continuing our partnership as we head into an exciting new year.
              </p>

              <!-- Sign-off Block -->
              <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin-top: 32px; border-top: 1px solid #f1f5f9; padding-top: 24px; width: 100%;">
                <tr>
                  <td>
                    <p style="margin: 0 0 4px 0; font-size: 15px; color: #64748b;">Warmest regards,</p>
                    <p style="margin: 0 0 2px 0; font-size: 17px; font-weight: 700; color: #0f172a;">Carlos Diaz</p>
                    <p style="margin: 0; font-size: 14px; color: #ea580c; font-weight: 600;">Indeva Websites</p>
                  </td>
                  <td align="right" valign="bottom">
                    <a href="https://indevasa.com" target="_blank" style="display: inline-block; padding: 8px 18px; background-color: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; border-radius: 8px;">
                      Visit Website &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 24px 36px; text-align: center; border-top: 1px solid #f1f5f9;">
              <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #475569;">
                Indeva Websites • High-Performance Web & Digital Solutions
              </p>
              <p style="margin: 0 0 12px 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
                You are receiving this Thanksgiving note because you are an esteemed client and partner in our client dashboard.
              </p>
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                <a href="https://indevasa.com" style="color: #64748b; text-decoration: underline;">indevasa.com</a> &nbsp;•&nbsp; 
                <a href="mailto:web@indevasa.com" style="color: #64748b; text-decoration: underline;">web@indevasa.com</a>
              </p>
            </td>
          </tr>

        </table>
        
        <!-- Small Sub-footer -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin-top: 16px;">
          <tr>
            <td align="center" style="font-size: 11px; color: #94a3b8;">
              &copy; 2026 Indeva Websites. Wishing you a blessed Thanksgiving.
            </td>
          </tr>
        </table>

      </td>
    </tr>
  </table>
</body>
</html>`;
}

function generateThanksgivingEmailText(clientName = 'Valued Partner') {
  const safeName = clientName && clientName.trim() ? clientName.trim() : 'Valued Partner';
  return `Happy Thanksgiving from Indeva Websites!

Dear ${safeName},

As Thanksgiving arrives, we take this special time to pause, reflect, and count our blessings. Above all, we want to express our deepest gratitude for you.

Supporting your digital presence, website, and business goals is a genuine privilege. We know how much passion, dedication, and effort goes into everything you do, and we are truly grateful for the trust you continue to place in Indeva Websites.

May this holiday bring you, your family, and your team warmth, good health, peace, and joyous moments around the table. We are proud to stand alongside you and look forward to continuing our partnership into an exciting new year.

Warmest regards,

Carlos Diaz
Indeva Websites
web@indevasa.com
https://indevasa.com
`;
}

async function getDashboardCustomers() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    });
  }

  const db = admin.firestore();
  const hostingsSnap = await db.collection('hosting_accounts').get();
  const salesSnap = await db.collection('sales').get();

  const customerMap = new Map();

  // Hosting Accounts
  hostingsSnap.docs.forEach(doc => {
    const data = doc.data();
    const email = (data.customerEmail || '').trim().toLowerCase();
    const name = (data.customerName || '').trim();
    const domain = (data.domain || '').trim();
    if (email && email.includes('@')) {
      if (!customerMap.has(email)) {
        customerMap.set(email, { name, email, domains: domain ? [domain] : [], source: 'hosting' });
      } else {
        const item = customerMap.get(email);
        if (domain && !item.domains.includes(domain)) item.domains.push(domain);
      }
    }
  });

  // Sales
  salesSnap.docs.forEach(doc => {
    const data = doc.data();
    const email = (data.customer_email || '').trim().toLowerCase();
    const name = (data.customer || '').trim();
    if (email && email.includes('@')) {
      if (!customerMap.has(email)) {
        customerMap.set(email, { name, email, domains: [], source: 'sales' });
      } else {
        const item = customerMap.get(email);
        if (!item.name && name) item.name = name;
      }
    }
  });

  return Array.from(customerMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}

async function sendEmail({ to, clientName }) {
  const html = generateThanksgivingEmailHtml(clientName);
  const text = generateThanksgivingEmailText(clientName);

  const response = await resend.emails.send({
    from: 'Indeva Websites <web@indevasa.com>',
    to,
    subject: '🍂 Happy Thanksgiving from Indeva Websites',
    html,
    text,
  });

  return response;
}

async function main() {
  console.log('--- Indeva Thanksgiving Email Service ---');

  if (isDryRun) {
    const customers = await getDashboardCustomers();
    console.log(`\nFound ${customers.length} unique customers in dashboard:`);
    customers.forEach((c, idx) => {
      console.log(`[${idx + 1}] ${c.name} <${c.email}> (${c.domains.join(', ') || 'No domain'})`);
    });
    
    // Save preview HTML
    const previewPath = path.resolve('public', 'thanksgiving-preview.html');
    fs.writeFileSync(previewPath, generateThanksgivingEmailHtml('Sample Business / Client'));
    console.log(`\nPreview HTML written to: ${previewPath}`);
    return;
  }

  if (isTest || customRecipient) {
    const targetEmail = customRecipient || 'cgdiazv@gmail.com';
    const recipientName = customName || (customRecipient ? 'Valued Partner' : 'Carlos Diaz');
    console.log(`Sending Thanksgiving email to: ${recipientName} <${targetEmail}>...`);
    
    const result = await sendEmail({
      to: targetEmail,
      clientName: recipientName,
    });

    if (result.error) {
      console.error('Failed to send email:', result.error);
      process.exit(1);
    } else {
      console.log('✅ Email sent successfully! Message ID:', result.data?.id);
    }
    return;
  }

  if (isSendAll) {
    const customers = await getDashboardCustomers();
    console.log(`Sending Thanksgiving emails to ${customers.length} customers...`);

    let sentCount = 0;
    let failedCount = 0;

    for (let i = 0; i < customers.length; i++) {
      const customer = customers[i];
      console.log(`[${i + 1}/${customers.length}] Sending to ${customer.name} <${customer.email}>...`);

      try {
        const res = await sendEmail({
          to: customer.email,
          clientName: customer.name,
        });

        if (res.error) {
          console.error(`❌ Error sending to ${customer.email}:`, res.error);
          failedCount++;
        } else {
          console.log(`✅ Sent (ID: ${res.data?.id})`);
          sentCount++;
        }
      } catch (err) {
        console.error(`❌ Exception sending to ${customer.email}:`, err.message);
        failedCount++;
      }

      // 600ms delay to avoid rate limits
      await new Promise(r => setTimeout(r, 600));
    }

    console.log(`\nFinished campaign. Sent: ${sentCount}, Failed: ${failedCount}`);
    return;
  }

  console.log('Please specify one of: --test, --dry-run, or --send-all');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
