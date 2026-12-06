'use server';

import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import type { HostingAccount } from '@/lib/hostingUtils';
import {
  getMailServerConfig,
  isValidMailLocalPart,
  listDomainMailboxes,
  listDomainForwarders,
  createDomainMailbox,
  modifyDomainMailboxPassword,
  deleteDomainMailbox,
  createDomainForwarder,
  deleteDomainForwarder,
  type LiveMailbox,
  type LiveForwarder,
} from '@/lib/mxrouteClient';
import { fetchSiteLiveTelemetry, type SiteLiveTelemetry } from '@/lib/siteStatusClient';

async function requireOwnedHostingAccount(
  hostingId: string,
  requireActive: boolean = false
): Promise<{ account: HostingAccount } | { error: string }> {
  const session = await requireClientSession();
  if (!hostingId || typeof hostingId !== 'string') {
    return { error: 'Invalid hosting account.' };
  }

  const doc = await db.collection('hosting_accounts').doc(hostingId).get();
  if (!doc.exists) {
    return { error: 'Hosting account not found.' };
  }

  const data = doc.data() as Omit<HostingAccount, 'id'>;
  const ownerEmail = (data.customerEmail || '').trim().toLowerCase();

  if (ownerEmail !== session.email || data.portalEnabled === false) {
    return { error: 'Unauthorized access to this hosting account.' };
  }

  if (requireActive && (data.status === 'suspended' || data.status === 'cancelled')) {
    return { error: 'Account changes are paused while hosting is inactive.' };
  }

  return {
    account: {
      id: doc.id,
      ...data,
    },
  };
}

export async function getClientMailOverview(hostingId: string): Promise<{
  success: boolean;
  configured: boolean;
  mailboxes: LiveMailbox[];
  forwarders: LiveForwarder[];
  maxMailboxes: number;
  error?: string;
}> {
  try {
    const owned = await requireOwnedHostingAccount(hostingId);
    if ('error' in owned) {
      return {
        success: false,
        configured: false,
        mailboxes: [],
        forwarders: [],
        maxMailboxes: 10,
        error: owned.error,
      };
    }

    const { account } = owned;
    const maxMailboxes =
      typeof account.maxMailboxes === 'number' && account.maxMailboxes > 0
        ? account.maxMailboxes
        : 10;

    const mailConfig = getMailServerConfig(account.mailServer, account.mailUsername);
    if (!mailConfig) {
      return {
        success: true,
        configured: false,
        mailboxes: [],
        forwarders: [],
        maxMailboxes,
      };
    }

    const mbRes = await listDomainMailboxes(mailConfig, account.domain);
    const effectiveConfig = mbRes.resolvedSubUser
      ? { ...mailConfig, subUsername: mbRes.resolvedSubUser }
      : mailConfig;

    if (mbRes.ok && mbRes.resolvedSubUser && mbRes.resolvedSubUser !== account.mailUsername) {
      db.collection('hosting_accounts')
        .doc(account.id)
        .update({ mailUsername: mbRes.resolvedSubUser })
        .catch(() => {});
    }

    const fwRes = mbRes.ok
      ? await listDomainForwarders(effectiveConfig, account.domain)
      : { ok: false, forwarders: [] };

    if (!mbRes.ok) {
      return {
        success: false,
        configured: true,
        mailboxes: [],
        forwarders: [],
        maxMailboxes,
        error: mbRes.error || 'Unable to load mailboxes right now.',
      };
    }

    return {
      success: true,
      configured: true,
      mailboxes: mbRes.mailboxes,
      forwarders: fwRes.ok ? fwRes.forwarders : [],
      maxMailboxes,
    };
  } catch (error) {
    console.error('getClientMailOverview error:', error);
    return {
      success: false,
      configured: false,
      mailboxes: [],
      forwarders: [],
      maxMailboxes: 10,
      error: 'Unable to load email accounts right now.',
    };
  }
}

export async function createClientMailbox(input: {
  hostingId: string;
  localPart: string;
  password: string;
}) {
  try {
    const owned = await requireOwnedHostingAccount(input.hostingId, true);
    if ('error' in owned) return { success: false, error: owned.error };

    const { account } = owned;
    const localPart = (input.localPart || '').trim().toLowerCase();
    const password = (input.password || '').trim();

    if (!isValidMailLocalPart(localPart)) {
      return {
        success: false,
        error: 'Use only letters, numbers, dots, hyphens, or underscores for the email name.',
      };
    }

    if (password.length < 8 || password.length > 128) {
      return {
        success: false,
        error: 'Password must be at least 8 characters long.',
      };
    }

    const mailConfig = getMailServerConfig(account.mailServer, account.mailUsername);
    if (!mailConfig) {
      return {
        success: false,
        error: 'Self-service email management is not enabled yet. Please submit a request.',
      };
    }

    const maxMailboxes =
      typeof account.maxMailboxes === 'number' && account.maxMailboxes > 0
        ? account.maxMailboxes
        : 10;
    const current = await listDomainMailboxes(mailConfig, account.domain);
    if (current.ok && current.mailboxes.length >= maxMailboxes) {
      return {
        success: false,
        error: `Your plan allows up to ${maxMailboxes} mailboxes. Contact Indeva to increase your limit.`,
      };
    }

    const res = await createDomainMailbox(mailConfig, account.domain, localPart, password, 1000);
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not create email account.' };
    }

    return { success: true, email: `${localPart}@${account.domain}` };
  } catch (error) {
    console.error('createClientMailbox error:', error);
    return { success: false, error: 'Unable to create email account right now.' };
  }
}

