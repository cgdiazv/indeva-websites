import { Resend } from 'resend';
import { NextResponse } from 'next/server';

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('Missing RESEND_API_KEY environment variable');
  }
  return new Resend(apiKey);
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let payload: Record<string, unknown> = {};

    // Robust parsing for different form submission methods
    if (contentType.includes('application/json')) {
      payload = await request.json();
    } else if (
      contentType.includes('application/x-www-form-urlencoded') ||
      contentType.includes('multipart/form-data')
    ) {
      const formData = await request.formData();
      const challengeValues = formData.getAll('challenge').map((value) => value.toString());

      payload = {
        name: formData.get('name')?.toString() ?? '',
        email: formData.get('email')?.toString() ?? '',
        phone: formData.get('phone')?.toString() ?? '',
        website: formData.get('website')?.toString() ?? '',
        goal: formData.get('goal')?.toString() ?? '',
        message: formData.get('message')?.toString() ?? '',
        challenge: challengeValues,
      };
    } else {
      payload = await request.json();
    }

    // Set fallbacks so the email never has empty blank spaces
    const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : 'No name provided';
    const email = typeof payload.email === 'string' && payload.email.trim() ? payload.email.trim() : 'No email provided';
    const phone = typeof payload.phone === 'string' && payload.phone.trim() ? payload.phone.trim() : 'No phone provided';
    const website = typeof payload.website === 'string' && payload.website.trim() ? payload.website.trim() : 'No website provided';
    const goal = typeof payload.goal === 'string' && payload.goal.trim() ? payload.goal.trim() : 'No goal provided';
    const message = typeof payload.message === 'string' && payload.message.trim() ? payload.message.trim() : 'No message provided';
    const preferredDate = typeof payload.date === 'string' && payload.date.trim() ? payload.date.trim() : '';
    const preferredTime = typeof payload.time === 'string' && payload.time.trim() ? payload.time.trim() : '';
    const challenge = payload.challenge;

    const challengeList = Array.isArray(challenge)
      ? challenge.filter(Boolean).join(', ') || 'Not specified'
      : challenge || 'Not specified';

    // 1. Internal notification email for the Indeva Admin team
    const adminHtmlEmail = `
      <!DOCTYPE html>
      <html>
      <head>
      <style>
        body { font-family: Arial, sans-serif; color: #333; line-height: 1.6; margin: 0; padding: 0; }
        .container { width: 100%; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; }
        .header { background-color: #f8f9fa; padding: 20px; border-bottom: 2px solid #ff8f26; }
        .header h2 { margin: 0; color: #222; font-size: 18px; text-transform: uppercase; letter-spacing: 1px; }
        .content { padding: 20px; }
        .data-table { width: 100%; border-collapse: collapse; }
        .data-table td { padding: 12px 8px; border-bottom: 1px solid #f0f0f0; vertical-align: top; }
        .label { font-weight: bold; color: #555; width: 160px; }
        .value { color: #000; }
        .message-box { background-color: #fdfdfd; border: 1px inset #eee; padding: 15px; margin-top: 10px; font-style: italic; white-space: pre-wrap; }
        .footer { background-color: #f8f9fa; padding: 15px; font-size: 12px; color: #888; text-align: center; }
        .badge { background: #ff8f26; color: white; padding: 2px 8px; border-radius: 4px; font-size: 11px; }
      </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>New High-Value Lead Detected <span class="badge">INDEVA</span></h2>
          </div>
          <div class="content">
            <p>Carlos, a new potential partner has requested a Strategy Call via Indevasa.com.</p>
            
            <table class="data-table">
              <tr>
                <td class="label">Client Name:</td>
                <td class="value">${name}</td>
              </tr>
              <tr>
                <td class="label">Email Address:</td>
                <td class="value"><a href="mailto:${email}">${email}</a></td>
              </tr>
              <tr>
                <td class="label">Phone Number:</td>
                <td class="value">${phone}</td>
              </tr>
              <tr>
                <td class="label">Current Website:</td>
                <td class="value"><a href="${website}">${website}</a></td>
              </tr>
              ${preferredDate && preferredTime ? `
              <tr>
                <td class="label">Requested Meeting:</td>
                <td class="value"><strong style="color: #ff8f26;">${preferredDate} at ${preferredTime} (CST)</strong></td>
              </tr>
              ` : ''}
              <tr>
                <td class="label">Primary Challenge:</td>
                <td class="value"><strong>${challengeList}</strong></td>
              </tr>
              <tr>
                <td class="label">Primary Goal:</td>
                <td class="value">${goal}</td>
              </tr>
            </table>

            <p><strong>Additional Context/Message:</strong></p>
            <div class="message-box">
              ${message}
            </div>
          </div>
          <div class="footer">
            This is an automated priority lead notification from your Indevasa Sales Engine.
          </div>
        </div>
      </body>
      </html>
    `;

    // 2. Client-facing confirmation email
    const clientFirstName = name.trim().split(' ')[0] || 'there';
    const clientHtmlEmail = `
      <!DOCTYPE html>
      <html>
      <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6; margin: 0; padding: 0; background-color: #f8fafc; }
        .wrapper { width: 100%; padding: 32px 16px; background-color: #f8fafc; }
        .container { width: 100%; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05); }
        .header { background-color: #0b1220; padding: 32px 24px; text-align: center; border-bottom: 3px solid #ff8f26; }
        .header h1 { margin: 0; color: #ffffff; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0 0; color: #94a3b8; font-size: 12px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase; }
        .content { padding: 32px; }
        .greeting { font-size: 18px; font-weight: 700; color: #0f172a; margin-bottom: 14px; }
        .lead-text { font-size: 15px; color: #334155; line-height: 1.7; margin-bottom: 24px; }
        .summary-card { background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 26px; }
        .summary-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #64748b; margin-bottom: 12px; }
        .summary-table { width: 100%; border-collapse: collapse; font-size: 14px; }
        .summary-table td { padding: 6px 0; vertical-align: top; }
        .summary-label { width: 130px; color: #64748b; font-weight: 600; }
        .summary-val { color: #0f172a; font-weight: 500; }
        .steps-card { background-color: #fff8f2; border: 1px solid #fed7aa; border-radius: 12px; padding: 20px; margin-bottom: 26px; }
        .steps-title { font-size: 14px; font-weight: 700; color: #9a3412; margin-bottom: 12px; }
        .step-item { margin-bottom: 8px; font-size: 13px; color: #7c2d12; line-height: 1.5; }
        .step-num { font-weight: 700; color: #ea580c; }
        .footer { background-color: #f8fafc; padding: 20px 24px; font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #f1f5f9; }
        .footer a { color: #64748b; text-decoration: underline; }
      </style>
      </head>
      <body>
        <div class="wrapper">
          <div class="container">
            <div class="header">
              <h1>indeva<span style="color: #ff8f26;">.</span></h1>
              <p>High-Performance Web Architecture &amp; Automation</p>
            </div>
            <div class="content">
              <div class="greeting">Hi ${clientFirstName},</div>
              <p class="lead-text">
                Thank you for requesting a <strong>15-Minute Free Growth Audit</strong>. We have received your project information and our team is already conducting a preliminary technical review of your digital presence.
              </p>

              <div class="summary-card">
                <div class="summary-title">Summary of Your Request</div>
                <table class="summary-table">
                  <tr>
                    <td class="summary-label">Website:</td>
                    <td class="summary-val">${website}</td>
                  </tr>
                  ${preferredDate && preferredTime ? `
                  <tr>
                    <td class="summary-label">Requested Time:</td>
                    <td class="summary-val"><strong style="color: #ff8f26;">${preferredDate} at ${preferredTime} (CST)</strong></td>
                  </tr>
                  ` : ''}
                  <tr>
                    <td class="summary-label">Goal:</td>
                    <td class="summary-val">${goal}</td>
                  </tr>
                  <tr>
                    <td class="summary-label">Challenge(s):</td>
                    <td class="summary-val">${challengeList}</td>
                  </tr>
                  ${message && message !== 'No message provided' && message !== '15-min growth audit requested.' ? `
                  <tr>
                    <td class="summary-label">Context / Notes:</td>
                    <td class="summary-val">${message}</td>
                  </tr>
                  ` : ''}
                </table>
              </div>

              <div class="steps-card">
                <div class="steps-title">What Happens Next:</div>
                <div class="step-item"><span class="step-num">1. Technical Audit:</span> We analyze your site speed, mobile bottlenecks, and conversion flow.</div>
                <div class="step-item"><span class="step-num">2. Calendar Confirmation:</span> ${preferredDate && preferredTime ? `We will review your requested slot (<strong>${preferredDate} at ${preferredTime} CST</strong>) and send your calendar invitation.` : `Within <strong>1 business day</strong>, we will email you a direct link to reserve a time that fits your calendar.`}</div>
                <div class="step-item"><span class="step-num">3. Practical Insights:</span> A focused 15-minute video discussion about your real bottlenecks—not a forced sales script.</div>
              </div>

              <p style="font-size: 14px; color: #475569; margin-bottom: 24px;">
                If you have any urgent questions or materials you would like us to review ahead of time, simply reply directly to this email.
              </p>

              <div style="border-top: 1px solid #f1f5f9; padding-top: 20px; font-size: 14px; color: #334155;">
                <p style="margin: 0 0 2px 0; font-weight: 700; color: #0f172a;">Carlos Diaz</p>
                <p style="margin: 0; color: #ff8f26; font-weight: 600;">Indeva Websites</p>
                <p style="margin: 4px 0 0 0; color: #64748b; font-size: 13px;">
                  <a href="https://indevasa.com" style="color: #64748b; text-decoration: none;">indevasa.com</a> · web@indevasa.com · (209) 286-6546
                </p>
              </div>
            </div>
            <div class="footer">
              12828 Willow Centre Dr Ste D, Houston, TX 77066<br/>
              &copy; ${new Date().getFullYear()} Indeva Websites. All rights reserved.
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    const clientTextEmail = `Hi ${clientFirstName},

