import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import type { HostingAccount } from '@/lib/hostingUtils';
import {
  resolveRepoForAccount,
  fetchRepoZipBackup,
} from '@/lib/repoFilesClient';

/**
 * Streams a 1-click full website ZIP backup archive to an authenticated client.
 * Completely white-labeled (client never sees upstream source repository details).
 */
export async function GET(request: Request) {
  try {
    const session = await requireClientSession();
    const { searchParams } = new URL(request.url);
    const hostingId = (searchParams.get('hostingId') || '').trim();

    if (!hostingId) {
      return NextResponse.json({ error: 'Missing hostingId parameter.' }, { status: 400 });
    }

    const doc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Hosting account not found.' }, { status: 404 });
    }

    const data = doc.data() as Omit<HostingAccount, 'id'>;
    const ownerEmail = (data.customerEmail || '').trim().toLowerCase();
    if (ownerEmail !== session.email || data.portalEnabled === false) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 403 });
    }

    const repo = await resolveRepoForAccount(data);
    if (!repo) {
      return NextResponse.json(
        { error: 'Instant backup archive is not configured for this account yet.' },
        { status: 404 }
      );
    }

    const zipRes = await fetchRepoZipBackup(repo);
    if (!zipRes.ok) {
      return NextResponse.json({ error: zipRes.error }, { status: zipRes.status });
    }

    const dateStamp = new Date().toISOString().split('T')[0];
    const safeDomain = (data.domain || 'website').replace(/[^a-z0-9.-]/gi, '-').toLowerCase();
    const filename = `${safeDomain}-backup-${dateStamp}.zip`;

    return new NextResponse(zipRes.response.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('backup route error:', err);
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
}