export async function resetClientMailboxPassword(input: {
  hostingId: string;
  localPart: string;
  newPassword: string;
}) {
  try {
    const owned = await requireOwnedHostingAccount(input.hostingId, true);
    if ('error' in owned) return { success: false, error: owned.error };

    const { account } = owned;
    const localPart = (input.localPart || '').trim().toLowerCase();
    const newPassword = (input.newPassword || '').trim();

    if (!isValidMailLocalPart(localPart)) {
      return { success: false, error: 'Invalid mailbox name.' };
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return { success: false, error: 'New password must be at least 8 characters long.' };
    }

    const mailConfig = getMailServerConfig(account.mailServer, account.mailUsername);
    if (!mailConfig) {
      return {
        success: false,
        error: 'Self-service email management is not enabled yet. Please submit a request.',
      };
    }

    const res = await modifyDomainMailboxPassword(
      mailConfig,
      account.domain,
      localPart,
      newPassword
    );
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not update mailbox password.' };
    }

    return { success: true };
  } catch (error) {
    console.error('resetClientMailboxPassword error:', error);
    return { success: false, error: 'Unable to reset mailbox password right now.' };
  }
}

export async function deleteClientMailbox(input: { hostingId: string; localPart: string }) {
  try {
    const owned = await requireOwnedHostingAccount(input.hostingId, true);
    if ('error' in owned) return { success: false, error: owned.error };

    const { account } = owned;
    const localPart = (input.localPart || '').trim().toLowerCase();
    if (!isValidMailLocalPart(localPart)) {
      return { success: false, error: 'Invalid mailbox name.' };
    }

    const mailConfig = getMailServerConfig(account.mailServer, account.mailUsername);
    if (!mailConfig) {
      return { success: false, error: 'Self-service email management is not enabled yet.' };
    }

    const res = await deleteDomainMailbox(mailConfig, account.domain, localPart);
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not delete email account.' };
    }

    return { success: true };
  } catch (error) {
    console.error('deleteClientMailbox error:', error);
    return { success: false, error: 'Unable to delete email account right now.' };
  }
}

export async function createClientForwarder(input: {
  hostingId: string;
  localPart: string;
  destination: string;
}) {
  try {
    const owned = await requireOwnedHostingAccount(input.hostingId, true);
    if ('error' in owned) return { success: false, error: owned.error };

    const { account } = owned;
    const localPart = (input.localPart || '').trim().toLowerCase();
    const destination = (input.destination || '').trim().toLowerCase();

    if (!isValidMailLocalPart(localPart)) {
      return { success: false, error: 'Please enter a valid alias name (letters, numbers, dots, hyphens).' };
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)) {
      return { success: false, error: 'Please enter a valid destination email address.' };
    }

    const mailConfig = getMailServerConfig(account.mailServer, account.mailUsername);
    if (!mailConfig) {
      return { success: false, error: 'Self-service email management is not enabled yet.' };
    }

    const res = await createDomainForwarder(mailConfig, account.domain, localPart, destination);
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not create email forwarder.' };
    }

    return { success: true };
  } catch (error) {
    console.error('createClientForwarder error:', error);
    return { success: false, error: 'Unable to create email forwarder right now.' };
  }
}

export async function deleteClientForwarder(input: { hostingId: string; localPart: string }) {
  try {
    const owned = await requireOwnedHostingAccount(input.hostingId, true);
    if ('error' in owned) return { success: false, error: owned.error };

    const { account } = owned;
    const localPart = (input.localPart || '').trim().toLowerCase();
    if (!isValidMailLocalPart(localPart)) {
      return { success: false, error: 'Invalid forwarder name.' };
    }

    const mailConfig = getMailServerConfig(account.mailServer, account.mailUsername);
    if (!mailConfig) {
      return { success: false, error: 'Self-service email management is not enabled yet.' };
    }

    const res = await deleteDomainForwarder(mailConfig, account.domain, localPart);
    if (!res.ok) {
      return { success: false, error: res.error || 'Could not delete email forwarder.' };
    }

    return { success: true };
  } catch (error) {
    console.error('deleteClientForwarder error:', error);
    return { success: false, error: 'Unable to delete email forwarder right now.' };
  }
}

export async function getClientSiteTelemetry(
  hostingId: string
): Promise<{ success: boolean; telemetry: SiteLiveTelemetry }> {
  try {
    const owned = await requireOwnedHostingAccount(hostingId);
    if ('error' in owned) {
      return {
        success: false,
        telemetry: {
          configured: false,
          status: 'operational',
          lastPublishedAt: null,
          sslActive: true,
          dnsVerified: true,
        },
      };
    }

    const telemetry = await fetchSiteLiveTelemetry(
      owned.account.cloudProjectId,
      owned.account.domain
    );
    return { success: true, telemetry };
  } catch {
    return {
      success: false,
      telemetry: {
        configured: false,
        status: 'operational',
        lastPublishedAt: null,
        sslActive: true,
        dnsVerified: true,
      },
    };
  }
}
