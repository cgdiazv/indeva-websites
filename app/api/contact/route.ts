import { Resend } from 'resend';
import { NextResponse } from 'next/server';
import {
  buildIndevaAccentRule,
  buildIndevaFooter,
  buildIndevaHeader,
  buildIndevaKeyValueTable,
  buildIndevaNumberedRows,
  escapeEmailHtml,
  INDEVA_EMAIL_COLORS,
  INDEVA_EMAIL_FONT,
  wrapIndevaBandedEmail,
} from '@/lib/emailLayout';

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

    const safeName = escapeEmailHtml(name);
    const safeEmail = escapeEmailHtml(email);
    const safePhone = escapeEmailHtml(phone);
    const safeWebsite = escapeEmailHtml(website);
    const safeGoal = escapeEmailHtml(goal);
    const safeMessage = escapeEmailHtml(message);
    const safeChallengeList = escapeEmailHtml(String(challengeList));
    const safePreferredDate = escapeEmailHtml(preferredDate);
    const safePreferredTime = escapeEmailHtml(preferredTime);
    const hasCustomNotes = Boolean(
      message && message !== 'No message provided' && message !== '15-min growth audit requested.'
    );
    const websiteHref = /^https?:\/\//i.test(website) ? website : `https://${website}`;

    // 1. Internal notification email for the Indeva Admin team
    const adminHtmlEmail = wrapIndevaBandedEmail({
      title: `New Strategy Call Request · ${name}`,
      innerRows: `
        <!-- BAND 1: White Editorial Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 36px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Sales Engine Alert',
              rightLabel: 'PRIORITY LEAD',
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:28px;font-weight:400;line-height:34px;letter-spacing:-0.7px;color:#111111;">
              New strategy call request.
            </h1>
            ${buildIndevaAccentRule(14, 16)}
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;">
              Carlos, <strong style="color:#111111;">${safeName}</strong> requested a Strategy Call via indevasa.com.
            </p>
          </td>
        </tr>

        <!-- BAND 2: Lead Metadata (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:28px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            ${buildIndevaKeyValueTable([
              { label: 'Client Name', valueHtml: safeName },
              {
                label: 'Email Address',
                valueHtml: `<a href="mailto:${safeEmail}" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">${safeEmail}</a>`,
              },
              { label: 'Phone Number', valueHtml: safePhone },
              {
                label: 'Current Website',
                valueHtml:
                  website !== 'No website provided'
                    ? `<a href="${escapeEmailHtml(websiteHref)}" target="_blank" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">${safeWebsite}</a>`
                    : safeWebsite,
              },
              ...(preferredDate && preferredTime
                ? [
                    {
                      label: 'Requested Meeting',
                      valueHtml: `${safePreferredDate} at ${safePreferredTime} (CST)`,
                      highlight: true,
                    },
                  ]
                : []),
              { label: 'Primary Challenge', valueHtml: safeChallengeList },
              { label: 'Primary Goal', valueHtml: safeGoal },
            ])}
          </td>
        </tr>

        <!-- BAND 3: Context / Message (White) -->
        <tr>
          <td class="band-pad" style="padding:32px 44px 36px 44px;background-color:#ffffff;">
            <p style="margin:0 0 12px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.muted};">
              Additional Context / Message
            </p>
            <div style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#111111;white-space:pre-wrap;border-left:2px solid ${INDEVA_EMAIL_COLORS.accent};padding-left:16px;">${safeMessage}</div>
          </td>
        </tr>

        ${buildIndevaFooter({ compact: true })}
      `,
    });

    // 2. Client-facing confirmation email
    const clientFirstName = name.trim().split(' ')[0] || 'there';
    const safeFirstName = escapeEmailHtml(clientFirstName);
    const clientHtmlEmail = wrapIndevaBandedEmail({
      title: 'We received your Growth Audit request • Indeva Websites',
      innerRows: `
        <!-- BAND 1: Editorial White Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 44px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Web Architecture & Automation',
              rightLabel: 'GROWTH AUDIT',
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
              We received your audit request.
            </h1>
            ${buildIndevaAccentRule(14, 18)}
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:#111111;">
              Hi ${safeFirstName},
            </p>
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;max-width:520px;">
              Thank you for requesting a <strong style="color:#111111;">15-Minute Free Growth Audit</strong>. We have received your project information and our team is already conducting a preliminary technical review of your digital presence.
            </p>
          </td>
        </tr>

        <!-- BAND 2: Request Summary (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:34px 44px 36px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            <h2 style="margin:0 0 18px 0;font-family:${INDEVA_EMAIL_FONT};font-size:22px;font-weight:400;line-height:28px;letter-spacing:-0.5px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
              Summary of your request
            </h2>
            ${buildIndevaKeyValueTable([
              { label: 'Website', valueHtml: safeWebsite },
              ...(preferredDate && preferredTime
                ? [
                    {
                      label: 'Requested Time',
                      valueHtml: `${safePreferredDate} at ${safePreferredTime} (CST)`,
                      highlight: true,
                    },
                  ]
                : []),
              { label: 'Goal', valueHtml: safeGoal },
              { label: 'Challenge(s)', valueHtml: safeChallengeList },
              ...(hasCustomNotes ? [{ label: 'Context / Notes', valueHtml: safeMessage }] : []),
            ])}
          </td>
        </tr>

        <!-- BAND 3: Midnight 3-Step Next Steps (#1E2235) -->
        <tr>
          <td class="band-pad" style="padding:48px 44px 50px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};">
            <h2 style="margin:0 0 34px 0;font-family:${INDEVA_EMAIL_FONT};font-size:26px;font-weight:400;line-height:34px;letter-spacing:-0.6px;text-align:center;color:#ffffff;">
              What happens next
            </h2>
            ${buildIndevaNumberedRows(
              [
                {
                  num: '01',
                  titleHtml: 'Technical Audit',
                  bodyHtml: 'We analyze your site speed, mobile bottlenecks, and conversion flow.',
                },
                {
                  num: '02',
                  titleHtml: 'Calendar Confirmation',
                  bodyHtml:
                    preferredDate && preferredTime
                      ? `We will review your requested slot (<strong style="color:#ffffff;">${safePreferredDate} at ${safePreferredTime} CST</strong>) and send your calendar invitation.`
                      : 'Within <strong style="color:#ffffff;">1 business day</strong>, we will email you a direct link to reserve a time that fits your calendar.',
                },
                {
                  num: '03',
                  titleHtml: 'Practical Insights',
                  bodyHtml:
                    'A focused 15-minute video discussion about your real bottlenecks &mdash; not a forced sales script.',
                },
              ],
              { dark: true }
            )}
          </td>
        </tr>

        <!-- BAND 4: Personal Sign-Off (White) -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 40px 44px;background-color:#ffffff;">
            <p style="margin:0 0 22px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;">
              If you have any urgent questions or materials you would like us to review ahead of time, simply reply directly to this email.
            </p>
            <div style="border-top:1px solid #EAECEF;padding-top:18px;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:21px;">
              <div style="font-weight:700;color:#111111;">Carlos Diaz</div>
              <div style="color:${INDEVA_EMAIL_COLORS.accent};font-weight:600;">Indeva Websites</div>
              <div style="color:#676C74;font-size:13px;margin-top:2px;">
                <a href="https://indevasa.com" style="color:#676C74;text-decoration:none;">indevasa.com</a> &bull; web@indevasa.com &bull; (209) 286-6546
              </div>
            </div>
          </td>
        </tr>

        ${buildIndevaFooter()}
      `,
    });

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
