import 'server-only';

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/firebaseAdmin';
import { calculateRenewalStatus, type HostingAccount } from '@/lib/hostingUtils';
import {
  DEFAULT_WEEKLY_TIPS_EPISODES,
  type WeeklyTipEpisode,
  type WeeklyTipsConfig,
  type WeeklyTipsDispatchLog,
  type WeeklyTipsRecipient,
} from '@/lib/weeklyTips';

const CONFIG_COLLECTION = 'weekly_tips_config';
const CONFIG_DOC_ID = 'default';
const UNSUB_COLLECTION = 'weekly_tips_unsubscribes';
const LOGS_COLLECTION = 'weekly_tips_logs';

function getUnsubscribeSecret(): string {
  const secret =
    process.env.WEEKLY_TIPS_SECRET ||
    process.env.CRON_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    '';
  if (!secret) {
    throw new Error('Missing server secret for unsubscribe token signing.');
  }
  return secret;
}

export function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

export function getUnsubscribeDocId(email: string): string {
  return createHash('sha256').update(normalizeEmail(email)).digest('hex');
}

export function createUnsubscribeToken(email: string): string {
  const normalized = normalizeEmail(email);
  return createHmac('sha256', getUnsubscribeSecret())
    .update(`weekly-tips-unsub:${normalized}`)
    .digest('hex');
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  if (!email || !token || token.length > 256) return false;
  try {
    const expected = createUnsubscribeToken(email);
    const a = Buffer.from(token, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function buildUnsubscribeUrl(baseUrl: string, email: string): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const normalized = normalizeEmail(email);
  const token = createUnsubscribeToken(normalized);
  return `${cleanBase}/unsubscribe?email=${encodeURIComponent(normalized)}&token=${encodeURIComponent(token)}`;
}

export function buildOneClickUnsubscribeApiUrl(baseUrl: string, email: string): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const normalized = normalizeEmail(email);
  const token = createUnsubscribeToken(normalized);
  return `${cleanBase}/api/tips-unsubscribe?email=${encodeURIComponent(normalized)}&token=${encodeURIComponent(token)}`;
}

export async function getWeeklyTipsState(): Promise<{
  config: WeeklyTipsConfig;
  episodes: WeeklyTipEpisode[];
}> {
  const ref = db.collection(CONFIG_COLLECTION).doc(CONFIG_DOC_ID);
  const snap = await ref.get();

  if (!snap.exists) {
    const now = new Date().toISOString();
    const initialConfig: WeeklyTipsConfig = {
      enabled: true,
      nextEpisodeIndex: 0,
      updatedAt: now,
    };
    return {
      config: initialConfig,
      episodes: DEFAULT_WEEKLY_TIPS_EPISODES,
    };
  }

  const data = snap.data() || {};
  const episodes: WeeklyTipEpisode[] =
    Array.isArray(data.episodes) && data.episodes.length > 0
      ? (data.episodes as WeeklyTipEpisode[])
      : DEFAULT_WEEKLY_TIPS_EPISODES;

  const config: WeeklyTipsConfig = {
    enabled: data.enabled !== false,
    nextEpisodeIndex:
      typeof data.nextEpisodeIndex === 'number' && data.nextEpisodeIndex >= 0
        ? data.nextEpisodeIndex
        : 0,
    lastSentAt: typeof data.lastSentAt === 'string' ? data.lastSentAt : undefined,
    lastSentEpisodeId:
      typeof data.lastSentEpisodeId === 'string' ? data.lastSentEpisodeId : undefined,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
  };

  return { config, episodes };
}

export async function saveWeeklyTipsState(
  config: Partial<WeeklyTipsConfig>,
  episodes?: WeeklyTipEpisode[]
): Promise<void> {
  const ref = db.collection(CONFIG_COLLECTION).doc(CONFIG_DOC_ID);
  const payload: Record<string, unknown> = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  if (episodes !== undefined) {
    payload.episodes = episodes;
  }
  await ref.set(payload, { merge: true });
}

export async function setEmailUnsubscribed(email: string, unsubscribed: boolean): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Invalid email address.');
  }
  const docId = getUnsubscribeDocId(normalized);
  const ref = db.collection(UNSUB_COLLECTION).doc(docId);

  if (unsubscribed) {
    await ref.set({
      email: normalized,
      unsubscribed: true,
      unsubscribedAt: new Date().toISOString(),
    });
  } else {
    await ref.delete();
  }
}

export async function getWeeklyTipsRecipients(): Promise<WeeklyTipsRecipient[]> {
  const [hostingsSnap, unsubSnap] = await Promise.all([
    db.collection('hosting_accounts').get(),
    db.collection(UNSUB_COLLECTION).get(),
  ]);

  const unsubMap = new Map<string, string>();
  for (const doc of unsubSnap.docs) {
    const data = doc.data();
    const email = normalizeEmail(data.email || '');
    if (email && data.unsubscribed !== false) {
      unsubMap.set(email, typeof data.unsubscribedAt === 'string' ? data.unsubscribedAt : '');
    }
  }

  const byEmail = new Map<string, WeeklyTipsRecipient>();

  for (const doc of hostingsSnap.docs) {
    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const status = calculateRenewalStatus(data.renewalDate, data.status || 'active');

    // Only active hosting customers (exclude suspended and cancelled)
    if (status === 'suspended' || status === 'cancelled') continue;

    const email = normalizeEmail(data.customerEmail || '');
    if (!email || !email.includes('@')) continue;

    const domain = (data.domain || '').trim().toLowerCase();
    const existing = byEmail.get(email);
    if (existing) {
      if (domain && !existing.domains.includes(domain)) {
        existing.domains.push(domain);
      }
      continue;
    }

    const unsubscribedAt = unsubMap.get(email);
    byEmail.set(email, {
      email,
      customerName: (data.customerName || '').trim() || 'Valued Client',
      primaryDomain: domain || 'yourwebsite.com',
      domains: domain ? [domain] : [],
      unsubscribed: unsubMap.has(email),
      unsubscribedAt: unsubscribedAt || undefined,
    });
  }

  return Array.from(byEmail.values()).sort((a, b) =>
    a.customerName.localeCompare(b.customerName, undefined, { sensitivity: 'base' })
  );
}

export async function getWeeklyTipsDispatchLogs(limitCount = 20): Promise<WeeklyTipsDispatchLog[]> {
  const snap = await db
    .collection(LOGS_COLLECTION)
    .orderBy('sentAt', 'desc')
    .limit(limitCount)
    .get();

  return snap.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as WeeklyTipsDispatchLog[];
}

export async function recordWeeklyTipsDispatchLog(
  log: Omit<WeeklyTipsDispatchLog, 'id'>
): Promise<string> {
  const ref = await db.collection(LOGS_COLLECTION).add(log);
  return ref.id;
}
