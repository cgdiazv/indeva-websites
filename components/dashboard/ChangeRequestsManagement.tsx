'use client';

import React, { useMemo, useState } from 'react';
import type { ChangeRequestStatus, ClientChangeRequest } from '@/lib/changeRequests';
import { formatAttachmentSize } from '@/lib/portalUploads';
import {
  deleteChangeRequest,
  sendChangeRequestCompletionEmail,
  updateChangeRequestNotes,
  updateChangeRequestStatus,
} from '@/app/actions/changeRequests';
import { ArrowUpRight, LoadingSpinner } from '@/components/icons/ArrowIcons';

interface ChangeRequestsManagementProps {
  initialRequests: ClientChangeRequest[];
}

type FilterStatus = 'all' | 'open' | ChangeRequestStatus;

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

function getStatusBadge(status: ChangeRequestStatus) {
  switch (status) {
    case 'new':
      return {
        label: 'New',
        className: 'bg-orange-100 text-orange-800 border-orange-200',
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    case 'completed':
      return {
        label: 'Completed',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
  }
}

export default function ChangeRequestsManagement({
  initialRequests,
}: ChangeRequestsManagementProps) {
  const [requests, setRequests] = useState<ClientChangeRequest[]>(initialRequests);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [openNotesId, setOpenNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotesId, setSavingNotesId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Completion notification modal
  const [notifyTarget, setNotifyTarget] = useState<ClientChangeRequest | null>(null);
  const [completionNote, setCompletionNote] = useState('');
  const [sendingNotify, setSendingNotify] = useState(false);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const counts = useMemo(() => {
    let newCount = 0;
    let inProgressCount = 0;
    let completedCount = 0;
    for (const r of requests) {
      if (r.status === 'new') newCount++;
      else if (r.status === 'in_progress') inProgressCount++;
      else if (r.status === 'completed') completedCount++;
    }
    return {
      total: requests.length,
      open: newCount + inProgressCount,
      new: newCount,
      in_progress: inProgressCount,
      completed: completedCount,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter === 'open' && r.status === 'completed') return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'open' &&
        r.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerEmail.toLowerCase().includes(q) ||
        r.domain.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, searchQuery]);

  const handleStatusChange = async (id: string, nextStatus: ChangeRequestStatus) => {
    setUpdatingStatusId(id);
    const res = await updateChangeRequestStatus(id, nextStatus);
    setUpdatingStatusId(null);

    if (res.success) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                status: nextStatus,
                updatedAt: res.updatedAt || r.updatedAt,
                completedAt: res.completedAt,
              }
            : r
        )
      );
      showFeedback('success', `Request marked as ${getStatusBadge(nextStatus).label}.`);
    } else {
      showFeedback('error', res.error || 'Failed to update status.');
    }
  };

  const handleToggleNotes = (req: ClientChangeRequest) => {
    if (openNotesId === req.id) {
      setOpenNotesId(null);
      setNotesDraft('');
    } else {
      setOpenNotesId(req.id);
      setNotesDraft(req.adminNotes || '');
    }
  };

  const handleSaveNotes = async (id: string) => {
    setSavingNotesId(id);
    const res = await updateChangeRequestNotes(id, notesDraft);
    setSavingNotesId(null);

    if (res.success) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                adminNotes: res.adminNotes ?? notesDraft,
                updatedAt: res.updatedAt || r.updatedAt,
              }
            : r
        )
      );
      setOpenNotesId(null);
      showFeedback('success', 'Internal notes saved.');
    } else {
      showFeedback('error', res.error || 'Failed to save notes.');
    }
  };

  const handleSendCompletionEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyTarget || sendingNotify) return;
    setSendingNotify(true);
    const targetId = notifyTarget.id;
    const targetEmail = notifyTarget.customerEmail;

    const res = await sendChangeRequestCompletionEmail(targetId, completionNote);
    setSendingNotify(false);

    if (res.success) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === targetId
            ? {
                ...r,
                status: 'completed',
                completedAt: res.completedAt || r.completedAt,
                completionNotifiedAt: res.completionNotifiedAt,
                updatedAt: res.completionNotifiedAt || r.updatedAt,
              }
            : r
        )
      );
      setNotifyTarget(null);
      setCompletionNote('');
      showFeedback('success', `Marked completed and notified ${targetEmail}.`);
    } else {
      showFeedback('error', res.error || 'Failed to send completion email.');
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const res = await deleteChangeRequest(id);
    setDeletingId(null);
    setConfirmDeleteId(null);

    if (res.success) {
      setRequests((prev) => prev.filter((r) => r.id !== id));
      showFeedback('success', 'Change request deleted.');
    } else {
      showFeedback('error', res.error || 'Failed to delete change request.');
    }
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Open Queue
          </p>
          <p className="text-3xl font-extrabold text-orange-600 mt-1">{counts.open}</p>
          <p className="text-xs text-gray-500 mt-1">New + in progress</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">New</p>
          <p className="text-3xl font-extrabold text-gray-900 mt-1">{counts.new}</p>
          <p className="text-xs text-gray-500 mt-1">Awaiting review</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            In Progress
          </p>
          <p className="text-3xl font-extrabold text-blue-600 mt-1">{counts.in_progress}</p>
          <p className="text-xs text-gray-500 mt-1">Currently being worked on</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Completed</p>
          <p className="text-3xl font-extrabold text-emerald-600 mt-1">{counts.completed}</p>
          <p className="text-xs text-gray-500 mt-1">{counts.total} total logged</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'open', label: `Open (${counts.open})` },
                { id: 'all', label: `All (${counts.total})` },
                { id: 'new', label: `New (${counts.new})` },
                { id: 'in_progress', label: `In Progress (${counts.in_progress})` },
                { id: 'completed', label: `Completed (${counts.completed})` },
              ] as { id: FilterStatus; label: string }[]
            ).map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-orange-500 text-white shadow-2xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search client, domain, category, or details..."
            className="w-full lg:w-80 px-3.5 py-2 rounded-xl border border-gray-200 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-500"
          />
        </div>

        {/* Requests List */}
        {filteredRequests.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-gray-700">
              {requests.length === 0
                ? 'No client change requests logged yet.'
                : 'No requests match the current filter.'}
            </p>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              {requests.length === 0
                ? 'Whenever a customer submits a request from the Client Portal (Request Changes tab), it will automatically appear here alongside your email notification.'
                : 'Try switching to "All" or clearing your search query.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredRequests.map((req) => {
              const badge = getStatusBadge(req.status);
              const cleanDomain = (req.domain || '').replace(/^https?:\/\//i, '');
              const isNotesOpen = openNotesId === req.id;

              return (
                <div
                  key={req.id}
                  className={`p-5 sm:p-6 space-y-4 transition-colors ${
                    req.status === 'new' ? 'bg-orange-50/25' : 'hover:bg-gray-50/60'
                  }`}
                >
                  {/* Top Metadata Row */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                          {req.category}
                        </span>
                        {cleanDomain && (
                          <a
                            href={`https://${cleanDomain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-orange-600 hover:underline"
                          >
                            <span>{cleanDomain}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-gray-900">{req.subject}</h3>

                      <p className="text-xs text-gray-500">
                        <strong className="text-gray-800">{req.customerName}</strong> (
                        <a
                          href={`mailto:${req.customerEmail}`}
                          className="text-gray-600 hover:text-orange-600 hover:underline font-mono"
                        >
                          {req.customerEmail}
                        </a>
                        ) · Submitted {formatDateTime(req.createdAt)}
                        {req.completedAt ? ` · Completed ${formatDateTime(req.completedAt)}` : ''}
                      </p>
                    </div>

                    {/* Controls */}
                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      <select
                        aria-label={`Status for ${req.subject}`}
                        value={req.status}
                        disabled={updatingStatusId === req.id}
                        onChange={(e) =>
                          handleStatusChange(req.id, e.target.value as ChangeRequestStatus)
                        }
                        className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:border-orange-500 cursor-pointer disabled:opacity-60"
                      >
                        <option value="new">New</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleToggleNotes(req)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          req.adminNotes
                            ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        {req.adminNotes ? 'Edit Notes' : 'Add Note'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNotifyTarget(req);
                          setCompletionNote('');
                        }}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-gray-900 hover:bg-gray-800 transition-colors cursor-pointer"
                      >
                        {req.completionNotifiedAt ? 'Resend Completion' : 'Complete & Notify'}
                      </button>

                      {confirmDeleteId === req.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === req.id}
                            onClick={() => handleDelete(req.id)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === req.id ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(req.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Request Details */}
                  <div className="bg-gray-50/90 border border-gray-200/70 border-l-2 border-l-orange-400 rounded-xl p-4 text-xs sm:text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                    {req.details}
                  </div>

                  {/* Attachments & Completion Badge Row */}
                  {(req.attachments?.length > 0 || req.completionNotifiedAt) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {req.attachments?.map((att, idx) => (
                          <span
                            key={`${req.id}-att-${idx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-[11px] font-mono text-slate-700"
                          >
                            <span>{att.filename}</span>
                            <span className="text-slate-400">
                              ({formatAttachmentSize(att.size)})
                            </span>
                          </span>
                        ))}
                      </div>

                      {req.completionNotifiedAt && (
                        <span className="text-[11px] font-medium text-emerald-700">
                          ✓ Client notified {formatDateTime(req.completionNotifiedAt)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Saved Internal Notes Preview (when editor closed) */}
                  {req.adminNotes && !isNotesOpen && (
                    <div className="text-xs text-amber-900 bg-amber-50/70 border border-amber-200/70 rounded-xl px-3.5 py-2.5">
                      <span className="font-bold uppercase tracking-wider text-[10px] text-amber-700 mr-2">
                        Internal Note:
                      </span>
                      <span className="whitespace-pre-wrap">{req.adminNotes}</span>
                    </div>
                  )}

                  {/* Inline Notes Editor */}
                  {isNotesOpen && (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-2.5">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        Internal Admin Notes (Not visible to client)
                      </label>
                      <textarea
                        rows={3}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Add internal progress notes, commit links, or follow-up reminders..."
                        className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs text-gray-900 focus:outline-none focus:border-orange-500"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenNotesId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingNotesId === req.id}
                          onClick={() => handleSaveNotes(req.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 cursor-pointer disabled:opacity-60"
                        >
                          {savingNotesId === req.id && (
                            <LoadingSpinner className="w-3 h-3 text-white" />
                          )}
                          <span>{savingNotesId === req.id ? 'Saving...' : 'Save Note'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Complete & Notify Client Modal */}
      {notifyTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendCompletionEmail}
            className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl border border-gray-200"
          >
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-orange-600 font-bold">
                Complete &amp; Notify Client
              </p>
              <h3 className="text-lg font-extrabold text-gray-900 mt-1">
                {notifyTarget.subject}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Marks this request as <strong>Completed</strong> and sends a confirmation email to{' '}
                <strong className="text-gray-800">{notifyTarget.customerEmail}</strong> for{' '}
                <span className="font-mono">{notifyTarget.domain}</span>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Optional Note to Client
              </label>
              <textarea
                rows={3}
                value={completionNote}
                onChange={(e) => setCompletionNote(e.target.value)}
                placeholder="e.g. Updated your homepage hours and published the new project photos."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={sendingNotify}
                onClick={() => setNotifyTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingNotify}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 cursor-pointer disabled:opacity-60"
              >
                {sendingNotify && <LoadingSpinner className="w-3.5 h-3.5 text-white" />}
                <span>{sendingNotify ? 'Sending...' : 'Mark Completed & Email Client'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
