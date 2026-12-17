import 'server-only';

import { createHash } from 'node:crypto';
import { db } from '@/lib/firebaseAdmin';
import { calculateRenewalStatus, type HostingAccount } from '@/lib/hostingUtils';
import {
  ACTIVE_HOSTING_LIST_ID,
  campaignEmailToWeeklyTip,
  MONDAY_TIPS_CAMPAIGN_ID,
  weeklyTipToCampaignEmail,
  type CampaignEmail,
  type MailingCampaign,
  type MailingDispatchLog,
  type MailingList,
  type MailingListMember,
} from '@/lib/mailing';
import {
  getWeeklyTipsDispatchLogs,
  getWeeklyTipsState,
  normalizeEmail,
  saveWeeklyTipsState,
} from '@/lib/weeklyTipsServer';

const LISTS_COLLECTION = 'mailing_lists';
const MEMBERS_COLLECTION = 'mailing_members';
const CAMPAIGNS_COLLECTION = 'mailing_campaigns';
const DISPATCH_LOGS_COLLECTION = 'mailing_dispatch_logs';
const UNSUB_COLLECTION = 'weekly_tips_unsubscribes';

function getMemberDocId(listId: string, email: string): string {
  return createHash('sha256')
    .update(`${listId}:${normalizeEmail(email)}`)
    .digest('hex');
}

async function getUnsubscribedMap(): Promise<Map<string, string>> {
  const snap = await db.collection(UNSUB_COLLECTION).get();
  const map = new Map<string, string>();
  for (const doc of snap.docs) {
    const data = doc.data();
    const email = normalizeEmail(data.email || '');
    if (email && data.unsubscribed !== false) {
      map.set(email, typeof data.unsubscribedAt === 'string' ? data.unsubscribedAt : '');
    }
  }
  return map;
}

