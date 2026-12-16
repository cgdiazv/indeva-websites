'use client';

import { useState, useEffect, useRef, useTransition } from 'react';
import Link from 'next/link';
import type { ClientHostingAccount } from '@/lib/hostingUtils';
import type { ClientPaymentRecord } from '@/lib/clientSession';
import type { SiteLiveTelemetry } from '@/lib/siteStatusClient';
import {
  formatAttachmentSize,
  getFileExtension,
  MAX_PORTAL_ATTACHMENT_COUNT,
  PORTAL_UPLOAD_ACCEPT,
  validatePortalAttachment,
} from '@/lib/portalUploads';
import { clientLogout } from '@/app/actions/clientAuth';
import {
  createClientRenewalCheckout,
  submitClientSupportRequest,
  type PortalRequestCategory,
} from '@/app/actions/clientPortal';
import { getClientSiteTelemetry } from '@/app/actions/clientEmail';
import PortalEmailManager from '@/components/portal/PortalEmailManager';
import PortalFilesExplorer from '@/components/portal/PortalFilesExplorer';
import { ArrowUpRight, LoadingSpinner } from '@/components/icons/ArrowIcons';

interface ClientPortalViewProps {
  clientEmail: string;
  accounts: ClientHostingAccount[];
  payments: ClientPaymentRecord[];
  defaultMailServer: string;
}

type PortalTab = 'overview' | 'email' | 'files' | 'billing' | 'requests';

