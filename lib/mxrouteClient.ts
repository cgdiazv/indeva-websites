import 'server-only';

export interface LiveMailbox {
  user: string;
  email: string;
  usageMb: number | null;
  quotaMb: number | null;
}

export interface LiveForwarder {
  user: string;
  email: string;
  destination: string;
}

export interface MailApiConfig {
  server: string;
  username: string;
  apiKey: string;
  subUsername?: string;
}

const MXROUTE_API_BASE = 'https://api.mxroute.com';

const RESERVED_MAIL_USERS = new Set([
  'root',
  'postmaster',
  'mailer-daemon',
  'nobody',
  'daemon',
  'www-data',
]);

export function normalizeMailHost(raw?: string): string {
  return (raw || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/:\d+.*$/, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
}

export function getMailServerConfig(
  accountMailServer?: string,
  accountMailUsername?: string
): MailApiConfig | null {
  const server = normalizeMailHost(
    accountMailServer ||
      process.env.MXROUTE_SERVER ||
      process.env.NEXT_PUBLIC_MXROUTE_SERVER ||
      ''
  );
  const username = (process.env.MXROUTE_USERNAME || '').trim();
  const apiKey = (process.env.MXROUTE_API_KEY || process.env.MXROUTE_LOGIN_KEY || '').trim();

  if (!server || !username || !apiKey) {
    return null;
  }

  return {
    server,
    username,
    apiKey,
    subUsername: (accountMailUsername || '').trim() || undefined,
  };
}

export function isValidMailLocalPart(user: string): boolean {
  const normalized = user.trim().toLowerCase();
  if (!normalized || normalized.length > 64) return false;
  if (RESERVED_MAIL_USERS.has(normalized)) return false;
  return /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(normalized);
}

function buildEffectiveUsername(config: MailApiConfig, overrideSubUser?: string): string {
  const sub = (overrideSubUser ?? config.subUsername ?? '').trim();
  if (!sub || sub === config.username) return config.username;
  if (sub.includes('|')) return sub;
  return `${config.username}|${sub}`;
}

async function mxApiRequest(
  config: MailApiConfig,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>,
  overrideSubUser?: string
): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> {
  const effectiveUser = buildEffectiveUsername(config, overrideSubUser);

  try {
    const response = await fetch(`${MXROUTE_API_BASE}${path}`, {
      method,
      headers: {
        'X-Server': config.server,
        'X-Username': effectiveUser,
        'X-API-Key': config.apiKey,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text };
      }
    }

    if (!response.ok) {
      const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
      const detail =
        (typeof errObj.message === 'string' && errObj.message) ||
        (typeof errObj.error === 'string' && errObj.error) ||
        (typeof errObj.detail === 'string' && errObj.detail) ||
        `Mail API returned status ${response.status}.`;
      return { ok: false, status: response.status, data: parsed, error: detail };
    }

    return { ok: true, status: response.status, data: parsed };
  } catch (err) {
    console.error('MXroute REST API request failed:', err);
    return {
      ok: false,
      status: 0,
      error: 'Could not reach the mail server right now. Please try again in a moment.',
    };
  }
}

/**
 * If a reseller account manages individual customer sub-users, automatically finds
 * which sub-user owns `domain` when `account.mailUsername` isn't explicitly set.
 */
async function resolveSubUserForDomain(
  config: MailApiConfig,
  domain: string
): Promise<string | undefined> {
  if (config.subUsername) return config.subUsername;

  const cleanDomain = domain.trim().toLowerCase();
  const res = await mxApiRequest(config, '/reseller/users', 'GET', undefined, '');
  if (!res.ok || !res.data) return undefined;

  const list = Array.isArray(res.data)
    ? res.data
    : Array.isArray((res.data as Record<string, unknown>).users)
      ? ((res.data as Record<string, unknown>).users as unknown[])
      : Array.isArray((res.data as Record<string, unknown>).data)
        ? ((res.data as Record<string, unknown>).data as unknown[])
        : [];

  for (const item of list) {
    if (typeof item === 'string') continue;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const uname =
      (typeof obj.username === 'string' && obj.username) ||
      (typeof obj.user === 'string' && obj.user) ||
      '';
    if (!uname) continue;

    // Check if the user summary directly includes `domain` or `domains`
    if (typeof obj.domain === 'string' && obj.domain.trim().toLowerCase() === cleanDomain) {
      return uname;
    }
    if (
      Array.isArray(obj.domains) &&
      obj.domains.some((d) => typeof d === 'string' && d.trim().toLowerCase() === cleanDomain)
    ) {
      return uname;
    }
  }

  // Fallback: inspect individual sub-user details if list only returned usernames
  const usernames = list
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return (
          (typeof obj.username === 'string' && obj.username) ||
          (typeof obj.user === 'string' && obj.user) ||
          ''
        );
      }
      return '';
    })
    .filter(Boolean)
    .slice(0, 40);

  for (const uname of usernames) {
    const domRes = await mxApiRequest(config, '/domains', 'GET', undefined, uname);
    if (!domRes.ok || !domRes.data) continue;
    const domList = Array.isArray(domRes.data)
      ? domRes.data
      : Array.isArray((domRes.data as Record<string, unknown>).domains)
        ? ((domRes.data as Record<string, unknown>).domains as unknown[])
        : Array.isArray((domRes.data as Record<string, unknown>).data)
          ? ((domRes.data as Record<string, unknown>).data as unknown[])
          : [];

    const hasDomain = domList.some((entry) => {
      if (typeof entry === 'string') return entry.trim().toLowerCase() === cleanDomain;
      if (entry && typeof entry === 'object') {
        const d = (entry as Record<string, unknown>).domain ?? (entry as Record<string, unknown>).name;
        return typeof d === 'string' && d.trim().toLowerCase() === cleanDomain;
      }
      return false;
    });

    if (hasDomain) {
      return uname;
    }
  }

  return undefined;
}

