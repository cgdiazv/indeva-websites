'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  buildBilingualSubject,
  buildWeeklyTipEmailHtml,
  getFirstName,
  type WeeklyTipEpisode,
  type WeeklyTipsConfig,
  type WeeklyTipsDispatchLog,
  type WeeklyTipsRecipient,
} from '@/lib/weeklyTips';
import {
  deleteWeeklyTipEpisode,
  dispatchWeeklyTipSeries,
  getWeeklyTipsDashboardData,
  saveWeeklyTipEpisode,
  sendWeeklyTipTestEmail,
  toggleRecipientSubscription,
  updateWeeklyTipsConfig,
} from '@/app/actions/weeklyTips';
import { LoadingSpinner } from '@/components/icons/ArrowIcons';

interface WeeklyTipsManagementProps {
  initialConfig: WeeklyTipsConfig;
  initialEpisodes: WeeklyTipEpisode[];
  initialRecipients: WeeklyTipsRecipient[];
  initialLogs: WeeklyTipsDispatchLog[];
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

function createBlankEpisode(nextWeekNumber: number): WeeklyTipEpisode {
  return {
    id: `week-${nextWeekNumber}-${Date.now().toString(36)}`,
    weekNumber: nextWeekNumber,
    categoryEn: 'Website Growth',
    categoryEs: 'Crecimiento Web',
    subjectEn: '',
    subjectEs: '',
    headlineEn: '',
    headlineEs: '',
    introEn: '',
    introEs: '',
    tipsEn: [
      { heading: '', body: '' },
      { heading: '', body: '' },
      { heading: '', body: '' },
    ],
    tipsEs: [
      { heading: '', body: '' },
      { heading: '', body: '' },
      { heading: '', body: '' },
    ],
    actionStepEn: '',
    actionStepEs: '',
    ctaLabelEn: 'Open Your Client Portal',
    ctaLabelEs: 'Abrir Portal de Clientes',
    ctaTarget: 'portal',
  };
}

export default function WeeklyTipsManagement({
  initialConfig,
  initialEpisodes,
  initialRecipients,
  initialLogs,
}: WeeklyTipsManagementProps) {
  const [config, setConfig] = useState<WeeklyTipsConfig>(initialConfig);
  const [episodes, setEpisodes] = useState<WeeklyTipEpisode[]>(initialEpisodes);
  const [recipients, setRecipients] = useState<WeeklyTipsRecipient[]>(initialRecipients);
  const [logs, setLogs] = useState<WeeklyTipsDispatchLog[]>(initialLogs);

  const [subTab, setSubTab] = useState<'episodes' | 'recipients' | 'history'>('episodes');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Action states
  const [togglingAuto, setTogglingAuto] = useState(false);
  const [updatingEmail, setUpdatingEmail] = useState<string | null>(null);
  const [savingEpisode, setSavingEpisode] = useState(false);
  const [deletingEpisodeId, setDeletingEpisodeId] = useState<string | null>(null);

  // Modals
  const [previewEpisode, setPreviewEpisode] = useState<WeeklyTipEpisode | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewRecipientEmail, setPreviewRecipientEmail] = useState<string>(
    initialRecipients[0]?.email || ''
  );

  const [testModalEpisode, setTestModalEpisode] = useState<WeeklyTipEpisode | null>(null);
  const [testEmailInput, setTestEmailInput] = useState('web@indevasa.com');
  const [sendingTest, setSendingTest] = useState(false);

  const [confirmSendEpisode, setConfirmSendEpisode] = useState<WeeklyTipEpisode | null>(null);
  const [sendingLive, setSendingLive] = useState(false);

