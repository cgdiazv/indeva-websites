'use server';

import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { Resend } from 'resend';
import { requireAdminSession } from '@/lib/adminSession';
import {
  buildBilingualSubject,
  buildWeeklyTipEmailHtml,
  getFirstName,
  type WeeklyTipEpisode,
  type WeeklyTipsConfig,
  type WeeklyTipsDispatchLog,
  type WeeklyTipsRecipient,
} from '@/lib/weeklyTips';
import {
  buildOneClickUnsubscribeApiUrl,
  buildUnsubscribeUrl,
  getWeeklyTipsDispatchLogs,
  getWeeklyTipsRecipients,
  getWeeklyTipsState,
  normalizeEmail,
  recordWeeklyTipsDispatchLog,
  saveWeeklyTipsState,
  setEmailUnsubscribed,
} from '@/lib/weeklyTipsServer';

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

export interface WeeklyTipsDashboardData {
  config: WeeklyTipsConfig;
  episodes: WeeklyTipEpisode[];
  recipients: WeeklyTipsRecipient[];
  logs: WeeklyTipsDispatchLog[];
}

export async function getWeeklyTipsDashboardData(): Promise<WeeklyTipsDashboardData> {
  await requireAdminSession();
  const [{ config, episodes }, recipients, logs] = await Promise.all([
    getWeeklyTipsState(),
    getWeeklyTipsRecipients(),
    getWeeklyTipsDispatchLogs(20),
  ]);

  return { config, episodes, recipients, logs };
}

export async function updateWeeklyTipsConfig(input: {
  enabled?: boolean;
  nextEpisodeIndex?: number;
}) {
  await requireAdminSession();
  try {
    const { config, episodes } = await getWeeklyTipsState();
    const updated: Partial<WeeklyTipsConfig> = {};

    if (typeof input.enabled === 'boolean') {
      updated.enabled = input.enabled;
    }
    if (typeof input.nextEpisodeIndex === 'number' && Number.isInteger(input.nextEpisodeIndex)) {
      updated.nextEpisodeIndex = Math.max(0, Math.min(input.nextEpisodeIndex, episodes.length));
    }

    await saveWeeklyTipsState({ ...config, ...updated });
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update weekly tips config.';
    return { success: false, error: message };
  }
}

export async function saveWeeklyTipEpisode(episode: WeeklyTipEpisode) {
  await requireAdminSession();
  try {
    if (!episode.subjectEn?.trim() || !episode.headlineEn?.trim()) {
      return { success: false, error: 'English subject and headline are required.' };
    }
    if (!episode.subjectEs?.trim() || !episode.headlineEs?.trim()) {
      return { success: false, error: 'Spanish subject and headline are required.' };
    }

    const { config, episodes } = await getWeeklyTipsState();
    const cleanTips = (tips: WeeklyTipEpisode['tipsEn']) =>
      (tips || [])
        .map((t) => ({ heading: (t.heading || '').trim(), body: (t.body || '').trim() }))
        .filter((t) => t.heading || t.body);

    const sanitized: WeeklyTipEpisode = {
      id:
        episode.id?.trim() ||
        `week-${episodes.length + 1}-${Date.now().toString(36)}`,
      weekNumber:
        Number.isFinite(episode.weekNumber) && episode.weekNumber > 0
          ? Math.floor(episode.weekNumber)
          : episodes.length + 1,
      categoryEn: (episode.categoryEn || 'Website Growth').trim(),
      categoryEs: (episode.categoryEs || 'Crecimiento Web').trim(),
      subjectEn: episode.subjectEn.trim(),
      subjectEs: episode.subjectEs.trim(),
      headlineEn: episode.headlineEn.trim(),
      headlineEs: episode.headlineEs.trim(),
      introEn: (episode.introEn || '').trim(),
      introEs: (episode.introEs || '').trim(),
      tipsEn: cleanTips(episode.tipsEn),
      tipsEs: cleanTips(episode.tipsEs),
      actionStepEn: (episode.actionStepEn || '').trim(),
      actionStepEs: (episode.actionStepEs || '').trim(),
      ctaLabelEn: (episode.ctaLabelEn || 'Open Client Portal').trim(),
      ctaLabelEs: (episode.ctaLabelEs || 'Abrir Portal de Clientes').trim(),
      ctaTarget: episode.ctaTarget === 'website' ? 'website' : 'portal',
    };

    const existingIdx = episodes.findIndex((e) => e.id === sanitized.id);
    const nextEpisodes =
      existingIdx >= 0
        ? episodes.map((e, i) => (i === existingIdx ? sanitized : e))
        : [...episodes, sanitized];

    const renumbered = nextEpisodes.map((ep, idx) => ({
      ...ep,
      weekNumber: idx + 1,
    }));

    await saveWeeklyTipsState(config, renumbered);
    revalidatePath('/dashboard');
    return { success: true, episodes: renumbered };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save episode.';
    return { success: false, error: message };
  }
}

export async function deleteWeeklyTipEpisode(episodeId: string) {
  await requireAdminSession();
  try {
    const { config, episodes } = await getWeeklyTipsState();
    if (episodes.length <= 1) {
      return { success: false, error: 'You must keep at least one episode in the series.' };
    }

    const filtered = episodes
      .filter((ep) => ep.id !== episodeId)
      .map((ep, idx) => ({ ...ep, weekNumber: idx + 1 }));

    const clampedIndex = Math.min(config.nextEpisodeIndex, filtered.length);
    await saveWeeklyTipsState({ ...config, nextEpisodeIndex: clampedIndex }, filtered);
    revalidatePath('/dashboard');
    return { success: true, episodes: filtered };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete episode.';
    return { success: false, error: message };
  }
}

