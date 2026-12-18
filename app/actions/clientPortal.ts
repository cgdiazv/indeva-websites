'use server';

import { revalidatePath } from 'next/cache';
import { Resend } from 'resend';
import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import { type HostingAccount } from '@/lib/hostingUtils';
import { createHostingRenewalCheckoutSession } from '@/lib/stripeRenewal';
import {
  formatAttachmentSize,
  MAX_PORTAL_ATTACHMENT_BYTES,
  MAX_PORTAL_ATTACHMENT_COUNT,
  sanitizeAttachmentFilename,
} from '@/lib/portalUploads';
import {
  buildIndevaAccentRule,
  buildIndevaFooter,
  buildIndevaHeader,
  buildIndevaKeyValueTable,
  INDEVA_EMAIL_COLORS,
  INDEVA_EMAIL_FONT,
  wrapIndevaBandedEmail,
} from '@/lib/emailLayout';

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('Email service is not configured.');
  }
  return new Resend(apiKey);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a live Stripe Checkout Session for a client to renew their own hosting account.
 * Strictly verifies ownership against the authenticated client session email.
 */
export async function createClientRenewalCheckout(hostingId: string) {
  try {
    const session = await requireClientSession();

    if (!hostingId || typeof hostingId !== 'string') {
      return { success: false, error: 'Invalid hosting account selected.' };
    }

    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return { success: false, error: 'Hosting account not found.' };
    }

    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const ownerEmail = (data.customerEmail || '').trim().toLowerCase();

    if (ownerEmail !== session.email || data.portalEnabled === false) {
      return { success: false, error: 'You do not have permission to renew this account.' };
    }

    const account: HostingAccount = {
      id: doc.id,
      ...data,
    };

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://indevasa.com';
    const result = await createHostingRenewalCheckoutSession(account, baseUrl);

    if (!result.success || !result.url) {
      return { success: false, error: result.error || 'Could not start Stripe checkout.' };
    }

    return { success: true, url: result.url };
  } catch (error) {
    console.error('createClientRenewalCheckout error:', error);
    return {
      success: false,
      error: 'Unable to start renewal checkout right now. Please contact support.',
    };
  }
}

export type PortalRequestCategory =
  | 'Website Content Update'
  | 'Email Account / Password Reset'
  | 'Website Backup / Source Export'
  | 'DNS / Domain Change'
  | 'Billing / General Support';

const ALLOWED_CATEGORIES: PortalRequestCategory[] = [
  'Website Content Update',
  'Email Account / Password Reset',
  'Website Backup / Source Export',
  'DNS / Domain Change',
  'Billing / General Support',
];

/**
 * Submits a client support / website update / email change / backup request to Indeva via Resend.
 */
