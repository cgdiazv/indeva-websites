'use server';

import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { Resend } from 'resend';
import { requireAdminSession } from '@/lib/adminSession';
import { getFirstName } from '@/lib/weeklyTips';
import {
  buildOneClickUnsubscribeApiUrl,
  buildUnsubscribeUrl,
  normalizeEmail,
  setEmailUnsubscribed,
} from '@/lib/weeklyTipsServer';
import {
  ACTIVE_HOSTING_LIST_ID,
  buildCampaignEmailHtml,
  buildCampaignSubject,
  MONDAY_TIPS_CAMPAIGN_ID,
  type CampaignEmail,
  type CampaignType,
  type MailingCampaign,
  type MailingDispatchLog,
  type MailingLanguageMode,
  type MailingList,
} from '@/lib/mailing';
import {
  bulkUpsertMailingListMembers,
  createCustomMailingList,
  deleteCampaignById,
  deleteCustomMailingList,
  getAllCampaigns,
  getAllDispatchLogs,
  getAllMailingLists,
  getCampaignById,
  recordMailingDispatchLog,
  removeMailingListMember,
  resolveRecipientsForLists,
  saveCampaign,
  updateCustomMailingList,
  upsertMailingListMember,
} from '@/lib/mailingServer';

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function getAppBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || 'https://indevasa.com').replace(/\/$/, '');
}

function isValidCronSecret(cronSecret?: string): boolean {
  const expected = process.env.CRON_SECRET;
  if (typeof cronSecret !== 'string' || !expected || cronSecret.length > 1024) {
    return false;
  }
  return timingSafeEqual(
    createHash('sha256').update(cronSecret).digest(),
    createHash('sha256').update(expected).digest()
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface MailingDashboardData {
  lists: MailingList[];
  campaigns: MailingCampaign[];
  logs: MailingDispatchLog[];
}

export async function getMailingDashboardData(): Promise<MailingDashboardData> {
  await requireAdminSession();
  const [lists, campaigns, logs] = await Promise.all([
    getAllMailingLists(),
    getAllCampaigns(),
    getAllDispatchLogs(50),
  ]);
  return { lists, campaigns, logs };
}

// ---------- Mailing List Actions ----------

export async function createMailingListAction(input: { name: string; description?: string }) {
  await requireAdminSession();
  try {
    if (!input.name?.trim()) {
      return { success: false, error: 'Please enter a list name.' };
    }
    const list = await createCustomMailingList(input);
    revalidatePath('/dashboard');
    return { success: true, list };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create mailing list.',
    };
  }
}

export async function updateMailingListAction(input: {
  listId: string;
  name: string;
  description?: string;
}) {
  await requireAdminSession();
  try {
    if (!input.name?.trim()) {
      return { success: false, error: 'Please enter a list name.' };
    }
    await updateCustomMailingList(input.listId, {
      name: input.name,
      description: input.description,
    });
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update mailing list.',
    };
  }
}

export async function deleteMailingListAction(listId: string) {
  await requireAdminSession();
  try {
    await deleteCustomMailingList(listId);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete mailing list.',
    };
  }
}

export async function addListMemberAction(input: {
  listId: string;
  email: string;
  name?: string;
  domain?: string;
  notes?: string;
}) {
  await requireAdminSession();
  try {
    await upsertMailingListMember(input);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to add member to list.',
    };
  }
}

export async function bulkAddListMembersAction(input: {
  listId: string;
  entries: Array<{ email: string; name?: string; domain?: string }>;
}) {
  await requireAdminSession();
  try {
    if (!Array.isArray(input.entries) || input.entries.length === 0) {
      return { success: false, error: 'No contacts provided to import.' };
    }
    const result = await bulkUpsertMailingListMembers(input.listId, input.entries);
    revalidatePath('/dashboard');
    return { success: true, ...result };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to import contacts.',
    };
  }
}

export async function removeListMemberAction(listId: string, email: string) {
  await requireAdminSession();
  try {
    await removeMailingListMember(listId, email);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to remove member.',
    };
  }
}

export async function toggleGlobalUnsubscribeAction(email: string, unsubscribed: boolean) {
  await requireAdminSession();
  try {
    await setEmailUnsubscribed(email, unsubscribed);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update subscription status.',
    };
  }
}

// ---------- Campaign Actions ----------

