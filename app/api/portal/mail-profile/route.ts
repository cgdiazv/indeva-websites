import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import type { HostingAccount } from '@/lib/hostingUtils';
import { normalizeMailHost } from '@/lib/mxrouteClient';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a 1-click Apple Mail Configuration Profile (.mobileconfig) for iPhone, iPad, and Mac.
 * Pre-fills IMAP (993 SSL) and SMTP (465 SSL) settings without embedding any password.
 */
export async function GET(request: Request) {
  try {
    const session = await requireClientSession();
    const { searchParams } = new URL(request.url);
    const hostingId = (searchParams.get('hostingId') || '').trim();
    const requestedEmail = (searchParams.get('email') || '').trim().toLowerCase();

    if (!hostingId) {
      return NextResponse.json({ error: 'Missing hostingId parameter.' }, { status: 400 });
    }

    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Hosting account not found.' }, { status: 404 });
    }

    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const ownerEmail = (data.customerEmail || '').trim().toLowerCase();
    if (ownerEmail !== session.email || data.portalEnabled === false) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 403 });
    }

    const domain = (data.domain || '').trim().toLowerCase();
    const mailHost = normalizeMailHost(
      data.mailServer || process.env.MXROUTE_SERVER || process.env.NEXT_PUBLIC_MXROUTE_SERVER || ''
    );

    if (!mailHost) {
      return NextResponse.json(
        { error: 'Mail server hostname is not configured for this account yet.' },
        { status: 400 }
      );
    }

    const targetEmail =
      requestedEmail && requestedEmail.endsWith(`@${domain}`) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedEmail)
        ? requestedEmail
        : `info@${domain}`;

    const displayName = data.customerName || domain;
    const profileUuid = randomUUID().toUpperCase();
    const mailPayloadUuid = randomUUID().toUpperCase();
    const safeDomain = domain.replace(/[^a-z0-9.-]/g, '');
    const safeLocal = targetEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'mail';

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>EmailAccountDescription</key>
      <string>${escapeXml(targetEmail)}</string>
      <key>EmailAccountName</key>
      <string>${escapeXml(displayName)}</string>
      <key>EmailAccountType</key>
      <string>EmailTypeIMAP</string>
      <key>EmailAddress</key>
      <string>${escapeXml(targetEmail)}</string>
      <key>IncomingMailServerAuthentication</key>
      <string>EmailAuthPassword</string>
      <key>IncomingMailServerHostName</key>
      <string>${escapeXml(mailHost)}</string>
      <key>IncomingMailServerPortNumber</key>
      <integer>993</integer>
      <key>IncomingMailServerUseSSL</key>
      <true/>
      <key>IncomingMailServerUsername</key>
      <string>${escapeXml(targetEmail)}</string>
      <key>OutgoingMailServerAuthentication</key>
      <string>EmailAuthPassword</string>
      <key>OutgoingMailServerHostName</key>
      <string>${escapeXml(mailHost)}</string>
      <key>OutgoingMailServerPortNumber</key>
      <integer>465</integer>
      <key>OutgoingMailServerUseSSL</key>
      <true/>
      <key>OutgoingMailServerUsername</key>
      <string>${escapeXml(targetEmail)}</string>
      <key>OutgoingPasswordSameAsIncomingPassword</key>
      <true/>
      <key>PayloadDescription</key>
      <string>Configures business email settings for ${escapeXml(targetEmail)}</string>
      <key>PayloadDisplayName</key>
      <string>${escapeXml(targetEmail)} Mail</string>
      <key>PayloadIdentifier</key>
      <string>com.indevasa.mail.${escapeXml(safeDomain)}.${escapeXml(safeLocal)}</string>
      <key>PayloadType</key>
      <string>com.apple.mail.managed</string>
      <key>PayloadUUID</key>
      <string>${mailPayloadUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>PreventAppSheet</key>
      <false/>
      <key>PreventMove</key>
      <false/>
      <key>SMIMEEnabled</key>
      <false/>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Installs IMAP and SMTP email configuration for ${escapeXml(targetEmail)} on iPhone, iPad, or Mac.</string>
  <key>PayloadDisplayName</key>
  <string>Indeva Email Setup (${escapeXml(targetEmail)})</string>
  <key>PayloadIdentifier</key>
  <string>com.indevasa.profile.${escapeXml(safeDomain)}.${escapeXml(safeLocal)}</string>
  <key>PayloadOrganization</key>
  <string>Indeva Websites</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;

    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/x-apple-aspen-config; charset=utf-8',
        'Content-Disposition': `attachment; filename="email-setup-${safeLocal}-${safeDomain}.mobileconfig"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('mail-profile route error:', error);
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
}