export async function submitClientSupportRequest(input: {
  hostingId: string;
  category: PortalRequestCategory;
  subject: string;
  details: string;
  uploadIds?: string[];
}) {
  try {
    const session = await requireClientSession();

    const hostingId = (input.hostingId || '').trim();
    const category = ALLOWED_CATEGORIES.includes(input.category)
      ? input.category
      : 'Billing / General Support';
    const subject = (input.subject || '').trim().slice(0, 140);
    const details = (input.details || '').trim().slice(0, 3000);
    const rawUploadIds = Array.isArray(input.uploadIds) ? input.uploadIds : [];
    const uploadIds = [
      ...new Set(
        rawUploadIds
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter((id) => /^upl_[a-z0-9_]+$/i.test(id))
      ),
    ];

    if (uploadIds.length > MAX_PORTAL_ATTACHMENT_COUNT) {
      return {
        success: false,
        error: `You can attach up to ${MAX_PORTAL_ATTACHMENT_COUNT} photos or files per request.`,
      };
    }

    if (!hostingId || !details) {
      return { success: false, error: 'Please include details for your request.' };
    }

    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return { success: false, error: 'Selected hosting account was not found.' };
    }

    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const ownerEmail = (data.customerEmail || '').trim().toLowerCase();

    if (ownerEmail !== session.email || data.portalEnabled === false) {
      return { success: false, error: 'Unauthorized hosting account selection.' };
    }

    // Reassemble verified uploaded files from Firestore
    const loadedAttachments: Array<{
      uploadId: string;
      filename: string;
      contentType: string;
      size: number;
      buffer: Buffer;
    }> = [];

    for (const uploadId of uploadIds) {
      const uploadRef = db.collection('_portal_request_uploads').doc(uploadId);
      const uploadSnap = await uploadRef.get();
      if (!uploadSnap.exists) {
        return {
          success: false,
          error: 'One of your uploaded files expired before submission. Please re-attach and try again.',
        };
      }

      const uploadMeta = uploadSnap.data() || {};
      if (
        uploadMeta.ownerEmail !== session.email ||
        uploadMeta.hostingId !== hostingId ||
        (typeof uploadMeta.expiresAt === 'number' && uploadMeta.expiresAt < Date.now())
      ) {
        return {
          success: false,
          error: 'Unauthorized or expired file upload. Please re-attach your files and try again.',
        };
      }

      const chunksSnap = await uploadRef.collection('chunks').orderBy('index', 'asc').get();
      const buffers: Buffer[] = [];
      for (const chunkDoc of chunksSnap.docs) {
        const raw = chunkDoc.data().data;
        if (Buffer.isBuffer(raw)) {
          buffers.push(raw);
        } else if (raw instanceof Uint8Array) {
          buffers.push(Buffer.from(raw));
        }
      }

      const fullBuffer = Buffer.concat(buffers);
      if (fullBuffer.length === 0 || fullBuffer.length > MAX_PORTAL_ATTACHMENT_BYTES) {
        return {
          success: false,
          error: `Attachment "${String(uploadMeta.filename || uploadId)}" exceeds the 1 MB limit.`,
        };
      }

      loadedAttachments.push({
        uploadId,
        filename: sanitizeAttachmentFilename(String(uploadMeta.filename || 'attachment')),
        contentType: String(uploadMeta.contentType || 'application/octet-stream'),
        size: fullBuffer.length,
        buffer: fullBuffer,
      });
    }

    const domain = data.domain || 'Unknown domain';
    const customerName = data.customerName || session.email;
    const firstName = customerName.split(' ')[0] || 'there';

    const resend = getResendClient();
    const safeName = escapeHtml(customerName);
    const safeDomain = escapeHtml(domain);
    const safeCategory = escapeHtml(category);
    const safeSubject = escapeHtml(subject || category);
    const safeDetails = escapeHtml(details);

    const attachmentSummaryText =
      loadedAttachments.length > 0
        ? `${loadedAttachments.length} file${loadedAttachments.length === 1 ? '' : 's'} attached`
        : '';

    const attachmentListHtml =
      loadedAttachments.length > 0
        ? `<div style="margin-top:20px;padding-top:18px;border-top:1px solid #EAECEF;">
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.muted};">
              Attached Photos &amp; Files (${loadedAttachments.length})
            </p>
            <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
              ${loadedAttachments
                .map(
                  (att, idx) => `
                  <tr>
                    <td style="padding:6px 10px 6px 0;font-family:${INDEVA_EMAIL_FONT};font-size:13px;color:#111111;font-weight:500;${idx === loadedAttachments.length - 1 ? '' : 'border-bottom:1px solid #EAECEF;'}">
                      ${escapeHtml(att.filename)}
                    </td>
                    <td align="right" style="padding:6px 0;font-family:${INDEVA_EMAIL_FONT};font-size:12px;color:#676C74;white-space:nowrap;${idx === loadedAttachments.length - 1 ? '' : 'border-bottom:1px solid #EAECEF;'}">
                      ${escapeHtml(formatAttachmentSize(att.size))}
                    </td>
                  </tr>`
                )
                .join('')}
            </table>
          </div>`
        : '';

    const adminHtml = wrapIndevaBandedEmail({
      title: `Client Portal Request · ${domain}`,
      innerRows: `
        <!-- BAND 1: White Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 36px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Client Portal Notification',
              rightLabel: 'PORTAL REQUEST',
              rightSubLabel: domain,
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:28px;font-weight:400;line-height:34px;letter-spacing:-0.7px;color:#111111;">
              New client support request.
            </h1>
            ${buildIndevaAccentRule(14, 16)}
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;">
              <strong style="color:#111111;">${safeName}</strong> submitted a request from the Indeva Client Portal for <strong style="color:#111111;">${safeDomain}</strong>.
            </p>
          </td>
        </tr>

        <!-- BAND 2: Request Metadata (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:28px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            ${buildIndevaKeyValueTable([
              { label: 'Client', valueHtml: safeName },
              {
                label: 'Email',
                valueHtml: `<a href="mailto:${escapeHtml(session.email)}" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">${escapeHtml(session.email)}</a>`,
              },
              { label: 'Domain', valueHtml: safeDomain },
              { label: 'Category', valueHtml: safeCategory, highlight: true },
              { label: 'Subject', valueHtml: safeSubject },
              ...(attachmentSummaryText
                ? [{ label: 'Attachments', valueHtml: escapeHtml(attachmentSummaryText) }]
                : []),
            ])}
          </td>
        </tr>

        <!-- BAND 3: Request Details (White) -->
        <tr>
          <td class="band-pad" style="padding:32px 44px 38px 44px;background-color:#ffffff;">
            <p style="margin:0 0 12px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.muted};">
              Request Details
            </p>
            <div style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#111111;white-space:pre-wrap;border-left:2px solid ${INDEVA_EMAIL_COLORS.accent};padding-left:16px;">${safeDetails}</div>
            ${attachmentListHtml}
          </td>
        </tr>

        ${buildIndevaFooter({ compact: true })}
      `,
    });

    const clientHtml = wrapIndevaBandedEmail({
      title: `We received your request for ${domain} — Indeva Websites`,
      innerRows: `
        <!-- BAND 1: White Editorial Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 40px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Client Support',
              rightLabel: 'REQUEST RECEIVED',
              rightSubLabel: domain,
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
              We received your request.
            </h1>
            ${buildIndevaAccentRule(14, 18)}
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:#111111;">
              Hi ${escapeHtml(firstName)},
            </p>
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;max-width:520px;">
              Our engineering team has received your request from the Indeva Client Portal and is on it. We typically respond within <strong style="color:#111111;">1 business day</strong>.
            </p>
          </td>
        </tr>

        <!-- BAND 2: Request Summary (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:32px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            ${buildIndevaKeyValueTable([
              { label: 'Domain', valueHtml: safeDomain },
              { label: 'Category', valueHtml: safeCategory, highlight: true },
              { label: 'Subject', valueHtml: safeSubject },
              ...(attachmentSummaryText
                ? [{ label: 'Attachments', valueHtml: escapeHtml(attachmentSummaryText) }]
                : []),
            ])}
            <div style="margin-top:20px;padding-top:18px;border-top:1px solid #EAECEF;">
              <p style="margin:0 0 8px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.muted};">
                Your Message
              </p>
              <div style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;white-space:pre-wrap;">${safeDetails}</div>
            </div>
            ${attachmentListHtml}
          </td>
        </tr>

        <!-- BAND 3: Follow-up Note (White) -->
        <tr>
          <td class="band-pad" style="padding:32px 44px;background-color:#ffffff;">
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.mutedBody};">
              Need to add files or screenshots? Simply reply directly to this email and they will attach straight to your request.
            </p>
          </td>
        </tr>

        ${buildIndevaFooter()}
      `,
    });

    const resendAttachments = loadedAttachments.map((att) => ({
      filename: att.filename,
      content: att.buffer,
    }));

    const adminResult = await resend.emails.send({
      from: 'Indeva Client Portal <web@indevasa.com>',
      to: ['web@indevasa.com'],
      replyTo: session.email,
      subject: `[Portal · ${domain}] ${category}: ${subject || 'New Request'}`,
      html: adminHtml,
      ...(resendAttachments.length > 0 ? { attachments: resendAttachments } : {}),
    });

    if (adminResult.error) {
      console.error('Failed sending portal support request:', adminResult.error);
      return { success: false, error: 'Could not dispatch your request. Please email web@indevasa.com.' };
    }

    // Persist request log in Firestore for Indeva Dashboard tracking
    const nowIso = new Date().toISOString();
    try {
      await db.collection('client_change_requests').add({
        hostingId,
        customerName,
        customerEmail: session.email,
        domain,
        category,
        subject: subject || category,
        details,
        attachments: loadedAttachments.map((att) => ({
          filename: att.filename,
          size: att.size,
          contentType: att.contentType,
        })),
        status: 'new',
        adminNotes: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      revalidatePath('/dashboard');
    } catch (logError) {
      console.error('Portal request emailed, but failed saving Firestore log:', logError);
    }

    // Small pause before client confirmation to stay comfortably within Resend rate limits
    await new Promise((resolve) => setTimeout(resolve, 600));
    const clientResult = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      to: [session.email],
      replyTo: 'web@indevasa.com',
      subject: `We received your request for ${domain} — Indeva Websites`,
      html: clientHtml,
    });
    if (clientResult.error) {
      console.warn('Portal support request delivered to admin, but client confirmation failed:', clientResult.error);
    }

    // Clean up temporary upload docs in Firestore after successful dispatch
    if (loadedAttachments.length > 0) {
      await Promise.allSettled(
        loadedAttachments.map(async (att) => {
          const uploadRef = db.collection('_portal_request_uploads').doc(att.uploadId);
          const chunks = await uploadRef.collection('chunks').get();
          const batch = db.batch();
          for (const chunkDoc of chunks.docs) {
            batch.delete(chunkDoc.ref);
          }
          batch.delete(uploadRef);
          await batch.commit();
        })
      );
    }

    return { success: true };
  } catch (error) {
    console.error('submitClientSupportRequest error:', error);
    return {
      success: false,
      error: 'Unable to submit your request right now. Please try again.',
    };
  }
}