function createStarterEmail(
  name: string,
  languageMode: MailingLanguageMode,
  type: CampaignType
): CampaignEmail {
  return {
    id: `email-${Date.now().toString(36)}`,
    order: 1,
    languageMode,
    categoryEn: name || 'Announcement',
    categoryEs: name || 'Anuncio',
    subjectEn: languageMode === 'es' ? '' : `${name}`,
    subjectEs: languageMode === 'en' ? '' : `${name}`,
    headlineEn: languageMode === 'es' ? '' : `${name}`,
    headlineEs: languageMode === 'en' ? '' : `${name}`,
    introEn:
      languageMode === 'es'
        ? ''
        : 'Write your email message here. You can personalize with {{firstName}}, {{name}}, or {{domain}}.',
    introEs:
      languageMode === 'en'
        ? ''
        : 'Escribe el mensaje de tu correo aquí. Puedes personalizar con {{firstName}}, {{name}} o {{domain}}.',
    pointsEn:
      type === 'series' && languageMode !== 'es'
        ? [{ heading: 'Key Highlight #1', body: 'Add an actionable takeaway here.' }]
        : [],
    pointsEs:
      type === 'series' && languageMode !== 'en'
        ? [{ heading: 'Punto Clave #1', body: 'Agrega un consejo práctico aquí.' }]
        : [],
    actionStepEn: '',
    actionStepEs: '',
    ctaLabelEn: 'Visit Our Website',
    ctaLabelEs: 'Visitar Nuestro Sitio Web',
    ctaTarget: 'portal',
  };
}

