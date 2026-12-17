'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACTIVE_HOSTING_LIST_ID,
  buildCampaignSubject,
  getWeekdayLabel,
  getWeekdayShort,
  MONDAY_TIPS_CAMPAIGN_ID,
  WEEKDAY_OPTIONS,
  type CampaignEmail,
  type CampaignType,
  type MailingCampaign,
  type MailingDispatchLog,
  type MailingLanguageMode,
  type MailingList,
  type MailingListMember,
} from '@/lib/mailing';
import {
  addListMemberAction,
  bulkAddListMembersAction,
  createCampaignAction,
  createMailingListAction,
  deleteCampaignAction,
  deleteCampaignEmailAction,
  deleteMailingListAction,
  dispatchCampaignAction,
  getMailingDashboardData,
  removeListMemberAction,
  saveCampaignEmailAction,
  sendCampaignTestEmailAction,
  toggleGlobalUnsubscribeAction,
  updateCampaignSettingsAction,
  updateMailingListAction,
} from '@/app/actions/mailing';
import {
  AddMemberModal,
  BulkImportMembersModal,
  ConfirmSendModal,
  CreateCampaignModal,
  CampaignEmailEditorModal,
  EmailPreviewModal,
  ListFormModal,
  SendTestModal,
} from '@/components/dashboard/MailingModals';
import { LoadingSpinner } from '@/components/icons/ArrowIcons';

interface MailingManagementProps {
  initialLists: MailingList[];
  initialCampaigns: MailingCampaign[];
  initialLogs: MailingDispatchLog[];
}

