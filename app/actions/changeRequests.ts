'use server';

import { revalidatePath } from 'next/cache';
import { Resend } from 'resend';
import { db } from '@/lib/firebaseAdmin';
import { requireAdminSession } from '@/lib/adminSession';
import type { ChangeRequestStatus, ClientChangeRequest } from '@/lib/changeRequests';
import {
  buildIndevaAccentRule,
  buildIndevaButton,
  buildIndevaFooter,
  buildIndevaHeader,
  buildIndevaKeyValueTable,
  escapeEmailHtml,
  INDEVA_EMAIL_COLORS,
  INDEVA_EMAIL_FONT,
  wrapIndevaBandedEmail,
} from '@/lib/emailLayout';

const COLLECTION = 'client_change_requests';
const VALID_STATUSES: ChangeRequestStatus[] = ['new', 'in_progress', 'completed'];

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

export async function updateChangeRequestStatus(id: string, status: ChangeRequestStatus) {
  await requireAdminSession();
  try {
    if (!id || !VALID_STATUSES.includes(status)) {
      return { success: false, error: 'Invalid request ID or status.' };
    }

    const now = new Date().toISOString();
    const updateData: Record<string, unknown> = {
      status,
      updatedAt: now,
    };

    if (status === 'completed') {
      updateData.completedAt = now;
    } else {
      updateData.completedAt = '';
    }

    await db.collection(COLLECTION).doc(id).update(updateData);
    revalidatePath('/dashboard');
    return { success: true, updatedAt: now, completedAt: status === 'completed' ? now : undefined };
  } catch (error: unknown) {
    console.error('updateChangeRequestStatus error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update status.',
    };
  }
}

export async function updateChangeRequestNotes(id: string, adminNotes: string) {
  await requireAdminSession();
  try {
    if (!id) {
      return { success: false, error: 'Missing request ID.' };
    }

    const now = new Date().toISOString();
    const cleanNotes = (adminNotes || '').trim().slice(0, 2000);

    await db.collection(COLLECTION).doc(id).update({
      adminNotes: cleanNotes,
      updatedAt: now,
    });

    revalidatePath('/dashboard');
    return { success: true, adminNotes: cleanNotes, updatedAt: now };
  } catch (error: unknown) {
    console.error('updateChangeRequestNotes error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to save notes.',
    };
  }
}

export async function sendChangeRequestCompletionEmail(id: string, completionNote?: string) {
  await requireAdminSession();
  try {
    if (!id) {
      return { success: false, error: 'Missing request ID.' };
    }

    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return { success: false, error: 'Change request not found.' };
    }

    const req = { id: snap.id, ...snap.data() } as ClientChangeRequest;
    const customerEmail = (req.customerEmail || '').trim().toLowerCase();
    if (!customerEmail || !customerEmail.includes('@')) {
      return { success: false, error: 'This request has no valid client email address.' };
    }

    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: 'Missing RESEND_API_KEY environment variable.' };
    }

    const cleanDomain = (req.domain || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const websiteUrl = cleanDomain ? `https://${cleanDomain}` : 'https://indevasa.com';
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://indevasa.com').replace(/\/$/, '');
    const portalUrl = `${baseUrl}/portal`;
    const firstName = (req.customerName || '').trim().split(/\s+/)[0] || 'there';
    const note = (completionNote || '').trim().slice(0, 1500);

    const safeFirstName = escapeEmailHtml(firstName);
    const safeDomain = escapeEmailHtml(cleanDomain || 'your website');
    const safeCategory = escapeEmailHtml(req.category || 'Website Update');
    const safeSubject = escapeEmailHtml(req.subject || req.category || 'Website Update');
    const safeNote = note ? escapeEmailHtml(note) : '';

    const html = wrapIndevaBandedEmail({
      title: `Your update for ${cleanDomain || 'your website'} is complete • Indeva Websites`,
      innerRows: `
        <!-- BAND 1: White Editorial Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 42px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Client Support',
              rightLabel: 'UPDATE COMPLETED',
              rightSubLabel: cleanDomain || undefined,
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
              Your requested update is live.
            </h1>
            ${buildIndevaAccentRule(14, 18)}
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:#111111;">
              Hi ${safeFirstName},
            </p>
            <p style="margin:0 0 22px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;max-width:520px;">
              Good news &mdash; our team has completed your recent request for <strong style="color:#111111;">${safeDomain}</strong>. Everything has been reviewed and published.
            </p>
            <a href="${escapeEmailHtml(websiteUrl)}" target="_blank" style="display:inline-block;font-family:${INDEVA_EMAIL_FONT};font-size:16px;font-weight:500;line-height:24px;letter-spacing:-0.2px;color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">
              View ${safeDomain} &nbsp;&rarr;
            </a>
          </td>
        </tr>

        <!-- BAND 2: Request Summary (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:32px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            ${buildIndevaKeyValueTable([
              { label: 'Domain', valueHtml: safeDomain },
              { label: 'Request Type', valueHtml: safeCategory },
              { label: 'Summary', valueHtml: safeSubject },
              {
                label: 'Status',
                valueHtml: `<span style="color:${INDEVA_EMAIL_COLORS.success};font-weight:700;">&#10003; Completed</span>`,
              },
            ])}
            ${
              safeNote
                ? `<div style="margin-top:20px;padding-top:18px;border-top:1px solid #EAECEF;">
                    <p style="margin:0 0 8px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.muted};">
                      Note From Our Team
                    </p>
                    <div style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#111111;white-space:pre-wrap;border-left:2px solid ${INDEVA_EMAIL_COLORS.accent};padding-left:14px;">${safeNote}</div>
                  </div>`
                : ''
            }
          </td>
        </tr>

        <!-- BAND 3: Midnight CTA (#1E2235) -->
        <tr>
          <td class="band-pad" style="padding:40px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};text-align:center;">
            <p style="margin:0 0 18px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.midnightText};">
              Need any tweaks or another update? Simply reply to this email or submit a new request in your Client Portal.
            </p>
            ${buildIndevaButton('Open Client Portal', portalUrl)}
          </td>
        </tr>

        ${buildIndevaFooter({ baseUrl })}
      `,
    });

    const { error } = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      replyTo: 'web@indevasa.com',
      to: [customerEmail],
      subject: `Completed: ${req.subject || req.category} (${cleanDomain || 'Indeva Websites'})`,
      html,
    });

    if (error) {
      return { success: false, error: error.message || 'Failed to send completion email.' };
    }

    const now = new Date().toISOString();
    await ref.update({
      status: 'completed',
      completedAt: req.completedAt || now,
      completionNotifiedAt: now,
      updatedAt: now,
    });

    revalidatePath('/dashboard');
    return { success: true, completedAt: req.completedAt || now, completionNotifiedAt: now };
  } catch (error: unknown) {
    console.error('sendChangeRequestCompletionEmail error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to notify client.',
    };
  }
}

export async function deleteChangeRequest(id: string) {
  await requireAdminSession();
  try {
    if (!id) return { success: false, error: 'Missing request ID.' };
    await db.collection(COLLECTION).doc(id).delete();
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    console.error('deleteChangeRequest error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete change request.',
    };
  }
}