export async function createCampaignAction(input: {
  name: string;
  description?: string;
  type: CampaignType;
  defaultLanguage: MailingLanguageMode;
  listIds: string[];
  scheduleEnabled?: boolean;
  scheduleDayOfWeek?: number;
}) {
  await requireAdminSession();
  try {
    const cleanName = input.name?.trim();
    if (!cleanName) {
      return { success: false, error: 'Please enter a campaign name.' };
    }
    const listIds =
      Array.isArray(input.listIds) && input.listIds.length > 0
        ? input.listIds
        : [ACTIVE_HOSTING_LIST_ID];

    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const id = `cmp-${slug || 'campaign'}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    const campaign: MailingCampaign = {
      id,
      name: cleanName,
      description: (input.description || '').trim(),
      type: input.type === 'series' ? 'series' : 'broadcast',
      defaultLanguage: input.defaultLanguage || 'en',
      listIds,
      scheduleEnabled: Boolean(input.scheduleEnabled),
      scheduleDayOfWeek:
        typeof input.scheduleDayOfWeek === 'number' &&
        input.scheduleDayOfWeek >= 0 &&
        input.scheduleDayOfWeek <= 6
          ? input.scheduleDayOfWeek
          : 1,
      nextEmailIndex: 0,
      isSystem: false,
      emails: [createStarterEmail(cleanName, input.defaultLanguage || 'en', input.type)],
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveCampaign(campaign);
    revalidatePath('/dashboard');
    return { success: true, campaign: saved };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create campaign.',
    };
  }
}

export async function updateCampaignSettingsAction(input: {
  campaignId: string;
  name?: string;
  description?: string;
  listIds?: string[];
  scheduleEnabled?: boolean;
  scheduleDayOfWeek?: number;
  nextEmailIndex?: number;
  defaultLanguage?: MailingLanguageMode;
}) {
  await requireAdminSession();
  try {
    const existing = await getCampaignById(input.campaignId);
    if (!existing) {
      return { success: false, error: 'Campaign not found.' };
    }

    const updated: MailingCampaign = {
      ...existing,
      name: input.name !== undefined && input.name.trim() ? input.name.trim() : existing.name,
      description:
        input.description !== undefined ? input.description.trim() : existing.description,
      listIds:
        Array.isArray(input.listIds) && input.listIds.length > 0
          ? input.listIds
          : existing.listIds,
      scheduleEnabled:
        typeof input.scheduleEnabled === 'boolean'
          ? input.scheduleEnabled
          : existing.scheduleEnabled,
      scheduleDayOfWeek:
        typeof input.scheduleDayOfWeek === 'number' &&
        input.scheduleDayOfWeek >= 0 &&
        input.scheduleDayOfWeek <= 6
          ? input.scheduleDayOfWeek
          : existing.scheduleDayOfWeek,
      nextEmailIndex:
        typeof input.nextEmailIndex === 'number' && Number.isInteger(input.nextEmailIndex)
          ? Math.max(0, Math.min(input.nextEmailIndex, existing.emails.length))
          : existing.nextEmailIndex,
      defaultLanguage: input.defaultLanguage || existing.defaultLanguage,
    };

    const saved = await saveCampaign(updated);
    revalidatePath('/dashboard');
    return { success: true, campaign: saved };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update campaign settings.',
    };
  }
}

export async function deleteCampaignAction(campaignId: string) {
  await requireAdminSession();
  try {
    await deleteCampaignById(campaignId);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete campaign.',
    };
  }
}

export async function saveCampaignEmailAction(campaignId: string, email: CampaignEmail) {
  await requireAdminSession();
  try {
    const existing = await getCampaignById(campaignId);
    if (!existing) {
      return { success: false, error: 'Campaign not found.' };
    }

    const mode: MailingLanguageMode =
      email.languageMode === 'en' || email.languageMode === 'es'
        ? email.languageMode
        : 'bilingual';

    if (mode !== 'es' && (!email.subjectEn?.trim() || !email.headlineEn?.trim())) {
      return { success: false, error: 'English subject and headline are required.' };
    }
    if (mode !== 'en' && (!email.subjectEs?.trim() || !email.headlineEs?.trim())) {
      return { success: false, error: 'Spanish subject and headline are required.' };
    }

    const cleanPoints = (pts?: CampaignEmail['pointsEn']) =>
      (pts || [])
        .map((p) => ({ heading: (p.heading || '').trim(), body: (p.body || '').trim() }))
        .filter((p) => p.heading || p.body);

    const sanitized: CampaignEmail = {
      id: email.id?.trim() || `email-${existing.emails.length + 1}-${Date.now().toString(36)}`,
      order:
        Number.isFinite(email.order) && email.order > 0
          ? Math.floor(email.order)
          : existing.emails.length + 1,
      languageMode: mode,
      categoryEn: (email.categoryEn || existing.name).trim(),
      categoryEs: (email.categoryEs || existing.name).trim(),
      subjectEn: (email.subjectEn || '').trim(),
      subjectEs: (email.subjectEs || '').trim(),
      headlineEn: (email.headlineEn || '').trim(),
      headlineEs: (email.headlineEs || '').trim(),
      introEn: (email.introEn || '').trim(),
      introEs: (email.introEs || '').trim(),
      pointsEn: cleanPoints(email.pointsEn),
      pointsEs: cleanPoints(email.pointsEs),
      actionStepEn: (email.actionStepEn || '').trim(),
      actionStepEs: (email.actionStepEs || '').trim(),
      ctaLabelEn: (email.ctaLabelEn || '').trim(),
      ctaLabelEs: (email.ctaLabelEs || '').trim(),
      ctaTarget: email.ctaTarget || 'portal',
      ctaCustomUrl: (email.ctaCustomUrl || '').trim() || undefined,
      sentAt: email.sentAt,
    };

    const existingIdx = existing.emails.findIndex((e) => e.id === sanitized.id);
    const nextEmails =
      existingIdx >= 0
        ? existing.emails.map((e, i) => (i === existingIdx ? sanitized : e))
        : [...existing.emails, sanitized];

    const renumbered = nextEmails.map((em, idx) => ({ ...em, order: idx + 1 }));
    const saved = await saveCampaign({ ...existing, emails: renumbered });

    revalidatePath('/dashboard');
    return { success: true, campaign: saved };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to save email.',
    };
  }
}

export async function deleteCampaignEmailAction(campaignId: string, emailId: string) {
  await requireAdminSession();
  try {
    const existing = await getCampaignById(campaignId);
    if (!existing) {
      return { success: false, error: 'Campaign not found.' };
    }
    if (existing.emails.length <= 1) {
      return { success: false, error: 'A campaign must keep at least one email.' };
    }

    const filtered = existing.emails
      .filter((e) => e.id !== emailId)
      .map((e, idx) => ({ ...e, order: idx + 1 }));
    const clampedIndex = Math.min(existing.nextEmailIndex, filtered.length);

    const saved = await saveCampaign({
      ...existing,
      emails: filtered,
      nextEmailIndex: clampedIndex,
    });
    revalidatePath('/dashboard');
    return { success: true, campaign: saved };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete email.',
    };
  }
}

// ---------- Sending Actions ----------

export async function sendCampaignTestEmailAction(input: {
  campaignId: string;
  emailId: string;
  testEmail: string;
  sampleName?: string;
  sampleDomain?: string;
}) {
  await requireAdminSession();
  try {
    const targetEmail = normalizeEmail(input.testEmail);
    if (!targetEmail || !targetEmail.includes('@')) {
      return { success: false, error: 'Please enter a valid test email address.' };
    }

    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: 'Missing RESEND_API_KEY environment variable.' };
    }

    const campaign = await getCampaignById(input.campaignId);
    if (!campaign) {
      return { success: false, error: 'Campaign not found.' };
    }

    const email = campaign.emails.find((e) => e.id === input.emailId);
    if (!email) {
      return { success: false, error: 'Email not found in campaign.' };
    }

    const baseUrl = getAppBaseUrl();
    const portalUrl = `${baseUrl}/portal`;
    const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, targetEmail);
    const recipientName = input.sampleName?.trim() || 'Carlos Diaz';
    const domain = input.sampleDomain?.trim() || 'indevasa.com';

    const subject = `[TEST] ${buildCampaignSubject(
      email,
      { firstName: getFirstName(recipientName), name: recipientName, domain },
      campaign.type
    )}`;

    const html = buildCampaignEmailHtml({
      campaignName: campaign.name,
      campaignType: campaign.type,
      email,
      recipientName,
      domain,
      portalUrl,
      baseUrl,
      unsubscribeUrl,
    });

    const { data, error } = await resend.emails.send({
      from: 'Indeva Websites <web@indevasa.com>',
      replyTo: 'web@indevasa.com',
      to: targetEmail,
      subject,
      html,
    });

    if (error) {
      return { success: false, error: error.message || 'Failed to send test email via Resend.' };
    }

    return { success: true, emailId: data?.id };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send test email.',
    };
  }
}

export async function dispatchCampaignAction(options: {
  campaignId: string;
  emailId?: string;
  trigger: 'manual' | 'cron';
  cronSecret?: string;
  force?: boolean;
}) {
  const authedByCron = options.trigger === 'cron' && isValidCronSecret(options.cronSecret);
  if (!authedByCron) {
    await requireAdminSession();
  }

  try {
    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: 'Missing RESEND_API_KEY environment variable.', sentCount: 0 };
    }

    const campaign = await getCampaignById(options.campaignId);
    if (!campaign) {
      return { success: false, error: 'Campaign not found.', sentCount: 0 };
    }

    // Automated cron safeguards
    if (options.trigger === 'cron') {
      if (!campaign.scheduleEnabled) {
        return {
          success: true,
          skipped: true,
          reason: `Campaign "${campaign.name}" schedule is paused.`,
          sentCount: 0,
        };
      }

      // 5-day anti-duplicate guard
      if (campaign.lastSentAt && !options.force) {
        const hoursSinceLast =
          (Date.now() - new Date(campaign.lastSentAt).getTime()) / (1000 * 60 * 60);
        if (hoursSinceLast < 120) {
          return {
            success: true,
            skipped: true,
            reason: `Already dispatched ${Math.round(hoursSinceLast)}h ago (5-day cooldown).`,
            sentCount: 0,
          };
        }
      }
    }

    let emailIndex = campaign.nextEmailIndex;
    let email: CampaignEmail | undefined;

    if (options.emailId) {
      const idx = campaign.emails.findIndex((e) => e.id === options.emailId);
      if (idx === -1) {
        return { success: false, error: 'Selected email was not found.', sentCount: 0 };
      }
      emailIndex = idx;
      email = campaign.emails[idx];
    } else if (campaign.type === 'broadcast') {
      emailIndex = 0;
      email = campaign.emails[0];
    } else {
      if (emailIndex >= campaign.emails.length) {
        return {
          success: true,
          skipped: true,
          reason: `All emails in "${campaign.name}" have been sent. Add new emails or reset the queue to continue.`,
          sentCount: 0,
        };
      }
      email = campaign.emails[emailIndex];
    }

    if (!email) {
      return { success: false, error: 'No email content found to dispatch.', sentCount: 0 };
    }

    const { recipients, listNames } = await resolveRecipientsForLists(campaign.listIds);
    const eligible = recipients.filter((r) => !r.unsubscribed);
    const skippedCount = recipients.length - eligible.length;

    if (eligible.length === 0) {
      return {
        success: false,
        error: 'No active subscribed recipients found in the selected mailing list(s).',
        sentCount: 0,
      };
    }

    const baseUrl = getAppBaseUrl();
    const portalUrl = `${baseUrl}/portal`;

    let sentCount = 0;
    const errors: Array<{ email: string; error: string }> = [];

    for (let i = 0; i < eligible.length; i++) {
      const recipient = eligible[i];
      const vars = {
        firstName: getFirstName(recipient.name),
        name: recipient.name,
        domain: recipient.domain || '',
      };

      const subject = buildCampaignSubject(email, vars, campaign.type);
      const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, recipient.email);
      const oneClickUnsubUrl = buildOneClickUnsubscribeApiUrl(baseUrl, recipient.email);

      const html = buildCampaignEmailHtml({
        campaignName: campaign.name,
        campaignType: campaign.type,
        email,
        recipientName: recipient.name,
        domain: recipient.domain || '',
        portalUrl,
        baseUrl,
        unsubscribeUrl,
      });

      try {
        const { error } = await resend.emails.send({
          from: 'Indeva Websites <web@indevasa.com>',
          replyTo: 'web@indevasa.com',
          to: recipient.email,
          subject,
          html,
          headers: {
            'List-Unsubscribe': `<${oneClickUnsubUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        });

        if (error) {
          errors.push({ email: recipient.email, error: error.message || 'Resend API error' });
        } else {
          sentCount++;
        }
      } catch (err: unknown) {
        errors.push({
          email: recipient.email,
          error: err instanceof Error ? err.message : 'Unexpected send error',
        });
      }

      if (i < eligible.length - 1) {
        await sleep(550);
      }
    }

    const sentAt = new Date().toISOString();
    const sampleSubject = buildCampaignSubject(
      email,
      { firstName: 'Client', name: 'Client', domain: 'yourwebsite.com' },
      campaign.type
    );

    await recordMailingDispatchLog({
      campaignId: campaign.id,
      campaignName: campaign.name,
      emailId: email.id,
      emailOrder: email.order,
      subject: sampleSubject,
      listNames,
      trigger: options.trigger,
      sentAt,
      totalEligible: eligible.length,
      sentCount,
      failedCount: errors.length,
      skippedCount,
      errors: errors.slice(0, 25),
    });

    const updatedEmails = campaign.emails.map((em) =>
      em.id === email.id ? { ...em, sentAt } : em
    );

    const shouldAdvance =
      campaign.type === 'series' &&
      (!options.emailId || emailIndex === campaign.nextEmailIndex);
    const nextIndex = shouldAdvance
      ? Math.min(emailIndex + 1, campaign.emails.length)
      : campaign.nextEmailIndex;

    // For a one-time broadcast with a schedule, disable schedule automatically after firing via cron
    const nextScheduleEnabled =
      options.trigger === 'cron' && campaign.type === 'broadcast'
        ? false
        : campaign.scheduleEnabled;

    await saveCampaign({
      ...campaign,
      emails: updatedEmails,
      nextEmailIndex: nextIndex,
      lastSentAt: sentAt,
      lastSentEmailId: email.id,
      scheduleEnabled: nextScheduleEnabled,
    });

    revalidatePath('/dashboard');

    return {
      success: sentCount > 0 || errors.length === 0,
      skipped: false,
      campaignId: campaign.id,
      emailId: email.id,
      totalEligible: eligible.length,
      sentCount,
      failedCount: errors.length,
      skippedCount,
      errors,
      sentAt,
    };
  } catch (error: unknown) {
    console.error('Error dispatching campaign:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to dispatch campaign.',
      sentCount: 0,
    };
  }
}

