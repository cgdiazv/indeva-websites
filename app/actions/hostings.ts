'use server';

import { createHash, timingSafeEqual } from 'node:crypto';
import { requireAdminSession } from '@/lib/adminSession';

import { db } from '@/lib/firebaseAdmin';
import { revalidatePath } from 'next/cache';
import { type HostingAccount, calculateRenewalStatus } from '@/lib/hostingUtils';
import { createHostingRenewalCheckoutSession } from '@/lib/stripeRenewal';
import {
  buildIndevaAccentRule,
  buildIndevaButton,
  buildIndevaFooter,
  buildIndevaHeader,
  buildIndevaKeyValueTable,
  buildIndevaThreeColHighlights,
  escapeEmailHtml,
  INDEVA_EMAIL_COLORS,
  INDEVA_EMAIL_FONT,
  wrapIndevaBandedEmail,
} from '@/lib/emailLayout';
import { Resend } from 'resend';

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

/**
 * Fetch all hosting accounts sorted by renewal date ascending (earliest renewals first)
 */
export async function getHostingAccounts(): Promise<HostingAccount[]> {
  await requireAdminSession();
  try {
    const snapshot = await db.collection('hosting_accounts').orderBy('renewalDate', 'asc').get();
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as HostingAccount[];
  } catch (error) {
    console.error('Error fetching hosting accounts:', error);
    return [];
  }
}

/**
 * Create a new hosting account
 */