/**
 * Executes a domain-scoped MXroute API call, automatically retrying via reseller sub-user
 * impersonation if the domain lives under an individual customer account.
 */
async function domainScopedRequest(
  config: MailApiConfig,
  domain: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>
): Promise<{
  ok: boolean;
  status: number;
  data?: unknown;
  error?: string;
  resolvedSubUser?: string;
}> {
  if (config.subUsername) {
    const res = await mxApiRequest(config, path, method, body, config.subUsername);
    return { ...res, resolvedSubUser: config.subUsername };
  }

  // First try direct reseller account
  const direct = await mxApiRequest(config, path, method, body);
  if (direct.ok) return direct;

  // If domain isn't on the main reseller user (403/404), resolve the owning sub-user
  if (direct.status === 404 || direct.status === 403 || direct.status === 400) {
    const subUser = await resolveSubUserForDomain(config, domain);
    if (subUser) {
      const impRes = await mxApiRequest(config, path, method, body, subUser);
      return { ...impRes, resolvedSubUser: subUser };
    }
  }

  return direct;
}

function parseMb(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 100_000 ? Math.round((raw / (1024 * 1024)) * 10) / 10 : Math.round(raw * 10) / 10;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned === 'unlimited' || cleaned === '0') return 0;
    const num = parseFloat(cleaned.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(num)) return null;
    return num > 100_000 ? Math.round((num / (1024 * 1024)) * 10) / 10 : Math.round(num * 10) / 10;
  }
  return null;
}

