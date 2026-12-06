export type VaultItemCategory =
  | 'Website Backup'
  | 'Brand Assets'
  | 'Invoice / Document'
  | 'Other';

export interface ClientVaultItem {
  id: string;
  title: string;
  category: VaultItemCategory;
  url: string;
  addedAt: string;
  notes?: string;
}

export interface HostingAccount {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  domain: string;
  planName: string;
  amount: number;
  billingCycle: 'annual' | 'monthly' | 'biannual';
  startDate: string;
  renewalDate: string;
  status: 'active' | 'pending_renewal' | 'overdue' | 'suspended' | 'cancelled';
  notes?: string;
  autoRenew?: boolean;
  lastReminderSentAt?: string;
  welcomeEmailSentAt?: string;
  stripePaymentUrl?: string;
  mailServer?: string;
  mailUsername?: string;
  webmailUrl?: string;
  emailAccounts?: string[];
  portalEnabled?: boolean;
  cloudProjectId?: string;
  githubRepo?: string;
  maxMailboxes?: number;
  vaultItems?: ClientVaultItem[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Sanitized client-facing hosting view (strictly excludes internal admin notes & provider IDs)
 */
export interface ClientHostingAccount {
  id: string;
  customerName: string;
  customerEmail: string;
  domain: string;
  planName: string;
  amount: number;
  billingCycle: 'annual' | 'monthly' | 'biannual';
  startDate: string;
  renewalDate: string;
  status: 'active' | 'pending_renewal' | 'overdue' | 'suspended' | 'cancelled';
  autoRenew?: boolean;
  mailServer?: string;
  webmailUrl?: string;
  emailAccounts?: string[];
  maxMailboxes?: number;
  vaultItems?: ClientVaultItem[];
  hasCloudTelemetry?: boolean;
  hasFileBrowser?: boolean;
}

/**
 * Helper to compute status dynamically based on renewal date if status is 'active' or 'pending_renewal'
 */
export function calculateRenewalStatus(
  renewalDateStr: string,
  currentStatus: HostingAccount['status'] = 'active'
): HostingAccount['status'] {
  if (currentStatus === 'suspended' || currentStatus === 'cancelled') {
    return currentStatus;
  }

  if (!renewalDateStr) return 'active';

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const renewalDate = new Date(renewalDateStr + (renewalDateStr.includes('T') ? '' : 'T00:00:00'));
  renewalDate.setHours(0, 0, 0, 0);

  const diffTime = renewalDate.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return 'overdue';
  } else if (diffDays <= 30) {
    return 'pending_renewal';
  }
  return 'active';
}
