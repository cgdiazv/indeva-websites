'use client';

import React, { useState, useEffect, useRef, useTransition } from 'react';
import type { HostingAccount, ClientVaultItem, VaultItemCategory } from '@/lib/hostingUtils';
import { 
  createHostingAccount, 
  updateHostingAccount, 
  deleteHostingAccount, 
  quickRenewHosting,
  generateRenewalPaymentLink,
  sendRenewalReminderEmail,
  sendWelcomeEmail,
  runAutomatedRenewalScan
} from '@/app/actions/hostings';
import { ArrowRight, LoadingSpinner } from '@/components/icons/ArrowIcons';

interface HostingManagementProps {
  initialHostings: HostingAccount[];
}

export default function HostingManagement({ initialHostings }: HostingManagementProps) {
  const [hostings, setHostings] = useState<HostingAccount[]>(initialHostings);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_renewal' | 'overdue' | 'active' | 'suspended'>('all');
  
  type SortField = 'customerName' | 'domain' | 'customerEmail' | 'planName' | 'amount' | 'renewalDate' | 'status' | 'notes';
  type SortDirection = 'asc' | 'desc';

  const [sortField, setSortField] = useState<SortField>('renewalDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  
  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingHosting, setEditingHosting] = useState<HostingAccount | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [emailModalHosting, setEmailModalHosting] = useState<HostingAccount | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [scanResultsModal, setScanResultsModal] = useState<any | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [openMenu, setOpenMenu] = useState<{
    hosting: HostingAccount;
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!openMenu) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (actionMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-row-menu-trigger="true"]')) return;
      setOpenMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const handleViewportChange = () => setOpenMenu(null);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [openMenu]);

  const toggleRowMenu = (hosting: HostingAccount, e: React.MouseEvent<HTMLButtonElement>) => {
    if (openMenu?.hosting.id === hosting.id) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - rect.right);
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < 210) {
      setOpenMenu({
        hosting,
        bottom: window.innerHeight - rect.top + 6,
        right,
      });
    } else {
      setOpenMenu({
        hosting,
        top: rect.bottom + 6,
        right,
      });
    }
  };

  useEffect(() => {
    const handleOpen = () => {
      setEditingHosting(null);
      setIsAddModalOpen(true);
    };
    window.addEventListener('open-add-hosting-modal', handleOpen);
    return () => window.removeEventListener('open-add-hosting-modal', handleOpen);
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    const isActive = sortField === field;
    return (
      <span className={`inline-flex flex-col ml-1.5 transition-colors ${isActive ? 'text-orange-500' : 'text-gray-300 group-hover:text-gray-500'}`}>
        <svg
          className={`w-2.5 h-2.5 -mb-0.5 transition-opacity ${isActive && sortDirection === 'asc' ? 'text-orange-600 opacity-100 font-bold' : 'opacity-40'}`}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 4l-7 7h14z" />
        </svg>
        <svg
          className={`w-2.5 h-2.5 -mt-0.5 transition-opacity ${isActive && sortDirection === 'desc' ? 'text-orange-600 opacity-100 font-bold' : 'opacity-40'}`}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 20l7-7H5z" />
        </svg>
      </span>
    );
  };

  // Helper to show transient alerts
  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedbackMsg({ type, text });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  // Compute Renewal Metrics
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const getDaysRemaining = (renewalDateStr: string) => {
    const renewalDate = new Date(renewalDateStr);
    renewalDate.setHours(0, 0, 0, 0);
    const diffTime = renewalDate.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const activeHostings = hostings.filter(h => h.status !== 'suspended' && h.status !== 'cancelled');
  const overdueCount = hostings.filter(h => {
    const days = getDaysRemaining(h.renewalDate);
    return days < 0 && h.status !== 'suspended' && h.status !== 'cancelled';
  }).length;

  const dueSoonCount = hostings.filter(h => {
    const days = getDaysRemaining(h.renewalDate);
    return days >= 0 && days <= 30 && h.status !== 'suspended' && h.status !== 'cancelled';
  }).length;

  const totalARR = hostings.reduce((sum, h) => {
    if (h.status === 'suspended' || h.status === 'cancelled') return sum;
    const multiplier = h.billingCycle === 'monthly' ? 12 : h.billingCycle === 'biannual' ? 2 : 1;
    return sum + (h.amount * multiplier);
  }, 0);

  // Filter & Sort Logic
  const filteredHostings = hostings
    .filter(item => {
      const days = getDaysRemaining(item.renewalDate);
      // Status filter
      if (statusFilter === 'overdue') {
        if (days >= 0 || item.status === 'suspended') return false;
      } else if (statusFilter === 'pending_renewal') {
        if (days < 0 || days > 30 || item.status === 'suspended') return false;
      } else if (statusFilter === 'active') {
        if (days < 0 || item.status === 'suspended') return false;
      } else if (statusFilter === 'suspended') {
        if (item.status !== 'suspended' && item.status !== 'cancelled') return false;
      }

      // Search query
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.customerName?.toLowerCase().includes(q) ||
        item.domain?.toLowerCase().includes(q) ||
        item.customerEmail?.toLowerCase().includes(q) ||
        item.planName?.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (sortField === 'renewalDate') {
        valA = new Date(valA || 0).getTime();
        valB = new Date(valB || 0).getTime();
      } else if (sortField === 'amount') {
        valA = Number(valA || 0);
        valB = Number(valB || 0);
      } else {
        valA = (valA || '').toString().toLowerCase();
        valB = (valB || '').toString().toLowerCase();
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

  // Handlers
  const handleQuickRenew = (id: string, customerName: string) => {
    if (!confirm(`Mark hosting for "${customerName}" as renewed for +1 year?`)) return;
    
    startTransition(async () => {
      const res = await quickRenewHosting(id, 1);
      if (res.success) {
        showFeedback('success', `Renewed ${customerName} until ${res.nextRenewal}`);
        setHostings(prev => prev.map(item => {
          if (item.id === id) {
            return {
              ...item,
              renewalDate: res.nextRenewal!,
              status: 'active',
            };
          }
          return item;
        }));
      } else {
        showFeedback('error', res.error || 'Failed to renew.');
      }
    });
  };

  const handleDelete = (id: string) => {
    startTransition(async () => {
      const res = await deleteHostingAccount(id);
      if (res.success) {
        showFeedback('success', 'Hosting account removed successfully.');
        setHostings(prev => prev.filter(h => h.id !== id));
        setDeletingId(null);
      } else {
        showFeedback('error', res.error || 'Failed to delete account.');
      }
    });
  };

  const handleCopyLink = async (hosting: HostingAccount) => {
    setCopyingId(hosting.id);
    try {
      const res = await generateRenewalPaymentLink(hosting.id);
      if (res.success && res.url) {
        await navigator.clipboard.writeText(res.url);
        showFeedback('success', `Stripe payment link for ${hosting.domain} ($${hosting.amount.toFixed(2)}) copied to clipboard!`);
      } else {
        showFeedback('error', res.error || 'Failed to generate Stripe payment link.');
      }
    } catch (err: any) {
      showFeedback('error', 'Could not copy link to clipboard.');
    } finally {
      setCopyingId(null);
    }
  };

  const handleSendReminderSubmit = (hostingId: string, customMessage: string) => {
    startTransition(async () => {
      const res = await sendRenewalReminderEmail(hostingId, customMessage);
      if (res.success) {
        showFeedback('success', `Renewal reminder email sent successfully to ${emailModalHosting?.customerEmail || 'customer'}!`);
        setEmailModalHosting(null);
        setHostings(prev => prev.map(item => {
          if (item.id === hostingId) {
            return {
              ...item,
              lastReminderSentAt: res.sentAt!,
            };
          }
          return item;
        }));
      } else {
        showFeedback('error', res.error || 'Failed to send reminder email.');
      }
    });
  };

  const handleSendWelcomeSubmit = (hostingId: string, customMessage: string) => {
    startTransition(async () => {
      const res = await sendWelcomeEmail(hostingId, customMessage);
      if (res.success) {
        showFeedback('success', `Welcome email sent successfully to ${emailModalHosting?.customerEmail || 'customer'}!`);
        setEmailModalHosting(null);
        setHostings(prev => prev.map(item => {
          if (item.id === hostingId) {
            return {
              ...item,
              welcomeEmailSentAt: res.sentAt!,
            };
          }
          return item;
        }));
      } else {
        showFeedback('error', res.error || 'Failed to send welcome email.');
      }
    });
  };


  const handleRunAutoScan = () => {
    if (!confirm('Run automated scan now? This will evaluate all accounts and send renewal reminder emails to customers whose hosting is expiring in 30, 14, 7, <=3, or <=0 days (with a 48h anti-spam cooldown).')) return;

    startTransition(async () => {
      const res = await runAutomatedRenewalScan();
      if (res.success) {
        setScanResultsModal(res);
      } else {
        showFeedback('error', res.error || 'Failed to execute automated scan.');
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Flash Alert */}
      {feedbackMsg && (
        <div className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between shadow-sm transition-all ${
          feedbackMsg.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-red-50 text-red-800 border border-red-200'
        }`}>
          <span>{feedbackMsg.text}</span>
          <button onClick={() => setFeedbackMsg(null)} className="text-gray-400 hover:text-gray-600">×</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 border border-gray-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Active Accounts</p>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-2">{activeHostings.length}</p>
          <p className="text-xs text-gray-500 mt-1">Total managed client domains</p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 border border-gray-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">Due Soon (30d)</p>
            <span className="p-2 bg-amber-50 text-amber-600 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-2">{dueSoonCount}</p>
          <p className="text-xs text-gray-500 mt-1">Renewals due this month</p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 border border-gray-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-600">Overdue</p>
            <span className="p-2 bg-rose-50 text-rose-600 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-2">{overdueCount}</p>
          <p className="text-xs text-gray-500 mt-1">Expired without confirmed renewal</p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 border border-gray-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">Annual Run-rate (ARR)</p>
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-2">${totalARR.toFixed(2)}</p>
          <p className="text-xs text-gray-500 mt-1">Hosting recurring subscription value</p>
        </div>
      </div>

      {/* Control Bar: Filters, Search, Sorting, and Action Buttons */}
      <div className="bg-white rounded-xl shadow-xs p-4 border border-slate-200/80">
        <div className="flex flex-col xl:flex-row xl:flex-wrap xl:items-center justify-between gap-3">
          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 min-w-0">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              All ({hostings.length})
            </button>
            <button
              onClick={() => setStatusFilter('pending_renewal')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'pending_renewal'
                  ? 'bg-amber-500 text-white'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              Due Soon ({dueSoonCount})
            </button>
            <button
              onClick={() => setStatusFilter('overdue')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'overdue'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              Overdue ({overdueCount})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'active'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              Active ({activeHostings.length - dueSoonCount - overdueCount})
            </button>
            <button
              onClick={() => setStatusFilter('suspended')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'suspended'
                  ? 'bg-gray-700 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Suspended / Cancelled
            </button>
          </div>

          {/* Search, Sort by Dropdown, and Auto-Reminders Scan */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0 xl:ml-auto">
            {/* Search Box (left of Sort by) */}
            <div className="relative flex-1 sm:flex-none sm:w-56 2xl:w-64">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                placeholder="Search customer, domain, plan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Sort By Dropdown */}
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="whitespace-nowrap">Sort by:</span>
              <select
                value={`${sortField}-${sortDirection}`}
                onChange={(e) => {
                  const [field, dir] = e.target.value.split('-') as [SortField, SortDirection];
                  setSortField(field);
                  setSortDirection(dir);
                }}
                className="flex-1 sm:flex-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="renewalDate-asc">Renewal Date (Earliest first)</option>
                <option value="renewalDate-desc">Renewal Date (Latest first)</option>
                <option value="customerName-asc">Customer Name (A-Z)</option>
                <option value="customerName-desc">Customer Name (Z-A)</option>
                <option value="amount-desc">Price (High to Low)</option>
                <option value="amount-asc">Price (Low to High)</option>
                <option value="status-asc">Status (A-Z)</option>
              </select>
            </div>

            {/* Auto-Reminders Scan */}
            <button
              onClick={handleRunAutoScan}
              disabled={isPending}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-xl border border-amber-200/80 transition-colors disabled:opacity-50 shadow-2xs whitespace-nowrap"
              title="Run automated scan and email customers whose renewal is approaching (with 48h cooldown)"
            >
              <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Auto-Reminders Scan
            </button>
          </div>
        </div>
      </div>

      {/* Hosting Accounts Table */}
      <div className="bg-white rounded-xl shadow-xs overflow-hidden border border-slate-200/80">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Hosting Accounts</h2>
            <p className="text-xs text-slate-500 mt-0.5">Manage active customer domains, renewal schedules, and billing plans</p>
          </div>
          <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
            {filteredHostings.length} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50/75 border-b border-slate-200/80 select-none">
              <tr>
                <th
                  onClick={() => handleSort('customerName')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap"
                  title="Click to sort by Customer"
                >
                  <div className="flex items-center gap-1">
                    <span>Customer</span>
                    {renderSortIcon('customerName')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('domain')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap w-[160px] max-w-[160px]"
                  title="Click to sort by Website"
                >
                  <div className="flex items-center gap-1">
                    <span>Website</span>
                    {renderSortIcon('domain')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('customerEmail')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap"
                  title="Click to sort by Email"
                >
                  <div className="flex items-center gap-1">
                    <span>Email</span>
                    {renderSortIcon('customerEmail')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('amount')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap"
                  title="Click to sort by Plan & Price"
                >
                  <div className="flex items-center gap-1">
                    <span>Plan & Price</span>
                    {renderSortIcon('amount')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('renewalDate')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap"
                  title="Click to sort by Renewal Date"
                >
                  <div className="flex items-center gap-1">
                    <span>Renewal Date</span>
                    {renderSortIcon('renewalDate')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('status')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap"
                  title="Click to sort by Status"
                >
                  <div className="flex items-center gap-1">
                    <span>Status</span>
                    {renderSortIcon('status')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('notes')}
                  className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors group whitespace-nowrap"
                  title="Click to sort by Notes"
                >
                  <div className="flex items-center gap-1">
                    <span>Notes</span>
                    {renderSortIcon('notes')}
                  </div>
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {filteredHostings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-500">
                    <div className="max-w-sm mx-auto space-y-3">
                      <div className="w-12 h-12 rounded-full bg-orange-50 text-orange-500 flex items-center justify-center mx-auto">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                        </svg>
                      </div>
                      <p className="font-medium text-gray-900">No hosting accounts found</p>
                      <p className="text-xs text-gray-500">
                        {hostings.length === 0 
                          ? 'Add your first hosting account to get started.' 
                          : 'Try adjusting your search query or filters.'}
                      </p>
                      {hostings.length === 0 && (
                        <div className="flex justify-center gap-2 pt-2">
                          <button
                            onClick={() => setIsAddModalOpen(true)}
                            className="px-3.5 py-1.5 text-xs font-medium text-white bg-orange-500 rounded-lg shadow-sm hover:bg-orange-600"
                          >
                            + Add Account
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredHostings.map((hosting) => {
                  const days = getDaysRemaining(hosting.renewalDate);
                  const isOverdue = days < 0;
                  const isDueSoon = days >= 0 && days <= 30;

                  return (
                    <tr key={hosting.id} className="hover:bg-gray-50/70 transition-colors">
                      {/* Customer */}
                      <td className="px-4 py-4">
                        <div className="font-semibold text-gray-900">{hosting.customerName}</div>
                        {hosting.lastReminderSentAt && (
                          <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/60 rounded px-1.5 py-0.5 w-fit font-medium flex items-center gap-1 mt-1.5">
                            <svg className="w-3 h-3 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            <span>Reminder {new Date(hosting.lastReminderSentAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                          </div>
                        )}
                        {hosting.welcomeEmailSentAt && (
                          <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/60 rounded px-1.5 py-0.5 w-fit font-medium flex items-center gap-1 mt-1">
                            <svg className="w-3 h-3 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            <span>Welcome sent {new Date(hosting.welcomeEmailSentAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                          </div>
                        )}
                      </td>

                      {/* Website */}
                      <td className="px-4 py-4 w-[160px] max-w-[160px]">
                        {hosting.domain ? (
                          <a
                            href={`https://${hosting.domain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={hosting.domain}
                            className="text-xs font-mono text-orange-600 hover:text-orange-700 hover:underline inline-flex items-center gap-1 max-w-full"
                          >
                            <span className="truncate">{hosting.domain}</span>
                            <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400">-</span>
                        )}
                      </td>

                      {/* Email */}
                      <td className="px-4 py-4 max-w-[220px]">
                        {hosting.customerEmail ? (
                          <span className="text-xs text-gray-600 truncate block" title={hosting.customerEmail}>
                            {hosting.customerEmail}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">-</span>
                        )}
                      </td>

                      {/* Plan & Price */}
                      <td className="px-4 py-4">
                        <div className="text-gray-900 font-medium">{hosting.planName}</div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          <span className="font-bold text-gray-800">${hosting.amount.toFixed(2)}</span>
                          <span className="text-gray-400 capitalize"> / {hosting.billingCycle}</span>
                        </div>
                      </td>

                      {/* Renewal Date */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="font-medium text-gray-900">
                          {new Date(hosting.renewalDate + 'T00:00:00').toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          })}
                        </div>
                        <div className="text-xs mt-0.5">
                          {hosting.status === 'suspended' || hosting.status === 'cancelled' ? (
                            <span className="text-gray-400">Suspended</span>
                          ) : isOverdue ? (
                            <span className="text-rose-600 font-semibold">{Math.abs(days)} days overdue</span>
                          ) : isDueSoon ? (
                            <span className="text-amber-600 font-semibold">{days === 0 ? 'Due Today' : `In ${days} days`}</span>
                          ) : (
                            <span className="text-emerald-600">In {days} days</span>
                          )}
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        {hosting.status === 'suspended' || hosting.status === 'cancelled' ? (
                          <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-full bg-gray-100 text-gray-700">
                            {hosting.status}
                          </span>
                        ) : isOverdue ? (
                          <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-full bg-rose-100 text-rose-800 animate-pulse">
                            Overdue
                          </span>
                        ) : isDueSoon ? (
                          <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                            Expiring Soon
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                            Active
                          </span>
                        )}
                      </td>

                      {/* Notes */}
                      <td className="px-4 py-4 max-w-[180px]">
                        <p className="text-xs text-gray-500 truncate" title={hosting.notes || ''}>
                          {hosting.notes || '-'}
                        </p>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-4 whitespace-nowrap text-right text-xs font-medium">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {/* Primary Visible Action Icon: Edit */}
                          <button
                            type="button"
                            onClick={() => setEditingHosting(hosting)}
                            className="inline-flex items-center justify-center w-8 h-8 bg-gray-50 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors cursor-pointer"
                            title="Edit account"
                            aria-label={`Edit ${hosting.customerName}`}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>

                          {/* Three-Dots Menu Trigger */}
                          <button
                            type="button"
                            data-row-menu-trigger="true"
                            onClick={(e) => toggleRowMenu(hosting, e)}
                            aria-haspopup="menu"
                            aria-expanded={openMenu?.hosting.id === hosting.id}
                            aria-label={`More actions for ${hosting.customerName}`}
                            title="More actions"
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
                              openMenu?.hosting.id === hosting.id
                                ? 'bg-gray-100 text-gray-900 border-gray-300'
                                : 'bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-100 border-gray-200'
                            }`}
                          >
                            {copyingId === hosting.id ? (
                              <LoadingSpinner className="w-4 h-4 text-indigo-600" />
                            ) : (
                              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M10 6a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Row Actions Menu */}
      {openMenu && (
        <div
          ref={actionMenuRef}
          role="menu"
          style={{
            position: 'fixed',
            right: `${openMenu.right}px`,
            ...(openMenu.top !== undefined ? { top: `${openMenu.top}px` } : {}),
            ...(openMenu.bottom !== undefined ? { bottom: `${openMenu.bottom}px` } : {}),
          }}
          className="z-50 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5 text-xs font-medium text-gray-700"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openMenu.hosting;
              setOpenMenu(null);
              setEmailModalHosting(target);
            }}
            className="w-full px-3.5 py-2 text-left hover:bg-amber-50 hover:text-amber-800 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>Send Email</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={copyingId === openMenu.hosting.id}
            onClick={() => {
              const target = openMenu.hosting;
              setOpenMenu(null);
              handleCopyLink(target);
            }}
            className="w-full px-3.5 py-2 text-left hover:bg-indigo-50 hover:text-indigo-800 flex items-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-4 h-4 text-indigo-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            <span>Copy Payment Link</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={isPending}
            onClick={() => {
              const target = openMenu.hosting;
              setOpenMenu(null);
              handleQuickRenew(target.id, target.customerName);
            }}
            className="w-full px-3.5 py-2 text-left hover:bg-emerald-50 hover:text-emerald-800 flex items-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>Quick Renew (+1y)</span>
          </button>

          <div className="my-1 border-t border-gray-100" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetId = openMenu.hosting.id;
              setOpenMenu(null);
              setDeletingId(targetId);
            }}
            className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            <span>Delete Account</span>
          </button>
        </div>
      )}

      {/* Add / Edit Hosting Modal */}
      {(isAddModalOpen || editingHosting) && (
        <HostingFormModal
          hosting={editingHosting}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingHosting(null);
          }}
          onSaved={(savedHosting) => {
            setIsAddModalOpen(false);
            setEditingHosting(null);
            const msg = editingHosting
              ? 'Hosting account updated.'
              : savedHosting?.welcomeEmailSent
                ? 'Hosting account created & Welcome email sent to customer!'
                : savedHosting?.welcomeEmailError
                  ? `Hosting account created, but welcome email failed: ${savedHosting.welcomeEmailError}`
                  : 'Hosting account created.';
            showFeedback(savedHosting?.welcomeEmailError ? 'error' : 'success', msg);
            window.location.reload();
          }}
        />
      )}

      {/* Send Email Modal (Reminder or Welcome) */}
      {emailModalHosting && (
        <SendReminderModal
          hosting={emailModalHosting}
          onClose={() => setEmailModalHosting(null)}
          onSend={(customMsg) => handleSendReminderSubmit(emailModalHosting.id, customMsg)}
          onSendWelcome={(customMsg) => handleSendWelcomeSubmit(emailModalHosting.id, customMsg)}
          isPending={isPending}
        />
      )}

      {/* Auto-Reminders Scan Report Modal */}
      {scanResultsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Auto-Reminders Scan Completed</h3>
                  <p className="text-xs text-gray-500">
                    Scanned {scanResultsModal.processedCount} accounts • {scanResultsModal.sentCount} renewal email(s) sent
                  </p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setScanResultsModal(null);
                  window.location.reload();
                }} 
                className="text-gray-400 hover:text-gray-600 text-lg p-1"
              >
                ✕
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto my-4 divide-y divide-gray-100 text-xs">
              {scanResultsModal.details?.map((item: any, idx: number) => (
                <div key={idx} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-gray-900">{item.customerName}</span>
                    <span className="text-gray-400 mx-1.5">•</span>
                    <span className="font-mono text-orange-600">{item.domain}</span>
                    <p className="text-[11px] text-gray-500 mt-0.5">{item.message}</p>
                  </div>
                  <div>
                    {item.status === 'sent' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        SENT
                      </span>
                    ) : item.status === 'error' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                        ERROR
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600">
                        SKIPPED
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-gray-100">
              <button
                onClick={() => {
                  setScanResultsModal(null);
                  window.location.reload();
                }}
                className="px-5 py-2 text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-lg shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-gray-200">
            <h3 className="text-lg font-bold text-gray-900">Delete Hosting Account?</h3>
            <p className="text-xs text-gray-500 mt-2">
              Are you sure you want to remove this hosting record? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deletingId)}
                disabled={isPending}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm"
              >
                {isPending ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Add / Edit Modal Sub-component
 */
function HostingFormModal({
  hosting,
  onClose,
  onSaved,
}: {
  hosting: HostingAccount | null;
  onClose: () => void;
  onSaved: (account: any) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [modalTab, setModalTab] = useState<'customer' | 'emails' | 'files'>('customer');
  const [vaultItems, setVaultItems] = useState<ClientVaultItem[]>(hosting?.vaultItems || []);
  const [newVaultTitle, setNewVaultTitle] = useState('');
  const [newVaultCategory, setNewVaultCategory] = useState<VaultItemCategory>('Website Backup');
  const [newVaultUrl, setNewVaultUrl] = useState('');
  const [newVaultNotes, setNewVaultNotes] = useState('');

  const handleAddVaultItem = () => {
    const title = newVaultTitle.trim();
    const url = newVaultUrl.trim();
    if (!title || !url) return;
    setVaultItems((prev) => [
      ...prev,
      {
        id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        category: newVaultCategory,
        url,
        addedAt: new Date().toISOString().split('T')[0],
        notes: newVaultNotes.trim(),
      },
    ]);
    setNewVaultTitle('');
    setNewVaultUrl('');
    setNewVaultNotes('');
  };

  const defaultStartDate = hosting?.startDate || new Date().toISOString().split('T')[0];
  
  // Default renewal date 1 year from start date if creating
  const defaultRenewalDate = hosting?.renewalDate || (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().split('T')[0];
  })();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const formData = new FormData(e.currentTarget);
    const customerName = (formData.get('customerName') as string)?.trim();
    const domain = (formData.get('domain') as string)?.trim();
    const renewalDate = (formData.get('renewalDate') as string)?.trim();

    if (!customerName || !domain || !renewalDate) {
      setModalTab('customer');
      setError('Customer name, website domain, and renewal date are required.');
      return;
    }

    startTransition(async () => {
      let res;
      if (hosting) {
        res = await updateHostingAccount(hosting.id, formData);
      } else {
        res = await createHostingAccount(formData);
      }

      if (res.success) {
        onSaved(res);
      } else {
        setError(res.error || 'An error occurred.');
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              {hosting ? 'Edit Hosting Account' : 'New Hosting Account'}
            </h3>
            <p className="text-xs text-gray-500">Track customer domain and renewal deadline</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg p-1">
            ✕
          </button>
        </div>

        {error && (
          <div className="my-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
            {error}
          </div>
        )}

        {/* Horizontal Tabs: Customer / Emails / Files */}
        <div className="flex items-center gap-2 border-b border-gray-200 mt-4">
          {(
            [
              { id: 'customer', label: 'Customer' },
              { id: 'emails', label: 'Emails' },
              { id: 'files', label: vaultItems.length > 0 ? `Files (${vaultItems.length})` : 'Files' },
            ] as const
          ).map((tab) => {
            const isActive = modalTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModalTab(tab.id)}
                className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer -mb-px ${
                  isActive
                    ? 'border-[#ff8f26] text-[#ff8f26]'
                    : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 mt-5 text-xs">
          {/* TAB 1: CUSTOMER */}
          <div className={modalTab === 'customer' ? 'space-y-4' : 'hidden'}>
            {/* Customer Name & Domain */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Customer / Business Name *</label>
                <input
                  type="text"
                  name="customerName"
                  defaultValue={hosting?.customerName || ''}
                  placeholder="e.g. John Doe / Apex Agency"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Website Domain *</label>
                <input
                  type="text"
                  name="domain"
                  defaultValue={hosting?.domain || ''}
                  placeholder="e.g. clientwebsite.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none font-mono"
                />
              </div>
            </div>

            {/* Email & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Customer Email</label>
                <input
                  type="email"
                  name="customerEmail"
                  defaultValue={hosting?.customerEmail || ''}
                  placeholder="client@example.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Customer Phone</label>
                <input
                  type="tel"
                  name="customerPhone"
                  defaultValue={hosting?.customerPhone || ''}
                  placeholder="+1 (555) 000-0000"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Plan Name & Price */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Hosting Plan</label>
                <select
                  name="planName"
                  defaultValue={hosting?.planName || 'Webhosting Annual Subscription'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
                >
                  <option value="Webhosting Annual Subscription">Webhosting Annual Subscription</option>
                  <option value="Domain + Webhosting Annual Bundle">Domain + Webhosting Annual Bundle</option>
                  <option value="The Growth Partner (Hosting Included)">The Growth Partner (Hosting Included)</option>
                  <option value="Enterprise Managed Cloud Hosting">Enterprise Managed Cloud Hosting</option>
                  <option value="Custom Plan">Custom Plan</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Amount ($ USD)</label>
                <input
                  type="number"
                  name="amount"
                  step="0.01"
                  defaultValue={hosting?.amount ?? 86.00}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Billing Cycle, Status & Client Portal Access */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Billing Cycle</label>
                <select
                  name="billingCycle"
                  defaultValue={hosting?.billingCycle || 'annual'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
                >
                  <option value="annual">Annual (Yearly)</option>
                  <option value="monthly">Monthly</option>
                  <option value="biannual">Biannual (Every 2 Years)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Status Override</label>
                <select
                  name="status"
                  defaultValue={hosting?.status || 'active'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
                >
                  <option value="active">Active</option>
                  <option value="pending_renewal">Expiring Soon</option>
                  <option value="overdue">Overdue</option>
                  <option value="suspended">Suspended / Inactive</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Client Portal Access</label>
                <select
                  name="portalEnabled"
                  defaultValue={hosting?.portalEnabled === false ? 'false' : 'true'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                >
                  <option value="true">Portal Enabled</option>
                  <option value="false">Portal Disabled</option>
                </select>
              </div>
            </div>

            {/* Start Date & Renewal Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Start Date</label>
                <input
                  type="date"
                  name="startDate"
                  defaultValue={defaultStartDate}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Renewal Date *</label>
                <input
                  type="date"
                  name="renewalDate"
                  defaultValue={defaultRenewalDate}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white font-medium text-orange-600"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Internal Notes / Registrar Details</label>
              <textarea
                name="notes"
                rows={2}
                defaultValue={hosting?.notes || ''}
                placeholder="e.g. Registered via Namecheap, DNS managed on Cloudflare..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
              />
            </div>

            {/* Welcome Email Checkbox (Only when creating a new account) */}
            {!hosting && (
              <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl flex items-start gap-3">
                <input
                  type="checkbox"
                  id="sendWelcomeEmail"
                  name="sendWelcomeEmail"
                  value="true"
                  defaultChecked
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                />
                <label htmlFor="sendWelcomeEmail" className="cursor-pointer select-none">
                  <span className="block font-semibold text-gray-900 text-xs">
                    Send Welcome Email immediately
                  </span>
                  <span className="block text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                    Sends an official welcome &amp; hosting confirmation email with domain, plan specs, and Client Portal link via Resend.
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* TAB 2: EMAILS */}
          <div className={modalTab === 'emails' ? 'space-y-4' : 'hidden'}>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-4">
              <div>
                <h4 className="font-bold text-gray-900 text-xs">MXRoute &amp; Webmail Configuration</h4>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Overrides global defaults if needed. Sub-user is auto-detected from your reseller account if left blank.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">MXRoute Mail Server</label>
                  <input
                    type="text"
                    name="mailServer"
                    defaultValue={hosting?.mailServer || ''}
                    placeholder="e.g. eagle.mxlogin.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">MXRoute Sub-User (Reseller)</label>
                  <input
                    type="text"
                    name="mailUsername"
                    defaultValue={hosting?.mailUsername || ''}
                    placeholder="Auto-detected or client username"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Webmail Login URL</label>
                  <input
                    type="url"
                    name="webmailUrl"
                    defaultValue={hosting?.webmailUrl || ''}
                    placeholder="https://panel.indevasa.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Max Self-Service Mailboxes
                  </label>
                  <input
                    type="number"
                    name="maxMailboxes"
                    min={1}
                    max={100}
                    defaultValue={hosting?.maxMailboxes ?? 10}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Fallback Email Accounts List (optional, comma separated)
                </label>
                <textarea
                  name="emailAccounts"
                  rows={2}
                  defaultValue={hosting?.emailAccounts?.join(', ') || ''}
                  placeholder="info@domain.com, sales@domain.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* TAB 3: FILES */}
          <div className={modalTab === 'files' ? 'space-y-4' : 'hidden'}>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-4">
              <div>
                <h4 className="font-bold text-gray-900 text-xs">Live File Explorer &amp; Instant Backup</h4>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Connect the client&apos;s repository so they can browse read-only files and download instant .zip backups in the portal.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    GitHub Repo (owner/repo)
                  </label>
                  <input
                    type="text"
                    name="githubRepo"
                    defaultValue={hosting?.githubRepo || ''}
                    placeholder="owner/repo-name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Cloud Project ID (for live status)
                  </label>
                  <input
                    type="text"
                    name="cloudProjectId"
                    defaultValue={hosting?.cloudProjectId || ''}
                    placeholder="prj_xxxxxxxxxxxx"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Client Files & Assets Vault Editor */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <input type="hidden" name="vaultItemsJson" value={JSON.stringify(vaultItems)} />
              <div>
                <h4 className="font-bold text-gray-900 text-xs">
                  Shared Brand Assets &amp; Documents Vault ({vaultItems.length})
                </h4>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Add extra downloadable links such as logo packs, PDF invoices, or manual backup archives.
                </p>
              </div>

              {vaultItems.length > 0 && (
                <div className="space-y-1.5">
                  {vaultItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-gray-900">{item.title}</span>
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 font-medium">
                          {item.category}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setVaultItems((prev) => prev.filter((v) => v.id !== item.id))}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex-shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newVaultTitle}
                  onChange={(e) => setNewVaultTitle(e.target.value)}
                  placeholder="File title (e.g. Brand Logo Pack)"
                  className="px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
                <select
                  value={newVaultCategory}
                  onChange={(e) => setNewVaultCategory(e.target.value as VaultItemCategory)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:ring-1 focus:ring-orange-500 focus:outline-none"
                >
                  <option value="Website Backup">Website Backup</option>
                  <option value="Brand Assets">Brand Assets</option>
                  <option value="Invoice / Document">Invoice / Document</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={newVaultUrl}
                  onChange={(e) => setNewVaultUrl(e.target.value)}
                  placeholder="https://drive.google.com/... or Storage URL"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono bg-white focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddVaultItem}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] flex-shrink-0 cursor-pointer"
                >
                  + Add File
                </button>
              </div>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 rounded-lg shadow-sm hover:shadow transition-all disabled:opacity-50"
            >
              {isPending ? 'Saving...' : hosting ? 'Update Account' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Send Renewal Reminder Email Modal Sub-component
 */
function SendReminderModal({
  hosting,
  onClose,
  onSend,
  onSendWelcome,
  isPending,
}: {
  hosting: HostingAccount;
  onClose: () => void;
  onSend: (customMsg: string) => void;
  onSendWelcome: (customMsg: string) => void;
  isPending: boolean;
}) {
  const [emailType, setEmailType] = useState<'reminder' | 'welcome'>('reminder');
  const [customMessage, setCustomMessage] = useState('');
  const hasEmail = Boolean(hosting.customerEmail && hosting.customerEmail.includes('@'));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasEmail) return;
    if (emailType === 'welcome') {
      onSendWelcome(customMessage.trim());
    } else {
      onSend(customMessage.trim());
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg ${emailType === 'welcome' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
              {emailType === 'welcome' ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">
                {emailType === 'welcome' ? 'Send Welcome Email' : 'Send Renewal Reminder'}
              </h3>
              <p className="text-xs text-gray-500">
                {emailType === 'welcome'
                  ? 'Official hosting confirmation with domain and plan specs'
                  : 'Delivered via Resend with dynamic Stripe Checkout'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg p-1">
            ✕
          </button>
        </div>

        {/* Email Type Segmented Control */}
        <div className="grid grid-cols-2 gap-2 mt-4 p-1 bg-gray-100 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setEmailType('reminder')}
            className={`py-2 px-3 rounded-lg transition-all ${
              emailType === 'reminder'
                ? 'bg-white text-orange-600 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Renewal Reminder
          </button>
          <button
            type="button"
            onClick={() => setEmailType('welcome')}
            className={`py-2 px-3 rounded-lg transition-all ${
              emailType === 'welcome'
                ? 'bg-white text-emerald-600 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Welcome Email
          </button>
        </div>

        {!hasEmail ? (
          <div className="my-4 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs">
            <p className="font-bold mb-1">Missing Recipient Email Address</p>
            <p>This customer does not have an email on file. Please edit this account to add their email before sending.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-4 text-xs">
            {/* Summary Details */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Recipient:</span>
                <span className="font-semibold text-slate-800">{hosting.customerEmail}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Domain:</span>
                <span className="font-mono font-medium text-orange-600">{hosting.domain}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan:</span>
                <span className="font-medium text-slate-800">{hosting.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Renewal Due Date:</span>
                <span className="font-medium text-slate-800">
                  {new Date(hosting.renewalDate + 'T00:00:00').toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200/60 items-center">
                <span className="font-semibold text-slate-700">Custom Billed Amount:</span>
                <span className="font-extrabold text-sm text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  ${hosting.amount.toFixed(2)} USD
                </span>
              </div>
            </div>

            {/* Email Type Info Callout */}
            {emailType === 'reminder' ? (
              <div className="p-3 bg-orange-50/70 border border-orange-200/70 rounded-xl flex items-start gap-2.5 text-orange-950">
                <span className="text-orange-500 text-sm mt-0.5">🔒</span>
                <p className="text-[11px] leading-relaxed">
                  A custom Stripe Checkout payment link for <strong>${hosting.amount.toFixed(2)} USD</strong> will automatically be attached to the email. When the client pays, their hosting will auto-renew for +1 year.
                </p>
              </div>
            ) : (
              <div className="p-3 bg-emerald-50/70 border border-emerald-200/70 rounded-xl flex items-start gap-2.5 text-emerald-950">
                <span className="text-emerald-600 text-sm mt-0.5">🎉</span>
                <p className="text-[11px] leading-relaxed">
                  Dispatches a branded welcome confirmation showing their <strong>active service status</strong>, plan specs, SSL security details, daily backups, <strong>Client Portal login link</strong>, and support channel contact info.
                </p>
              </div>
            )}

            {/* Optional Note */}
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Optional Message / Note to Client <span className="text-gray-400 font-normal">(Included in email)</span>
              </label>
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                rows={2}
                placeholder={
                  emailType === 'welcome'
                    ? "e.g. Welcome aboard! We've completed the DNS migration for your website."
                    : "e.g. As discussed, we have applied your preferred custom rate for this cycle."
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className={`px-5 py-2 text-xs font-semibold text-white rounded-lg shadow-sm hover:shadow transition-all disabled:opacity-50 flex items-center gap-1.5 ${
                  emailType === 'welcome'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
                    : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600'
                }`}
              >
                {isPending ? (
                  <>
                    <LoadingSpinner className="w-3.5 h-3.5 text-white" />
                    <span>Sending Email via Resend...</span>
                  </>
                ) : (
                  <>
                    <span>{emailType === 'welcome' ? 'Send Welcome Email' : 'Send Reminder Email'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