interface SelectedRequestFile {
  id: string;
  file: File;
  kind: 'photo' | 'file';
  previewUrl: string | null;
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getDaysUntilRenewal(dateStr?: string): number | null {
  if (!dateStr) return null;
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const target = new Date(normalized);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function getStatusBadge(status: ClientHostingAccount['status']) {
  switch (status) {
    case 'active':
      return null;
    case 'pending_renewal':
      return {
        label: 'Renewal Coming Up',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'overdue':
      return {
        label: 'Renewal Past Due',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'suspended':
      return {
        label: 'Suspended',
        className: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
      };
  }
}

export default function ClientPortalView({
  clientEmail,
  accounts,
  payments,
  defaultMailServer,
}: ClientPortalViewProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || '');
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [isLoggingOut, startLogout] = useTransition();
  const [isRenewing, setIsRenewing] = useState(false);
  const [renewError, setRenewError] = useState('');

  // Live White-Labeled Cloud Telemetry
  const [telemetryState, setTelemetryState] = useState<{
    accountId: string;
    data: SiteLiveTelemetry;
  } | null>(null);

  // Support / Request Change Form State
  const [reqCategory, setReqCategory] = useState<PortalRequestCategory>('Website Content Update');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [reqFiles, setReqFiles] = useState<SelectedRequestFile[]>([]);
  const [reqFileError, setReqFileError] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [isSendingReq, setIsSendingReq] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reqFilesRef = useRef<SelectedRequestFile[]>([]);

  useEffect(() => {
    reqFilesRef.current = reqFiles;
  }, [reqFiles]);

  useEffect(() => {
    return () => {
      for (const item of reqFilesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const activeAccount =
    accounts.find((acc) => acc.id === selectedAccountId) || accounts[0] || null;

  // Fetch live deployment & SSL telemetry for the active domain when configured
  useEffect(() => {
    let cancelled = false;
    if (!activeAccount || !activeAccount.hasCloudTelemetry) {
      return;
    }

    const targetId = activeAccount.id;
    getClientSiteTelemetry(targetId).then((res) => {
      if (!cancelled && res.success) {
        setTelemetryState({ accountId: targetId, data: res.telemetry });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeAccount]);

  const telemetry =
    activeAccount && telemetryState?.accountId === activeAccount.id
      ? telemetryState.data
      : null;

  const jumpToRequest = (category: PortalRequestCategory, prefillSubject = '') => {
    setReqCategory(category);
    setReqSubject(prefillSubject);
    setReqFeedback(null);
    setActiveTab('requests');
  };

  const handleRenewCheckout = async () => {
    if (!activeAccount || isRenewing) return;
    setIsRenewing(true);
    setRenewError('');
    try {
      const res = await createClientRenewalCheckout(activeAccount.id);
      if (res.success && res.url) {
        window.location.href = res.url;
        return;
      }
      setRenewError(res.error || 'Unable to start renewal checkout.');
    } catch {
      setRenewError('Network error while starting checkout. Please try again.');
    } finally {
      setIsRenewing(false);
    }
  };

  const addRequestFiles = (incoming: FileList | File[]) => {
    const fileArray = Array.from(incoming || []);
    if (fileArray.length === 0) return;

    setReqFileError(null);
    const errors: string[] = [];

    setReqFiles((prev) => {
      const next = [...prev];
      for (const file of fileArray) {
        if (next.length >= MAX_PORTAL_ATTACHMENT_COUNT) {
          errors.push(
            `Maximum of ${MAX_PORTAL_ATTACHMENT_COUNT} photos/files per request reached.`
          );
          break;
        }

        const isDuplicate = next.some(
          (item) =>
            item.file.name === file.name &&
            item.file.size === file.size &&
            item.file.lastModified === file.lastModified
        );
        if (isDuplicate) continue;

        const check = validatePortalAttachment({
          name: file.name,
          size: file.size,
          type: file.type,
        });
        if (!check.valid) {
          errors.push(check.error);
          continue;
        }

        next.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          kind: check.kind,
          previewUrl: check.kind === 'photo' ? URL.createObjectURL(file) : null,
        });
      }
      return next;
    });

    if (errors.length > 0) {
      setReqFileError(errors.join(' '));
    }
  };

  const removeRequestFile = (id: string) => {
    setReqFileError(null);
    setReqFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearRequestFiles = () => {
    setReqFiles((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || isSendingReq) return;
    setIsSendingReq(true);
    setReqFeedback(null);
    setReqFileError(null);
    setUploadProgressText('');

    try {
      const uploadIds: string[] = [];

      for (let i = 0; i < reqFiles.length; i++) {
        const item = reqFiles[i];
        setUploadProgressText(`Uploading file ${i + 1} of ${reqFiles.length}...`);

        const formData = new FormData();
        formData.append('hostingId', activeAccount.id);
        formData.append('file', item.file);

        const uploadRes = await fetch('/api/portal/request-upload', {
          method: 'POST',
          body: formData,
        });
        const uploadJson = await uploadRes.json().catch(() => ({}));

        if (!uploadRes.ok || !uploadJson.success || !uploadJson.uploadId) {
          setReqFeedback({
            type: 'error',
            text:
              uploadJson.error ||
              `Failed to upload "${item.file.name}". Please check the format and 1 MB size limit.`,
          });
          return;
        }

        uploadIds.push(uploadJson.uploadId);
      }

      setUploadProgressText(reqFiles.length > 0 ? 'Sending request & attachments...' : '');

      const res = await submitClientSupportRequest({
        hostingId: activeAccount.id,
        category: reqCategory,
        subject: reqSubject,
        details: reqDetails,
        uploadIds,
      });

      if (res.success) {
        const fileNote =
          uploadIds.length > 0
            ? ` with ${uploadIds.length} attached ${uploadIds.length === 1 ? 'file' : 'files'}`
            : '';
        setReqFeedback({
          type: 'success',
          text: `Your request${fileNote} has been sent to our engineering team. We sent a confirmation copy to your email and typically respond within 1 business day.`,
        });
        setReqSubject('');
        setReqDetails('');
        clearRequestFiles();
      } else {
        setReqFeedback({
          type: 'error',
          text: res.error || 'Could not submit your request. Please try again.',
        });
      }
    } catch {
      setReqFeedback({
        type: 'error',
        text: 'Unexpected error while submitting your request. Please email web@indevasa.com.',
      });
    } finally {
      setIsSendingReq(false);
      setUploadProgressText('');
    }
  };

  const effectiveMailServer = activeAccount?.mailServer || defaultMailServer;
  const effectiveWebmailUrl = 'https://panel.indevasa.com';
  const daysLeft = getDaysUntilRenewal(activeAccount?.renewalDate);
  const statusBadge = activeAccount ? getStatusBadge(activeAccount.status) : null;
  const firstName = activeAccount?.customerName?.split(' ')[0] || 'Welcome';
  const vaultItems = activeAccount?.vaultItems || [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-[#ff8f26] selection:text-white flex flex-col">
      {/* Top Portal Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-full overflow-hidden bg-[#ff8f26] flex items-center justify-center shadow-xs flex-shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-indeva.png"
                  alt="Indeva Websites"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-lg font-bold tracking-tight text-slate-900 group-hover:text-[#ff8f26] transition-colors">
                  indeva
                </span>
                <span className="text-[10px] font-mono tracking-wider text-slate-400 uppercase">
                  Client Portal
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200/70">
              {clientEmail}
            </span>
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={() => startLogout(() => clientLogout())}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isLoggingOut ? 'Signing out...' : 'Sign Out'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {!activeAccount ? (
          <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/80 shadow-sm text-center max-w-xl mx-auto space-y-4">
            <h1 className="text-2xl font-extrabold text-slate-900">
              No Active Hosting Accounts Found
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              We couldn&apos;t find an active Indeva hosting account linked to{' '}
              <span className="font-semibold text-slate-900">{clientEmail}</span>. If your website
              is registered under another email address, contact our team and we&apos;ll connect it
              right away.
            </p>
            <div className="pt-2">
              <a
                href="mailto:web@indevasa.com"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors"
              >
                <span>Contact web@indevasa.com</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Welcome & Domain Selector */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  Managed Hosting &amp; Email Hub
                </span>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 mt-1">
                  Welcome back, {firstName}.
                </h1>
              </div>

              {accounts.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-slate-400 uppercase mr-1">Website:</span>
                  {accounts.map((acc) => {
                    const isSelected = acc.id === activeAccount.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setSelectedAccountId(acc.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[#0C1322] text-white border-[#0C1322] shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                        }`}
                      >
                        {acc.domain}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Horizontal Tab Bar */}
            <div className="border-b border-slate-200">
              <nav
                aria-label="Client portal sections"
                role="tablist"
                className="flex items-center gap-4 sm:gap-7 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {(
                  [
                    { id: 'overview', label: 'Website & Hosting' },
                    { id: 'email', label: 'Email & Webmail' },
                    {
                      id: 'files',
                      label: vaultItems.length > 0 ? `Files & Assets (${vaultItems.length})` : 'Files & Assets',
                    },
                    { id: 'billing', label: 'Billing & Renewals' },
                    { id: 'requests', label: 'Request Changes' },
                  ] as { id: PortalTab; label: string }[]
                ).map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative py-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? 'text-[#ff8f26]'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                      <span
                        className={`absolute bottom-0 left-0 right-0 h-0.5 transition-colors ${
                          isActive ? 'bg-[#ff8f26]' : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* TAB 1: WEBSITE & HOSTING OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Dark Hero Banner (matching Email, Files, and Billing headers) */}
                <div className="bg-[#0C1322] text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      {statusBadge && (
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      )}
                      <span className="text-xs font-mono uppercase tracking-wider text-[#ff8f26]">
                        {activeAccount.planName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-mono">
                        {activeAccount.domain}
                      </h2>
                      <a
                        href={`https://${activeAccount.domain.replace(/^https?:\/\//, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff8f26] hover:text-orange-300 bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-lg border border-white/15 transition-colors"
                      >
                        <span>Visit Live Site</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <p className="text-sm text-slate-300">
                      Next renewal:{' '}
                      <strong className="text-white">
                        {formatDate(activeAccount.renewalDate)}
                      </strong>
                      {daysLeft !== null && (
                        <span
                          className={`ml-2 text-xs font-mono ${
                            daysLeft < 0 ? 'text-rose-400' : 'text-slate-400'
                          }`}
                        >
                          (
                          {daysLeft > 0
                            ? `in ${daysLeft} days`
                            : daysLeft === 0
                              ? 'due today'
                              : `${Math.abs(daysLeft)} days overdue`}
                          )
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto flex-shrink-0">
                    <a
                      href={effectiveWebmailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all"
                    >
                      <span>Open Webmail</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => jumpToRequest('Website Content Update')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
                    >
                      <span>Request Site Update</span>
                    </button>
                  </div>
                </div>

                {/* Unified Infrastructure & Ownership Body */}
                <section
                  aria-label="Managed infrastructure and ownership"
                  className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden"
                >
                  {/* Infrastructure Spec Strip (Hairline-Divided) */}
                  <div className="bg-slate-200/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px">
                    <div className="bg-[#FAFBFD] p-6 sm:p-7 space-y-2">
                      <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        Cloud Hosting
                      </span>
                      <div className="text-[15px] font-bold text-slate-900">
                        {telemetry?.configured
                          ? telemetry.status === 'updating'
                            ? 'Publishing Update'
                            : telemetry.status === 'attention'
                              ? 'Check Required'
                              : 'Global Edge · Operational'
                          : 'Global Edge CDN'}
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Hosted on global enterprise cloud infrastructure for sub-second load speed
                        and high uptime.
                      </p>
                    </div>

                    <div className="bg-[#FAFBFD] p-6 sm:p-7 space-y-2">
                      <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        SSL &amp; Domain DNS
                      </span>
                      <div
                        className={`inline-flex items-center gap-2 text-[15px] font-bold ${
                          telemetry?.configured && !telemetry.sslActive
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${
                            telemetry?.configured && !telemetry.sslActive
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                        />
                        <span>
                          {telemetry?.configured && !telemetry.sslActive
                            ? 'Verification Pending'
                            : 'HTTPS Auto-Renewed'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Always-on TLS/SSL encryption and DNS routing managed automatically with zero
                        manual renewals.
                      </p>
                    </div>

                    <div className="bg-[#FAFBFD] p-6 sm:p-7 space-y-2">
                      <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        Business Email
                      </span>
                      <div className="text-[15px] font-bold text-slate-900">Managed Cloud Mail</div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Dedicated email delivery with Webmail, IMAP, SMTP, and 1-click Apple setup.
                      </p>
                    </div>

                    <div className="bg-[#FAFBFD] p-6 sm:p-7 space-y-2">
                      <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        Files &amp; Backups
                      </span>
                      <div className="text-[15px] font-bold text-slate-900">Version Controlled</div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Every release is archived and backed up safely—eliminating fragile cPanel
                        file breaks.
                      </p>
                    </div>
                  </div>

                  {/* Plain-English cPanel / File Ownership Note */}
                  <div className="border-t border-slate-200/80 bg-white p-6 sm:p-8 lg:p-9 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="border-l-2 border-[#ff8f26] pl-4 sm:pl-5 max-w-2xl space-y-1.5">
                      <span className="block text-[11px] font-mono uppercase tracking-wider text-[#ff8f26] font-semibold">
                        Modern Cloud Architecture · 100% Ownership
                      </span>
                      <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                        Looking for cPanel or your website files?
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Your website runs on modern cloud edge infrastructure rather than legacy
                        shared cPanel servers—making it faster, automatically backed up, and immune
                        to common plugin/FTP hacks. You always retain 100% ownership of your domain,
                        code, and assets, and can access shared files or request a full backup
                        export anytime.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('files')}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-[#0C1322] hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <span>Open Files &amp; Assets</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: EMAIL & WEBMAIL (PHASE 2 LIVE MANAGER) */}
            {activeTab === 'email' && (
              <PortalEmailManager
                key={activeAccount.id}
                account={activeAccount}
                effectiveMailServer={effectiveMailServer}
                onRequestEmailHelp={() =>
                  jumpToRequest(
                    'Email Account / Password Reset',
                    `Email account / password assistance for ${activeAccount.domain}`
                  )
                }
              />
            )}

            {/* TAB 3: FILES & ASSETS VAULT + LIVE FILE EXPLORER */}
            {activeTab === 'files' && (
              <PortalFilesExplorer
                key={activeAccount.id}
                account={activeAccount}
                onRequestBackupHelp={() =>
                  jumpToRequest(
                    'Website Backup / Source Export',
                    `Request latest website backup archive for ${activeAccount.domain}`
                  )
                }
              />
            )}

            {/* TAB 4: BILLING & RENEWALS */}
            {activeTab === 'billing' && (
              <div className="space-y-6">
                <div className="bg-[#0C1322] text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-xl">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#ff8f26]">
                      Active Hosting Subscription
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {activeAccount.planName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300 pt-1">
                      <span>
                        Rate:{' '}
                        <strong className="text-white">
                          ${activeAccount.amount.toFixed(2)} USD
                        </strong>{' '}
                        / {activeAccount.billingCycle}
                      </span>
                      <span>
                        Started:{' '}
                        <strong className="text-white">
                          {formatDate(activeAccount.startDate)}
                        </strong>
                      </span>
                      <span>
                        Next renewal:{' '}
                        <strong className="text-[#ff8f26]">
                          {formatDate(activeAccount.renewalDate)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-stretch sm:items-start md:items-end gap-2 w-full md:w-auto flex-shrink-0">
                    <button
                      type="button"
                      disabled={isRenewing}
                      onClick={handleRenewCheckout}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all cursor-pointer disabled:opacity-70"
                    >
                      {isRenewing ? (
                        <>
                          <LoadingSpinner className="w-4 h-4 text-white" />
                          <span>Opening Secure Checkout...</span>
                        </>
                      ) : (
                        <>
                          <span>Renew Now (${activeAccount.amount.toFixed(2)})</span>
                          <ArrowUpRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <span className="text-[11px] text-slate-400">
                      Secured by Stripe · Instant receipt &amp; +1 year renewal
                    </span>
                    {renewError && <p className="text-xs text-rose-400">{renewError}</p>}
                  </div>
                </div>

                {/* Past Payments Table */}
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Payment History</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Recent payments recorded for your account.
                    </p>
                  </div>

                  {payments.length === 0 ? (
                    <p className="text-sm text-slate-500 py-4">
                      No payment records are listed yet. Need an invoice copy? Email{' '}
                      <a href="mailto:web@indevasa.com" className="text-[#ff8f26] hover:underline">
                        web@indevasa.com
                      </a>
                      .
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs sm:text-sm border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            <th className="py-3 pr-4">Date</th>
                            <th className="py-3 pr-4">Description</th>
                            <th className="py-3 pr-4">Method</th>
                            <th className="py-3 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {payments.map((payment) => (
                            <tr key={payment.id} className="hover:bg-slate-50/70">
                              <td className="py-3.5 pr-4 font-mono text-slate-600 whitespace-nowrap">
                                {formatDate(payment.date)}
                              </td>
                              <td className="py-3.5 pr-4 font-medium text-slate-900">
                                {payment.description}
                              </td>
                              <td className="py-3.5 pr-4 text-slate-500">{payment.method}</td>
                              <td className="py-3.5 text-right font-semibold text-slate-950 whitespace-nowrap">
                                ${payment.amount.toFixed(2)} USD
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: REQUEST CHANGES & SUPPORT */}
            {activeTab === 'requests' && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm max-w-3xl">
                <div className="space-y-1 mb-6">
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-950">
                    Request a Change, Email Setup, or Backup
                  </h2>
                  <p className="text-sm text-slate-500">
                    Send your request directly to our engineering team for{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {activeAccount.domain}
                    </span>
                    .
                  </p>
                </div>

                {reqFeedback && (
                  <div
                    role="alert"
                    className={`mb-5 p-4 rounded-xl text-xs sm:text-sm border ${
                      reqFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {reqFeedback.text}
                  </div>
                )}

                <form onSubmit={handleRequestSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="req-category"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Request Type
                    </label>
                    <select
                      id="req-category"
                      value={reqCategory}
                      onChange={(e) => setReqCategory(e.target.value as PortalRequestCategory)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26]"
                    >
                      <option value="Website Content Update">
                        Website Content Update (Text / Photos)
                      </option>
                      <option value="Email Account / Password Reset">
                        Email Account / Password Reset
                      </option>
                      <option value="Website Backup / Source Export">
                        Website Backup / Source Files Export
                      </option>
                      <option value="DNS / Domain Change">DNS / Domain Record Change</option>
                      <option value="Billing / General Support">Billing / General Support</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="req-subject"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Short Summary (optional)
                    </label>
                    <input
                      id="req-subject"
                      type="text"
                      value={reqSubject}
                      onChange={(e) => setReqSubject(e.target.value)}
                      placeholder="e.g. Update homepage phone number, request logo files..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="req-details"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Details *
                    </label>
                    <textarea
                      id="req-details"
                      required
                      rows={4}
                      value={reqDetails}
                      onChange={(e) => setReqDetails(e.target.value)}
                      placeholder="Tell us exactly what you need updated, added, or exported..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26]"
                    />
                  </div>

                  {/* Photos & Files Upload */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="req-files"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Photos &amp; Files (optional)
                      </label>
                      <span className="text-[11px] font-mono text-slate-400">
                        {reqFiles.length} / {MAX_PORTAL_ATTACHMENT_COUNT} attached
                        {reqFiles.length > 0 &&
                          ` · ${formatAttachmentSize(
                            reqFiles.reduce((sum, item) => sum + item.file.size, 0)
                          )}`}
                      </span>
                    </div>

                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!isDraggingFiles) setIsDraggingFiles(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        setIsDraggingFiles(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingFiles(false);
                        if (e.dataTransfer.files?.length) {
                          addRequestFiles(e.dataTransfer.files);
                        }
                      }}
                      className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                        isDraggingFiles
                          ? 'border-[#ff8f26] bg-orange-50/50'
                          : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        id="req-files"
                        type="file"
                        multiple
                        accept={PORTAL_UPLOAD_ACCEPT}
                        disabled={isSendingReq || reqFiles.length >= MAX_PORTAL_ATTACHMENT_COUNT}
                        onChange={(e) => {
                          if (e.target.files?.length) {
                            addRequestFiles(e.target.files);
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />

                      <div className="flex flex-col items-center gap-2">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-500">
                          <svg
                            className="w-5 h-5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={1.8}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                            />
                          </svg>
                        </div>

                        <div className="space-y-0.5">
                          <p className="text-xs sm:text-sm font-semibold text-slate-700">
                            Drag &amp; drop photos or files here, or{' '}
                            <button
                              type="button"
                              disabled={
                                isSendingReq || reqFiles.length >= MAX_PORTAL_ATTACHMENT_COUNT
                              }
                              onClick={() => fileInputRef.current?.click()}
                              className="text-[#ff8f26] hover:text-[#e57b18] underline cursor-pointer disabled:opacity-50"
                            >
                              browse your device
                            </button>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Photos: JPG, PNG, WEBP · Files: PDF, DOC, DOCX, TXT, CSV, SVG ·{' '}
                            <strong className="text-slate-700">Max 1 MB each</strong> · Up to{' '}
                            <strong className="text-slate-700">
                              {MAX_PORTAL_ATTACHMENT_COUNT} per request
                            </strong>
                          </p>
                        </div>
                      </div>
                    </div>

                    {reqFileError && (
                      <p role="alert" className="mt-2 text-xs text-rose-600 leading-relaxed">
                        {reqFileError}
                      </p>
                    )}

                    {reqFiles.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {reqFiles.map((item) => {
                          const extLabel =
                            getFileExtension(item.file.name).replace('.', '').toUpperCase() ||
                            'FILE';
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {item.previewUrl ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={item.previewUrl}
                                    alt={item.file.name}
                                    className="w-11 h-11 rounded-lg object-cover border border-slate-200 flex-shrink-0 bg-white"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-lg bg-white border border-slate-200 flex items-center justify-center flex-shrink-0">
                                    <span className="text-[10px] font-mono font-bold text-[#ff8f26]">
                                      {extLabel}
                                    </span>
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-800 truncate">
                                    {item.file.name}
                                  </p>
                                  <p className="text-[11px] font-mono text-slate-400">
                                    {formatAttachmentSize(item.file.size)}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={isSendingReq}
                                onClick={() => removeRequestFile(item.id)}
                                aria-label={`Remove ${item.file.name}`}
                                className="px-2 py-1 rounded-lg text-xs font-semibold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer flex-shrink-0 disabled:opacity-50"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingReq}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                  >
                    {isSendingReq ? (
                      <>
                        <LoadingSpinner className="w-4 h-4 text-white" />
                        <span>{uploadProgressText || 'Sending Request...'}</span>
                      </>
                    ) : (
                      <span>Submit Request to Indeva</span>
                    )}
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </main>

      {/* Minimal Portal Footer */}
      <footer className="border-t border-slate-200/80 bg-white mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            © {new Date().getFullYear()} Indeva Websites · Managed Cloud Hosting &amp; Email
          </span>
          <span>
            Direct Support:{' '}
            <a href="mailto:web@indevasa.com" className="text-slate-600 hover:text-[#ff8f26]">
              web@indevasa.com
            </a>{' '}
            · (209) 286-6546
          </span>
        </div>
      </footer>
    </div>
  );
}