export async function listDomainMailboxes(
  config: MailApiConfig,
  domain: string
): Promise<{ ok: boolean; mailboxes: LiveMailbox[]; resolvedSubUser?: string; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  const res = await domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/email-accounts`,
    'GET'
  );

  if (!res.ok) {
    return { ok: false, mailboxes: [], error: res.error };
  }

  const rawList = Array.isArray(res.data)
    ? res.data
    : res.data && typeof res.data === 'object'
      ? ((res.data as Record<string, unknown>).accounts ??
          (res.data as Record<string, unknown>).email_accounts ??
          (res.data as Record<string, unknown>).data ??
          (res.data as Record<string, unknown>).list ??
          [])
      : [];

  const mailboxes: LiveMailbox[] = [];

  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (typeof item === 'string' && item.trim()) {
        const clean = item.trim().toLowerCase();
        const user = clean.includes('@') ? clean.split('@')[0] : clean;
        mailboxes.push({
          user,
          email: clean.includes('@') ? clean : `${user}@${cleanDomain}`,
          usageMb: null,
          quotaMb: null,
        });
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const rawUser =
          (typeof obj.username === 'string' && obj.username) ||
          (typeof obj.user === 'string' && obj.user) ||
          (typeof obj.email === 'string' && obj.email) ||
          '';
        if (!rawUser) continue;
        const clean = rawUser.trim().toLowerCase();
        const user = clean.includes('@') ? clean.split('@')[0] : clean;
        const email =
          typeof obj.email === 'string' && obj.email.includes('@')
            ? obj.email.trim().toLowerCase()
            : `${user}@${cleanDomain}`;
        mailboxes.push({
          user,
          email,
          usageMb: parseMb(obj.usage ?? obj.used ?? obj.usage_mb ?? obj.disk_usage),
          quotaMb: parseMb(obj.quota ?? obj.quota_mb),
        });
      }
    }
  }

  mailboxes.sort((a, b) => a.email.localeCompare(b.email));
  return { ok: true, mailboxes, resolvedSubUser: res.resolvedSubUser };
}

export async function createDomainMailbox(
  config: MailApiConfig,
  domain: string,
  user: string,
  password: string,
  quotaMb: number = 1024
): Promise<{ ok: boolean; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  return domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/email-accounts`,
    'POST',
    {
      username: user.trim().toLowerCase(),
      password,
      quota: Math.max(50, Math.min(quotaMb, 5000)),
    }
  );
}

export async function modifyDomainMailboxPassword(
  config: MailApiConfig,
  domain: string,
  user: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  const cleanUser = user.trim().toLowerCase();
  return domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/email-accounts/${encodeURIComponent(cleanUser)}`,
    'PATCH',
    { password: newPassword }
  );
}

export async function deleteDomainMailbox(
  config: MailApiConfig,
  domain: string,
  user: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  const cleanUser = user.trim().toLowerCase();
  return domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/email-accounts/${encodeURIComponent(cleanUser)}`,
    'DELETE'
  );
}

export async function listDomainForwarders(
  config: MailApiConfig,
  domain: string
): Promise<{ ok: boolean; forwarders: LiveForwarder[]; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  const res = await domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/forwarders`,
    'GET'
  );

  if (!res.ok) {
    return { ok: false, forwarders: [], error: res.error };
  }

  const rawList = Array.isArray(res.data)
    ? res.data
    : res.data && typeof res.data === 'object'
      ? ((res.data as Record<string, unknown>).forwarders ??
          (res.data as Record<string, unknown>).data ??
          (res.data as Record<string, unknown>).list ??
          [])
      : [];

  const forwarders: LiveForwarder[] = [];

  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawAlias =
        (typeof obj.alias === 'string' && obj.alias) ||
        (typeof obj.user === 'string' && obj.user) ||
        (typeof obj.source === 'string' && obj.source) ||
        '';
      if (!rawAlias) continue;
      const clean = rawAlias.trim().toLowerCase();
      const user = clean.includes('@') ? clean.split('@')[0] : clean;
      const dest = Array.isArray(obj.destinations)
        ? obj.destinations.filter((d): d is string => typeof d === 'string').join(', ')
        : typeof obj.destination === 'string'
          ? obj.destination
          : typeof obj.email === 'string'
            ? obj.email
            : 'Configured';

      forwarders.push({
        user,
        email: clean.includes('@') ? clean : `${user}@${cleanDomain}`,
        destination: dest,
      });
    }
  }

  forwarders.sort((a, b) => a.email.localeCompare(b.email));
  return { ok: true, forwarders };
}

export async function createDomainForwarder(
  config: MailApiConfig,
  domain: string,
  user: string,
  destination: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  return domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/forwarders`,
    'POST',
    {
      alias: user.trim().toLowerCase(),
      destinations: [destination.trim().toLowerCase()],
    }
  );
}

export async function deleteDomainForwarder(
  config: MailApiConfig,
  domain: string,
  user: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  const cleanUser = user.trim().toLowerCase();
  return domainScopedRequest(
    config,
    cleanDomain,
    `/domains/${encodeURIComponent(cleanDomain)}/forwarders/${encodeURIComponent(cleanUser)}`,
    'DELETE'
  );
}
