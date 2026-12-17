'use client';

import React, { useMemo, useState } from 'react';
import {
  ACTIVE_HOSTING_LIST_ID,
  buildCampaignEmailHtml,
  buildCampaignSubject,
  WEEKDAY_OPTIONS,
  type CampaignCtaTarget,
  type CampaignEmail,
  type CampaignType,
  type MailingCampaign,
  type MailingLanguageMode,
  type MailingList,
  type MailingListMember,
} from '@/lib/mailing';
import { getFirstName } from '@/lib/weeklyTips';
import { LoadingSpinner } from '@/components/icons/ArrowIcons';

// ---------- Create Campaign Modal ----------

export function CreateCampaignModal({
  lists,
  busy,
  onClose,
  onCreate,
}: {
  lists: MailingList[];
  busy: boolean;
  onClose: () => void;
  onCreate: (input: {
    name: string;
    description: string;
    type: CampaignType;
    defaultLanguage: MailingLanguageMode;
    listIds: string[];
    scheduleEnabled: boolean;
    scheduleDayOfWeek: number;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<CampaignType>('broadcast');
  const [defaultLanguage, setDefaultLanguage] = useState<MailingLanguageMode>('en');
  const [listIds, setListIds] = useState<string[]>([
    lists[0]?.id || ACTIVE_HOSTING_LIST_ID,
  ]);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleDayOfWeek, setScheduleDayOfWeek] = useState(1);

  const toggleList = (id: string) => {
    setListIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({
      name: name.trim(),
      description: description.trim(),
      type,
      defaultLanguage,
      listIds,
      scheduleEnabled,
      scheduleDayOfWeek,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Create New Campaign</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Set up a one-time broadcast or a recurring multi-email series.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Campaign Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Spring Promo Announcement, Client Onboarding Drip..."
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Short Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional internal summary of this campaign's goal"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          {/* Campaign Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Campaign Type
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setType('broadcast')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  type === 'broadcast'
                    ? 'border-[#ff8f26] bg-orange-50/60 ring-1 ring-[#ff8f26]'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">One-Time Broadcast</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send a single announcement, newsletter, or offer to selected lists.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setType('series')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  type === 'series'
                    ? 'border-[#ff8f26] bg-orange-50/60 ring-1 ring-[#ff8f26]'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">Multi-Email Series</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ordered sequence of emails (like Monday Tips) with queue tracking.
                </p>
              </button>
            </div>
          </div>

          {/* Default Language */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Default Email Language
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'es', label: 'Español' },
                  { id: 'bilingual', label: 'Bilingual (EN+ES)' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setDefaultLanguage(lang.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    defaultLanguage === lang.id
                      ? 'bg-[#0C1322] text-white border-[#0C1322]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* Target Lists */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Target Mailing List(s) *
            </label>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {lists.map((list) => {
                const checked = listIds.includes(list.id);
                const subCount = list.members.filter((m) => !m.unsubscribed).length;
                return (
                  <label
                    key={list.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#ff8f26] bg-orange-50/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleList(list.id)}
                        className="rounded border-slate-300 text-[#ff8f26] focus:ring-[#ff8f26]"
                      />
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {list.name}
                      </span>
                      {list.source === 'hosting_sync' && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                          Auto-Synced
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      {subCount} subscribed
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Optional Weekly Schedule */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Enable Weekly Automated Dispatch
                </div>
                <div className="text-[11px] text-slate-500">
                  Automatically send at 10:00 AM CT on the selected weekday.
                </div>
              </div>
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => setScheduleEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#ff8f26] focus:ring-[#ff8f26]"
              />
            </label>
            {scheduleEnabled && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70">
                <span className="text-xs font-medium text-slate-600">Send every:</span>
                <select
                  value={scheduleDayOfWeek}
                  onChange={(e) => setScheduleDayOfWeek(Number(e.target.value))}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {WEEKDAY_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>Create Campaign</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Email Editor Modal ----------

export function CampaignEmailEditorModal({
  campaign,
  initialEmail,
  busy,
  onClose,
  onSave,
}: {
  campaign: MailingCampaign;
  initialEmail: CampaignEmail;
  busy: boolean;
  onClose: () => void;
  onSave: (email: CampaignEmail) => void;
}) {
  const [draft, setDraft] = useState<CampaignEmail>(() => ({
    ...initialEmail,
    pointsEn: [...(initialEmail.pointsEn || [])],
    pointsEs: [...(initialEmail.pointsEs || [])],
  }));
  const [activeLangTab, setActiveLangTab] = useState<'en' | 'es'>(
    initialEmail.languageMode === 'es' ? 'es' : 'en'
  );

  const effectiveTab: 'en' | 'es' =
    draft.languageMode === 'en'
      ? 'en'
      : draft.languageMode === 'es'
        ? 'es'
        : activeLangTab;

  const isEs = effectiveTab === 'es';
  const points = isEs ? draft.pointsEs : draft.pointsEn;

  const updatePoint = (index: number, field: 'heading' | 'body', value: string) => {
    const key = isEs ? 'pointsEs' : 'pointsEn';
    setDraft((prev) => {
      const next = [...prev[key]];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, [key]: next };
    });
  };

  const addPoint = () => {
    const key = isEs ? 'pointsEs' : 'pointsEn';
    setDraft((prev) => ({
      ...prev,
      [key]: [...prev[key], { heading: '', body: '' }],
    }));
  };

  const removePoint = (index: number) => {
    const key = isEs ? 'pointsEs' : 'pointsEn';
    setDraft((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {campaign.type === 'series'
                ? `Edit Email #${draft.order} — ${campaign.name}`
                : `Edit Broadcast — ${campaign.name}`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize with{' '}
              <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-700">
                {'{{firstName}}'}
              </code>
              ,{' '}
              <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-700">
                {'{{name}}'}
              </code>
              , or{' '}
              <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-700">
                {'{{domain}}'}
              </code>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {/* Language Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Language Mode:</span>
              <select
                value={draft.languageMode}
                onChange={(e) => {
                  const next = e.target.value as MailingLanguageMode;
                  setDraft((prev) => ({ ...prev, languageMode: next }));
                  if (next === 'en') setActiveLangTab('en');
                  if (next === 'es') setActiveLangTab('es');
                }}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="en">English Only</option>
                <option value="es">Spanish Only (Español)</option>
                <option value="bilingual">Bilingual (English + Español)</option>
              </select>
            </div>

            {draft.languageMode === 'bilingual' && (
              <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveLangTab('en')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    effectiveTab === 'en'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLangTab('es')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    effectiveTab === 'es'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Español
                </button>
              </div>
            )}
          </div>

          {/* Core Content Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isEs ? 'Categoría / Etiqueta (ES)' : 'Category / Eyebrow (EN)'}
              </label>
              <input
                type="text"
                value={isEs ? draft.categoryEs : draft.categoryEn}
                onChange={(e) =>
                  setDraft((prev) =>
                    isEs
                      ? { ...prev, categoryEs: e.target.value }
                      : { ...prev, categoryEn: e.target.value }
                  )
                }
                placeholder={isEs ? 'Ej. Novedades, Promoción' : 'e.g. Announcement, Website Growth'}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isEs ? 'Asunto del Correo (ES) *' : 'Email Subject Line (EN) *'}
              </label>
              <input
                type="text"
                value={isEs ? draft.subjectEs : draft.subjectEn}
                onChange={(e) =>
                  setDraft((prev) =>
                    isEs
                      ? { ...prev, subjectEs: e.target.value }
                      : { ...prev, subjectEn: e.target.value }
                  )
                }
                placeholder={isEs ? 'Asunto que verá el suscriptor' : 'Subject line shown in inbox'}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isEs ? 'Titular Principal (ES) *' : 'Main Headline (EN) *'}
            </label>
            <input
              type="text"
              value={isEs ? draft.headlineEs : draft.headlineEn}
              onChange={(e) =>
                setDraft((prev) =>
                  isEs
                    ? { ...prev, headlineEs: e.target.value }
                    : { ...prev, headlineEn: e.target.value }
                )
              }
              placeholder={isEs ? 'Titular grande al inicio del correo' : 'Bold hero headline at top of email'}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isEs ? 'Mensaje / Introducción (ES)' : 'Intro / Main Message (EN)'}
            </label>
            <textarea
              rows={4}
              value={isEs ? draft.introEs : draft.introEn}
              onChange={(e) =>
                setDraft((prev) =>
                  isEs
                    ? { ...prev, introEs: e.target.value }
                    : { ...prev, introEn: e.target.value }
                )
              }
              placeholder={
                isEs
                  ? 'Escribe párrafos separados por línea en blanco...'
                  : 'Write your message here (use blank lines for multiple paragraphs)...'
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          {/* Optional Numbered Highlights / Tips */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {isEs
                    ? 'Puntos Destacados / Consejos (Opcional)'
                    : 'Numbered Highlights / Tips (Optional)'}
                </label>
                <p className="text-[11px] text-slate-400">
                  Rendered in Indeva&apos;s signature dark editorial band. Leave empty for a simple message.
                </p>
              </div>
              <button
                type="button"
                onClick={addPoint}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#ff8f26] bg-orange-50 hover:bg-orange-100 border border-orange-200/80 transition-colors"
              >
                + Add Point
              </button>
            </div>

            {points.length > 0 && (
              <div className="space-y-2.5">
                {points.map((pt, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">
                        Point #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePoint(idx)}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={pt.heading}
                      onChange={(e) => updatePoint(idx, 'heading', e.target.value)}
                      placeholder={isEs ? 'Título del punto' : 'Point heading'}
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <textarea
                      rows={2}
                      value={pt.body}
                      onChange={(e) => updatePoint(idx, 'body', e.target.value)}
                      placeholder={isEs ? 'Descripción breve' : 'Short explanation'}
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Action Step Callout */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isEs ? 'Recuadro de Siguiente Paso (Opcional)' : 'Action Callout Box (Optional)'}
            </label>
            <textarea
              rows={2}
              value={isEs ? draft.actionStepEs : draft.actionStepEn}
              onChange={(e) =>
                setDraft((prev) =>
                  isEs
                    ? { ...prev, actionStepEs: e.target.value }
                    : { ...prev, actionStepEn: e.target.value }
                )
              }
              placeholder={
                isEs
                  ? 'Mensaje destacado opcional antes del botón'
                  : 'Optional highlighted callout box above the CTA button'
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          {/* CTA Button */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CTA Button Destination
                </label>
                <select
                  value={draft.ctaTarget}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      ctaTarget: e.target.value as CampaignCtaTarget,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="portal">Indeva Client Portal (/portal)</option>
                  <option value="website">Recipient&apos;s Website</option>
                  <option value="custom">Custom URL</option>
                  <option value="none">No CTA Button</option>
                </select>
              </div>

              {draft.ctaTarget !== 'none' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isEs ? 'Texto del Botón (ES)' : 'CTA Button Label (EN)'}
                  </label>
                  <input
                    type="text"
                    value={isEs ? draft.ctaLabelEs : draft.ctaLabelEn}
                    onChange={(e) =>
                      setDraft((prev) =>
                        isEs
                          ? { ...prev, ctaLabelEs: e.target.value }
                          : { ...prev, ctaLabelEn: e.target.value }
                      )
                    }
                    placeholder={isEs ? 'Abrir Portal de Clientes' : 'Open Client Portal'}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              )}
            </div>

            {draft.ctaTarget === 'custom' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Custom CTA URL
                </label>
                <input
                  type="text"
                  value={draft.ctaCustomUrl || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, ctaCustomUrl: e.target.value }))
                  }
                  placeholder="https://indevasa.com/book-free-audit"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>Save Email</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Live Preview Modal ----------

export function EmailPreviewModal({
  campaign,
  email,
  recipients,
  onClose,
}: {
  campaign: MailingCampaign;
  email: CampaignEmail;
  recipients: MailingListMember[];
  onClose: () => void;
}) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedRecipientEmail, setSelectedRecipientEmail] = useState(
    recipients[0]?.email || ''
  );

  const sampleRecipient = useMemo(() => {
    const found = recipients.find((r) => r.email === selectedRecipientEmail);
    return (
      found || {
        name: 'Carlos Diaz',
        email: 'cgdiazv@gmail.com',
        domain: 'indevasa.com',
      }
    );
  }, [recipients, selectedRecipientEmail]);

  const subject = buildCampaignSubject(
    email,
    {
      firstName: getFirstName(sampleRecipient.name),
      name: sampleRecipient.name,
      domain: sampleRecipient.domain || '',
    },
    campaign.type
  );

  const html = useMemo(
    () =>
      buildCampaignEmailHtml({
        campaignName: campaign.name,
        campaignType: campaign.type,
        email,
        recipientName: sampleRecipient.name,
        domain: sampleRecipient.domain || '',
        portalUrl: 'https://indevasa.com/portal',
        baseUrl: 'https://indevasa.com',
        unsubscribeUrl: 'https://indevasa.com/unsubscribe',
      }),
    [campaign.name, campaign.type, email, sampleRecipient]
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">{subject}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              From: Indeva Websites &lt;web@indevasa.com&gt;
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {recipients.length > 0 && (
              <select
                value={selectedRecipientEmail}
                onChange={(e) => setSelectedRecipientEmail(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 max-w-[200px]"
              >
                {recipients.slice(0, 50).map((r) => (
                  <option key={r.email} value={r.email}>
                    Preview as: {r.name}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                  viewport === 'desktop' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                  viewport === 'mobile' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
              >
                Mobile
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
              aria-label="Close preview"
            >
              &times;
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-6 flex justify-center">
          <iframe
            title="Email Preview"
            srcDoc={html}
            className={`bg-white rounded-xl shadow-md border border-slate-200 transition-all ${
              viewport === 'mobile' ? 'w-[390px] h-[680px]' : 'w-full max-w-[700px] h-[680px]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}

// ---------- Send Test Email Modal ----------

export function SendTestModal({
  campaign,
  email,
  busy,
  onClose,
  onSend,
}: {
  campaign: MailingCampaign;
  email: CampaignEmail;
  busy: boolean;
  onClose: () => void;
  onSend: (testEmail: string, sampleName: string, sampleDomain: string) => void;
}) {
  const [testEmail, setTestEmail] = useState('cgdiazv@gmail.com');
  const [sampleName, setSampleName] = useState('Carlos Diaz');
  const [sampleDomain, setSampleDomain] = useState('indevasa.com');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    onSend(testEmail.trim(), sampleName.trim(), sampleDomain.trim());
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Send Test Email</h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[300px]">
              {campaign.name} — {email.subjectEn || email.subjectEs}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Recipient Email *
            </label>
            <input
              type="email"
              required
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sample Name
              </label>
              <input
                type="text"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sample Domain
              </label>
              <input
                type="text"
                value={sampleDomain}
                onChange={(e) => setSampleDomain(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>Send Test</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Confirm Live Dispatch Modal ----------

export function ConfirmSendModal({
  campaign,
  email,
  targetListNames,
  subscribedCount,
  unsubscribedCount,
  busy,
  onClose,
  onConfirm,
}: {
  campaign: MailingCampaign;
  email: CampaignEmail;
  targetListNames: string[];
  subscribedCount: number;
  unsubscribedCount: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const subject = buildCampaignSubject(
    email,
    { firstName: 'Client', name: 'Client', domain: 'yourwebsite.com' },
    campaign.type
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">Confirm Live Email Dispatch</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            This will send live emails immediately via Resend.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Campaign:</span>
              <span className="font-bold text-slate-900 text-right">{campaign.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Subject:</span>
              <span className="font-semibold text-slate-800 text-right truncate max-w-[230px]">
                {subject}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Target List(s):</span>
              <span className="font-semibold text-slate-800 text-right">
                {targetListNames.join(', ') || 'None'}
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-200">
              <span className="text-slate-500">Will send to:</span>
              <span className="font-extrabold text-emerald-700">
                {subscribedCount} subscribed contact{subscribedCount === 1 ? '' : 's'}
              </span>
            </div>
            {unsubscribedCount > 0 && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Skipped (unsubscribed):</span>
                <span className="font-medium text-slate-600">{unsubscribedCount}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy || subscribedCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>{busy ? 'Sending...' : `Send to ${subscribedCount} Contacts`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Create / Edit Mailing List Modal ----------

export function ListFormModal({
  initialList,
  busy,
  onClose,
  onSubmit,
}: {
  initialList?: MailingList | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (name: string, description: string) => void;
}) {
  const [name, setName] = useState(initialList?.name || '');
  const [description, setDescription] = useState(initialList?.description || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), description.trim());
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {initialList ? 'Edit Mailing List' : 'Create Mailing List'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              List Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Houston Prospects, VIP Clients, Newsletter..."
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description of who belongs in this list"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>{initialList ? 'Save Changes' : 'Create List'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Add Member Modal ----------

export function AddMemberModal({
  listName,
  busy,
  onClose,
  onAdd,
}: {
  listName: string;
  busy: boolean;
  onClose: () => void;
  onAdd: (input: { name: string; email: string; domain: string; notes: string }) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [domain, setDomain] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    onAdd({
      name: name.trim(),
      email: email.trim(),
      domain: domain.trim(),
      notes: notes.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Add Member to List</h3>
            <p className="text-xs text-slate-500 mt-0.5">{listName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@company.com"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Name / Business
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Construction"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Website / Domain (Optional)
            </label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="acmeconstruction.com"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional internal note"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>Add Member</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Bulk Import Members Modal ----------

export function BulkImportMembersModal({
  listName,
  busy,
  onClose,
  onImport,
}: {
  listName: string;
  busy: boolean;
  onClose: () => void;
  onImport: (entries: Array<{ email: string; name?: string; domain?: string }>) => void;
}) {
  const [rawText, setRawText] = useState('');

  const parsed = useMemo(() => {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const results: Array<{ email: string; name?: string; domain?: string }> = [];
    const seen = new Set<string>();

    for (const line of lines) {
      const parts = line.split(/[,\t;]+/).map((p) => p.trim());
      const emailPart = parts.find((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
      if (!emailPart) continue;
      const email = emailPart.toLowerCase();
      if (seen.has(email)) continue;
      seen.add(email);

      const others = parts.filter((p) => p !== emailPart);
      const domainPart = others.find(
        (p) => /\.[a-z]{2,}$/i.test(p) && !p.includes(' ')
      );
      const namePart = others.find((p) => p !== domainPart);
      results.push({ email, name: namePart, domain: domainPart });
    }

    return results;
  }, [rawText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsed.length === 0) return;
    onImport(parsed);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Bulk Import Members</h3>
            <p className="text-xs text-slate-500 mt-0.5">{listName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none p-1"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Paste one contact per line
            </label>
            <p className="text-[11px] text-slate-400 mb-2">
              Formats supported: <code>email@domain.com</code> or{' '}
              <code>Name, email@domain.com, website.com</code>
            </p>
            <textarea
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Acme Corp, hello@acme.com, acme.com\nJane Doe, jane@example.com\ninfo@localshop.com`}
              className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
            />
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
            <span>Detected valid unique emails:</span>
            <span className="font-bold text-slate-900">{parsed.length}</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || parsed.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-50"
            >
              {busy && <LoadingSpinner className="w-3.5 h-3.5" />}
              <span>Import {parsed.length} Contact{parsed.length === 1 ? '' : 's'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
