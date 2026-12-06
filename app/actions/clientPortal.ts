'use server';

import { Resend } from 'resend';
import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import { type HostingAccount } from '@/lib/hostingUtils';
import { createHostingRenewalCheckoutSession } from '@/lib/stripeRenewal';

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
}) {
  try {
    const session = await requireClientSession();

    const hostingId = (input.hostingId || '').trim();
    const category = ALLOWED_CATEGORIES.includes(input.category)
      ? input.category
      : 'Billing / General Support';
    const subject = (input.subject || '').trim().slice(0, 140);
    const details = (input.details || '').trim().slice(0, 3000);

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

    const domain = data.domain || 'Unknown domain';
    const customerName = data.customerName || session.email;
    const firstName = customerName.split(' ')[0] || 'there';

    const resend = getResendClient();
    const safeName = escapeHtml(customerName);
    const safeDomain = escapeHtml(domain);
    const safeCategory = escapeHtml(category);
    const safeSubject = escapeHtml(subject || category);
    const safeDetails = escapeHtml(details);

    const adminHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6; margin: 0; padding: 16px; background: #f8fafc; }
          .card { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
          .header { background: #0B1220; color: #ffffff; padding: 20px 24px; border-bottom: 3px solid #ff8f26; }
          .content { padding: 24px; }
          .meta { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 14px; }
          .meta td { padding: 8px 6px; border-bottom: 1px solid #f1f5f9; }
          .label { font-weight: 700; color: #64748b; width: 140px; }
          .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; white-space: pre-wrap; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h2 style="margin: 0; font-size: 18px;">Client Portal Request · ${safeDomain}</h2>
          </div>
          <div class="content">
            <table class="meta">
              <tr><td class="label">Client:</td><td>${safeName}</td></tr>
              <tr><td class="label">Email:</td><td><a href="mailto:${session.email}">${session.email}</a></td></tr>
              <tr><td class="label">Domain:</td><td><strong>${safeDomain}</strong></td></tr>
              <tr><td class="label">Category:</td><td><strong style="color: #ff8f26;">${safeCategory}</strong></td></tr>
              <tr><td class="label">Subject:</td><td>${safeSubject}</td></tr>
            </table>
            <p style="font-weight: 700; margin-bottom: 8px;">Request Details:</p>
            <div class="box">${safeDetails}</div>
          </div>
        </div>
      </body>
      </html>
    `;

    const clientHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; background: #f8fafc; margin: 0; padding: 24px 16px; }
          .card { max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; }
          .header { background: #0B1220; color: #ffffff; padding: 24px; text-align: center; border-bottom: 3px solid #ff8f26; }
          .content { padding: 28px; font-size: 14px; line-height: 1.6; }
          .summary { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 18px 0; }
          .footer { background: #f8fafc; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h1 style="margin: 0; font-size: 22px;">indeva<span style="color: #ff8f26;">.</span></h1>
            <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Client Support Confirmation</p>
          </div>
          <div class="content">
            <p style="margin-top: 0;">Hi ${escapeHtml(firstName)},</p>
            <p>We received your request from the Indeva Client Portal and our engineering team is on it. We typically respond within <strong>1 business day</strong>.</p>
            <div class="summary">
              <div><strong>Domain:</strong> ${safeDomain}</div>
              <div><strong>Category:</strong> ${safeCategory}</div>
              <div><strong>Subject:</strong> ${safeSubject}</div>
              <div style="margin-top: 10px; white-space: pre-wrap; color: #475569;">${safeDetails}</div>
            </div>
            <p style="margin-bottom: 0; color: #64748b;">Need to add files or screenshots? Simply reply directly to this email.</p>
          </div>
          <div class="footer">
            &copy; ${new Date().getFullYear()} Indeva Websites · web@indevasa.com
          </div>
        </div>
      </body>
      </html>
    `;

    const [adminResult] = await Promise.allSettled([
      resend.emails.send({
        from: 'Indeva Client Portal <web@indevasa.com>',
        to: ['web@indevasa.com'],
        replyTo: session.email,
        subject: `[Portal · ${domain}] ${category}: ${subject || 'New Request'}`,
        html: adminHtml,
      }),
      resend.emails.send({
        from: 'Indeva Websites <web@indevasa.com>',
        to: [session.email],
        replyTo: 'web@indevasa.com',
        subject: `We received your request for ${domain} — Indeva Websites`,
        html: clientHtml,
      }),
    ]);

    if (adminResult.status === 'rejected' || adminResult.value.error) {
      console.error('Failed sending portal support request:', adminResult);
      return { success: false, error: 'Could not dispatch your request. Please email web@indevasa.com.' };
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
