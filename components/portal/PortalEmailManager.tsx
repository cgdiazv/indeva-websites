'use client';

import { useState, useEffect, useCallback } from 'react';
import type { ClientHostingAccount } from '@/lib/hostingUtils';
import type { LiveMailbox, LiveForwarder } from '@/lib/mxrouteClient';
import {
  getClientMailOverview,
  createClientMailbox,
  resetClientMailboxPassword,
  deleteClientMailbox,
  createClientForwarder,
  deleteClientForwarder,
} from '@/app/actions/clientEmail';
import { ArrowUpRight, LoadingSpinner } from '@/components/icons/ArrowIcons';

interface PortalEmailManagerProps {
  account: ClientHostingAccount;
  effectiveMailServer: string;
  onRequestEmailHelp: () => void;
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const arr = new Uint32Array(14);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

export default function PortalEmailManager({
  account,
  effectiveMailServer,
  onRequestEmailHelp,
}: PortalEmailManagerProps) {
  const [loading, setLoading] = useState(true);
  const [apiConfigured, setApiConfigured] = useState(false);
  const [mailboxes, setMailboxes] = useState<LiveMailbox[]>([]);
  const [forwarders, setForwarders] = useState<LiveForwarder[]>([]);
  const [maxMailboxes, setMaxMailboxes] = useState(account.maxMailboxes || 10);
  const [loadError, setLoadError] = useState('');

  // UI feedback & copy state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Create Mailbox form
  const [showCreateBox, setShowCreateBox] = useState(false);
  const [newUser, setNewUser] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [creatingBox, setCreatingBox] = useState(false);

  // Reset Password inline state
  const [resettingUser, setResettingUser] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [savingReset, setSavingReset] = useState(false);

  // Delete confirmation state
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<string | null>(null);

  // Forwarder form state
  const [showCreateForwarder, setShowCreateForwarder] = useState(false);
  const [fwUser, setFwUser] = useState('');
  const [fwDestination, setFwDestination] = useState('');
  const [creatingFw, setCreatingFw] = useState(false);
  const [deletingFw, setDeletingFw] = useState<string | null>(null);

  // Apple profile custom email picker when manual mode
  const [profileEmailInput, setProfileEmailInput] = useState(
    account.emailAccounts?.[0] || `info@${account.domain}`
  );

  const applyMailOverviewResult = useCallback(
    (res: Awaited<ReturnType<typeof getClientMailOverview>>) => {
      setApiConfigured(res.configured);
      setMaxMailboxes(res.maxMailboxes);
      if (res.success) {
        setMailboxes(res.mailboxes);
        setForwarders(res.forwarders);
        if (res.mailboxes.length > 0) {
          setProfileEmailInput(res.mailboxes[0].email);
        }
      } else if (res.configured && res.error) {
        setLoadError(res.error);
      }
    },
    []
  );

  const loadMailData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await getClientMailOverview(account.id);
      applyMailOverviewResult(res);
    } catch {
      setLoadError('Unable to load live email data right now.');
    } finally {
      setLoading(false);
    }
  }, [account.id, applyMailOverviewResult]);

  useEffect(() => {
    let cancelled = false;
    getClientMailOverview(account.id)
      .then((res) => {
        if (!cancelled) {
          applyMailOverviewResult(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Unable to load live email data right now.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [account.id, applyMailOverviewResult]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCreateMailbox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingBox) return;
    setCreatingBox(true);
    setActionMsg(null);
    try {
      const res = await createClientMailbox({
        hostingId: account.id,
        localPart: newUser,
        password: newPassword,
      });
      if (res.success) {
        setActionMsg({
          type: 'success',
          text: `Created mailbox ${res.email}. You can sign in to Webmail right away.`,
        });
        setNewUser('');
        setNewPassword('');
        setShowCreateBox(false);
        await loadMailData();
      } else {
        setActionMsg({ type: 'error', text: res.error || 'Could not create mailbox.' });
      }
    } finally {
      setCreatingBox(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, user: string) => {
    e.preventDefault();
    if (savingReset) return;
    setSavingReset(true);
    setActionMsg(null);
    try {
      const res = await resetClientMailboxPassword({
        hostingId: account.id,
        localPart: user,
        newPassword: resetPasswordVal,
      });
      if (res.success) {
        setActionMsg({
          type: 'success',
          text: `Password updated for ${user}@${account.domain}.`,
        });
        setResettingUser(null);
        setResetPasswordVal('');
      } else {
        setActionMsg({ type: 'error', text: res.error || 'Could not update password.' });
      }
    } finally {
      setSavingReset(false);
    }
  };

  const handleDeleteMailbox = async (user: string) => {
    if (deletingUser) return;
    setDeletingUser(user);
    setActionMsg(null);
    try {
      const res = await deleteClientMailbox({ hostingId: account.id, localPart: user });
      if (res.success) {
        setActionMsg({ type: 'success', text: `Deleted mailbox ${user}@${account.domain}.` });
        setConfirmDeleteUser(null);
        await loadMailData();
      } else {
        setActionMsg({ type: 'error', text: res.error || 'Could not delete mailbox.' });
      }
    } finally {
      setDeletingUser(null);
    }
  };

  const handleCreateForwarder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingFw) return;
    setCreatingFw(true);
    setActionMsg(null);
    try {
      const res = await createClientForwarder({
        hostingId: account.id,
        localPart: fwUser,
        destination: fwDestination,
      });
      if (res.success) {
        setActionMsg({
          type: 'success',
          text: `Forwarder created: ${fwUser.trim().toLowerCase()}@${account.domain} → ${fwDestination.trim().toLowerCase()}.`,
        });
        setFwUser('');
        setFwDestination('');
        setShowCreateForwarder(false);
        await loadMailData();
      } else {
        setActionMsg({ type: 'error', text: res.error || 'Could not create forwarder.' });
      }
    } finally {
      setCreatingFw(false);
    }
  };

  const handleDeleteForwarder = async (user: string) => {
    if (deletingFw) return;
    setDeletingFw(user);
    setActionMsg(null);
    try {
      const res = await deleteClientForwarder({ hostingId: account.id, localPart: user });
      if (res.success) {
        setActionMsg({ type: 'success', text: `Removed forwarder ${user}@${account.domain}.` });
        await loadMailData();
      } else {
        setActionMsg({ type: 'error', text: res.error || 'Could not remove forwarder.' });
      }
    } finally {
      setDeletingFw(null);
    }
  };

  const profileDownloadUrl = (emailAddr: string) =>
    `/api/portal/mail-profile?hostingId=${encodeURIComponent(account.id)}&email=${encodeURIComponent(emailAddr)}`;

  const sampleEmail =
    mailboxes[0]?.email || account.emailAccounts?.[0] || `info@${account.domain}`;

  return (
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
            <span className="font-mono text-white">{sampleEmail}</span>) and your individual
            mailbox password.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto flex-shrink-0">
          <a
            href="https://panel.indevasa.com"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all"
          >
            <span>Open Webmail Login</span>
            <ArrowUpRight className="w-4 h-4" />
          </a>
          {!apiConfigured && (
            <button
              type="button"
              onClick={onRequestEmailHelp}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
            >
              <span>Add Mailbox / Reset Password</span>
            </button>
          )}
        </div>
      </div>

      {/* Transient Feedback Banner */}
      {actionMsg && (
        <div
          role="alert"
          className={`p-4 rounded-2xl text-xs sm:text-sm border ${
            actionMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* Main Email Management & Device Setup Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live Mailboxes & Forwarders */}
        <div className="lg:col-span-7 space-y-6">
          {/* Mailboxes Panel */}
          <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Your Email Accounts</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {apiConfigured
                    ? `${mailboxes.length} of ${maxMailboxes} mailboxes used on ${account.domain}`
                    : `Individual mailboxes associated with ${account.domain}`}
                </p>
              </div>

              {apiConfigured && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadMailData}
                    disabled={loading}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateBox((prev) => !prev);
                      setActionMsg(null);
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors cursor-pointer"
                  >
                    {showCreateBox ? 'Cancel' : '+ New Mailbox'}
                  </button>
                </div>
              )}
            </div>

            {/* Create Mailbox Form */}
            {apiConfigured && showCreateBox && (
              <form
                onSubmit={handleCreateMailbox}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900">Create New Email Account</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Email Name
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-[#ff8f26] focus-within:ring-1 focus-within:ring-[#ff8f26]">
                      <input
                        type="text"
                        required
                        value={newUser}
                        onChange={(e) => setNewUser(e.target.value)}
                        placeholder="sales"
                        className="w-full px-3 py-2 text-xs text-slate-900 font-mono focus:outline-none"
                      />
                      <span className="px-2.5 py-2 bg-slate-100 text-[11px] font-mono text-slate-500 border-l border-slate-200 flex-shrink-0">
                        @{account.domain}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Password (min 8 chars)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setNewPassword(generateStrongPassword());
                          setShowNewPassword(true);
                        }}
                        className="text-[11px] font-semibold text-[#ff8f26] hover:text-[#e57b18] cursor-pointer"
                      >
                        Generate
                      </button>
                    </div>
                    <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-[#ff8f26] focus-within:ring-1 focus-within:ring-[#ff8f26]">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Strong password"
                        className="w-full px-3 py-2 text-xs text-slate-900 font-mono focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((p) => !p)}
                        className="px-2.5 py-2 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showNewPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={creatingBox}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {creatingBox && <LoadingSpinner className="w-3.5 h-3.5 text-white" />}
                    <span>{creatingBox ? 'Creating...' : 'Create Email Account'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Mailbox List */}
            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <LoadingSpinner className="w-4 h-4 text-[#ff8f26]" />
                <span>Loading email accounts...</span>
              </div>
            ) : loadError ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-2">
                <p>{loadError}</p>
                <button
                  type="button"
                  onClick={onRequestEmailHelp}
                  className="font-semibold text-[#ff8f26] hover:underline cursor-pointer"
                >
                  Submit an email support request instead →
                </button>
              </div>
            ) : apiConfigured ? (
              mailboxes.length === 0 ? (
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 text-center space-y-2">
                  <p>No individual mailboxes have been created on {account.domain} yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowCreateBox(true)}
                    className="font-semibold text-[#ff8f26] hover:underline cursor-pointer"
                  >
                    + Create your first business mailbox
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {mailboxes.map((mb) => {
                    const isResetting = resettingUser === mb.user;
                    const isConfirmingDel = confirmDeleteUser === mb.user;
                    return (
                      <div
                        key={mb.email}
                        className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono text-xs sm:text-sm font-semibold text-slate-900 truncate">
                              {mb.email}
                            </div>
                            {mb.usageMb !== null && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Storage used: {mb.usageMb} MB
                                {mb.quotaMb && mb.quotaMb > 0 ? ` / ${mb.quotaMb} MB` : ''}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(`mb-${mb.email}`, mb.email)}
                              className="text-[11px] font-semibold text-slate-700 hover:text-[#ff8f26] px-2.5 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer"
                            >
                              {copiedKey === `mb-${mb.email}` ? 'Copied!' : 'Copy'}
                            </button>

                            {effectiveMailServer && (
                              <a
                                href={profileDownloadUrl(mb.email)}
                                className="text-[11px] font-semibold text-slate-700 hover:text-[#ff8f26] px-2.5 py-1 rounded-lg bg-white border border-slate-200"
                                title="Download 1-click Apple Mail setup profile for iPhone, iPad, or Mac"
                              >
                                Apple Setup
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setResettingUser(isResetting ? null : mb.user);
                                setResetPasswordVal('');
                                setConfirmDeleteUser(null);
                              }}
                              className="text-[11px] font-semibold text-[#ff8f26] hover:text-[#e57b18] px-2.5 py-1 rounded-lg bg-white border border-orange-200 cursor-pointer"
                            >
                              {isResetting ? 'Cancel' : 'Reset Password'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteUser(isConfirmingDel ? null : mb.user);
                                setResettingUser(null);
                              }}
                              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2.5 py-1 rounded-lg bg-white border border-rose-200 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {/* Inline Password Reset Form */}
                        {isResetting && (
                          <form
                            onSubmit={(e) => handleResetPassword(e, mb.user)}
                            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200"
                          >
                            <input
                              type="text"
                              required
                              minLength={8}
                              value={resetPasswordVal}
                              onChange={(e) => setResetPasswordVal(e.target.value)}
                              placeholder="Enter new password (min 8 chars)"
                              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:border-[#ff8f26]"
                            />
                            <button
                              type="button"
                              onClick={() => setResetPasswordVal(generateStrongPassword())}
                              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                            >
                              Generate
                            </button>
                            <button
                              type="submit"
                              disabled={savingReset}
                              className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] cursor-pointer disabled:opacity-60"
                            >
                              {savingReset ? 'Saving...' : 'Save Password'}
                            </button>
                          </form>
                        )}

                        {/* Inline Delete Confirmation */}
                        {isConfirmingDel && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-200 bg-rose-50/70 -mx-3.5 -mb-3.5 px-3.5 py-2.5 rounded-b-2xl text-xs">
                            <span className="text-rose-800 font-medium">
                              Permanently delete <strong>{mb.email}</strong> and all its emails?
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(null)}
                                className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={deletingUser === mb.user}
                                onClick={() => handleDeleteMailbox(mb.user)}
                                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                              >
                                {deletingUser === mb.user ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : account.emailAccounts && account.emailAccounts.length > 0 ? (
              <div className="space-y-2">
                {account.emailAccounts.map((mailbox) => (
                  <div
                    key={mailbox}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80"
                  >
                    <span className="font-mono text-xs sm:text-sm font-semibold text-slate-800 truncate">
                      {mailbox}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(`mb-${mailbox}`, mailbox)}
                        className="text-[11px] font-semibold text-[#ff8f26] hover:text-[#e57b18] px-2.5 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer"
                      >
                        {copiedKey === `mb-${mailbox}` ? 'Copied!' : 'Copy'}
                      </button>
                      {effectiveMailServer && (
                        <a
                          href={profileDownloadUrl(mailbox)}
                          className="text-[11px] font-semibold text-slate-700 hover:text-[#ff8f26] px-2.5 py-1 rounded-lg bg-white border border-slate-200"
                        >
                          Apple Setup
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed space-y-2">
                <p>
                  Your custom <span className="font-mono">@{account.domain}</span> mailboxes are
                  managed securely by Indeva.
                </p>
                <p className="text-slate-500">
                  Need a new team email address, forwarder, or password reset? Click below and
                  we&apos;ll set it up promptly.
                </p>
              </div>
            )}

            {!apiConfigured && (
              <button
                type="button"
                onClick={onRequestEmailHelp}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                + Request New Mailbox or Password Reset
              </button>
            )}
          </div>

          {/* Email Forwarders Panel (Visible when live API is configured) */}
          {apiConfigured && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Email Forwarders</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Automatically forward emails from an alias on {account.domain} to another inbox.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateForwarder((prev) => !prev)}
                  className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer text-center"
                >
                  {showCreateForwarder ? 'Cancel' : '+ Add Forwarder'}
                </button>
              </div>

              {showCreateForwarder && (
                <form
                  onSubmit={handleCreateForwarder}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Forward From
                      </label>
                      <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-[#ff8f26]">
                        <input
                          type="text"
                          required
                          value={fwUser}
                          onChange={(e) => setFwUser(e.target.value)}
                          placeholder="info"
                          className="w-full px-3 py-2 text-xs font-mono focus:outline-none"
                        />
                        <span className="px-2 py-2 bg-slate-100 text-[11px] font-mono text-slate-500 border-l border-slate-200 flex-shrink-0">
                          @{account.domain}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Forward To (Destination Email)
                      </label>
                      <input
                        type="email"
                        required
                        value={fwDestination}
                        onChange={(e) => setFwDestination(e.target.value)}
                        placeholder="owner@gmail.com"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:border-[#ff8f26]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingFw}
                      className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] cursor-pointer disabled:opacity-60 text-center"
                    >
                      {creatingFw ? 'Saving...' : 'Create Forwarder'}
                    </button>
                  </div>
                </form>
              )}

              {forwarders.length === 0 ? (
                <p className="text-xs text-slate-500">No email forwarders configured yet.</p>
              ) : (
                <div className="space-y-2">
                  {forwarders.map((fw) => (
                    <div
                      key={fw.email}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                    >
                      <div className="font-mono text-slate-800">
                        <span className="font-semibold">{fw.email}</span>
                        <span className="text-slate-400 mx-2">→</span>
                        <span className="text-slate-600">{fw.destination}</span>
                      </div>
                      <button
                        type="button"
                        disabled={deletingFw === fw.user}
                        onClick={() => handleDeleteForwarder(fw.user)}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2.5 py-1 rounded-lg bg-white border border-rose-200 cursor-pointer disabled:opacity-60"
                      >
                        {deletingFw === fw.user ? 'Removing...' : 'Remove'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: 1-Click Apple Mail Setup + Manual IMAP/SMTP */}
        <div className="lg:col-span-5 space-y-6">
          {/* 1-Click Apple Mail Profile Card */}
          {effectiveMailServer && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#ff8f26] font-bold">
                  1-Click Device Setup
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  iPhone, iPad &amp; Mac Mail Profile
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Download a pre-configured Apple Mail profile so you don&apos;t have to type server
                  names or ports manually. You&apos;ll only enter your mailbox password once on your
                  device.
                </p>
              </div>

              <div className="space-y-2.5">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Mailbox Address
                </label>
                <input
                  type="email"
                  value={profileEmailInput}
                  onChange={(e) => setProfileEmailInput(e.target.value)}
                  placeholder={`info@${account.domain}`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#ff8f26]"
                />
                <a
                  href={profileDownloadUrl(profileEmailInput)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-semibold text-white bg-[#0C1322] hover:bg-slate-800 transition-colors"
                >
                  <span>Download Apple Mail Profile (.mobileconfig)</span>
                </a>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  On iPhone: tap Download → open <strong>Settings → Profile Downloaded</strong> →
                  Install.
                </p>
              </div>
            </div>
          )}

          {/* Manual IMAP & SMTP Settings */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Manual IMAP &amp; SMTP Settings</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                For Outlook, Gmail, Android, or any desktop mail app.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="font-bold uppercase font-mono text-[11px] tracking-wider text-[#ff8f26]">
                  Incoming Mail (IMAP)
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Server:</span>
                  {effectiveMailServer ? (
                    <button
                      type="button"
                      onClick={() => handleCopy('imap-host', effectiveMailServer)}
                      className="font-mono font-semibold text-slate-900 hover:text-[#ff8f26] cursor-pointer text-right"
                    >
                      {copiedKey === 'imap-host' ? 'Copied!' : effectiveMailServer}
                    </button>
                  ) : (
                    <span className="font-mono text-slate-700">See welcome email</span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Port &amp; Security:</span>
                  <span className="font-mono font-semibold text-slate-900">993 · SSL/TLS</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="font-bold uppercase font-mono text-[11px] tracking-wider text-[#ff8f26]">
                  Outgoing Mail (SMTP)
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Server:</span>
                  {effectiveMailServer ? (
                    <button
                      type="button"
                      onClick={() => handleCopy('smtp-host', effectiveMailServer)}
                      className="font-mono font-semibold text-slate-900 hover:text-[#ff8f26] cursor-pointer text-right"
                    >
                      {copiedKey === 'smtp-host' ? 'Copied!' : effectiveMailServer}
                    </button>
                  ) : (
                    <span className="font-mono text-slate-700">See welcome email</span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Port &amp; Security:</span>
                  <span className="font-mono font-semibold text-slate-900">
                    465 SSL (or 587 STARTTLS)
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200/70 text-xs text-slate-700 leading-relaxed">
              <strong>Username:</strong> Use your <strong>full email address</strong> (e.g.{' '}
              <span className="font-mono">name@{account.domain}</span>) for both incoming and
              outgoing authentication.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