Thank you for requesting a 15-Minute Free Growth Audit with Indeva Websites. We have received your project information and our team is already conducting a preliminary technical review of your digital presence.

Summary of Your Request:
- Website: ${website}
${preferredDate && preferredTime ? `- Requested Meeting: ${preferredDate} at ${preferredTime} (CST)\n` : ''}- Goal: ${goal}
- Challenges: ${challengeList}
${message && message !== 'No message provided' && message !== '15-min growth audit requested.' ? `- Notes: ${message}\n` : ''}
What Happens Next:
1. Technical Audit: We analyze your site speed, mobile bottlenecks, and conversion flow.
2. Calendar Confirmation: ${preferredDate && preferredTime ? `We will review your requested slot (${preferredDate} at ${preferredTime} CST) and send your calendar invitation.` : 'Within 1 business day, we will send you a calendar link to reserve a time that works best for you.'}
3. Practical Insights: A focused 15-minute video discussion about your real bottlenecks—not a forced sales script.

If you have questions or materials to share ahead of time, simply reply directly to this email.

Warm regards,

Carlos Diaz
Indeva Websites
web@indevasa.com
https://indevasa.com
(209) 286-6546
`;

    const resend = getResendClient();
    const isClientEmailValid = Boolean(email && email.includes('@') && email !== 'No email provided');

    // Send internal alert and client confirmation in parallel
    const [adminResult, clientResult] = await Promise.allSettled([
      resend.emails.send({
        from: 'Indeva Websites <notifications@indevasa.com>',
        to: 'web@indevasa.com',
        replyTo: isClientEmailValid ? email.trim() : undefined,
        subject: `🔥 New Strategy Call Request: ${name}`,
        html: adminHtmlEmail,
      }),
      isClientEmailValid
        ? resend.emails.send({
            from: 'Indeva Websites <web@indevasa.com>',
            to: email.trim(),
            replyTo: 'web@indevasa.com',
            subject: 'We received your Growth Audit request | Indeva Websites',
            html: clientHtmlEmail,
            text: clientTextEmail,
          })
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (adminResult.status === 'rejected') {
      console.error('Failed to dispatch admin notification:', adminResult.reason);
      throw adminResult.reason;
    }

    if (clientResult.status === 'rejected') {
      console.warn('Admin notification sent, but client confirmation failed:', clientResult.reason);
    }

    return NextResponse.json({
      success: true,
      adminData: adminResult.value,
      clientData: clientResult.status === 'fulfilled' ? clientResult.value : null,
    });
  } catch (error) {
    console.error('Error in /api/contact:', error);
    return NextResponse.json({ success: false, error: String(error) });
  }
}
