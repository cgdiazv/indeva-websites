import 'server-only';

export interface SiteLiveTelemetry {
  configured: boolean;
  status: 'operational' | 'updating' | 'attention';
  lastPublishedAt: string | null;
  sslActive: boolean;
  dnsVerified: boolean;
}

/**
 * Fetches read-only production deployment & domain SSL status for a client's website.
 * All returned fields are strictly white-labeled (zero third-party host branding).
 */
export async function fetchSiteLiveTelemetry(
  cloudProjectId?: string,
  domain?: string
): Promise<SiteLiveTelemetry> {
  const token = (process.env.VERCEL_API_TOKEN || '').trim();
  const teamId = (process.env.VERCEL_TEAM_ID || '').trim();
  const projectId = (cloudProjectId || '').trim();
  const cleanDomain = (domain || '').trim().toLowerCase();

  if (!token || !projectId) {
    return {
      configured: false,
      status: 'operational',
      lastPublishedAt: null,
      sslActive: true,
      dnsVerified: true,
    };
  }

  const teamSuffix = teamId ? `&teamId=${encodeURIComponent(teamId)}` : '';
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  try {
    const deploymentUrl = `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(projectId)}&target=production&limit=1${teamSuffix}`;
    const domainUrl = cleanDomain
      ? `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(cleanDomain)}${teamId ? `?teamId=${encodeURIComponent(teamId)}` : ''}`
      : null;

    const [deployRes, domainRes] = await Promise.all([
      fetch(deploymentUrl, {
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      }),
      domainUrl
        ? fetch(domainUrl, {
            headers,
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
          })
        : Promise.resolve(null),
    ]);

    let status: SiteLiveTelemetry['status'] = 'operational';
    let lastPublishedAt: string | null = null;

    if (deployRes.ok) {
      const deployJson = (await deployRes.json()) as {
        deployments?: Array<{ state?: string; ready?: number; createdAt?: number }>;
      };
      const latest = deployJson.deployments?.[0];
      if (latest) {
        const ts = latest.ready || latest.createdAt;
        if (typeof ts === 'number' && Number.isFinite(ts)) {
          lastPublishedAt = new Date(ts).toISOString();
        }
        const state = (latest.state || '').toUpperCase();
        if (state === 'BUILDING' || state === 'INITIALIZING' || state === 'QUEUED') {
          status = 'updating';
        } else if (state === 'ERROR' || state === 'CANCELED') {
          status = 'attention';
        } else {
          status = 'operational';
        }
      }
    }

    let dnsVerified = true;
    let sslActive = true;
    if (domainRes && domainRes.ok) {
      const domainJson = (await domainRes.json()) as { verified?: boolean };
      if (typeof domainJson.verified === 'boolean') {
        dnsVerified = domainJson.verified;
        sslActive = domainJson.verified;
      }
    }

    return {
      configured: true,
      status,
      lastPublishedAt,
      sslActive,
      dnsVerified,
    };
  } catch (error) {
    console.error('fetchSiteLiveTelemetry failed:', error);
    return {
      configured: false,
      status: 'operational',
      lastPublishedAt: null,
      sslActive: true,
      dnsVerified: true,
    };
  }
}