export async function createHostingAccount(formData: FormData) {
  await requireAdminSession();
  try {
    const customerName = (formData.get('customerName') as string)?.trim();
    const customerEmail = (formData.get('customerEmail') as string)?.trim() || '';
    const customerPhone = (formData.get('customerPhone') as string)?.trim() || '';
    const domain = (formData.get('domain') as string)?.trim().toLowerCase() || '';
    const planName = (formData.get('planName') as string)?.trim() || 'Webhosting Annual Subscription';
    const amount = parseFloat(formData.get('amount') as string) || 86;
    const billingCycle = (formData.get('billingCycle') as any) || 'annual';
    const startDate = (formData.get('startDate') as string) || new Date().toISOString().split('T')[0];
    const renewalDate = (formData.get('renewalDate') as string);
    const notes = (formData.get('notes') as string)?.trim() || '';
    const autoRenew = formData.get('autoRenew') === 'true';
    const mailServer = (formData.get('mailServer') as string)?.trim().toLowerCase() || '';
    const mailUsername = (formData.get('mailUsername') as string)?.trim() || '';
    const webmailUrl = (formData.get('webmailUrl') as string)?.trim() || '';
    const rawEmailAccounts = (formData.get('emailAccounts') as string) || '';
    const emailAccounts = rawEmailAccounts
      .split(/[\n,]+/)
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.includes('@'));
    const portalEnabled = formData.get('portalEnabled') !== 'false';
    const cloudProjectId = (formData.get('cloudProjectId') as string)?.trim() || '';
    const githubRepo = (formData.get('githubRepo') as string)?.trim() || '';
    const parsedMaxMailboxes = parseInt((formData.get('maxMailboxes') as string) || '', 10);
    const maxMailboxes = Number.isFinite(parsedMaxMailboxes) && parsedMaxMailboxes > 0 ? Math.min(parsedMaxMailboxes, 100) : 10;
    let vaultItems: HostingAccount['vaultItems'] = [];
    const rawVaultJson = (formData.get('vaultItemsJson') as string)?.trim();
    if (rawVaultJson) {
      try {
        const parsed = JSON.parse(rawVaultJson);
        if (Array.isArray(parsed)) {
          vaultItems = parsed
            .filter(
              (item): item is NonNullable<HostingAccount['vaultItems']>[number] =>
                Boolean(item && typeof item.title === 'string' && typeof item.url === 'string' && item.title.trim() && item.url.trim())
            )
            .map((item) => ({
              id: typeof item.id === 'string' && item.id ? item.id : `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: item.title.trim().slice(0, 120),
              category: item.category || 'Other',
              url: item.url.trim(),
              addedAt: item.addedAt || new Date().toISOString().split('T')[0],
              notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 240) : '',
            }));
        }
      } catch {
        vaultItems = [];
      }
    }

    if (!customerName || !domain || !renewalDate) {
      return { success: false, error: 'Customer name, domain, and renewal date are required.' };
    }

    const initialStatus = calculateRenewalStatus(renewalDate, 'active');

    const newAccount = {
      customerName,
      customerEmail,
      customerPhone,
      domain,
      planName,
      amount,
      billingCycle,
      startDate,
      renewalDate,
      status: initialStatus,
      notes,
      autoRenew,
      mailServer,
      mailUsername,
      webmailUrl,
      emailAccounts,
      portalEnabled,
      cloudProjectId,
      githubRepo,
      maxMailboxes,
      vaultItems,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const docRef = await db.collection('hosting_accounts').add(newAccount);

    let welcomeEmailSent = false;
    let welcomeEmailError: string | undefined = undefined;

    // Send Welcome Email if enabled (checked in form) and valid email address is provided
    const shouldSendWelcome = formData.get('sendWelcomeEmail') === 'true' || formData.get('sendWelcomeEmail') === 'on';
    if (shouldSendWelcome && customerEmail && customerEmail.includes('@')) {
      const emailRes = await sendWelcomeEmail(docRef.id);
      if (emailRes.success) {
        welcomeEmailSent = true;
      } else {
        welcomeEmailError = emailRes.error;
        console.warn(`Hosting account #${docRef.id} created, but welcome email failed:`, emailRes.error);
      }
    }

    revalidatePath('/dashboard');
    return { 
      success: true, 
      id: docRef.id,
      welcomeEmailSent,
      welcomeEmailError,
    };
  } catch (error: any) {
    console.error('Error creating hosting account:', error);
    return { success: false, error: error.message || 'Failed to create hosting account.' };
  }
}

/**
 * Update an existing hosting account
 */
export async function updateHostingAccount(id: string, formData: FormData) {
  await requireAdminSession();
  try {
    const customerName = (formData.get('customerName') as string)?.trim();
    const customerEmail = (formData.get('customerEmail') as string)?.trim() || '';
    const customerPhone = (formData.get('customerPhone') as string)?.trim() || '';
    const domain = (formData.get('domain') as string)?.trim().toLowerCase() || '';
    const planName = (formData.get('planName') as string)?.trim() || 'Webhosting Annual Subscription';
    const amount = parseFloat(formData.get('amount') as string) || 86;
    const billingCycle = (formData.get('billingCycle') as any) || 'annual';
    const startDate = (formData.get('startDate') as string);
    const renewalDate = (formData.get('renewalDate') as string);
    const manualStatus = formData.get('status') as HostingAccount['status'];
    const notes = (formData.get('notes') as string)?.trim() || '';
    const autoRenew = formData.get('autoRenew') === 'true';
    const mailServer = (formData.get('mailServer') as string)?.trim().toLowerCase() || '';
    const mailUsername = (formData.get('mailUsername') as string)?.trim() || '';
    const webmailUrl = (formData.get('webmailUrl') as string)?.trim() || '';
    const rawEmailAccounts = (formData.get('emailAccounts') as string) || '';
    const emailAccounts = rawEmailAccounts
      .split(/[\n,]+/)
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.includes('@'));
    const portalEnabled = formData.get('portalEnabled') !== 'false';
    const cloudProjectId = (formData.get('cloudProjectId') as string)?.trim() || '';
    const githubRepo = (formData.get('githubRepo') as string)?.trim() || '';
    const parsedMaxMailboxes = parseInt((formData.get('maxMailboxes') as string) || '', 10);
    const maxMailboxes = Number.isFinite(parsedMaxMailboxes) && parsedMaxMailboxes > 0 ? Math.min(parsedMaxMailboxes, 100) : 10;
    let vaultItems: HostingAccount['vaultItems'] | undefined = undefined;
    const rawVaultJson = (formData.get('vaultItemsJson') as string)?.trim();
    if (rawVaultJson) {
      try {
        const parsed = JSON.parse(rawVaultJson);
        if (Array.isArray(parsed)) {
          vaultItems = parsed
            .filter(
              (item): item is NonNullable<HostingAccount['vaultItems']>[number] =>
                Boolean(item && typeof item.title === 'string' && typeof item.url === 'string' && item.title.trim() && item.url.trim())
            )
            .map((item) => ({
              id: typeof item.id === 'string' && item.id ? item.id : `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: item.title.trim().slice(0, 120),
              category: item.category || 'Other',
              url: item.url.trim(),
              addedAt: item.addedAt || new Date().toISOString().split('T')[0],
              notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 240) : '',
            }));
        }
      } catch {
        vaultItems = undefined;
      }
    }

    if (!customerName || !domain || !renewalDate) {
      return { success: false, error: 'Customer name, domain, and renewal date are required.' };
    }

    const calculatedStatus = calculateRenewalStatus(renewalDate, manualStatus || 'active');

    const updateData: Partial<HostingAccount> = {
      customerName,
      customerEmail,
      customerPhone,
      domain,
      planName,
      amount,
      billingCycle,
      startDate,
      renewalDate,
      status: calculatedStatus,
      notes,
      autoRenew,
      mailServer,
      mailUsername,
      webmailUrl,
      emailAccounts,
      portalEnabled,
      cloudProjectId,
      githubRepo,
      maxMailboxes,
      ...(vaultItems !== undefined ? { vaultItems } : {}),
      updatedAt: new Date().toISOString(),
    };

    await db.collection('hosting_accounts').doc(id).update(updateData);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating hosting account:', error);
    return { success: false, error: error.message || 'Failed to update hosting account.' };
  }
}

/**
 * Quick-renew a hosting account (advances renewal date by 1 year or cycle)
 */
export async function quickRenewHosting(id: string, yearsToAdd: number = 1) {
  await requireAdminSession();
  try {
    const doc = await db.collection('hosting_accounts').doc(id).get();
    if (!doc.exists) {
      return { success: false, error: 'Hosting account not found.' };
    }

    const data = doc.data() as HostingAccount;
    const currentRenewal = new Date(data.renewalDate || new Date());
    
    // If overdue by more than a year, set to 1 year from now, else add yearsToAdd to existing renewal date
    const today = new Date();
    let nextRenewal = new Date(currentRenewal);
    nextRenewal.setFullYear(nextRenewal.getFullYear() + yearsToAdd);

    // If next renewal is still in the past, push it to 1 year from today
    if (nextRenewal < today) {
      nextRenewal = new Date(today);
      nextRenewal.setFullYear(today.getFullYear() + yearsToAdd);
    }

    const nextRenewalStr = nextRenewal.toISOString().split('T')[0];
    const newStatus = calculateRenewalStatus(nextRenewalStr, 'active');

    await db.collection('hosting_accounts').doc(id).update({
      renewalDate: nextRenewalStr,
      status: newStatus,
      updatedAt: new Date().toISOString(),
    });

    revalidatePath('/dashboard');
    return { success: true, nextRenewal: nextRenewalStr };
  } catch (error: any) {
    console.error('Error renewing hosting account:', error);
    return { success: false, error: error.message || 'Failed to renew hosting account.' };
  }
}

/**
 * Delete a hosting account
 */
export async function deleteHostingAccount(id: string) {
  await requireAdminSession();
  try {
    await db.collection('hosting_accounts').doc(id).delete();
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: any) {
    console.error('Error deleting hosting account:', error);
    return { success: false, error: error.message || 'Failed to delete hosting account.' };
  }
}


/**
 * Generate a dynamic Stripe Checkout payment link for a hosting account
 */
export async function generateRenewalPaymentLink(hostingId: string) {
  await requireAdminSession();
  try {
    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return { success: false, error: 'Hosting account not found.' };
    }

    const data = { id: doc.id, ...doc.data() } as HostingAccount;
    const sessionRes = await createHostingRenewalCheckoutSession(data);

    if (!sessionRes.success || !sessionRes.url) {
      return { success: false, error: sessionRes.error || 'Could not generate Stripe payment link.' };
    }

    // Cache the payment URL on the record
    await db.collection('hosting_accounts').doc(hostingId).update({
      stripePaymentUrl: sessionRes.url,
      updatedAt: new Date().toISOString(),
    });

    return {
      success: true,
      url: sessionRes.url,
      amount: data.amount,
      customerName: data.customerName,
      domain: data.domain,
    };
  } catch (error: any) {
    console.error('Error generating renewal payment link:', error);
    return { success: false, error: error.message || 'Failed to generate payment link.' };
  }
}

/**
 * Send an automated / manual renewal reminder email with the dynamic Stripe Checkout link via Resend
 */
export async function sendRenewalReminderEmail(hostingId: string, customMessage?: string) {
  await requireAdminSession();
  return sendRenewalReminderEmailInternal(hostingId, customMessage);
}

async function sendRenewalReminderEmailInternal(hostingId: string, customMessage?: string) {
  try {
    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return { success: false, error: 'Hosting account not found.' };
    }

    const account = { id: doc.id, ...doc.data() } as HostingAccount;

    if (!account.customerEmail || !account.customerEmail.includes('@')) {
      return { success: false, error: `Customer has no valid email address configured (${account.customerEmail || 'empty'}). Please edit account and add an email.` };
    }

    // 1. Generate fresh Stripe Checkout link
    const sessionRes = await createHostingRenewalCheckoutSession(account);
    if (!sessionRes.success || !sessionRes.url) {
      return { success: false, error: sessionRes.error || 'Failed to create Stripe payment link for email.' };
    }

    const paymentUrl = sessionRes.url;
    const renewalDateFormatted = new Date(account.renewalDate + 'T00:00:00').toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    // 2. Dispatch Email via Resend
    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: 'Missing RESEND_API_KEY environment variable.' };
    }

    const safeCustomerName = escapeEmailHtml(account.customerName);
    const safeDomain = escapeEmailHtml(account.domain);
    const safePlanName = escapeEmailHtml(account.planName || 'Webhosting Annual Subscription');
    const safeCustomMessage = customMessage ? escapeEmailHtml(customMessage) : '';

    const renewalHtml = wrapIndevaBandedEmail({
      title: `Hosting Renewal Notice • ${account.domain}`,
      innerRows: `
        <!-- BAND 1: Editorial White Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 40px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Managed Cloud Hosting',
              rightLabel: 'RENEWAL NOTICE',
              rightSubLabel: account.domain,
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:30px;font-weight:400;line-height:36px;letter-spacing:-0.8px;color:#111111;">
              Upcoming hosting renewal.
            </h1>
            ${buildIndevaAccentRule(14, 18)}
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:#111111;">
              Hello ${safeCustomerName},
            </p>
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;max-width:520px;">
              This is a friendly reminder that your web hosting subscription for <strong style="color:#111111;">${safeDomain}</strong> is scheduled for renewal on <strong style="color:#111111;">${escapeEmailHtml(renewalDateFormatted)}</strong>.
            </p>
            ${
              safeCustomMessage
                ? `<div style="margin-top:20px;border-left:2px solid ${INDEVA_EMAIL_COLORS.accent};padding-left:14px;font-family:${INDEVA_EMAIL_FONT};font-size:13.5px;line-height:21px;color:#334155;font-style:italic;">&ldquo;${safeCustomMessage}&rdquo;</div>`
                : ''
            }
          </td>
        </tr>

        <!-- BAND 2: Midnight Renewal Total & CTA -->
        <tr>
          <td class="band-pad" style="padding:38px 44px 42px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};">
            <div style="font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;color:${INDEVA_EMAIL_COLORS.accentOnMidnight};text-transform:uppercase;letter-spacing:1.2px;margin-bottom:6px;">
              Total Renewal Due &bull; ${escapeEmailHtml(renewalDateFormatted)}
            </div>
            <div style="font-family:${INDEVA_EMAIL_FONT};font-size:34px;line-height:40px;font-weight:400;color:#ffffff;letter-spacing:-0.8px;margin-bottom:24px;">
              $${account.amount.toFixed(2)} USD
            </div>
            <div>
              ${buildIndevaButton(`Pay &amp; Renew Hosting ($${account.amount.toFixed(2)})`, paymentUrl)}
            </div>
            <p style="margin:14px 0 0 0;font-family:${INDEVA_EMAIL_FONT};font-size:12px;color:${INDEVA_EMAIL_COLORS.midnightMuted};">
              Secure 256-bit encrypted checkout powered by Stripe &bull; Credit Card, Apple Pay &amp; Google Pay.
            </p>
          </td>
        </tr>

        <!-- BAND 3: Renewal Summary (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:30px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            ${buildIndevaKeyValueTable([
              { label: 'Service / Plan', valueHtml: safePlanName },
              { label: 'Domain', valueHtml: safeDomain },
              { label: 'Renewal Date', valueHtml: escapeEmailHtml(renewalDateFormatted) },
              { label: 'Amount Due', valueHtml: `$${account.amount.toFixed(2)} USD`, highlight: true },
            ])}
          </td>
        </tr>

        <!-- BAND 4: Auto-Renewal Note (White) -->
        <tr>
          <td class="band-pad" style="padding:30px 44px 36px 44px;background-color:#ffffff;">
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:#334155;">
              Once payment is completed, your hosting plan will automatically be renewed for another full cycle, and you will receive an official payment receipt immediately.
            </p>
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.mutedBody};">
              Questions? Simply reply directly to this email or contact <a href="mailto:web@indevasa.com" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;font-weight:500;">web@indevasa.com</a>.
            </p>
          </td>
        </tr>

        ${buildIndevaFooter()}
      `,
    });

    const { data: emailData, error: emailError } = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      to: account.customerEmail,
      subject: `Upcoming Hosting Renewal for ${account.domain} - $${account.amount.toFixed(2)} USD`,
      html: renewalHtml,
    });

    if (emailError) {
      console.error('Resend email error:', emailError);
      return { success: false, error: emailError.message || 'Failed to send email via Resend.' };
    }

    const sentAt = new Date().toISOString();

    // 3. Update Firestore with lastReminderSentAt & cached payment URL
    await db.collection('hosting_accounts').doc(hostingId).update({
      lastReminderSentAt: sentAt,
      stripePaymentUrl: paymentUrl,
      updatedAt: sentAt,
    });

    revalidatePath('/dashboard');

    return {
      success: true,
      sentAt,
      paymentUrl,
      emailId: emailData?.id,
    };
  } catch (error: any) {
    console.error('Error sending renewal reminder email:', error);
    return { success: false, error: error.message || 'Failed to send renewal reminder email.' };
  }
}

/**
 * Send an official Welcome & Hosting Confirmation email to a new or existing client via Resend
 */
export async function sendWelcomeEmail(hostingId: string, customMessage?: string) {
  await requireAdminSession();
  try {
    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return { success: false, error: 'Hosting account not found.' };
    }

    const account = { id: doc.id, ...doc.data() } as HostingAccount;

    if (!account.customerEmail || !account.customerEmail.includes('@')) {
      return { 
        success: false, 
        error: `Customer has no valid email address configured (${account.customerEmail || 'empty'}). Please update account with a valid email.` 
      };
    }

    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: 'Missing RESEND_API_KEY environment variable.' };
    }

    const startDateFormatted = new Date(
      account.startDate + (account.startDate.includes('T') ? '' : 'T00:00:00')
    ).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const renewalDateFormatted = new Date(
      account.renewalDate + (account.renewalDate.includes('T') ? '' : 'T00:00:00')
    ).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const billingCycleDisplay = account.billingCycle 
      ? account.billingCycle.charAt(0).toUpperCase() + account.billingCycle.slice(1) 
      : 'Annual';

    const portalBaseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://indevasa.com').replace(/\/$/, '');
    const portalUrl = `${portalBaseUrl}/portal`;
    const showPortalSection = account.portalEnabled !== false;

    const safeCustomerName = escapeEmailHtml(account.customerName);
    const safeDomain = escapeEmailHtml(account.domain);
    const safePlanName = escapeEmailHtml(account.planName || 'Webhosting Annual Subscription');
    const safeCustomerEmail = escapeEmailHtml(account.customerEmail);
    const safeCustomMessage = customMessage ? escapeEmailHtml(customMessage) : '';
    const websiteUrl = `https://${account.domain.replace(/^https?:\/\//i, '')}`;

    const welcomeHtml = wrapIndevaBandedEmail({
      title: `Welcome to Indeva Websites • ${account.domain}`,
      innerRows: `
        <!-- BAND 1: Editorial White Hero -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 46px 44px;background-color:#ffffff;">
            ${buildIndevaHeader({
              tagline: 'Managed Cloud Hosting',
              rightLabel: 'HOSTING CONFIRMATION',
              rightSubLabel: account.domain,
              withDivider: true,
            })}
            <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:32px;font-weight:400;line-height:38px;letter-spacing:-0.8px;color:#111111;">
              Welcome to Indeva Websites
            </h1>
            ${buildIndevaAccentRule(14, 16)}
            <p style="margin:0 0 16px 0;font-family:${INDEVA_EMAIL_FONT};font-size:18px;font-weight:400;line-height:27px;letter-spacing:-0.3px;color:#111111;">
              Your managed cloud hosting is live for ${safeDomain}.
            </p>
            <p style="margin:0 0 24px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:520px;">
              Hello <strong style="color:#111111;font-weight:600;">${safeCustomerName}</strong>, we&rsquo;re pleased to confirm that the hosting environment for <strong style="color:#111111;font-weight:600;">${safeDomain}</strong> is configured and actively running on our enterprise cloud infrastructure.
            </p>
            ${
              safeCustomMessage
                ? `<div style="margin:0 0 24px 0;border-left:2px solid ${INDEVA_EMAIL_COLORS.accent};padding-left:14px;font-family:${INDEVA_EMAIL_FONT};font-size:13.5px;line-height:21px;color:#334155;font-style:italic;">&ldquo;${safeCustomMessage}&rdquo;</div>`
                : ''
            }
            <a href="${escapeEmailHtml(websiteUrl)}" target="_blank" style="display:inline-block;font-family:${INDEVA_EMAIL_FONT};font-size:16px;font-weight:500;line-height:24px;letter-spacing:-0.2px;color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">
              Visit ${safeDomain} &nbsp;&rarr;
            </a>
          </td>
        </tr>

        <!-- BAND 2: Hosting Account Specifications (#F9F9F9) -->
        <tr>
          <td class="band-pad" style="padding:36px 44px 38px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
            <h2 style="margin:0 0 18px 0;font-family:${INDEVA_EMAIL_FONT};font-size:22px;font-weight:400;line-height:28px;letter-spacing:-0.5px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
              Hosting account specifications
            </h2>
            ${buildIndevaKeyValueTable([
              {
                label: 'Website Domain',
                valueHtml: `<a href="${escapeEmailHtml(websiteUrl)}" target="_blank" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">${safeDomain}</a>`,
              },
              { label: 'Hosting Plan', valueHtml: safePlanName },
              { label: 'Billing Cycle', valueHtml: escapeEmailHtml(billingCycleDisplay) },
              { label: 'Subscription Rate', valueHtml: `$${account.amount.toFixed(2)} USD` },
              { label: 'Start Date', valueHtml: escapeEmailHtml(startDateFormatted) },
              {
                label: 'Next Renewal Due',
                valueHtml: escapeEmailHtml(renewalDateFormatted),
                highlight: true,
              },
            ])}
          </td>
        </tr>

        <!-- BAND 3: 3-Column Managed Hosting Highlights (White) -->
        <tr>
          <td class="band-pad" style="padding:44px 44px 46px 44px;background-color:#ffffff;">
            <h2 style="margin:0 0 28px 0;font-family:${INDEVA_EMAIL_FONT};font-size:24px;font-weight:400;line-height:32px;letter-spacing:-0.6px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
              Included in your managed hosting
            </h2>
            ${buildIndevaThreeColHighlights([
              {
                titleHtml: 'Global Edge Cloud',
                bodyHtml: 'Sub-second load speed and 99.9% uptime monitoring on modern cloud infrastructure.',
              },
              {
                titleHtml: 'Automatic SSL',
                bodyHtml: 'Always-on HTTPS encryption and managed DNS routing with zero manual renewals.',
              },
              {
                titleHtml: 'Automated Backups',
                bodyHtml: 'Every release is safely archived so your domain, code, and assets stay protected.',
              },
            ])}
          </td>
        </tr>

        ${
          showPortalSection
            ? `
        <!-- BAND 4: Midnight Client Portal CTA (#1E2235) -->
        <tr>
          <td class="band-pad" style="padding:48px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};text-align:center;">
            <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accentOnMidnight};">
              Your Client Portal Is Ready
            </p>
            <h2 style="margin:0 0 14px 0;font-family:${INDEVA_EMAIL_FONT};font-size:26px;font-weight:400;line-height:34px;letter-spacing:-0.6px;color:#ffffff;">
              Access hosting, webmail &amp; billing anytime
            </h2>
            <p style="margin:0 auto 28px auto;max-width:480px;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.midnightText};">
              Open Webmail, view your email setup settings, check renewal dates, or request website updates. No password to remember &mdash; sign in with <strong style="color:#ffffff;">${safeCustomerEmail}</strong> and a 6-digit login code.
            </p>
            ${buildIndevaButton('Log In to Client Portal', portalUrl)}
          </td>
        </tr>`
            : ''
        }

        <!-- BAND 5: Need Support (White) -->
        <tr>
          <td class="band-pad" style="padding:40px 44px;background-color:#ffffff;text-align:center;">
            <h2 style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:22px;font-weight:400;line-height:30px;letter-spacing:-0.5px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
              Need technical support or updates?
            </h2>
            <p style="margin:0 auto 18px auto;max-width:460px;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.mutedBody};">
              If you ever need DNS changes, new email accounts, or website updates, simply reply to this email or write to <a href="mailto:web@indevasa.com" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;font-weight:500;">web@indevasa.com</a>.
            </p>
            <a href="${escapeEmailHtml(portalUrl)}" target="_blank" style="display:inline-block;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:500;color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">
              Open Client Portal &rarr;
            </a>
          </td>
        </tr>

        ${buildIndevaFooter({ baseUrl: portalBaseUrl })}
      `,
    });

    const { data: emailData, error: emailError } = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      to: account.customerEmail,
      subject: `Welcome to Indeva Websites – Hosting Setup Confirmation for ${account.domain}`,
      html: welcomeHtml,
    });

    if (emailError) {
      console.error('Resend welcome email error:', emailError);
      return { success: false, error: emailError.message || 'Failed to send welcome email via Resend.' };
    }

    const sentAt = new Date().toISOString();

    // Update Firestore record with welcomeEmailSentAt timestamp
    await db.collection('hosting_accounts').doc(hostingId).update({
      welcomeEmailSentAt: sentAt,
      updatedAt: sentAt,
    });

    revalidatePath('/dashboard');

    return {
      success: true,
      sentAt,
      emailId: emailData?.id,
    };
  } catch (error: any) {
    console.error('Error sending welcome email:', error);
    return { success: false, error: error.message || 'Failed to send welcome email.' };
  }
}

/**
 * Automated Scanner that evaluates all hosting accounts and sends renewal reminder emails
 * to customers whose hosting is expiring in 30, 14, 7, <=3, or <=0 days (with anti-spam safeguards).
 */
export async function runAutomatedRenewalScan(cronSecret?: string) {
  const expected = process.env.CRON_SECRET;
  const validCronSecret = typeof cronSecret === 'string' && cronSecret.length <= 1024 && !!expected &&
    timingSafeEqual(createHash('sha256').update(cronSecret).digest(), createHash('sha256').update(expected).digest());
  if (!validCronSecret) await requireAdminSession();
  try {
    const snapshot = await db.collection('hosting_accounts').get();
    const accounts = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as HostingAccount[];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let processedCount = 0;
    let sentCount = 0;
    const details: Array<{
      id: string;
      customerName: string;
      domain: string;
      email: string;
      daysRemaining: number;
      status: 'sent' | 'skipped' | 'error';
      message: string;
    }> = [];

    for (const account of accounts) {
      processedCount++;

      // Skip suspended/cancelled
      if (account.status === 'suspended' || account.status === 'cancelled') {
        details.push({
          id: account.id,
          customerName: account.customerName,
          domain: account.domain,
          email: account.customerEmail || '',
          daysRemaining: 0,
          status: 'skipped',
          message: `Account is ${account.status}`,
        });
        continue;
      }

      // Skip if no email
      if (!account.customerEmail || !account.customerEmail.includes('@')) {
        details.push({
          id: account.id,
          customerName: account.customerName,
          domain: account.domain,
          email: '',
          daysRemaining: 0,
          status: 'skipped',
          message: 'No valid customer email configured',
        });
        continue;
      }

      const renewalDate = new Date(account.renewalDate + 'T00:00:00');
      renewalDate.setHours(0, 0, 0, 0);
      const diffTime = renewalDate.getTime() - today.getTime();
      const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      // Trigger windows: 30 days, 14 days, 7 days, 3 days, 2 days, 1 day, 0 days (due today), or 1-7 days overdue
      const isEligibleWindow = 
        daysRemaining === 30 || 
        daysRemaining === 14 || 
        daysRemaining === 7 || 
        (daysRemaining <= 3 && daysRemaining >= -7);

      if (!isEligibleWindow) {
        details.push({
          id: account.id,
          customerName: account.customerName,
          domain: account.domain,
          email: account.customerEmail,
          daysRemaining,
          status: 'skipped',
          message: `Outside reminder window (${daysRemaining} days remaining)`,
        });
        continue;
      }

      // Anti-spam check: Skip if emailed within the last 48 hours
      if (account.lastReminderSentAt) {
        const lastSentDate = new Date(account.lastReminderSentAt);
        const hoursSinceLastSent = (new Date().getTime() - lastSentDate.getTime()) / (1000 * 60 * 60);
        if (hoursSinceLastSent < 48) {
          details.push({
            id: account.id,
            customerName: account.customerName,
            domain: account.domain,
            email: account.customerEmail,
            daysRemaining,
            status: 'skipped',
            message: `Reminder was already sent ${Math.round(hoursSinceLastSent)}h ago (anti-spam cooldown)`,
          });
          continue;
        }
      }

      // Send the reminder
      const sendRes = await sendRenewalReminderEmailInternal(account.id);
      if (sendRes.success) {
        sentCount++;
        details.push({
          id: account.id,
          customerName: account.customerName,
          domain: account.domain,
          email: account.customerEmail,
          daysRemaining,
          status: 'sent',
          message: `Emailed successfully (Due in ${daysRemaining} days)`,
        });
      } else {
        details.push({
          id: account.id,
          customerName: account.customerName,
          domain: account.domain,
          email: account.customerEmail,
          daysRemaining,
          status: 'error',
          message: sendRes.error || 'Send failed',
        });
      }
    }

    revalidatePath('/dashboard');

    return {
      success: true,
      processedCount,
      sentCount,
      details,
      executedAt: new Date().toISOString(),
    };
  } catch (error: any) {
    console.error('Error during automated renewal scan:', error);
    return {
      success: false,
      error: error.message || 'Automated scan failed.',
      processedCount: 0,
      sentCount: 0,
      details: [],
    };
  }
}
