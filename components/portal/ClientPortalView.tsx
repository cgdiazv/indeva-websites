'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import type { ClientHostingAccount } from '@/lib/hostingUtils';
import type { ClientPaymentRecord } from '@/lib/clientSession';
import { clientLogout } from '@/app/actions/clientAuth';
import {
  createClientRenewalCheckout,
  submitClientSupportRequest,
  type PortalRequestCategory,
} from '@/app/actions/clientPortal';
import { ArrowUpRight, LoadingSpinner } from '@/components/icons/ArrowIcons';

interface ClientPortalViewProps {
  clientEmail: string;
  accounts: ClientHostingAccount[];
  payments: ClientPaymentRecord[];
  defaultMailServer: string;
  defaultWebmailUrl: string;
}

type PortalTab = 'overview' | 'email' | 'billing' | 'requests';

function formatDate(dateStr?: string) {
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
  defaultWebmailUrl,
}: ClientPortalViewProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || '');
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isLoggingOut, startLogout] = useTransition();
  const [isRenewing, setIsRenewing] = useState(false);
  const [renewError, setRenewError] = useState('');

  // Support / Request Change Form State
  const [reqCategory, setReqCategory] = useState<PortalRequestCategory>('Website Content Update');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [isSendingReq, setIsSendingReq] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const activeAccount =
    accounts.find((acc) => acc.id === selectedAccountId) || accounts[0] || null;

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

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

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || isSendingReq) return;
    setIsSendingReq(true);
    setReqFeedback(null);

    try {
      const res = await submitClientSupportRequest({
        hostingId: activeAccount.id,
        category: reqCategory,
        subject: reqSubject,
        details: reqDetails,
      });

      if (res.success) {
        setReqFeedback({
          type: 'success',
          text: 'Your request has been sent to our engineering team. We sent a confirmation copy to your email and typically respond within 1 business day.',
        });
        setReqSubject('');
        setReqDetails('');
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
    }
  };

  const effectiveMailServer = activeAccount?.mailServer || defaultMailServer;
  const effectiveWebmailUrl = activeAccount?.webmailUrl || defaultWebmailUrl;
  const daysLeft = getDaysUntilRenewal(activeAccount?.renewalDate);
  const statusBadge = activeAccount ? getStatusBadge(activeAccount.status) : null;
  const firstName = activeAccount?.customerName?.split(' ')[0] || 'Welcome';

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
            <h1 className="text-2xl font-extrabold text-slate-900">No Active Hosting Accounts Found</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              We couldn&apos;t find an active Indeva hosting account linked to{' '}
              <span className="font-semibold text-slate-900">{clientEmail}</span>. If your website is
              registered under another email address, contact our team and we&apos;ll connect it right away.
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

            {/* Tab Switcher */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
              {(
                [
                  { id: 'overview', label: 'Website & Hosting' },
                  { id: 'email', label: 'Email & Webmail' },
                  { id: 'billing', label: 'Billing & Renewals' },
                  { id: 'requests', label: 'Request Changes & Files' },
                ] as { id: PortalTab; label: string }[]
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#ff8f26] text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: WEBSITE & HOSTING OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Primary Domain & Status Banner */}
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      {statusBadge && (
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      )}
                      <span className="text-xs font-mono text-slate-400">
                        {activeAccount.planName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 font-mono">
                        {activeAccount.domain}
                      </h2>
                      <a
                        href={`https://${activeAccount.domain.replace(/^https?:\/\//, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff8f26] hover:text-[#e57b18] bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-200/70 transition-colors"
                      >
                        <span>Visit Live Site</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <p className="text-sm text-slate-500">
                      Next renewal:{' '}
                      <strong className="text-slate-800">{formatDate(activeAccount.renewalDate)}</strong>
                      {daysLeft !== null && (
                        <span className="ml-2 text-xs font-mono text-slate-400">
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

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={effectiveWebmailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-xs transition-all"
                    >
                      <span>Open Webmail</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => jumpToRequest('Website Content Update')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Request Site Update</span>
                    </button>
                  </div>
                </div>

                {/* Infrastructure Feature Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Cloud Hosting
                    </span>
                    <div className="text-base font-bold text-slate-900">Global Edge CDN</div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Hosted on global enterprise cloud infrastructure for sub-second load speed and high uptime.
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      SSL Security
                    </span>
                    <div className="text-base font-bold text-emerald-700">HTTPS Auto-Renewed</div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Always-on TLS/SSL encryption managed automatically with zero manual renewals.
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Business Email
                    </span>
                    <div className="text-base font-bold text-slate-900">Managed Cloud Mail</div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Dedicated email delivery with Webmail, IMAP, and SMTP access on any device.
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Files &amp; Backups
                    </span>
                    <div className="text-base font-bold text-slate-900">Version Controlled</div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Every release is archived and backed up safely—eliminating fragile cPanel file breaks.
                    </p>
                  </div>
                </div>

                {/* Plain-English cPanel / File Ownership Assurance Card */}
                <div className="bg-[#0C1322] text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="max-w-2xl space-y-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#ff8f26]">
                      Modern Cloud Architecture · 100% Ownership
                    </span>
                    <h3 className="text-xl sm:text-2xl font-bold text-white">
                      Looking for cPanel or your website files?
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Your website runs on modern cloud edge infrastructure rather than legacy shared
                      cPanel servers—making it faster, automatically backed up, and immune to common
                      plugin/FTP hacks. You always retain 100% ownership of your domain, code, and assets,
                      and can request a full backup export anytime.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      jumpToRequest(
                        'Website Backup / Source Export',
                        `Request website backup archive for ${activeAccount.domain}`
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-all flex-shrink-0 cursor-pointer"
                  >
                    <span>Request Backup / Files Export</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: EMAIL & WEBMAIL (MXROUTE) */}
            {activeTab === 'email' && (
              <div className="space-y-6">
                {/* Webmail Launch Card */}
                <div className="bg-[#0C1322] text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-xl">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#ff8f26]">
                      Business Email · Managed by Indeva
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      Check your email from any browser.
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Sign in to Webmail with your full business email address (e.g.{' '}
                      <span className="font-mono text-white">
                        {activeAccount.emailAccounts?.[0] || `info@${activeAccount.domain}`}
                      </span>
                      ) and your individual mailbox password.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
                    <a
                      href={effectiveWebmailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all"
                    >
                      <span>Open Webmail Login</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        jumpToRequest(
                          'Email Account / Password Reset',
                          `Email account / password assistance for ${activeAccount.domain}`
                        )
                      }
                      className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
                    >
                      <span>Add Mailbox / Reset Password</span>
                    </button>
                  </div>
                </div>

                {/* Mailboxes + IMAP/SMTP Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Active Email Accounts */}
                  <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">Your Email Accounts</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Individual mailboxes associated with{' '}
                        <span className="font-mono text-slate-700">{activeAccount.domain}</span>.
                      </p>
                    </div>

                    {activeAccount.emailAccounts && activeAccount.emailAccounts.length > 0 ? (
                      <div className="space-y-2">
                        {activeAccount.emailAccounts.map((mailbox) => (
                          <div
                            key={mailbox}
                            className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80"
                          >
                            <span className="font-mono text-xs sm:text-sm font-semibold text-slate-800 truncate">
                              {mailbox}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(`mb-${mailbox}`, mailbox)}
                              className="text-[11px] font-semibold text-[#ff8f26] hover:text-[#e57b18] px-2.5 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer flex-shrink-0"
                            >
                              {copiedKey === `mb-${mailbox}` ? 'Copied!' : 'Copy'}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed space-y-2">
                        <p>
                          Your custom <span className="font-mono">@{activeAccount.domain}</span>{' '}
                          mailboxes are managed securely by Indeva.
                        </p>
                        <p className="text-slate-500">
                          Need a new team email address, forwarder, or password reset? Click below and
                          we&apos;ll set it up promptly.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        jumpToRequest(
                          'Email Account / Password Reset',
                          `New mailbox or password reset for @${activeAccount.domain}`
                        )
                      }
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      + Request New Mailbox or Password Reset
                    </button>
                  </div>

                  {/* IMAP & SMTP Connection Details */}
                  <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-5">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        Connect to iPhone Mail, Outlook, or Gmail
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Use these standard IMAP &amp; SMTP settings to add your business email to any
                        phone or desktop app.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Incoming IMAP */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                        <div className="font-bold text-slate-900 uppercase font-mono text-[11px] tracking-wider text-[#ff8f26]">
                          Incoming Mail (IMAP)
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Server:</span>
                          {effectiveMailServer ? (
                            <button
                              type="button"
                              onClick={() => handleCopy('imap-host', effectiveMailServer)}
                              className="font-mono font-semibold text-slate-900 hover:text-[#ff8f26] cursor-pointer text-right"
                              title="Click to copy"
                            >
                              {copiedKey === 'imap-host' ? 'Copied!' : effectiveMailServer}
                            </button>
                          ) : (
                            <span className="font-mono text-slate-700">See welcome email</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Port:</span>
                          <span className="font-mono font-semibold text-slate-900">993</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Security:</span>
                          <span className="font-mono font-semibold text-emerald-700">SSL / TLS</span>
                        </div>
                      </div>

                      {/* Outgoing SMTP */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                        <div className="font-bold text-slate-900 uppercase font-mono text-[11px] tracking-wider text-[#ff8f26]">
                          Outgoing Mail (SMTP)
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Server:</span>
                          {effectiveMailServer ? (
                            <button
                              type="button"
                              onClick={() => handleCopy('smtp-host', effectiveMailServer)}
                              className="font-mono font-semibold text-slate-900 hover:text-[#ff8f26] cursor-pointer text-right"
                              title="Click to copy"
                            >
                              {copiedKey === 'smtp-host' ? 'Copied!' : effectiveMailServer}
                            </button>
                          ) : (
                            <span className="font-mono text-slate-700">See welcome email</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Port:</span>
                          <span className="font-mono font-semibold text-slate-900">465 (or 587)</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Security:</span>
                          <span className="font-mono font-semibold text-emerald-700">
                            SSL / TLS (or STARTTLS)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200/70 text-xs text-slate-700 leading-relaxed">
                      <strong>Username:</strong> Always enter your{' '}
                      <strong>full email address</strong> (for example,{' '}
                      <span className="font-mono">name@{activeAccount.domain}</span>) for both
                      incoming and outgoing authentication.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BILLING & RENEWALS */}
            {activeTab === 'billing' && (
              <div className="space-y-6">
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                      Active Hosting Subscription
                    </span>
                    <h2 className="text-2xl font-extrabold text-slate-950">
                      {activeAccount.planName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600 pt-1">
                      <span>
                        Rate:{' '}
                        <strong className="text-slate-950">
                          ${activeAccount.amount.toFixed(2)} USD
                        </strong>{' '}
                        / {activeAccount.billingCycle}
                      </span>
                      <span>
                        Started: <strong className="text-slate-900">{formatDate(activeAccount.startDate)}</strong>
                      </span>
                      <span>
                        Next renewal:{' '}
                        <strong className="text-[#ff8f26]">{formatDate(activeAccount.renewalDate)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-start lg:items-end gap-2 flex-shrink-0">
                    <button
                      type="button"
                      disabled={isRenewing}
                      onClick={handleRenewCheckout}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-sm transition-all cursor-pointer disabled:opacity-70"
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
                    {renewError && <p className="text-xs text-red-600">{renewError}</p>}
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

            {/* TAB 4: REQUEST CHANGES & SUPPORT */}
            {activeTab === 'requests' && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm max-w-2xl">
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
                      <option value="Website Content Update">Website Content Update (Text / Photos)</option>
                      <option value="Email Account / Password Reset">Email Account / Password Reset</option>
                      <option value="Website Backup / Source Export">Website Backup / Source Files Export</option>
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
                      placeholder="e.g. Create sales@ email account, update homepage phone number..."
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

                  <button
                    type="submit"
                    disabled={isSendingReq}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                  >
                    {isSendingReq ? (
                      <>
                        <LoadingSpinner className="w-4 h-4 text-white" />
                        <span>Sending Request...</span>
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
          <span>© {new Date().getFullYear()} Indeva Websites · Managed Cloud Hosting &amp; Email</span>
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