  const [editingEpisode, setEditingEpisode] = useState<WeeklyTipEpisode | null>(null);
  const [editorLang, setEditorLang] = useState<'en' | 'es'>('en');

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  };

  const refreshData = async () => {
    try {
      const fresh = await getWeeklyTipsDashboardData();
      setConfig(fresh.config);
      setEpisodes(fresh.episodes);
      setRecipients(fresh.recipients);
      setLogs(fresh.logs);
    } catch {
      // Keep current local state if refresh fails
    }
  };

  useEffect(() => {
    const handleOpenNew = () => {
      setEditorLang('en');
      setEditingEpisode(createBlankEpisode(episodes.length + 1));
    };
    window.addEventListener('open-add-episode-modal', handleOpenNew);
    return () => window.removeEventListener('open-add-episode-modal', handleOpenNew);
  }, [episodes.length]);

  const subscribedRecipients = useMemo(
    () => recipients.filter((r) => !r.unsubscribed),
    [recipients]
  );
  const unsubscribedCount = recipients.length - subscribedRecipients.length;
  const nextEpisode =
    config.nextEpisodeIndex < episodes.length ? episodes[config.nextEpisodeIndex] : null;

  const filteredRecipients = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter(
      (r) =>
        r.customerName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.domains.some((d) => d.toLowerCase().includes(q))
    );
  }, [recipients, recipientSearch]);

  const previewRecipient = useMemo(() => {
    return (
      recipients.find((r) => r.email === previewRecipientEmail) ||
      recipients[0] || {
        customerName: 'Maria Garcia',
        primaryDomain: 'examplebusiness.com',
        email: 'client@examplebusiness.com',
      }
    );
  }, [recipients, previewRecipientEmail]);

  const previewHtml = useMemo(() => {
    if (!previewEpisode) return '';
    return buildWeeklyTipEmailHtml({
      episode: previewEpisode,
      customerName: previewRecipient.customerName,
      domain: previewRecipient.primaryDomain,
      portalUrl: 'https://indevasa.com/portal',
      unsubscribeUrl: '#unsubscribe-preview',
    });
  }, [previewEpisode, previewRecipient]);

  const handleToggleAutoSend = async () => {
    setTogglingAuto(true);
    const nextEnabled = !config.enabled;
    const res = await updateWeeklyTipsConfig({ enabled: nextEnabled });
    setTogglingAuto(false);
    if (res.success) {
      setConfig((prev) => ({ ...prev, enabled: nextEnabled }));
      showFeedback(
        'success',
        nextEnabled
          ? 'Automatic Monday sends are now ENABLED (Mondays at 9:00 AM CST).'
          : 'Automatic Monday sends are now PAUSED.'
      );
    } else {
      showFeedback('error', res.error || 'Could not update schedule setting.');
    }
  };

  const handleSetNextEpisode = async (index: number) => {
    const res = await updateWeeklyTipsConfig({ nextEpisodeIndex: index });
    if (res.success) {
      setConfig((prev) => ({ ...prev, nextEpisodeIndex: index }));
      showFeedback('success', `Week ${index + 1} is now queued as the next Monday email.`);
    } else {
      showFeedback('error', res.error || 'Could not update next episode.');
    }
  };

  const handleToggleRecipient = async (recipient: WeeklyTipsRecipient) => {
    setUpdatingEmail(recipient.email);
    const nextUnsub = !recipient.unsubscribed;
    const res = await toggleRecipientSubscription(recipient.email, nextUnsub);
    setUpdatingEmail(null);
    if (res.success) {
      setRecipients((prev) =>
        prev.map((r) =>
          r.email === recipient.email
            ? {
                ...r,
                unsubscribed: nextUnsub,
                unsubscribedAt: nextUnsub ? new Date().toISOString() : undefined,
              }
            : r
        )
      );
      showFeedback(
        'success',
        nextUnsub
          ? `${recipient.email} unsubscribed from weekly tips.`
          : `${recipient.email} re-subscribed to weekly tips.`
      );
    } else {
      showFeedback('error', res.error || 'Failed to update recipient status.');
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testModalEpisode || sendingTest) return;
    setSendingTest(true);
    const res = await sendWeeklyTipTestEmail({
      episodeId: testModalEpisode.id,
      testEmail: testEmailInput,
      sampleName: previewRecipient.customerName,
      sampleDomain: previewRecipient.primaryDomain,
    });
    setSendingTest(false);
    if (res.success) {
      showFeedback(
        'success',
        `Test email for Week ${testModalEpisode.weekNumber} sent to ${testEmailInput}.`
      );
      setTestModalEpisode(null);
    } else {
      showFeedback('error', res.error || 'Failed to send test email.');
    }
  };

  const handleConfirmLiveSend = async () => {
    if (!confirmSendEpisode || sendingLive) return;
    setSendingLive(true);
    const res = await dispatchWeeklyTipSeries({
      trigger: 'manual',
      episodeId: confirmSendEpisode.id,
      force: true,
    });
    setSendingLive(false);
    setConfirmSendEpisode(null);

    if (res.success) {
      showFeedback(
        'success',
        `Week ${confirmSendEpisode.weekNumber} sent to ${res.sentCount} active customer${res.sentCount === 1 ? '' : 's'}${res.failedCount ? ` (${res.failedCount} failed)` : ''}.`
      );
      await refreshData();
    } else {
      showFeedback('error', res.error || 'Failed to dispatch email series.');
    }
  };

  const handleSaveEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEpisode || savingEpisode) return;
    setSavingEpisode(true);
    const res = await saveWeeklyTipEpisode(editingEpisode);
    setSavingEpisode(false);
    if (res.success && res.episodes) {
      setEpisodes(res.episodes);
      setEditingEpisode(null);
      showFeedback('success', 'Episode saved successfully.');
    } else {
      showFeedback('error', res.error || 'Failed to save episode.');
    }
  };

  const handleDeleteEpisode = async (episodeId: string) => {
    if (deletingEpisodeId) return;
    setDeletingEpisodeId(episodeId);
    const res = await deleteWeeklyTipEpisode(episodeId);
    setDeletingEpisodeId(null);
    if (res.success && res.episodes) {
      setEpisodes(res.episodes);
      await refreshData();
      showFeedback('success', 'Episode removed from the series.');
    } else {
      showFeedback('error', res.error || 'Failed to delete episode.');
    }
  };

  const updateTipField = (
    lang: 'en' | 'es',
    index: number,
    field: 'heading' | 'body',
    value: string
  ) => {
    if (!editingEpisode) return;
    const key = lang === 'en' ? 'tipsEn' : 'tipsEs';
    const nextTips = [...editingEpisode[key]];
    while (nextTips.length <= index) {
      nextTips.push({ heading: '', body: '' });
    }
    nextTips[index] = { ...nextTips[index], [field]: value };
    setEditingEpisode({ ...editingEpisode, [key]: nextTips });
  };

  return (
    <div className="space-y-6">
      {/* Feedback Banner */}
      {feedback && (
        <div
          role="alert"
          className={`px-4 py-3 rounded-xl text-sm font-medium border flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Active Subscribers
          </p>
          <p className="text-3xl font-extrabold text-gray-900 mt-1">
            {subscribedRecipients.length}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Deduplicated active hosting emails ({unsubscribedCount} opted out)
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Next Queued Episode
          </p>
          <p className="text-3xl font-extrabold text-orange-600 mt-1">
            {nextEpisode ? `Week ${nextEpisode.weekNumber}` : 'Done'}
          </p>
          <p className="text-xs text-gray-500 mt-1 truncate">
            {nextEpisode
              ? `${nextEpisode.categoryEn} · ${episodes.length} total weeks`
              : `All ${episodes.length} episodes dispatched`}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Last Dispatch
          </p>
          <p className="text-lg font-bold text-gray-900 mt-2">
            {config.lastSentAt ? formatDateTime(config.lastSentAt) : 'Not sent yet'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {logs.length} campaign run{logs.length === 1 ? '' : 's'} logged
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Monday Auto-Send
            </p>
            <button
              type="button"
              disabled={togglingAuto}
              onClick={handleToggleAutoSend}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                config.enabled
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              {togglingAuto ? 'Saving...' : config.enabled ? 'Active' : 'Paused'}
            </button>
          </div>
          <p className="text-sm font-bold text-gray-900 mt-2">Every Monday · 9:00 AM CST</p>
          <p className="text-xs text-gray-500 mt-0.5">
            Vercel Cron (EN + ES bilingual · 5-day duplicate guard)
          </p>
        </div>
      </div>

      {/* Next Episode Spotlight */}
      {nextEpisode ? (
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
          <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-orange-100 text-orange-700">
                  Next Up · Week {nextEpisode.weekNumber}
                </span>
                <span className="text-xs font-medium text-gray-400">
                  Bilingual (English + Español)
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-gray-900">{nextEpisode.headlineEn}</h2>
              <p className="text-sm text-gray-500">{nextEpisode.headlineEs}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setPreviewEpisode(nextEpisode)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors cursor-pointer"
              >
                Preview Email
              </button>
              <button
                type="button"
                onClick={() => setTestModalEpisode(nextEpisode)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Send Test
              </button>
              <button
                type="button"
                disabled={subscribedRecipients.length === 0}
                onClick={() => setConfirmSendEpisode(nextEpisode)}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                Send Week {nextEpisode.weekNumber} Now ({subscribedRecipients.length})
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-amber-900">
              All {episodes.length} episodes in the series have been sent!
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              Add new episodes below or set Week 1 as Next Up to restart the series.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSetNextEpisode(0)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 cursor-pointer"
          >
            Reset Queue to Week 1
          </button>
        </div>
      )}

      {/* Inner Sub-Navigation */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="px-5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            {(
              [
                { id: 'episodes', label: `Episodes (${episodes.length})` },
                { id: 'recipients', label: `Recipients (${recipients.length})` },
                { id: 'history', label: `Send History (${logs.length})` },
              ] as const
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`relative py-3.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    active ? 'text-orange-600' : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`absolute bottom-0 left-0 right-0 h-0.5 ${
                      active ? 'bg-orange-500' : 'bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {subTab === 'episodes' && (
            <button
              type="button"
              onClick={() => {
                setEditorLang('en');
                setEditingEpisode(createBlankEpisode(episodes.length + 1));
              }}
              className="my-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 hover:bg-orange-100 transition-colors cursor-pointer"
            >
              + New Episode
            </button>
          )}
        </div>

        {/* SUB-TAB 1: EPISODES LIST */}
        {subTab === 'episodes' && (
          <div className="divide-y divide-gray-100">
            {episodes.map((ep, idx) => {
              const isNext = idx === config.nextEpisodeIndex;
              const isSent = idx < config.nextEpisodeIndex;
              return (
                <div
                  key={ep.id}
                  className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isNext ? 'bg-orange-50/40' : 'hover:bg-gray-50/60'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-gray-500">
                        WEEK {ep.weekNumber}
                      </span>
                      {isNext && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-500 text-white">
                          Next Monday
                        </span>
                      )}
                      {isSent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
                          Sent
                        </span>
                      )}
                      {!isNext && !isSent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-gray-100 text-gray-600">
                          Queued
                        </span>
                      )}
                      <span className="text-xs text-gray-400">
                        {ep.categoryEn} / {ep.categoryEs}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-gray-900">
                      {ep.headlineEn}
                    </h3>
                    <p className="text-xs text-gray-500">{ep.headlineEs}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewEpisode(ep)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestModalEpisode(ep)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 cursor-pointer"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditorLang('en');
                        setEditingEpisode(JSON.parse(JSON.stringify(ep)));
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 cursor-pointer"
                    >
                      Edit
                    </button>
                    {!isNext && (
                      <button
                        type="button"
                        onClick={() => handleSetNextEpisode(idx)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-orange-700 bg-orange-50 hover:bg-orange-100 cursor-pointer"
                      >
                        Set as Next
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={subscribedRecipients.length === 0}
                      onClick={() => setConfirmSendEpisode(ep)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-gray-900 hover:bg-gray-800 cursor-pointer disabled:opacity-50"
                    >
                      Send Now
                    </button>
                    {episodes.length > 1 && (
                      <button
                        type="button"
                        disabled={deletingEpisodeId === ep.id}
                        onClick={() => handleDeleteEpisode(ep.id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                        title="Delete episode"
                      >
                        {deletingEpisodeId === ep.id ? '...' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SUB-TAB 2: RECIPIENTS LIST */}
        {subTab === 'recipients' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-gray-500">
                Active hosting customers deduplicated by email address (suspended &amp; cancelled
                accounts are automatically excluded).
              </p>
              <input
                type="text"
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
                placeholder="Search customer, email, or domain..."
                className="w-full sm:w-72 px-3.5 py-2 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-orange-500"
              />
            </div>

            {filteredRecipients.length === 0 ? (
              <p className="text-sm text-gray-500 py-8 text-center">
                No matching active hosting customers found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Email</th>
                      <th className="py-2.5 pr-4">Domain(s)</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredRecipients.map((r) => (
                      <tr key={r.email} className="hover:bg-gray-50/70">
                        <td className="py-3 pr-4 font-semibold text-gray-900 whitespace-nowrap">
                          {r.customerName}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-gray-600">{r.email}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-gray-700">
                          {r.domains.join(', ')}
                        </td>
                        <td className="py-3 pr-4">
                          {r.unsubscribed ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600">
                              Unsubscribed
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                              Subscribed
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            disabled={updatingEmail === r.email}
                            onClick={() => handleToggleRecipient(r)}
                            className="text-xs font-semibold text-gray-600 hover:text-orange-600 cursor-pointer disabled:opacity-50"
                          >
                            {updatingEmail === r.email
                              ? 'Updating...'
                              : r.unsubscribed
                                ? 'Re-subscribe'
                                : 'Opt Out'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 3: DISPATCH HISTORY */}
        {subTab === 'history' && (
          <div className="p-5">
            {logs.length === 0 ? (
              <p className="text-sm text-gray-500 py-8 text-center">
                No weekly emails have been sent yet. Preview Week 1 and click &ldquo;Send Week 1
                Now&rdquo; when you&apos;re ready to launch!
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Episode</th>
                      <th className="py-2.5 pr-4">Trigger</th>
                      <th className="py-2.5 pr-4">Delivered</th>
                      <th className="py-2.5 text-right">Failed / Opted Out</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50/70">
                        <td className="py-3 pr-4 font-mono text-xs text-gray-600 whitespace-nowrap">
                          {formatDateTime(log.sentAt)}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="font-bold text-gray-900">Week {log.weekNumber}:</span>{' '}
                          <span className="text-gray-600">{log.subject}</span>
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              log.trigger === 'cron'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-orange-50 text-orange-700'
                            }`}
                          >
                            {log.trigger === 'cron' ? 'Auto Cron' : 'Manual'}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-semibold text-emerald-700">
                          {log.sentCount} / {log.totalEligible}
                        </td>
                        <td className="py-3 text-right text-xs text-gray-500">
                          {log.failedCount > 0 ? (
                            <span className="text-rose-600 font-semibold">
                              {log.failedCount} failed
                            </span>
                          ) : (
                            '0 failed'
                          )}{' '}
                          · {log.skippedCount} opted out
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL 1: LIVE EMAIL PREVIEW */}
      {previewEpisode && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-gray-200">
            <div className="px-5 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-orange-600 font-bold">
                  Week {previewEpisode.weekNumber} Bilingual Preview
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Subject:{' '}
                  <strong className="text-gray-900">
                    {buildBilingualSubject(previewEpisode, {
                      firstName: getFirstName(previewRecipient.customerName),
                      customerName: previewRecipient.customerName,
                      domain: previewRecipient.primaryDomain,
                    })}
                  </strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {recipients.length > 0 && (
                  <select
                    value={previewRecipientEmail}
                    onChange={(e) => setPreviewRecipientEmail(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 bg-white"
                  >
                    {recipients.map((r) => (
                      <option key={r.email} value={r.email}>
                        {r.customerName} ({r.primaryDomain})
                      </option>
                    ))}
                  </select>
                )}
                <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`px-2.5 py-1.5 cursor-pointer ${
                      previewViewport === 'desktop'
                        ? 'bg-gray-900 text-white'
                        : 'bg-white text-gray-600'
                    }`}
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`px-2.5 py-1.5 cursor-pointer ${
                      previewViewport === 'mobile'
                        ? 'bg-gray-900 text-white'
                        : 'bg-white text-gray-600'
                    }`}
                  >
                    Mobile
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewEpisode(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex justify-center">
              <iframe
                title="Weekly Tip Email Preview"
                srcDoc={previewHtml}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                className={`bg-white rounded-xl border border-gray-200 shadow-sm h-[70vh] transition-all ${
                  previewViewport === 'mobile' ? 'w-[390px]' : 'w-full max-w-[680px]'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SEND TEST EMAIL */}
      {testModalEpisode && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendTest}
            className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl border border-gray-200"
          >
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-orange-600 font-bold">
                Send Test Email
              </p>
              <h3 className="text-lg font-extrabold text-gray-900 mt-1">
                Week {testModalEpisode.weekNumber}: {testModalEpisode.headlineEn}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Sends a single [TEST] copy to your inbox without emailing customers or advancing the
                weekly queue.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Recipient Test Email
              </label>
              <input
                type="email"
                required
                value={testEmailInput}
                onChange={(e) => setTestEmailInput(e.target.value)}
                placeholder="you@indevasa.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTestModalEpisode(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingTest}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 cursor-pointer disabled:opacity-60"
              >
                {sendingTest && <LoadingSpinner className="w-3.5 h-3.5 text-white" />}
                <span>{sendingTest ? 'Sending...' : 'Send Test Copy'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: CONFIRM LIVE DISPATCH */}
      {confirmSendEpisode && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl border border-gray-200">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-orange-600 font-bold">
                Confirm Live Dispatch
              </p>
              <h3 className="text-lg font-extrabold text-gray-900 mt-1">
                Send Week {confirmSendEpisode.weekNumber} to {subscribedRecipients.length} Active
                Customer{subscribedRecipients.length === 1 ? '' : 's'}?
              </h3>
              <p className="text-xs text-gray-600 mt-2 leading-relaxed">
                <strong>EN:</strong> {confirmSendEpisode.headlineEn}
                <br />
                <strong>ES:</strong> {confirmSendEpisode.headlineEs}
              </p>
              <p className="text-xs text-gray-500 mt-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                Each active hosting customer receives 1 personalized bilingual email with their
                domain name and a 1-click unsubscribe link. Sending manually today will also
                activate the 5-day cooldown so Monday&apos;s automatic cron won&apos;t send a
                duplicate.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={sendingLive}
                onClick={() => setConfirmSendEpisode(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingLive}
                onClick={handleConfirmLiveSend}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 cursor-pointer disabled:opacity-60"
              >
                {sendingLive && <LoadingSpinner className="w-3.5 h-3.5 text-white" />}
                <span>
                  {sendingLive
                    ? 'Sending to Customers...'
                    : `Send Now (${subscribedRecipients.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: CREATE / EDIT EPISODE */}
      {editingEpisode && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEpisode}
            className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-gray-200"
          >
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-gray-900">
                  Edit Week {editingEpisode.weekNumber} Episode (Bilingual)
                </h3>
                <p className="text-[11px] text-gray-500">
                  Placeholders supported:{' '}
                  <code className="font-mono text-orange-600">{'{{domain}}'}</code>,{' '}
                  <code className="font-mono text-orange-600">{'{{firstName}}'}</code>
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setEditorLang('en')}
                  className={`px-3 py-1.5 cursor-pointer ${
                    editorLang === 'en' ? 'bg-orange-500 text-white' : 'bg-white text-gray-600'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setEditorLang('es')}
                  className={`px-3 py-1.5 cursor-pointer ${
                    editorLang === 'es' ? 'bg-orange-500 text-white' : 'bg-white text-gray-600'
                  }`}
                >
                  Español
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {editorLang === 'en' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Category (EN)
                      </label>
                      <input
                        type="text"
                        value={editingEpisode.categoryEn}
                        onChange={(e) =>
                          setEditingEpisode({ ...editingEpisode, categoryEn: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        CTA Destination
                      </label>
                      <select
                        value={editingEpisode.ctaTarget}
                        onChange={(e) =>
                          setEditingEpisode({
                            ...editingEpisode,
                            ctaTarget: e.target.value === 'website' ? 'website' : 'portal',
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm bg-white"
                      >
                        <option value="portal">Indeva Client Portal</option>
                        <option value="website">Customer Live Website</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Email Subject (EN) *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingEpisode.subjectEn}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, subjectEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Headline (EN) *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingEpisode.headlineEn}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, headlineEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Intro Paragraph (EN)
                    </label>
                    <textarea
                      rows={2}
                      value={editingEpisode.introEn}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, introEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  {[0, 1, 2].map((i) => (
                    <div
                      key={`en-${i}`}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2"
                    >
                      <p className="text-[11px] font-bold uppercase text-gray-400">
                        Tip #{i + 1} (EN)
                      </p>
                      <input
                        type="text"
                        placeholder="Tip heading"
                        value={editingEpisode.tipsEn[i]?.heading || ''}
                        onChange={(e) => updateTipField('en', i, 'heading', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                      />
                      <textarea
                        rows={2}
                        placeholder="Tip details"
                        value={editingEpisode.tipsEn[i]?.body || ''}
                        onChange={(e) => updateTipField('en', i, 'body', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      5-Minute Action Step (EN)
                    </label>
                    <textarea
                      rows={2}
                      value={editingEpisode.actionStepEn}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, actionStepEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Button Label (EN)
                    </label>
                    <input
                      type="text"
                      value={editingEpisode.ctaLabelEn}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, ctaLabelEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Categoría (ES)
                    </label>
                    <input
                      type="text"
                      value={editingEpisode.categoryEs}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, categoryEs: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Asunto del Correo (ES) *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingEpisode.subjectEs}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, subjectEs: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Titular (ES) *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingEpisode.headlineEs}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, headlineEs: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Introducción (ES)
                    </label>
                    <textarea
                      rows={2}
                      value={editingEpisode.introEs}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, introEs: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  {[0, 1, 2].map((i) => (
                    <div
                      key={`es-${i}`}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2"
                    >
                      <p className="text-[11px] font-bold uppercase text-gray-400">
                        Consejo #{i + 1} (ES)
                      </p>
                      <input
                        type="text"
                        placeholder="Título del consejo"
                        value={editingEpisode.tipsEs[i]?.heading || ''}
                        onChange={(e) => updateTipField('es', i, 'heading', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                      />
                      <textarea
                        rows={2}
                        placeholder="Descripción del consejo"
                        value={editingEpisode.tipsEs[i]?.body || ''}
                        onChange={(e) => updateTipField('es', i, 'body', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Acción de 5 Minutos (ES)
                    </label>
                    <textarea
                      rows={2}
                      value={editingEpisode.actionStepEs}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, actionStepEs: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Texto del Botón (ES)
                    </label>
                    <input
                      type="text"
                      value={editingEpisode.ctaLabelEs}
                      onChange={(e) =>
                        setEditingEpisode({ ...editingEpisode, ctaLabelEs: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between gap-2 bg-gray-50">
              <span className="text-[11px] text-gray-500">
                Make sure both English &amp; Español tabs are filled out.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEpisode(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEpisode}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 cursor-pointer disabled:opacity-60"
                >
                  {savingEpisode && <LoadingSpinner className="w-3.5 h-3.5 text-white" />}
                  <span>{savingEpisode ? 'Saving...' : 'Save Episode'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
