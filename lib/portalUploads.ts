export const MAX_PORTAL_ATTACHMENT_COUNT = 10;
export const MAX_PORTAL_ATTACHMENT_BYTES = 1 * 1024 * 1024; // 1 MB per photo/file

export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_FILE_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/svg+xml',
] as const;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  ...ALLOWED_PHOTO_MIME_TYPES,
  ...ALLOWED_FILE_MIME_TYPES,
] as const;

export const ALLOWED_PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const ALLOWED_FILE_EXTENSIONS = ['.pdf', '.txt', '.csv', '.doc', '.docx', '.svg'] as const;
export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  ...ALLOWED_PHOTO_EXTENSIONS,
  ...ALLOWED_FILE_EXTENSIONS,
] as const;

export const PORTAL_UPLOAD_ACCEPT = [
  ...ALLOWED_PHOTO_EXTENSIONS,
  ...ALLOWED_FILE_EXTENSIONS,
  ...ALLOWED_ATTACHMENT_MIME_TYPES,
].join(',');

export function getFileExtension(filename: string): string {
  const clean = (filename || '').trim().toLowerCase();
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot) : '';
}

export function isPhotoFile(filename: string, mimeType?: string): boolean {
  const ext = getFileExtension(filename);
  const mime = (mimeType || '').toLowerCase();
  return (
    (ALLOWED_PHOTO_EXTENSIONS as readonly string[]).includes(ext) ||
    (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(mime)
  );
}

export function sanitizeAttachmentFilename(filename: string): string {
  const base = (filename || 'attachment')
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return (base || 'attachment').slice(0, 120);
}

export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validatePortalAttachment(file: {
  name: string;
  size: number;
  type?: string;
}): { valid: true; kind: 'photo' | 'file' } | { valid: false; error: string } {
  const ext = getFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  const isAllowedPhotoExt = (ALLOWED_PHOTO_EXTENSIONS as readonly string[]).includes(ext);
  const isAllowedFileExt = (ALLOWED_FILE_EXTENSIONS as readonly string[]).includes(ext);
  const isAllowedPhotoMime = (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(mime);
  const isAllowedFileMime = (ALLOWED_FILE_MIME_TYPES as readonly string[]).includes(mime);

  // Reject unsupported image formats explicitly (e.g. HEIC, BMP, TIFF, GIF)
  if (mime.startsWith('image/') && !isAllowedPhotoMime && mime !== 'image/svg+xml') {
    return {
      valid: false,
      error: `"${file.name}" has an unsupported photo format. Allowed photo formats: JPG, PNG, WEBP.`,
    };
  }

  const isValidPhoto = isAllowedPhotoExt && (!mime || isAllowedPhotoMime);
  const isValidDoc = isAllowedFileExt && (!mime || isAllowedFileMime || mime === 'application/octet-stream');

  if (!isValidPhoto && !isValidDoc) {
    return {
      valid: false,
      error: `"${file.name}" is not a supported format. Allowed: JPG, PNG, WEBP photos or PDF, DOC, DOCX, TXT, CSV, SVG files.`,
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: `"${file.name}" is empty.` };
  }

  if (file.size > MAX_PORTAL_ATTACHMENT_BYTES) {
    return {
      valid: false,
      error: `"${file.name}" (${formatAttachmentSize(file.size)}) exceeds the 1 MB per-file limit.`,
    };
  }

  return { valid: true, kind: isValidPhoto ? 'photo' : 'file' };
}
