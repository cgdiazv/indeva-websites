import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireClientSession } from '@/lib/clientSession';
import type { HostingAccount } from '@/lib/hostingUtils';
import {
  MAX_PORTAL_ATTACHMENT_BYTES,
  sanitizeAttachmentFilename,
  validatePortalAttachment,
} from '@/lib/portalUploads';

export const dynamic = 'force-dynamic';

const CHUNK_SIZE_BYTES = 650 * 1024; // Safely under Firestore's 1 MiB document limit
const UPLOAD_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function hasValidPhotoSignature(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  // JPEG: FF D8 FF
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  // WEBP: RIFF....WEBP
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  return isJpeg || isPng || isWebp;
}

export async function POST(request: Request) {
  try {
    let session;
    try {
      session = await requireClientSession();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Please sign in to your Client Portal again.' },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const hostingId = String(formData.get('hostingId') || '').trim();
    const file = formData.get('file');

    if (!hostingId || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: 'Missing hosting account or file.' },
        { status: 400 }
      );
    }

    const hostingDoc = await db.collection('hosting_accounts').doc(hostingId).get();
    if (!hostingDoc.exists) {
      return NextResponse.json(
        { success: false, error: 'Selected hosting account was not found.' },
        { status: 404 }
      );
    }

    const hostingData = hostingDoc.data() as Omit<HostingAccount, 'id'>;
    const ownerEmail = (hostingData.customerEmail || '').trim().toLowerCase();
    if (ownerEmail !== session.email || hostingData.portalEnabled === false) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized hosting account selection.' },
        { status: 403 }
      );
    }

    const validation = validatePortalAttachment({
      name: file.name,
      size: file.size,
      type: file.type,
    });

    if (!validation.valid) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length === 0 || buffer.length > MAX_PORTAL_ATTACHMENT_BYTES) {
      return NextResponse.json(
        { success: false, error: 'Each file or photo must be 1 MB or smaller.' },
        { status: 400 }
      );
    }

    if (validation.kind === 'photo' && !hasValidPhotoSignature(buffer)) {
      return NextResponse.json(
        {
          success: false,
          error: `"${file.name}" does not appear to be a valid JPG, PNG, or WEBP image.`,
        },
        { status: 400 }
      );
    }

    const uploadId = `upl_${Date.now().toString(36)}_${randomBytes(10).toString('hex')}`;
    const filename = sanitizeAttachmentFilename(file.name);
    const contentType = file.type || 'application/octet-stream';
    const chunkCount = Math.ceil(buffer.length / CHUNK_SIZE_BYTES);
    const now = Date.now();

    const uploadRef = db.collection('_portal_request_uploads').doc(uploadId);
    const batch = db.batch();

    batch.set(uploadRef, {
      ownerEmail: session.email,
      hostingId,
      filename,
      contentType,
      size: buffer.length,
      kind: validation.kind,
      chunkCount,
      createdAt: now,
      expiresAt: now + UPLOAD_TTL_MS,
    });

    for (let i = 0; i < chunkCount; i++) {
      const start = i * CHUNK_SIZE_BYTES;
      const end = Math.min(start + CHUNK_SIZE_BYTES, buffer.length);
      const chunkBuf = Buffer.from(buffer.subarray(start, end));
      batch.set(uploadRef.collection('chunks').doc(String(i)), {
        index: i,
        data: chunkBuf,
      });
    }

    await batch.commit();

    return NextResponse.json({
      success: true,
      uploadId,
      filename,
      contentType,
      size: buffer.length,
      kind: validation.kind,
    });
  } catch (error) {
    console.error('Portal request file upload error:', error);
    return NextResponse.json(
      { success: false, error: 'Could not upload file right now. Please try again.' },
      { status: 500 }
    );
  }
}