export async function getAllMailingLists(): Promise<MailingList[]> {
  const [hostingsSnap, listsSnap, membersSnap, unsubMap] = await Promise.all([
    db.collection('hosting_accounts').get(),
    db.collection(LISTS_COLLECTION).get(),
    db.collection(MEMBERS_COLLECTION).get(),
    getUnsubscribedMap(),
  ]);

  // Group manual members by listId
  const manualMembersByList = new Map<string, MailingListMember[]>();
  for (const doc of membersSnap.docs) {
    const d = doc.data();
    const listId = String(d.listId || '').trim();
    const email = normalizeEmail(d.email || '');
    if (!listId || !email || !email.includes('@')) continue;

    const unsubAt = unsubMap.get(email);
    const member: MailingListMember = {
      email,
      name: String(d.name || '').trim() || email.split('@')[0],
      domain: String(d.domain || '').trim().toLowerCase(),
      notes: typeof d.notes === 'string' ? d.notes : undefined,
      source: 'manual',
      addedAt: typeof d.createdAt === 'string' ? d.createdAt : undefined,
      unsubscribed: unsubMap.has(email),
      unsubscribedAt: unsubAt || undefined,
    };

    const arr = manualMembersByList.get(listId) || [];
    arr.push(member);
    manualMembersByList.set(listId, arr);
  }

  // Build auto-synced Active Hosting Clients list
  const hostingByEmail = new Map<string, MailingListMember>();
  for (const doc of hostingsSnap.docs) {
    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const status = calculateRenewalStatus(data.renewalDate, data.status || 'active');
    if (status === 'suspended' || status === 'cancelled') continue;

    const email = normalizeEmail(data.customerEmail || '');
    if (!email || !email.includes('@')) continue;

    const domain = (data.domain || '').trim().toLowerCase();
    const existing = hostingByEmail.get(email);
    if (existing) {
      const domains = existing.domains || (existing.domain ? [existing.domain] : []);
      if (domain && !domains.includes(domain)) {
        domains.push(domain);
      }
      existing.domains = domains;
      if (!existing.domain && domain) existing.domain = domain;
    } else {
      const unsubAt = unsubMap.get(email);
      hostingByEmail.set(email, {
        email,
        name: (data.customerName || '').trim() || 'Valued Client',
        domain,
        domains: domain ? [domain] : [],
        source: 'hosting_sync',
        unsubscribed: unsubMap.has(email),
        unsubscribedAt: unsubAt || undefined,
      });
    }
  }

  // Merge any manual members added directly to active-hosting-clients
  for (const manual of manualMembersByList.get(ACTIVE_HOSTING_LIST_ID) || []) {
    if (!hostingByEmail.has(manual.email)) {
      hostingByEmail.set(manual.email, manual);
    }
  }

  const nowIso = new Date().toISOString();
  const hostingList: MailingList = {
    id: ACTIVE_HOSTING_LIST_ID,
    name: 'Active Hosting Clients',
    description:
      'Automatically synced from active Hosting Accounts (excludes suspended & cancelled accounts).',
    source: 'hosting_sync',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: nowIso,
    members: Array.from(hostingByEmail.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
  };

  // Custom lists
  const customLists: MailingList[] = listsSnap.docs
    .map((doc) => {
      const d = doc.data();
      const rawMembers = manualMembersByList.get(doc.id) || [];
      const deduped = new Map<string, MailingListMember>();
      for (const m of rawMembers) {
        deduped.set(m.email, m);
      }
      return {
        id: doc.id,
        name: String(d.name || 'Untitled List'),
        description: String(d.description || ''),
        source: 'custom' as const,
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : nowIso,
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : nowIso,
        members: Array.from(deduped.values()).sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return [hostingList, ...customLists];
}

export async function createCustomMailingList(input: {
  name: string;
  description?: string;
}): Promise<MailingList> {
  const now = new Date().toISOString();
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const id = `list-${slug || 'custom'}-${Date.now().toString(36)}`;

  const payload = {
    name: input.name.trim(),
    description: (input.description || '').trim(),
    source: 'custom',
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(LISTS_COLLECTION).doc(id).set(payload);

  return {
    id,
    name: payload.name,
    description: payload.description,
    source: 'custom',
    createdAt: now,
    updatedAt: now,
    members: [],
  };
}

export async function updateCustomMailingList(
  listId: string,
  input: { name: string; description?: string }
): Promise<void> {
  if (listId === ACTIVE_HOSTING_LIST_ID) {
    throw new Error('The Active Hosting Clients list is system-managed and cannot be renamed.');
  }
  await db
    .collection(LISTS_COLLECTION)
    .doc(listId)
    .set(
      {
        name: input.name.trim(),
        description: (input.description || '').trim(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
}

export async function deleteCustomMailingList(listId: string): Promise<void> {
  if (listId === ACTIVE_HOSTING_LIST_ID) {
    throw new Error('The Active Hosting Clients list cannot be deleted.');
  }

  const membersSnap = await db
    .collection(MEMBERS_COLLECTION)
    .where('listId', '==', listId)
    .get();

  const batch = db.batch();
  batch.delete(db.collection(LISTS_COLLECTION).doc(listId));
  for (const doc of membersSnap.docs) {
    batch.delete(doc.ref);
  }
  await batch.commit();

  // Remove deleted listId from any campaigns referencing it
  const campaignsSnap = await db.collection(CAMPAIGNS_COLLECTION).get();
  for (const doc of campaignsSnap.docs) {
    const data = doc.data();
    const listIds: string[] = Array.isArray(data.listIds) ? data.listIds : [];
    if (listIds.includes(listId)) {
      const nextIds = listIds.filter((id) => id !== listId);
      await doc.ref.set(
        {
          listIds: nextIds.length > 0 ? nextIds : [ACTIVE_HOSTING_LIST_ID],
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }
  }
}

export async function upsertMailingListMember(input: {
  listId: string;
  email: string;
  name?: string;
  domain?: string;
  notes?: string;
}): Promise<void> {
  const email = normalizeEmail(input.email);
  if (!email || !email.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  const docId = getMemberDocId(input.listId, email);
  const now = new Date().toISOString();

  await db
    .collection(MEMBERS_COLLECTION)
    .doc(docId)
    .set(
      {
        listId: input.listId,
        email,
        name: (input.name || '').trim() || email.split('@')[0],
        domain: (input.domain || '').trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/\/.*$/, ''),
        notes: (input.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
}

export async function bulkUpsertMailingListMembers(
  listId: string,
  entries: Array<{ email: string; name?: string; domain?: string }>
): Promise<{ added: number; skipped: number }> {
  const valid = new Map<string, { email: string; name: string; domain: string }>();
  let skipped = 0;

  for (const entry of entries) {
    const email = normalizeEmail(entry.email);
    if (!email || !email.includes('@') || !email.includes('.')) {
      skipped++;
      continue;
    }
    valid.set(email, {
      email,
      name: (entry.name || '').trim() || email.split('@')[0],
      domain: (entry.domain || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, ''),
    });
  }

  const now = new Date().toISOString();
  const items = Array.from(valid.values());

  // Firestore batch limit is 500 writes
  for (let i = 0; i < items.length; i += 400) {
    const chunk = items.slice(i, i + 400);
    const batch = db.batch();
    for (const item of chunk) {
      const ref = db.collection(MEMBERS_COLLECTION).doc(getMemberDocId(listId, item.email));
      batch.set(
        ref,
        {
          listId,
          email: item.email,
          name: item.name,
          domain: item.domain,
          notes: '',
          createdAt: now,
          updatedAt: now,
        },
        { merge: true }
      );
    }
    await batch.commit();
  }

  return { added: items.length, skipped };
}

export async function removeMailingListMember(listId: string, email: string): Promise<void> {
  const docId = getMemberDocId(listId, email);
  await db.collection(MEMBERS_COLLECTION).doc(docId).delete();
}

function hydrateCampaignFromDoc(id: string, data: Record<string, unknown>): MailingCampaign {
  const now = new Date().toISOString();
  const rawEmails = Array.isArray(data.emails) ? (data.emails as CampaignEmail[]) : [];
  const listIds = Array.isArray(data.listIds)
    ? (data.listIds as string[]).filter(Boolean)
    : [ACTIVE_HOSTING_LIST_ID];

  return {
    id,
    name: String(data.name || 'Untitled Campaign'),
    description: String(data.description || ''),
    type: data.type === 'series' ? 'series' : 'broadcast',
    defaultLanguage:
      data.defaultLanguage === 'en' || data.defaultLanguage === 'es'
        ? data.defaultLanguage
        : 'bilingual',
    listIds: listIds.length > 0 ? listIds : [ACTIVE_HOSTING_LIST_ID],
    scheduleEnabled: Boolean(data.scheduleEnabled),
    scheduleDayOfWeek:
      typeof data.scheduleDayOfWeek === 'number' &&
      data.scheduleDayOfWeek >= 0 &&
      data.scheduleDayOfWeek <= 6
        ? data.scheduleDayOfWeek
        : 1,
    nextEmailIndex:
      typeof data.nextEmailIndex === 'number' && data.nextEmailIndex >= 0
        ? data.nextEmailIndex
        : 0,
    lastSentAt: typeof data.lastSentAt === 'string' ? data.lastSentAt : undefined,
    lastSentEmailId:
      typeof data.lastSentEmailId === 'string' ? data.lastSentEmailId : undefined,
    isSystem: id === MONDAY_TIPS_CAMPAIGN_ID || Boolean(data.isSystem),
    emails: rawEmails.map((email, idx) => ({
      ...email,
      order: typeof email.order === 'number' && email.order > 0 ? email.order : idx + 1,
      languageMode:
        email.languageMode === 'en' || email.languageMode === 'es'
          ? email.languageMode
          : 'bilingual',
      pointsEn: Array.isArray(email.pointsEn) ? email.pointsEn : [],
      pointsEs: Array.isArray(email.pointsEs) ? email.pointsEs : [],
    })),
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : now,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : now,
  };
}

export async function getAllCampaigns(): Promise<MailingCampaign[]> {
  const [campaignsSnap, legacyWeekly] = await Promise.all([
    db.collection(CAMPAIGNS_COLLECTION).get(),
    getWeeklyTipsState(),
  ]);

  let mondayCampaign: MailingCampaign | null = null;
  const customCampaigns: MailingCampaign[] = [];

  for (const doc of campaignsSnap.docs) {
    const campaign = hydrateCampaignFromDoc(doc.id, doc.data() as Record<string, unknown>);
    if (doc.id === MONDAY_TIPS_CAMPAIGN_ID) {
      mondayCampaign = campaign;
    } else {
      customCampaigns.push(campaign);
    }
  }

  // Always guarantee Monday Website Tips Series exists as Campaign #1, seeded from existing weekly tips
  if (!mondayCampaign) {
    mondayCampaign = {
      id: MONDAY_TIPS_CAMPAIGN_ID,
      name: 'Monday Website Tips Series',
      description:
        'Automated bilingual (EN + ES) weekly Monday emails helping active hosting clients grow their websites.',
      type: 'series',
      defaultLanguage: 'bilingual',
      listIds: [ACTIVE_HOSTING_LIST_ID],
      scheduleEnabled: legacyWeekly.config.enabled,
      scheduleDayOfWeek: 1,
      nextEmailIndex: legacyWeekly.config.nextEpisodeIndex,
      lastSentAt: legacyWeekly.config.lastSentAt,
      lastSentEmailId: legacyWeekly.config.lastSentEpisodeId,
      isSystem: true,
      emails: legacyWeekly.episodes.map(weeklyTipToCampaignEmail),
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: legacyWeekly.config.updatedAt,
    };
  }

  customCampaigns.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  return [mondayCampaign, ...customCampaigns];
}

export async function getCampaignById(campaignId: string): Promise<MailingCampaign | null> {
  const all = await getAllCampaigns();
  return all.find((c) => c.id === campaignId) || null;
}

export async function saveCampaign(campaign: MailingCampaign): Promise<MailingCampaign> {
  const now = new Date().toISOString();
  const payload: MailingCampaign = {
    ...campaign,
    updatedAt: now,
    createdAt: campaign.createdAt || now,
  };

  // Strip undefined properties before Firestore write
  const cleanPayload = JSON.parse(JSON.stringify(payload));
  await db.collection(CAMPAIGNS_COLLECTION).doc(campaign.id).set(cleanPayload, { merge: true });

  // Keep legacy weekly_tips_config/default in sync for Monday Tips Series
  if (campaign.id === MONDAY_TIPS_CAMPAIGN_ID) {
    await saveWeeklyTipsState(
      {
        enabled: payload.scheduleEnabled,
        nextEpisodeIndex: payload.nextEmailIndex,
        lastSentAt: payload.lastSentAt,
        lastSentEpisodeId: payload.lastSentEmailId,
      },
      payload.emails.map(campaignEmailToWeeklyTip)
    );
  }

  return payload;
}

export async function deleteCampaignById(campaignId: string): Promise<void> {
  if (campaignId === MONDAY_TIPS_CAMPAIGN_ID) {
    throw new Error('The Monday Website Tips Series is a built-in campaign and cannot be deleted.');
  }
  await db.collection(CAMPAIGNS_COLLECTION).doc(campaignId).delete();
}

export async function resolveRecipientsForLists(listIds: string[]): Promise<{
  recipients: MailingListMember[];
  listNames: string[];
}> {
  const allLists = await getAllMailingLists();
  const selectedLists = allLists.filter((l) => listIds.includes(l.id));
  const byEmail = new Map<string, MailingListMember>();

  for (const list of selectedLists) {
    for (const member of list.members) {
      const existing = byEmail.get(member.email);
      if (!existing) {
        byEmail.set(member.email, { ...member });
      } else if (!existing.domain && member.domain) {
        existing.domain = member.domain;
      }
    }
  }

  return {
    recipients: Array.from(byEmail.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    listNames: selectedLists.map((l) => l.name),
  };
}

export async function recordMailingDispatchLog(
  log: Omit<MailingDispatchLog, 'id'>
): Promise<string> {
  const ref = await db.collection(DISPATCH_LOGS_COLLECTION).add(log);
  return ref.id;
}

export async function getAllDispatchLogs(limitCount = 40): Promise<MailingDispatchLog[]> {
  const [newSnap, legacyLogs] = await Promise.all([
    db
      .collection(DISPATCH_LOGS_COLLECTION)
      .orderBy('sentAt', 'desc')
      .limit(limitCount)
      .get()
      .catch(() => null),
    getWeeklyTipsDispatchLogs(limitCount).catch(() => []),
  ]);

  const combined: MailingDispatchLog[] = [];

  if (newSnap) {
    for (const doc of newSnap.docs) {
      const d = doc.data();
      combined.push({
        id: doc.id,
        campaignId: String(d.campaignId || ''),
        campaignName: String(d.campaignName || 'Campaign'),
        emailId: String(d.emailId || ''),
        emailOrder: Number(d.emailOrder || 1),
        subject: String(d.subject || ''),
        listNames: Array.isArray(d.listNames) ? d.listNames : [],
        trigger: d.trigger === 'cron' ? 'cron' : 'manual',
        sentAt: String(d.sentAt || ''),
        totalEligible: Number(d.totalEligible || 0),
        sentCount: Number(d.sentCount || 0),
        failedCount: Number(d.failedCount || 0),
        skippedCount: Number(d.skippedCount || 0),
        errors: Array.isArray(d.errors) ? d.errors : [],
      });
    }
  }

  for (const log of legacyLogs) {
    combined.push({
      id: `legacy-${log.id}`,
      campaignId: MONDAY_TIPS_CAMPAIGN_ID,
      campaignName: 'Monday Website Tips Series',
      emailId: log.episodeId,
      emailOrder: log.weekNumber,
      subject: log.subject,
      listNames: ['Active Hosting Clients'],
      trigger: log.trigger,
      sentAt: log.sentAt,
      totalEligible: log.totalEligible,
      sentCount: log.sentCount,
      failedCount: log.failedCount,
      skippedCount: log.skippedCount,
      errors: log.errors,
    });
  }

  return combined
    .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime())
    .slice(0, limitCount);
}
