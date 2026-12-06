import 'server-only';

import type { HostingAccount } from '@/lib/hostingUtils';

export interface RepoFileEntry {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size: number;
}

export interface RepoIdentifier {
  owner: string;
  repo: string;
}

const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB safety limit

const BLOCKED_SEGMENTS = new Set([
  '.git',
  '.vercel',
  '.next',
  'node_modules',
  '.env',
  '.npmrc',
  '.yarnrc',
]);

/**
 * Returns true if a file or directory path could expose secrets or internal VCS metadata.
 */
export function isSensitiveRepoPath(rawPath: string): boolean {
  const clean = rawPath.replace(/^\/+|\/+$/g, '');
  if (!clean) return false;

  const segments = clean.split('/');
  for (const seg of segments) {
    const lower = seg.toLowerCase();
    if (!lower || lower === '.' || lower === '..') return true;
    if (BLOCKED_SEGMENTS.has(lower)) return true;
    if (lower.startsWith('.env')) return true;
    if (lower.endsWith('.pem') || lower.endsWith('.key') || lower.endsWith('.p12')) return true;
    if (lower.includes('service-account') && lower.endsWith('.json')) return true;
    if (lower.includes('firebase-admin') && lower.endsWith('.json')) return true;
  }

  return false;
}

export function sanitizeRepoPath(rawPath?: string): string {
  const cleaned = (rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return '';
  if (cleaned.includes('\0') || cleaned.includes('..')) {
    throw new Error('Invalid file path.');
  }
  return cleaned;
}

/**
 * Parses `owner/repo` or `https://github.com/owner/repo(.git)` into { owner, repo }.
 */
export function normalizeGithubRepo(raw?: string): RepoIdentifier | null {
  const value = (raw || '').trim();
  if (!value) return null;

  let cleaned = value
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0].trim();
  const repo = parts[1].trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo)) {
    return null;
  }

  cleaned = `${owner}/${repo}`;
  return { owner, repo };
}

export function getGithubToken(): string | null {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  return token || null;
}

/**
 * Resolves the GitHub repository for a hosting account.
 * Uses `account.githubRepo` first, or auto-discovers it from Vercel project metadata
 * if `cloudProjectId` and `VERCEL_API_TOKEN` are configured.
 */
export async function resolveRepoForAccount(
  account: Pick<HostingAccount, 'githubRepo' | 'cloudProjectId'>
): Promise<(RepoIdentifier & { autoDiscovered?: string }) | null> {
  const explicit = normalizeGithubRepo(account.githubRepo);
  if (explicit) return explicit;

  const vercelToken = (process.env.VERCEL_API_TOKEN || '').trim();
  const projectId = (account.cloudProjectId || '').trim();
  if (!vercelToken || !projectId) return null;

  const teamId = (process.env.VERCEL_TEAM_ID || '').trim();
  const teamQuery = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';

  try {
    const res = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}${teamQuery}`,
      {
        headers: {
          Authorization: `Bearer ${vercelToken}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) return null;
    const json = (await res.json()) as {
      link?: { type?: string; org?: string; repo?: string };
    };

    if (json.link?.type === 'github' && json.link.org && json.link.repo) {
      const parsed = normalizeGithubRepo(`${json.link.org}/${json.link.repo}`);
      if (parsed) {
        return { ...parsed, autoDiscovered: `${parsed.owner}/${parsed.repo}` };
      }
    }
  } catch (err) {
    console.error('Auto-discovering GitHub repo from project failed:', err);
  }

  return null;
}

function githubHeaders(token: string, accept: string = 'application/vnd.github+json') {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Indeva-Client-Portal',
  };
}

/**
 * Lists files and folders at `dirPath` in the client's repository (read-only).
 */