function formatDateTime(iso?: string) {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatLangBadge(mode: MailingLanguageMode) {
  if (mode === 'en') return 'EN';
  if (mode === 'es') return 'ES';
  return 'EN + ES';
}

function createBlankEmail(campaign: MailingCampaign): CampaignEmail {
  const nextOrder = campaign.emails.length + 1;
  const lang = campaign.defaultLanguage || 'en';
  return {
    id: `email-${nextOrder}-${Date.now().toString(36)}`,
    order: nextOrder,
    languageMode: lang,
    categoryEn: campaign.name,
    categoryEs: campaign.name,
    subjectEn: '',
    subjectEs: '',
    headlineEn: '',
    headlineEs: '',
    introEn: '',
    introEs: '',
    pointsEn: campaign.type === 'series' && lang !== 'es' ? [{ heading: '', body: '' }] : [],
    pointsEs: campaign.type === 'series' && lang !== 'en' ? [{ heading: '', body: '' }] : [],
    actionStepEn: '',
    actionStepEs: '',
    ctaLabelEn: 'Open Your Client Portal',
    ctaLabelEs: 'Abrir Portal de Clientes',
    ctaTarget: 'portal',
  };
}

export default function MailingManagement({
  initialLists,
  initialCampaigns,
  initialLogs,
}: MailingManagementProps) {
  const [lists, setLists] = useState<MailingList[]>(initialLists);
  const [campaigns, setCampaigns] = useState<MailingCampaign[]>(initialCampaigns);
  const [logs, setLogs] = useState<MailingDispatchLog[]>(initialLogs);

  const [mainTab, setMainTab] = useState<'campaigns' | 'lists' | 'history'>('campaigns');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [selectedListId, setSelectedListId] = useState<string>(
    initialLists[0]?.id || ACTIVE_HOSTING_LIST_ID
  );

  // Filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'subscribed' | 'unsubscribed'>('all');
  const [historyCampaignFilter, setHistoryCampaignFilter] = useState<string>('all');

  // Toast feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Busy flags
  const [busyAction, setBusyAction] = useState(false);
  const [busyEmailAction, setBusyEmailAction] = useState<string | null>(null);

  // Modals
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [editingEmail, setEditingEmail] = useState<{
    campaign: MailingCampaign;
    email: CampaignEmail;
  } | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    campaign: MailingCampaign;
    email: CampaignEmail;
  } | null>(null);
  const [testTarget, setTestTarget] = useState<{
    campaign: MailingCampaign;
    email: CampaignEmail;
  } | null>(null);
  const [confirmSendTarget, setConfirmSendTarget] = useState<{
    campaign: MailingCampaign;
    email: CampaignEmail;
  } | null>(null);
  const [listModal, setListModal] = useState<{ open: boolean; editing: MailingList | null }>({
    open: false,
    editing: null,
  });
  const [showAddMember, setShowAddMember] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [openEmailMenu, setOpenEmailMenu] = useState<{
    campaign: MailingCampaign;
    email: CampaignEmail;
    idx: number;
    isUpNext: boolean;
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);
  const emailMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openEmailMenu) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (emailMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-email-menu-trigger="true"]')) return;
      setOpenEmailMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenEmailMenu(null);
    };
    const handleViewportChange = () => setOpenEmailMenu(null);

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
  }, [openEmailMenu]);

  const toggleEmailRowMenu = (
    campaign: MailingCampaign,
    email: CampaignEmail,
    idx: number,
    isUpNext: boolean,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (openEmailMenu?.email.id === email.id) {
      setOpenEmailMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - rect.right);
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < 240) {
      setOpenEmailMenu({
        campaign,
        email,
        idx,
        isUpNext,
        bottom: window.innerHeight - rect.top + 6,
        right,
      });
    } else {
      setOpenEmailMenu({
        campaign,
        email,
        idx,
        isUpNext,
        top: rect.bottom + 6,
        right,
      });
    }
  };

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  // Listen for DashboardLayout header "+ New Campaign" CTA
  useEffect(() => {
    const handleOpen = () => {
      setMainTab('campaigns');
      setShowCreateCampaign(true);
    };
    window.addEventListener('open-new-campaign-modal', handleOpen);
    return () => window.removeEventListener('open-new-campaign-modal', handleOpen);
  }, []);

  const refreshData = async () => {
    try {
      const fresh = await getMailingDashboardData();
      setLists(fresh.lists);
      setCampaigns(fresh.campaigns);
      setLogs(fresh.logs);
    } catch (err) {
      console.error('Failed to refresh mailing data:', err);
    }
  };

  // Derived data helpers
  const listsById = useMemo(() => {
    const map = new Map<string, MailingList>();
    for (const l of lists) map.set(l.id, l);
    return map;
  }, [lists]);

  const resolveCampaignAudience = useCallback(
    (campaign: MailingCampaign): {
      recipients: MailingListMember[];
      subscribed: MailingListMember[];
      unsubscribedCount: number;
      listNames: string[];
    } => {
      const byEmail = new Map<string, MailingListMember>();
      const listNames: string[] = [];

      for (const id of campaign.listIds) {
        const list = listsById.get(id);
        if (!list) continue;
        listNames.push(list.name);
        for (const m of list.members) {
          if (!byEmail.has(m.email)) byEmail.set(m.email, m);
        }
      }

      const recipients = Array.from(byEmail.values());
      const subscribed = recipients.filter((r) => !r.unsubscribed);
      return {
        recipients,
        subscribed,
        unsubscribedCount: recipients.length - subscribed.length,
        listNames,
      };
    },
    [listsById]
  );

  // KPIs
  const uniqueSubscribedContacts = useMemo(() => {
    const set = new Set<string>();
    for (const list of lists) {
      for (const m of list.members) {
        if (!m.unsubscribed) set.add(m.email);
      }
    }
    return set.size;
  }, [lists]);

  const scheduledCampaignsCount = useMemo(
    () => campaigns.filter((c) => c.scheduleEnabled).length,
    [campaigns]
  );

  const totalEmailsDispatched = useMemo(
    () => logs.reduce((acc, l) => acc + (l.sentCount || 0), 0),
    [logs]
  );

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) || null,
    [campaigns, selectedCampaignId]
  );

  const selectedList = useMemo(
    () => lists.find((l) => l.id === selectedListId) || lists[0] || null,
    [lists, selectedListId]
  );

  const filteredListMembers = useMemo(() => {
    if (!selectedList) return [];
    const q = memberSearch.trim().toLowerCase();
    return selectedList.members.filter((m) => {
      if (memberStatusFilter === 'subscribed' && m.unsubscribed) return false;
      if (memberStatusFilter === 'unsubscribed' && !m.unsubscribed) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.domain && m.domain.toLowerCase().includes(q)) ||
        (m.notes && m.notes.toLowerCase().includes(q))
      );
    });
  }, [selectedList, memberSearch, memberStatusFilter]);

  const filteredLogs = useMemo(() => {
    if (historyCampaignFilter === 'all') return logs;
    return logs.filter((l) => l.campaignId === historyCampaignFilter);
  }, [logs, historyCampaignFilter]);

  // ---------- Handlers ----------

  const handleCreateCampaign = async (input: {
    name: string;
    description: string;
    type: CampaignType;
    defaultLanguage: MailingLanguageMode;
    listIds: string[];
    scheduleEnabled: boolean;
    scheduleDayOfWeek: number;
  }) => {
    setBusyAction(true);
    try {
      const res = await createCampaignAction(input);
      if (!res.success || !res.campaign) {
        showFeedback('error', res.error || 'Failed to create campaign.');
        return;
      }
      setShowCreateCampaign(false);
      await refreshData();
      setSelectedCampaignId(res.campaign.id);
      // Immediately open the editor for the starter email so user can compose right away
      if (res.campaign.emails[0]) {
        setEditingEmail({ campaign: res.campaign, email: res.campaign.emails[0] });
      }
      showFeedback('success', `Campaign "${res.campaign.name}" created.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateCampaignSettings = async (
    campaignId: string,
    patch: {
      listIds?: string[];
      scheduleEnabled?: boolean;
      scheduleDayOfWeek?: number;
      nextEmailIndex?: number;
    }
  ) => {
    setBusyAction(true);
    try {
      const res = await updateCampaignSettingsAction({ campaignId, ...patch });
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to update campaign settings.');
        return;
      }
      await refreshData();
      showFeedback('success', 'Campaign settings updated.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteCampaign = async (campaign: MailingCampaign) => {
    if (campaign.isSystem || campaign.id === MONDAY_TIPS_CAMPAIGN_ID) return;
    if (!confirm(`Delete campaign "${campaign.name}"? This cannot be undone.`)) return;
    setBusyAction(true);
    try {
      const res = await deleteCampaignAction(campaign.id);
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to delete campaign.');
        return;
      }
      if (selectedCampaignId === campaign.id) setSelectedCampaignId(null);
      await refreshData();
      showFeedback('success', `Campaign "${campaign.name}" deleted.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveEmail = async (campaignId: string, email: CampaignEmail) => {
    setBusyAction(true);
    try {
      const res = await saveCampaignEmailAction(campaignId, email);
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to save email.');
        return;
      }
      setEditingEmail(null);
      await refreshData();
      showFeedback('success', 'Email saved successfully.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteEmail = async (campaign: MailingCampaign, email: CampaignEmail) => {
    if (!confirm(`Delete Email #${email.order} from "${campaign.name}"?`)) return;
    setBusyAction(true);
    try {
      const res = await deleteCampaignEmailAction(campaign.id, email.id);
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to delete email.');
        return;
      }
      await refreshData();
      showFeedback('success', 'Email removed from campaign.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendTest = async (
    testEmail: string,
    sampleName: string,
    sampleDomain: string
  ) => {
    if (!testTarget) return;
    setBusyAction(true);
    try {
      const res = await sendCampaignTestEmailAction({
        campaignId: testTarget.campaign.id,
        emailId: testTarget.email.id,
        testEmail,
        sampleName,
        sampleDomain,
      });
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to send test email.');
        return;
      }
      setTestTarget(null);
      showFeedback('success', `Test email sent to ${testEmail}!`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmLiveSend = async () => {
    if (!confirmSendTarget) return;
    setBusyAction(true);
    try {
      const res = await dispatchCampaignAction({
        campaignId: confirmSendTarget.campaign.id,
        emailId: confirmSendTarget.email.id,
        trigger: 'manual',
      });
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to send campaign.');
        return;
      }
      setConfirmSendTarget(null);
      await refreshData();
      showFeedback(
        'success',
        `Sent to ${res.sentCount} contact${res.sentCount === 1 ? '' : 's'}${
          res.failedCount ? ` (${res.failedCount} failed)` : ''
        }.`
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitList = async (name: string, description: string) => {
    setBusyAction(true);
    try {
      if (listModal.editing) {
        const res = await updateMailingListAction({
          listId: listModal.editing.id,
          name,
          description,
        });
        if (!res.success) {
          showFeedback('error', res.error || 'Failed to update list.');
          return;
        }
        setListModal({ open: false, editing: null });
        await refreshData();
        showFeedback('success', `List "${name}" updated.`);
      } else {
        const res = await createMailingListAction({ name, description });
        if (!res.success || !res.list) {
          showFeedback('error', res.error || 'Failed to create list.');
          return;
        }
        setListModal({ open: false, editing: null });
        await refreshData();
        setSelectedListId(res.list.id);
        showFeedback('success', `List "${res.list.name}" created.`);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteList = async (list: MailingList) => {
    if (list.source === 'hosting_sync') return;
    if (
      !confirm(
        `Delete mailing list "${list.name}" and its ${list.members.length} manual member(s)?`
      )
    ) {
      return;
    }
    setBusyAction(true);
    try {
      const res = await deleteMailingListAction(list.id);
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to delete list.');
        return;
      }
      if (selectedListId === list.id) setSelectedListId(ACTIVE_HOSTING_LIST_ID);
      await refreshData();
      showFeedback('success', `List "${list.name}" deleted.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddMember = async (input: {
    name: string;
    email: string;
    domain: string;
    notes: string;
  }) => {
    if (!selectedList) return;
    setBusyAction(true);
    try {
      const res = await addListMemberAction({
        listId: selectedList.id,
        ...input,
      });
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to add member.');
        return;
      }
      setShowAddMember(false);
      await refreshData();
      showFeedback('success', `Added ${input.email} to "${selectedList.name}".`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkImport = async (
    entries: Array<{ email: string; name?: string; domain?: string }>
  ) => {
    if (!selectedList) return;
    setBusyAction(true);
    try {
      const res = await bulkAddListMembersAction({
        listId: selectedList.id,
        entries,
      });
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to import contacts.');
        return;
      }
      setShowBulkImport(false);
      await refreshData();
      showFeedback(
        'success',
        `Imported ${'added' in res ? res.added : entries.length} contacts into "${selectedList.name}".`
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveMember = async (listId: string, email: string) => {
    if (!confirm(`Remove ${email} from this mailing list?`)) return;
    setBusyEmailAction(email);
    try {
      const res = await removeListMemberAction(listId, email);
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to remove member.');
        return;
      }
      await refreshData();
      showFeedback('success', `Removed ${email} from list.`);
    } finally {
      setBusyEmailAction(null);
    }
  };

  const handleToggleUnsubscribe = async (email: string, nextUnsubscribed: boolean) => {
    setBusyEmailAction(email);
    try {
      const res = await toggleGlobalUnsubscribeAction(email, nextUnsubscribed);
      if (!res.success) {
        showFeedback('error', res.error || 'Failed to update subscription status.');
        return;
      }
      await refreshData();
      showFeedback(
        'success',
        nextUnsubscribed ? `${email} marked unsubscribed.` : `${email} resubscribed.`
      );
    } finally {
      setBusyEmailAction(null);
    }
  };

  // Audience for confirmSendTarget if open
  const confirmAudience = useMemo(() => {
    if (!confirmSendTarget) return null;
    return resolveCampaignAudience(confirmSendTarget.campaign);
  }, [confirmSendTarget, resolveCampaignAudience]);

  const previewAudience = useMemo(() => {
    if (!previewTarget) return [];
    return resolveCampaignAudience(previewTarget.campaign).recipients;
  }, [previewTarget, resolveCampaignAudience]);

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {feedback && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="bg-white rounded-xl shadow-xs p-5 border border-slate-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Campaigns
            </p>
            <span className="p-2 rounded-lg bg-orange-50 text-[#ff8f26]">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">
            {campaigns.length}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {scheduledCampaignsCount} automated weekly schedule{scheduledCampaignsCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-xs p-5 border border-slate-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mailing Lists
            </p>
            <span className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">
            {lists.length}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            1 auto-synced + {Math.max(0, lists.length - 1)} custom list{lists.length - 1 === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-xs p-5 border border-slate-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Subscribed Contacts
            </p>
            <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 mt-2">
            {uniqueSubscribedContacts}
          </p>
          <p className="text-xs text-slate-400 mt-1">Unique active emails across all lists</p>
        </div>

        <div className="bg-white rounded-xl shadow-xs p-5 border border-slate-200/80">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Emails Delivered
            </p>
            <span className="p-2 rounded-lg bg-purple-50 text-purple-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">
            {totalEmailsDispatched}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {logs[0]?.sentAt ? `Last sent ${formatDateTime(logs[0].sentAt)}` : 'No dispatches yet'}
          </p>
        </div>
      </div>

      {/* Horizontal Sub-Tabs (No scrollbar) */}
      <div className="border-b border-slate-200">
        <div className="flex items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[
            { id: 'campaigns', label: 'Campaigns', count: campaigns.length },
            { id: 'lists', label: 'Lists & Members', count: lists.length },
            { id: 'history', label: 'Send History', count: logs.length },
          ].map((tab) => {
            const active = mainTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMainTab(tab.id as 'campaigns' | 'lists' | 'history')}
                className={`relative pb-3 text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  active ? 'text-[#ff8f26]' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    active
                      ? 'bg-orange-50 text-[#ff8f26]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#ff8f26] rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== TAB 1: CAMPAIGNS ==================== */}
      {mainTab === 'campaigns' && !selectedCampaign && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {campaigns.map((campaign) => {
              const audience = resolveCampaignAudience(campaign);
              const nextEmail =
                campaign.type === 'series'
                  ? campaign.emails[campaign.nextEmailIndex]
                  : campaign.emails[0];

              return (
                <div
                  key={campaign.id}
                  className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-slate-900 truncate">
                            {campaign.name}
                          </h3>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                              campaign.type === 'series'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200/80'
                                : 'bg-amber-50 text-amber-800 border-amber-200/80'
                            }`}
                          >
                            {campaign.type === 'series' ? 'Series' : 'Broadcast'}
                          </span>
                          {campaign.scheduleEnabled && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                              Auto · {getWeekdayShort(campaign.scheduleDayOfWeek)}
                            </span>
                          )}
                        </div>
                        {campaign.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                            {campaign.description}
                          </p>
                        )}
                      </div>

                      {!campaign.isSystem && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCampaign(campaign)}
                          title="Delete campaign"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                          Emails
                        </span>
                        <span className="font-bold text-slate-900">
                          {campaign.emails.length}{' '}
                          {campaign.type === 'series' ? 'episodes' : 'email'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                          Audience
                        </span>
                        <span className="font-bold text-emerald-700">
                          {audience.subscribed.length} subscribed
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                          Lists
                        </span>
                        <span
                          className="font-semibold text-slate-700 truncate block"
                          title={audience.listNames.join(', ')}
                        >
                          {audience.listNames.join(', ') || 'None'}
                        </span>
                      </div>
                    </div>

                    {nextEmail && (
                      <div className="text-xs text-slate-600 flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-orange-50 text-[#ff8f26] border border-orange-200/70 shrink-0">
                          {campaign.type === 'series' ? `Next #${nextEmail.order}` : 'Ready'}
                        </span>
                        <span className="truncate font-medium">
                          {nextEmail.subjectEn || nextEmail.subjectEs || 'Untitled Email'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <span className="text-[11px] text-slate-400">
                      {campaign.lastSentAt
                        ? `Last sent ${formatDateTime(campaign.lastSentAt)}`
                        : 'Never sent yet'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCampaignId(campaign.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#0C1322] hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <span>Manage Campaign</span>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SELECTED CAMPAIGN WORKSPACE ==================== */}
      {mainTab === 'campaigns' && selectedCampaign && (() => {
        const audience = resolveCampaignAudience(selectedCampaign);

        return (
          <div className="space-y-5">
            {/* Back + Campaign Header */}
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCampaignId(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#ff8f26] transition-colors cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                    <span>All Campaigns</span>
                  </button>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {selectedCampaign.name}
                    </h2>
                    <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {selectedCampaign.type === 'series' ? 'Multi-Email Series' : 'One-Time Broadcast'}
                    </span>
                  </div>
                  {selectedCampaign.description && (
                    <p className="text-xs text-slate-500">{selectedCampaign.description}</p>
                  )}
                </div>

                {selectedCampaign.type === 'series' && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingEmail({
                        campaign: selectedCampaign,
                        email: createBlankEmail(selectedCampaign),
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors shrink-0 cursor-pointer"
                  >
                    <span>+ Add Email to Series</span>
                  </button>
                )}
              </div>

              {/* Campaign Target Lists & Weekly Schedule Settings */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                {/* Target Lists Multi-Toggle */}
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Target Mailing Lists ({audience.subscribed.length} active subscribers)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {lists.map((list) => {
                      const active = selectedCampaign.listIds.includes(list.id);
                      const count = list.members.filter((m) => !m.unsubscribed).length;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          disabled={busyAction}
                          onClick={() => {
                            const nextIds = active
                              ? selectedCampaign.listIds.filter((id) => id !== list.id)
                              : [...selectedCampaign.listIds, list.id];
                            if (nextIds.length === 0) return;
                            handleUpdateCampaignSettings(selectedCampaign.id, {
                              listIds: nextIds,
                            });
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-orange-50 text-[#ff8f26] border-[#ff8f26]/60'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{active ? '✓' : '+'}</span>
                          <span>{list.name}</span>
                          <span className="text-[10px] opacity-75">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Automated Weekly Schedule */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 rounded-xl px-4 py-3 border border-slate-200/70">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Automated Weekly Schedule
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedCampaign.scheduleEnabled
                        ? `Active — sends every ${getWeekdayLabel(selectedCampaign.scheduleDayOfWeek)} at 10:00 AM CT`
                        : 'Paused — manual send only'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={selectedCampaign.scheduleDayOfWeek}
                      disabled={busyAction}
                      onChange={(e) =>
                        handleUpdateCampaignSettings(selectedCampaign.id, {
                          scheduleDayOfWeek: Number(e.target.value),
                        })
                      }
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                    >
                      {WEEKDAY_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        handleUpdateCampaignSettings(selectedCampaign.id, {
                          scheduleEnabled: !selectedCampaign.scheduleEnabled,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedCampaign.scheduleEnabled
                          ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {selectedCampaign.scheduleEnabled ? 'Active' : 'Enable'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Emails Table (Matches Sales / Expenses / Hosting Table Style) */}
            <div className="bg-white rounded-xl shadow-xs overflow-hidden border border-slate-200/80">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedCampaign.type === 'series' ? 'Campaign Email Sequence' : 'Broadcast Email'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Preview desktop &amp; mobile layout, send a test to yourself, or dispatch live to{' '}
                    <strong>{audience.subscribed.length}</strong> subscribed contacts.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                  {selectedCampaign.emails.length}{' '}
                  {selectedCampaign.emails.length === 1 ? 'email' : 'emails'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50/75 border-b border-slate-200/80">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                        #
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                        Subject &amp; Headline
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                        Language
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-slate-100">
                    {selectedCampaign.emails.map((email, idx) => {
                      const isUpNext =
                        selectedCampaign.type === 'series' &&
                        idx === selectedCampaign.nextEmailIndex;
                      const displaySubject = buildCampaignSubject(
                        email,
                        { firstName: 'Client', name: 'Client', domain: 'yourwebsite.com' },
                        selectedCampaign.type
                      );

                      return (
                        <tr
                          key={email.id}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            isUpNext ? 'bg-orange-50/30' : ''
                          }`}
                        >
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="text-xs font-bold text-slate-700">
                              {selectedCampaign.type === 'series' ? `Week ${email.order}` : '#1'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 max-w-md">
                            <div className="font-semibold text-slate-900 truncate" title={displaySubject}>
                              {displaySubject}
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {email.headlineEn || email.headlineEs}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">
                              {formatLangBadge(email.languageMode)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {isUpNext ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800">
                                Up Next
                              </span>
                            ) : email.sentAt ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                                Sent {new Date(email.sentAt).toLocaleDateString()}
                              </span>
                            ) : selectedCampaign.type === 'series' &&
                              idx < selectedCampaign.nextEmailIndex ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                                Completed
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                                {selectedCampaign.type === 'series' ? 'Queued' : 'Draft'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {/* Primary Visible Action Icon: Edit */}
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingEmail({ campaign: selectedCampaign, email })
                                }
                                title="Edit email"
                                aria-label={`Edit ${displaySubject}`}
                                className="inline-flex items-center justify-center w-8 h-8 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>

                              {/* Three-Dots Overflow Menu Trigger */}
                              <button
                                type="button"
                                data-email-menu-trigger="true"
                                onClick={(e) =>
                                  toggleEmailRowMenu(selectedCampaign, email, idx, isUpNext, e)
                                }
                                aria-haspopup="menu"
                                aria-expanded={openEmailMenu?.email.id === email.id}
                                aria-label={`More actions for ${displaySubject}`}
                                title="More actions"
                                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
                                  openEmailMenu?.email.id === email.id
                                    ? 'bg-slate-100 text-slate-900 border-slate-300'
                                    : 'bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-slate-200'
                                }`}
                              >
                                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M10 6a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
                                </svg>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== TAB 2: LISTS & MEMBERS ==================== */}
      {mainTab === 'lists' && (
        <div className="space-y-5">
          {/* Lists Selector Row */}
          <div className="flex flex-wrap items-stretch gap-3">
            {lists.map((list) => {
              const isSelected = selectedList?.id === list.id;
              const subCount = list.members.filter((m) => !m.unsubscribed).length;

              return (
                <div
                  key={list.id}
                  onClick={() => setSelectedListId(list.id)}
                  className={`flex-1 min-w-[220px] max-w-xs p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'bg-orange-50/40 border-[#ff8f26] ring-1 ring-[#ff8f26]/30 shadow-xs'
                      : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 truncate">
                        {list.name}
                      </div>
                      {list.source === 'hosting_sync' ? (
                        <span className="inline-block mt-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                          Auto-Synced
                        </span>
                      ) : (
                        <span className="inline-block mt-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          Custom List
                        </span>
                      )}
                    </div>
                    {list.source === 'custom' && (
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setListModal({ open: true, editing: list })}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
                          title="Edit list"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteList(list)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                          title="Delete list"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    <strong className="text-slate-900">{subCount}</strong> subscribed ·{' '}
                    {list.members.length} total
                  </div>
                </div>
              );
            })}

            {/* Create New List Card */}
            <button
              type="button"
              onClick={() => setListModal({ open: true, editing: null })}
              className="min-w-[180px] p-4 rounded-xl border-2 border-dashed border-slate-200 hover:border-[#ff8f26] hover:bg-orange-50/30 transition-all flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-[#ff8f26] cursor-pointer"
            >
              <span className="text-lg font-bold leading-none">+</span>
              <span className="text-xs font-semibold">Create New List</span>
            </button>
          </div>

          {/* Selected List Toolbar + Members Table */}
          {selectedList && (
            <>
              <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
                <div className="flex flex-col xl:flex-row xl:flex-wrap xl:items-center justify-between gap-3">
                  {/* Status Filter Pills */}
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: `All (${selectedList.members.length})` },
                        {
                          id: 'subscribed',
                          label: `Subscribed (${
                            selectedList.members.filter((m) => !m.unsubscribed).length
                          })`,
                        },
                        {
                          id: 'unsubscribed',
                          label: `Unsubscribed (${
                            selectedList.members.filter((m) => m.unsubscribed).length
                          })`,
                        },
                      ] as const
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setMemberStatusFilter(pill.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          memberStatusFilter === pill.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  {/* Right Side: Search + Add Member + Bulk Import */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 xl:ml-auto">
                    <div className="relative flex-1 sm:w-60">
                      <input
                        type="text"
                        placeholder="Search member name, email, domain..."
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
                      />
                      <svg
                        className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddMember(true)}
                        className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        + Add Member
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBulkImport(true)}
                        title="Bulk import members"
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Bulk Import
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Members Table */}
              <div className="bg-white rounded-xl shadow-xs overflow-hidden border border-slate-200/80">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{selectedList.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedList.description || 'Manage contacts subscribed to this mailing list.'}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full shrink-0">
                    {filteredListMembers.length} records
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50/75 border-b border-slate-200/80">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Name
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Email
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Website
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Source
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-100">
                      {filteredListMembers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                            {selectedList.members.length === 0
                              ? 'No members in this list yet. Click "+ Add Member" or "Bulk Import" to get started.'
                              : 'No members match your search or status filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredListMembers.map((member) => (
                          <tr key={member.email} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-4 py-3.5 font-semibold text-slate-900">
                              <div>{member.name}</div>
                              {member.notes && (
                                <div className="text-xs font-normal text-slate-400 truncate max-w-[200px]">
                                  {member.notes}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-700 font-mono">
                              {member.email}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-500 font-mono max-w-[180px] truncate">
                              {member.domain ? (
                                <a
                                  href={`https://${member.domain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-orange-600 hover:underline"
                                >
                                  {member.domain}
                                </a>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  member.source === 'hosting_sync'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {member.source === 'hosting_sync' ? 'Hosting Sync' : 'Manual'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {member.unsubscribed ? (
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/70">
                                  Unsubscribed
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                                  Subscribed
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyEmailAction === member.email}
                                  onClick={() =>
                                    handleToggleUnsubscribe(member.email, !member.unsubscribed)
                                  }
                                  className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  {busyEmailAction === member.email ? (
                                    <LoadingSpinner className="w-3.5 h-3.5" />
                                  ) : member.unsubscribed ? (
                                    'Resubscribe'
                                  ) : (
                                    'Unsubscribe'
                                  )}
                                </button>
                                {member.source === 'manual' && (
                                  <button
                                    type="button"
                                    disabled={busyEmailAction === member.email}
                                    onClick={() =>
                                      handleRemoveMember(selectedList.id, member.email)
                                    }
                                    title="Remove from list"
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 3: SEND HISTORY ==================== */}
      {mainTab === 'history' && (
        <div className="bg-white rounded-xl shadow-xs overflow-hidden border border-slate-200/80">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Dispatch History</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                All manual and scheduled sends across your campaigns (including Monday Tips history)
              </p>
            </div>
            <select
              value={historyCampaignFilter}
              onChange={(e) => setHistoryCampaignFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="all">All Campaigns ({logs.length})</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50/75 border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    Sent At
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Campaign
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Subject
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Target List(s)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    Trigger
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    Delivery
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-500">
                      No dispatch logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600">
                        {formatDateTime(log.sentAt)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                        {log.campaignName}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 max-w-[260px] truncate" title={log.subject}>
                        {log.subject}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {log.listNames.join(', ') || 'Active Hosting Clients'}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            log.trigger === 'cron'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.trigger === 'cron' ? 'Scheduled' : 'Manual'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right text-xs">
                        <span className="font-bold text-emerald-700">{log.sentCount} sent</span>
                        {log.failedCount > 0 && (
                          <span className="ml-2 font-semibold text-rose-600">
                            {log.failedCount} failed
                          </span>
                        )}
                        {log.skippedCount > 0 && (
                          <span className="ml-2 text-slate-400">
                            {log.skippedCount} skipped
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== FLOATING CAMPAIGN EMAIL ACTIONS MENU ==================== */}
      {openEmailMenu && (
        <div
          ref={emailMenuRef}
          role="menu"
          style={{
            position: 'fixed',
            right: `${openEmailMenu.right}px`,
            ...(openEmailMenu.top !== undefined ? { top: `${openEmailMenu.top}px` } : {}),
            ...(openEmailMenu.bottom !== undefined ? { bottom: `${openEmailMenu.bottom}px` } : {}),
          }}
          className="z-50 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 text-xs font-medium text-slate-700"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { campaign, email } = openEmailMenu;
              setOpenEmailMenu(null);
              setPreviewTarget({ campaign, email });
            }}
            className="w-full px-3.5 py-2 text-left hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            <span>Preview</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { campaign, email } = openEmailMenu;
              setOpenEmailMenu(null);
              setTestTarget({ campaign, email });
            }}
            className="w-full px-3.5 py-2 text-left hover:bg-indigo-50 hover:text-indigo-800 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 text-indigo-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>Send Test</span>
          </button>

          {openEmailMenu.campaign.type === 'series' && !openEmailMenu.isUpNext && (
            <button
              type="button"
              role="menuitem"
              disabled={busyAction}
              onClick={() => {
                const { campaign, idx } = openEmailMenu;
                setOpenEmailMenu(null);
                handleUpdateCampaignSettings(campaign.id, { nextEmailIndex: idx });
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-amber-50 hover:text-amber-800 flex items-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
              <span>Set as Up Next</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { campaign, email } = openEmailMenu;
              setOpenEmailMenu(null);
              setConfirmSendTarget({ campaign, email });
            }}
            className="w-full px-3.5 py-2 text-left hover:bg-orange-50 hover:text-[#ff8f26] flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 text-[#ff8f26] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
            <span>Send Now</span>
          </button>

          {openEmailMenu.campaign.emails.length > 1 && (
            <>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const { campaign, email } = openEmailMenu;
                  setOpenEmailMenu(null);
                  handleDeleteEmail(campaign, email);
                }}
                className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                <span>Delete Email</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {showCreateCampaign && (
        <CreateCampaignModal
          lists={lists}
          busy={busyAction}
          onClose={() => setShowCreateCampaign(false)}
          onCreate={handleCreateCampaign}
        />
      )}

      {editingEmail && (
        <CampaignEmailEditorModal
          campaign={editingEmail.campaign}
          initialEmail={editingEmail.email}
          busy={busyAction}
          onClose={() => setEditingEmail(null)}
          onSave={(email) => handleSaveEmail(editingEmail.campaign.id, email)}
        />
      )}

      {previewTarget && (
        <EmailPreviewModal
          campaign={previewTarget.campaign}
          email={previewTarget.email}
          recipients={previewAudience}
          onClose={() => setPreviewTarget(null)}
        />
      )}

      {testTarget && (
        <SendTestModal
          campaign={testTarget.campaign}
          email={testTarget.email}
          busy={busyAction}
          onClose={() => setTestTarget(null)}
          onSend={handleSendTest}
        />
      )}

      {confirmSendTarget && confirmAudience && (
        <ConfirmSendModal
          campaign={confirmSendTarget.campaign}
          email={confirmSendTarget.email}
          targetListNames={confirmAudience.listNames}
          subscribedCount={confirmAudience.subscribed.length}
          unsubscribedCount={confirmAudience.unsubscribedCount}
          busy={busyAction}
          onClose={() => setConfirmSendTarget(null)}
          onConfirm={handleConfirmLiveSend}
        />
      )}

      {listModal.open && (
        <ListFormModal
          initialList={listModal.editing}
          busy={busyAction}
          onClose={() => setListModal({ open: false, editing: null })}
          onSubmit={handleSubmitList}
        />
      )}

      {showAddMember && selectedList && (
        <AddMemberModal
          listName={selectedList.name}
          busy={busyAction}
          onClose={() => setShowAddMember(false)}
          onAdd={handleAddMember}
        />
      )}

      {showBulkImport && selectedList && (
        <BulkImportMembersModal
          listName={selectedList.name}
          busy={busyAction}
          onClose={() => setShowBulkImport(false)}
          onImport={handleBulkImport}
        />
      )}
    </div>
  );
}