export async function dispatchScheduledCampaigns(options: {
  cronSecret: string;
  forceCampaignId?: string;
}) {
  if (!isValidCronSecret(options.cronSecret)) {
    throw new Error('Unauthorized cron secret.');
  }

  const campaigns = await getAllCampaigns();
  // Determine current day of week in America/Chicago (Houston, TX)
  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'short',
  }).format(new Date());
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const todayDayOfWeek = dayMap[weekdayStr] ?? new Date().getUTCDay();

  const results: Array<{ campaignId: string; campaignName: string; result: unknown }> = [];

  for (const campaign of campaigns) {
    if (options.forceCampaignId && campaign.id !== options.forceCampaignId) continue;
    if (!campaign.scheduleEnabled) continue;
    if (!options.forceCampaignId && campaign.scheduleDayOfWeek !== todayDayOfWeek) continue;

    // For broadcast campaigns, don't auto-resend if already sent
    if (campaign.type === 'broadcast' && campaign.lastSentAt && !options.forceCampaignId) {
      continue;
    }

    const result = await dispatchCampaignAction({
      campaignId: campaign.id,
      trigger: 'cron',
      cronSecret: options.cronSecret,
      force: Boolean(options.forceCampaignId),
    });
    results.push({
      campaignId: campaign.id,
      campaignName: campaign.name,
      result,
    });
  }

  return {
    success: true,
    dayOfWeek: todayDayOfWeek,
    weekday: weekdayStr,
    processedCount: results.length,
    defaultCampaignId: MONDAY_TIPS_CAMPAIGN_ID,
    results,
  };
}
