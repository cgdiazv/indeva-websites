import 'server-only';

import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { cookies } from 'next/headers';
import { db } from '@/lib/firebaseAdmin';
import {
  type HostingAccount,
  type ClientHostingAccount,
  calculateRenewalStatus,
} from '@/lib/hostingUtils';

export const CLIENT_SESSION_COOKIE = '__client_session';
export const CLIENT_SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface ClientSession {
  uid: string;
  email: string;
  token: DecodedIdToken;
}

export interface ClientPaymentRecord {
  id: string;
  date: string;
  description: string;
  amount: number;
  method: string;
}

/**
 * Verifies the isolated client portal session cookie (__client_session).
 * This cookie NEVER grants access to /dashboard or admin actions.
 */
export async function requireClientSession(): Promise<ClientSession> {
  const cookie = (await cookies()).get(CLIENT_SESSION_COOKIE)?.value;
  if (!cookie) {
    throw new Error('Client portal authentication required.');
  }

  const decoded = await getAuth().verifySessionCookie(cookie, true);
  const email = decoded.email?.trim().toLowerCase();

  if (!email || decoded.email_verified !== true) {
    throw new Error('Verified client email is required.');
  }

  return {
    uid: decoded.uid,
    email,
    token: decoded,
  };
}

/**
 * Fetch sanitized hosting accounts belonging strictly to a verified client email.
 * Never returns internal admin notes or other clients' records.
 */
export async function getClientHostingAccountsByEmail(
  email: string
): Promise<ClientHostingAccount[]> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return [];

  const snapshot = await db.collection('hosting_accounts').get();
  const accounts: ClientHostingAccount[] = [];

  for (const doc of snapshot.docs) {
    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const recordEmail = (data.customerEmail || '').trim().toLowerCase();

    if (recordEmail !== normalizedEmail) continue;
    if (data.portalEnabled === false) continue;

    accounts.push({
      id: doc.id,
      customerName: data.customerName || 'Client',
      customerEmail: recordEmail,
      domain: data.domain || '',
      planName: data.planName || 'Managed Cloud Hosting',
      amount: Number(data.amount || 0),
      billingCycle: data.billingCycle || 'annual',
      startDate: data.startDate || '',
      renewalDate: data.renewalDate || '',
      status: calculateRenewalStatus(data.renewalDate || '', data.status || 'active'),
      autoRenew: Boolean(data.autoRenew),
      mailServer: data.mailServer || '',
      webmailUrl: data.webmailUrl || '',
      emailAccounts: Array.isArray(data.emailAccounts) ? data.emailAccounts : [],
      maxMailboxes: typeof data.maxMailboxes === 'number' && data.maxMailboxes > 0 ? data.maxMailboxes : 10,
      vaultItems: Array.isArray(data.vaultItems) ? data.vaultItems : [],
      hasCloudTelemetry: Boolean(data.cloudProjectId),
      hasFileBrowser: Boolean(data.githubRepo || data.cloudProjectId),
    });
  }

  // Sort earliest renewal first
  accounts.sort((a, b) => (a.renewalDate || '').localeCompare(b.renewalDate || ''));
  return accounts;
}

/**
 * Fetch sanitized payment history from `sales` strictly belonging to the client's domains/email.
 */
export async function getClientPayments(
  email: string,
  domains: string[]
): Promise<ClientPaymentRecord[]> {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedDomains = domains
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  if (!normalizedEmail && normalizedDomains.length === 0) return [];

  const snapshot = await db.collection('sales').orderBy('date', 'desc').get();
  const payments: ClientPaymentRecord[] = [];

  for (const doc of snapshot.docs) {
    const data = doc.data() as Record<string, unknown>;
    const saleEmail =
      typeof data.customerEmail === 'string'
        ? data.customerEmail.trim().toLowerCase()
        : typeof data.email === 'string'
          ? data.email.trim().toLowerCase()
          : '';
    const attribution =
      typeof data.attribution === 'string' ? data.attribution : '';
    const attrLower = attribution.toLowerCase();

    const matchesEmail = Boolean(saleEmail && saleEmail === normalizedEmail);
    const matchesDomain = normalizedDomains.some((dom) => attrLower.includes(dom));

    if (!matchesEmail && !matchesDomain) continue;

    payments.push({
      id: doc.id,
      date: typeof data.date === 'string' ? data.date : '',
      description: attribution || 'Hosting & Web Services',
      amount: Number(data.amount || 0),
      method: typeof data.paymentMethod === 'string' ? data.paymentMethod : 'Card',
    });
  }

  return payments.slice(0, 20);
}