export async function listRepoDirectory(
  repo: RepoIdentifier,
  dirPath: string = ''
): Promise<{
  ok: boolean;
  entries: RepoFileEntry[];
  lastUpdatedAt: string | null;
  error?: string;
}> {
  const token = getGithubToken();
  if (!token) {
    return { ok: false, entries: [], lastUpdatedAt: null, error: 'File service is not configured.' };
  }

  const safePath = sanitizeRepoPath(dirPath);
  if (safePath && isSensitiveRepoPath(safePath)) {
    return { ok: false, entries: [], lastUpdatedAt: null, error: 'This folder is protected.' };
  }

  const encodedPath = safePath
    ? '/' + safePath.split('/').map((seg) => encodeURIComponent(seg)).join('/')
    : '';

  const contentsUrl = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/contents${encodedPath}`;
  const commitsUrl =
    safePath === ''
      ? `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/commits?per_page=1`
      : null;

  try {
    const [contentsRes, commitsRes] = await Promise.all([
      fetch(contentsUrl, {
        headers: githubHeaders(token),
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }),
      commitsUrl
        ? fetch(commitsUrl, {
            headers: githubHeaders(token),
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
          })
        : Promise.resolve(null),
    ]);

    if (!contentsRes.ok) {
      return {
        ok: false,
        entries: [],
        lastUpdatedAt: null,
        error:
          contentsRes.status === 404
            ? 'Folder not found.'
            : 'Unable to load website files right now.',
      };
    }

    const raw = (await contentsRes.json()) as unknown;
    const rawArray = Array.isArray(raw) ? raw : [];

    const entries: RepoFileEntry[] = [];
    for (const item of rawArray) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name : '';
      const itemPath = typeof obj.path === 'string' ? obj.path : '';
      const type = obj.type === 'dir' ? 'dir' : obj.type === 'file' ? 'file' : null;
      const size = typeof obj.size === 'number' ? obj.size : 0;

      if (!name || !itemPath || !type) continue;
      if (isSensitiveRepoPath(itemPath)) continue;

      entries.push({ name, path: itemPath, type, size });
    }

    // Folders first, then files alphabetically
    entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    let lastUpdatedAt: string | null = null;
    if (commitsRes && commitsRes.ok) {
      const commits = (await commitsRes.json()) as Array<{
        commit?: { committer?: { date?: string }; author?: { date?: string } };
      }>;
      const latest = commits?.[0];
      lastUpdatedAt = latest?.commit?.committer?.date || latest?.commit?.author?.date || null;
    }

    return { ok: true, entries, lastUpdatedAt };
  } catch (err) {
    console.error('listRepoDirectory error:', err);
    return {
      ok: false,
      entries: [],
      lastUpdatedAt: null,
      error: 'Unable to load website files right now.',
    };
  }
}

/**
 * Fetches a single file from the client's repository for authenticated download.
 */
export async function fetchRepoFileForDownload(
  repo: RepoIdentifier,
  filePath: string
): Promise<
  | { ok: true; response: Response; fileName: string }
  | { ok: false; status: number; error: string }
> {
  const token = getGithubToken();
  if (!token) {
    return { ok: false, status: 503, error: 'File service is not configured.' };
  }

  let safePath: string;
  try {
    safePath = sanitizeRepoPath(filePath);
  } catch {
    return { ok: false, status: 400, error: 'Invalid file path.' };
  }

  if (!safePath || isSensitiveRepoPath(safePath)) {
    return { ok: false, status: 403, error: 'Access to this file is restricted.' };
  }

  const encodedPath = safePath.split('/').map((seg) => encodeURIComponent(seg)).join('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/contents/${encodedPath}`;

  try {
    const res = await fetch(url, {
      headers: githubHeaders(token, 'application/vnd.github.raw+json'),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 404 ? 404 : 502,
        error: res.status === 404 ? 'File not found.' : 'Unable to download file.',
      };
    }

    const contentLength = parseInt(res.headers.get('content-length') || '0', 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_SINGLE_FILE_BYTES) {
      return { ok: false, status: 413, error: 'File exceeds single-file download size limit.' };
    }

    const fileName = safePath.split('/').pop() || 'download';
    return { ok: true, response: res, fileName };
  } catch (err) {
    console.error('fetchRepoFileForDownload error:', err);
    return { ok: false, status: 502, error: 'Unable to download file right now.' };
  }
}

/**
 * Fetches a full ZIP archive stream of the client's website repository.
 */
export async function fetchRepoZipBackup(
  repo: RepoIdentifier
): Promise<
  | { ok: true; response: Response }
  | { ok: false; status: number; error: string }
> {
  const token = getGithubToken();
  if (!token) {
    return { ok: false, status: 503, error: 'Backup service is not configured.' };
  }

  const url = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/zipball`;

  try {
    const res = await fetch(url, {
      headers: githubHeaders(token),
      redirect: 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok || !res.body) {
      return {
        ok: false,
        status: res.status === 404 ? 404 : 502,
        error: 'Unable to prepare website backup archive right now.',
      };
    }

    return { ok: true, response: res };
  } catch (err) {
    console.error('fetchRepoZipBackup error:', err);
    return { ok: false, status: 502, error: 'Unable to prepare website backup archive right now.' };
  }
}
