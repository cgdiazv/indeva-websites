'use server';

import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import type { HostingAccount } from '@/lib/hostingUtils';
import {
  getGithubToken,
  resolveRepoForAccount,
  listRepoDirectory,
  type RepoFileEntry,
} from '@/lib/repoFilesClient';

export async function listClientSiteFiles(
  hostingId: string,
  dirPath: string = ''
): Promise<{
  success: boolean;
  configured: boolean;
  entries: RepoFileEntry[];
  currentPath: string;
  lastUpdatedAt: string | null;
  error?: string;
}> {
  try {
    const session = await requireClientSession();
    if (!hostingId || typeof hostingId !== 'string') {
      return {
        success: false,
        configured: false,
        entries: [],
        currentPath: '',
        lastUpdatedAt: null,
        error: 'Invalid hosting account.',
      };
    }

    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return {
        success: false,
        configured: false,
        entries: [],
        currentPath: '',
        lastUpdatedAt: null,
        error: 'Hosting account not found.',
      };
    }

    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const ownerEmail = (data.customerEmail || '').trim().toLowerCase();
    if (ownerEmail !== session.email || data.portalEnabled === false) {
      return {
        success: false,
        configured: false,
        entries: [],
        currentPath: '',
        lastUpdatedAt: null,
        error: 'Unauthorized access.',
      };
    }

    if (!getGithubToken()) {
      return {
        success: true,
        configured: false,
        entries: [],
        currentPath: '',
        lastUpdatedAt: null,
      };
    }

    const resolved = await resolveRepoForAccount(data);
    if (!resolved) {
      return {
        success: true,
        configured: false,
        entries: [],
        currentPath: '',
        lastUpdatedAt: null,
      };
    }

    // Cache auto-discovered repository onto the account for instant future loads
    if (resolved.autoDiscovered && resolved.autoDiscovered !== data.githubRepo) {
      db.collection('hosting_accounts')
        .doc(doc.id)
        .update({ githubRepo: resolved.autoDiscovered })
        .catch(() => {});
    }

    const cleanPath = (dirPath || '').trim().replace(/^\/+|\/+$/g, '');
    const result = await listRepoDirectory(resolved, cleanPath);

    if (!result.ok) {
      return {
        success: false,
        configured: true,
        entries: [],
        currentPath: cleanPath,
        lastUpdatedAt: null,
        error: result.error,
      };
    }

    return {
      success: true,
      configured: true,
      entries: result.entries,
      currentPath: cleanPath,
      lastUpdatedAt: result.lastUpdatedAt,
    };
  } catch (err) {
    console.error('listClientSiteFiles error:', err);
    return {
      success: false,
      configured: false,
      entries: [],
      currentPath: '',
      lastUpdatedAt: null,
      error: 'Unable to load website files right now.',
    };
  }
}
