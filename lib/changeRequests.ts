export type ChangeRequestStatus = 'new' | 'in_progress' | 'completed';

export interface ChangeRequestAttachmentMeta {
  filename: string;
  size: number;
  contentType: string;
}

export interface ClientChangeRequest {
  id: string;
  hostingId: string;
  customerName: string;
  customerEmail: string;
  domain: string;
  category: string;
  subject: string;
  details: string;
  attachments: ChangeRequestAttachmentMeta[];
  status: ChangeRequestStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  completionNotifiedAt?: string;
}
