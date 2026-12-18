'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import HostingManagement from './HostingManagement';
import type { HostingAccount } from '@/lib/hostingUtils';
import { logout } from '@/app/actions/auth';
import { ArrowUpRight } from '@/components/icons/ArrowIcons';

interface DashboardLayoutProps {
  salesContent: React.ReactNode;
  hostings: HostingAccount[];
  salesCount: number;
  dueSoonCount: number;
  overdueCount: number;
  expensesContent: React.ReactNode;
  expensesCount: number;
  emailsContent?: React.ReactNode;
  emailsSubscribersCount?: number;
  requestsContent?: React.ReactNode;
  openRequestsCount?: number;
  newRequestsCount?: number;
}

type DashboardTab = 'sales' | 'hostings' | 'expenses' | 'emails' | 'requests';

export default function DashboardLayout({
  salesContent,
  hostings,
  salesCount,
  dueSoonCount,
  overdueCount,
  expensesContent,
  expensesCount,
  emailsContent,
  emailsSubscribersCount = 0,
  requestsContent,
  openRequestsCount = 0,
  newRequestsCount = 0,
}: DashboardLayoutProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get('tab');
  const activeTab: DashboardTab =
    tabParam === 'hostings' ||
    tabParam === 'expenses' ||
    tabParam === 'emails' ||
    tabParam === 'requests'
      ? tabParam
      : 'sales';
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const switchTab = (tab: DashboardTab) => {
    setIsMobileMenuOpen(false);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', tab);
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const alertBadgeCount = dueSoonCount + overdueCount;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row font-sans">
      {/* Mobile Top Navbar with Logo and Drawer Toggle */}
      <header className="lg:hidden bg-white border-b border-gray-200 px-4 py-3.5 flex items-center justify-between sticky top-0 z-40 shadow-xs">
        <Link href="/" className="flex items-center gap-2.5 group" title="Return to Home Page">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white font-extrabold text-lg shadow-sm group-hover:scale-105 transition-transform">
            I
          </div>
          <div>
            <span className="text-lg font-bold text-gray-900 tracking-tight">Indeva</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-600 ml-1.5 px-1.5 py-0.5 bg-orange-50 border border-orange-200 rounded">
              Admin
            </span>
          </div>
        </Link>

        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="p-2 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 focus:outline-none transition-colors"
          aria-label="Toggle Navigation"
        >
          {isMobileMenuOpen ? (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </header>

      {/* Backdrop for Mobile Drawer */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar Navigation (Light Theme) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 bottom-0 z-50 w-72 bg-white text-gray-700 border-r border-gray-200/90 flex flex-col justify-between shadow-xs transition-transform duration-300 ease-in-out ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } h-screen`}
      >
        <div className="p-5 flex flex-col h-full overflow-y-auto">
          {/* Top Logo & Branding (Clickable to Home) */}
          <div className="pb-5 border-b border-gray-100">
            <Link
              href="/"
              className="flex items-center gap-3 group p-2 -m-2 rounded-xl hover:bg-orange-50/50 transition-all"
              title="Indeva Websites - Return to Home"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white font-extrabold text-xl shadow-sm group-hover:scale-105 transition-transform">
                I
              </div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-gray-900 tracking-tight group-hover:text-orange-600 transition-colors">
                  Indeva
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 px-1.5 py-0.5 bg-orange-50 border border-orange-200 rounded">
                  Admin
                </span>
              </div>
            </Link>
          </div>

          {/* Navigation Section */}
          <div className="mt-6 flex-1 space-y-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 px-3 mb-2">
                Operations
              </p>
              <nav className="space-y-1.5">
                {/* Sales & Revenue Tab */}
                <button
                  onClick={() => switchTab('sales')}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                    activeTab === 'sales'
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-sm'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <svg className={`w-5 h-5 ${activeTab === 'sales' ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                    <span>Sales & Revenue</span>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    activeTab === 'sales' 
                      ? 'bg-white/25 text-white' 
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    {salesCount}
                  </span>
                </button>

                {/* Hosting Accounts & Renewals Tab */}
                <button
                  onClick={() => switchTab('hostings')}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                    activeTab === 'hostings'
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-sm'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <svg className={`w-5 h-5 ${activeTab === 'hostings' ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2" />
                    </svg>
                    <span>Hosting Renewals</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {alertBadgeCount > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        overdueCount > 0 
                          ? 'bg-rose-500 text-white animate-pulse' 
                          : 'bg-amber-500 text-white'
                      }`}>
                        {alertBadgeCount}
                      </span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                      activeTab === 'hostings' 
                        ? 'bg-white/25 text-white' 
                        : 'bg-gray-100 text-gray-600'
                    }`}>
                      {hostings.length}
                    </span>
                  </div>
                </button>

                {/* Company Expenses Tab */}
                <button
                  onClick={() => switchTab('expenses')}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                    activeTab === 'expenses'
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-sm'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <svg className={`w-5 h-5 ${activeTab === 'expenses' ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    <span>Expenses (Gastos)</span>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    activeTab === 'expenses' 
                      ? 'bg-white/25 text-white' 
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    {expensesCount}
                  </span>
                </button>

                {/* Weekly Email Series Tab */}
                <button
                  onClick={() => switchTab('emails')}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                    activeTab === 'emails'
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-sm'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <svg className={`w-5 h-5 ${activeTab === 'emails' ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span>Monday Tips Series</span>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    activeTab === 'emails'
                      ? 'bg-white/25 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    {emailsSubscribersCount}
                  </span>
                </button>

                {/* Client Change Requests Log Tab */}
                <button
                  onClick={() => switchTab('requests')}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                    activeTab === 'requests'
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-sm'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <svg className={`w-5 h-5 ${activeTab === 'requests' ? 'text-white' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                    <span>Change Requests</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {newRequestsCount > 0 && activeTab !== 'requests' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-orange-500 text-white">
                        {newRequestsCount} new
                      </span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                      activeTab === 'requests'
                        ? 'bg-white/25 text-white'
                        : 'bg-gray-100 text-gray-600'
                    }`}>
                      {openRequestsCount}
                    </span>
                  </div>
                </button>
              </nav>
            </div>

            {/* Quick Links Section */}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 px-3 mb-2">
                Quick Links
              </p>
              <div className="space-y-1">
                <Link
                  href="/"
                  target="_blank"
                  className="group flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-50 border border-transparent hover:border-gray-200 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <svg className="w-4 h-4 text-gray-400 group-hover:text-gray-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                    Live Website
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600 transition-colors" />
                </Link>

                <Link
                  href="/book-free-audit"
                  target="_blank"
                  className="group flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-50 border border-transparent hover:border-gray-200 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <svg className="w-4 h-4 text-gray-400 group-hover:text-gray-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Free Audit Form
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600 transition-colors" />
                </Link>
              </div>
            </div>
          </div>

          {/* Bottom Sidebar: Status & Logout */}
          <div className="pt-4 border-t border-gray-100 space-y-3">
            {/* System Status Pill */}
            <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/80 flex items-center justify-between text-xs">
              <span className="text-gray-500 font-medium">Database</span>
              <span className="flex items-center gap-1.5 text-emerald-600 font-semibold text-[11px]">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Connected
              </span>
            </div>

            {/* Logout Action */}
            <form action={logout}>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium text-gray-600 hover:text-rose-600 hover:bg-rose-50 border border-gray-200 hover:border-rose-200 transition-all"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span>End Session (Logout)</span>
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 min-w-0 p-4 sm:p-8 lg:p-10 max-w-[100rem]">
        {/* Dynamic View Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
              {activeTab === 'sales'
                ? 'Sales & Revenue Stream'
                : activeTab === 'hostings'
                  ? 'Hosting Accounts & Renewals'
                  : activeTab === 'emails'
                    ? 'Monday Website Tips Series'
                    : activeTab === 'requests'
                      ? 'Client Change Requests'
                      : 'Company Expenses (Gastos)'}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {activeTab === 'sales' 
                ? 'Real-time sales tracking from Stripe and customer transactions' 
                : activeTab === 'hostings'
                  ? 'Customer domain lifecycle, renewal deadlines, and recurring revenue management'
                  : activeTab === 'emails'
                    ? 'Automated bilingual (EN + ES) Monday emails helping active hosting clients grow their websites'
                    : activeTab === 'requests'
                      ? 'Incoming website updates, email help, and backup requests submitted via the Client Portal'
                      : 'Track operational costs, software subscriptions, vendors and business deductions'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {activeTab === 'sales' && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('open-record-payment-modal'));
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs hover:from-orange-600 hover:to-amber-600 active:scale-98 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Record Payment</span>
              </button>
            )}

            {activeTab === 'hostings' && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('open-add-hosting-modal'));
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs hover:from-orange-600 hover:to-amber-600 active:scale-98 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Add Hosting Account</span>
              </button>
            )}

            {activeTab === 'expenses' && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('open-record-expense-modal'));
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs hover:from-orange-600 hover:to-amber-600 active:scale-98 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Record Expense</span>
              </button>
            )}

            {activeTab === 'emails' && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('open-add-episode-modal'));
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs hover:from-orange-600 hover:to-amber-600 active:scale-98 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>New Episode</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'sales' ? (
          <div>{salesContent}</div>
        ) : activeTab === 'hostings' ? (
          <div>
            <HostingManagement initialHostings={hostings} />
          </div>
        ) : activeTab === 'emails' ? (
          <div>{emailsContent}</div>
        ) : activeTab === 'requests' ? (
          <div>{requestsContent}</div>
        ) : (
          <div>{expensesContent}</div>
        )}
      </main>
    </div>
  );
}