export async function toggleRecipientSubscription(email: string, unsubscribed: boolean) {
  await requireAdminSession();
  try {
    await setEmailUnsubscribed(email, unsubscribed);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Failed to update recipient subscription.';
    return { success: false, error: message };
  }
}

export async function sendWeeklyTipTestEmail(input: {
  episodeId: string;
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

    const { episodes } = await getWeeklyTipsState();
    const episode = episodes.find((e) => e.id === input.episodeId);
    if (!episode) {
      return { success: false, error: 'Episode not found.' };
    }

    const baseUrl = getAppBaseUrl();
    const portalUrl = `${baseUrl}/portal`;
    const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, targetEmail);
    const customerName = input.sampleName?.trim() || 'Carlos Diaz';
    const domain = input.sampleDomain?.trim() || 'indevasa.com';

    const vars = {
      firstName: getFirstName(customerName),
      customerName,
      domain,
    };

    const subject = `[TEST] ${buildBilingualSubject(episode, vars)}`;
    const html = buildWeeklyTipEmailHtml({
      episode,
      customerName,
      domain,
      portalUrl,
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
    const message = error instanceof Error ? error.message : 'Failed to send test email.';
    return { success: false, error: message };
  }
}

export async function dispatchWeeklyTipSeries(options: {
  trigger: 'manual' | 'cron';
  episodeId?: string;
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
      return { success: false, error: 'Missing RESEND_API_KEY environment variable.' };
    }

    const { config, episodes } = await getWeeklyTipsState();

    // Automated cron safeguards
    if (options.trigger === 'cron') {
      if (!config.enabled) {
        return {
          success: true,
          skipped: true,
          reason: 'Weekly tips email series is currently paused.',
          sentCount: 0,
        };
      }

      // Anti-duplicate guard: avoid double-sending if already dispatched within the past 5 days
      if (config.lastSentAt && !options.force) {
        const hoursSinceLast =
          (Date.now() - new Date(config.lastSentAt).getTime()) / (1000 * 60 * 60);
        if (hoursSinceLast < 120) {
          return {
            success: true,
            skipped: true,
            reason: `Already dispatched ${Math.round(hoursSinceLast)}h ago (5-day cooldown prevents duplicate Monday sends).`,
            sentCount: 0,
          };
        }
      }
    }

    // Select target episode
    let episodeIndex = config.nextEpisodeIndex;
    let episode: WeeklyTipEpisode | undefined;

    if (options.episodeId) {
      const idx = episodes.findIndex((ep) => ep.id === options.episodeId);
      if (idx === -1) {
        return { success: false, error: 'Selected episode was not found.' };
      }
      episodeIndex = idx;
      episode = episodes[idx];
    } else {
      if (episodeIndex >= episodes.length) {
        return {
          success: true,
          skipped: true,
          reason:
            'All episodes in the weekly series have been sent. Add new episodes or reset the queue in the dashboard to continue.',
          sentCount: 0,
        };
      }
      episode = episodes[episodeIndex];
    }

    const allRecipients = await getWeeklyTipsRecipients();
    const eligible = allRecipients.filter((r) => !r.unsubscribed);
    const skippedCount = allRecipients.length - eligible.length;

    if (eligible.length === 0) {
      return {
        success: false,
        error: 'No active, subscribed hosting customers found to email.',
      };
    }

    const baseUrl = getAppBaseUrl();
    const portalUrl = `${baseUrl}/portal`;

    let sentCount = 0;
    const errors: Array<{ email: string; error: string }> = [];

    for (let i = 0; i < eligible.length; i++) {
      const recipient = eligible[i];
      const vars = {
        firstName: getFirstName(recipient.customerName),
        customerName: recipient.customerName,
        domain: recipient.primaryDomain,
      };

      const subject = buildBilingualSubject(episode, vars);
      const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, recipient.email);
      const oneClickUnsubUrl = buildOneClickUnsubscribeApiUrl(baseUrl, recipient.email);
      const html = buildWeeklyTipEmailHtml({
        episode,
        customerName: recipient.customerName,
        domain: recipient.primaryDomain,
        portalUrl,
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

      // Gentle pacing (<2 req/sec) to respect Resend rate limits reliably
      if (i < eligible.length - 1) {
        await sleep(550);
      }
    }

    const sentAt = new Date().toISOString();
    const sampleSubject = buildBilingualSubject(episode, {
      firstName: 'Client',
      customerName: 'Client',
      domain: 'yourwebsite.com',
    });

    await recordWeeklyTipsDispatchLog({
      episodeId: episode.id,
      weekNumber: episode.weekNumber,
      subject: sampleSubject,
      trigger: options.trigger,
      sentAt,
      totalEligible: eligible.length,
      sentCount,
      failedCount: errors.length,
      skippedCount,
      errors: errors.slice(0, 25),
    });

    // Advance nextEpisodeIndex if we dispatched the queued episode (or a later one)
    const shouldAdvance = !options.episodeId || episodeIndex === config.nextEpisodeIndex;
    const nextIndex = shouldAdvance
      ? Math.min(episodeIndex + 1, episodes.length)
      : config.nextEpisodeIndex;

    await saveWeeklyTipsState({
      ...config,
      nextEpisodeIndex: nextIndex,
      lastSentAt: sentAt,
      lastSentEpisodeId: episode.id,
    });

    revalidatePath('/dashboard');

    return {
      success: sentCount > 0 || errors.length === 0,
      skipped: false,
      episodeId: episode.id,
      weekNumber: episode.weekNumber,
      totalEligible: eligible.length,
      sentCount,
      failedCount: errors.length,
      skippedCount,
      errors,
      sentAt,
    };
  } catch (error: unknown) {
    console.error('Error dispatching weekly tip series:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to dispatch weekly tip series.',
      sentCount: 0,
    };
  }
}
