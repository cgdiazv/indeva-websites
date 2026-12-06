import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import type { HostingAccount } from '@/lib/hostingUtils';
import {
  resolveRepoForAccount,
  fetchRepoFileForDownload,
} from '@/lib/repoFilesClient';

/**
 * Streams an individual non-sensitive website file to an authenticated client.
 */
export async function GET(request: Request) {
  try {
    const session = await requireClientSession();
    const { searchParams } = new URL(request.url);
    const hostingId = (searchParams.get('hostingId') || '').trim();
    const filePath = (searchParams.get('path') || '').trim();

    if (!hostingId || !filePath) {
      return NextResponse.json({ error: 'Missing required parameters.' }, { status: 400 });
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
      return NextResponse.json({ error: 'Website file archive is not linked yet.' }, { status: 404 });
    }

    const fileRes = await fetchRepoFileForDownload(repo, filePath);
    if (!fileRes.ok) {
      return NextResponse.json({ error: fileRes.error }, { status: fileRes.status });
    }

    const safeFileName = fileRes.fileName.replace(/["\\\r\n]/g, '_');
    const contentType =
      fileRes.response.headers.get('content-type') || 'application/octet-stream';

    return new NextResponse(fileRes.response.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${safeFileName}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('file-download route error:', err);
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
}
