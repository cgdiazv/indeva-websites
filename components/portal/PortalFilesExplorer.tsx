'use client';

import { useState, useEffect, useCallback } from 'react';
import type { ClientHostingAccount } from '@/lib/hostingUtils';
import type { RepoFileEntry } from '@/lib/repoFilesClient';
import { listClientSiteFiles } from '@/app/actions/clientFiles';
import { ArrowUpRight, LoadingSpinner } from '@/components/icons/ArrowIcons';

interface PortalFilesExplorerProps {
  account: ClientHostingAccount;
  onRequestBackupHelp: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

export default function PortalFilesExplorer({
  account,
  onRequestBackupHelp,
}: PortalFilesExplorerProps) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<RepoFileEntry[]>([]);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  const applyResult = useCallback(
    (res: Awaited<ReturnType<typeof listClientSiteFiles>>, preserveLastUpdated: boolean) => {
      setConfigured(res.configured);
      setCurrentPath(res.currentPath);
      if (res.success) {
        setEntries(res.entries);
        setLoadError('');
        if (res.lastUpdatedAt || !preserveLastUpdated) {
          if (res.lastUpdatedAt) setLastUpdatedAt(res.lastUpdatedAt);
        }
      } else if (res.configured && res.error) {
        setLoadError(res.error);
      }
    },
    []
  );

  const navigateTo = useCallback(
    async (targetPath: string) => {
      setLoading(true);
      setLoadError('');
      try {
        const res = await listClientSiteFiles(account.id, targetPath);
        applyResult(res, targetPath !== '');
      } catch {
        setLoadError('Unable to load website files right now.');
      } finally {
        setLoading(false);
      }
    },
    [account.id, applyResult]
  );

  useEffect(() => {
    let cancelled = false;
    listClientSiteFiles(account.id, '')
      .then((res) => {
        if (!cancelled) {
          applyResult(res, false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Unable to load website files right now.');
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
  }, [account.id, applyResult]);

  const pathSegments = currentPath ? currentPath.split('/').filter(Boolean) : [];
  const parentPath = pathSegments.length > 1 ? pathSegments.slice(0, -1).join('/') : '';
  const vaultItems = account.vaultItems || [];

  const backupUrl = `/api/portal/backup?hostingId=${encodeURIComponent(account.id)}`;
  const fileDownloadUrl = (filePath: string) =>
    `/api/portal/file-download?hostingId=${encodeURIComponent(account.id)}&path=${encodeURIComponent(filePath)}`;

  return (
    <div className="space-y-6">
      {/* Top Backup Hero Banner */}
      <div className="bg-[#0C1322] text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <span className="text-xs font-mono uppercase tracking-wider text-[#ff8f26]">
            Website Files &amp; Instant Backups
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Your files for {account.domain}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {configured
              ? 'Browse your live website files in read-only mode or download a complete ZIP backup of your entire website anytime.'
              : 'Your website code and assets are continuously backed up on Indeva cloud infrastructure. Download shared files below or request a backup export.'}
          </p>
          {configured && lastUpdatedAt && (
            <p className="text-xs font-mono text-slate-400 pt-1">
              Latest backup snapshot: <strong className="text-white">{formatDate(lastUpdatedAt)}</strong>
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto flex-shrink-0">
          {configured ? (
            <a
              href={backupUrl}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>Download Full Backup (.zip)</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onRequestBackupHelp}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all cursor-pointer"
            >
              <span>Request Backup Export</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Read-Only Website File Explorer */}
      {(loading || configured) && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Explorer Toolbar */}
          <div className="px-5 sm:px-6 py-4 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
              <button
                type="button"
                onClick={() => navigateTo('')}
                disabled={loading || currentPath === ''}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  currentPath === ''
                    ? 'text-slate-900 bg-white border border-slate-200'
                    : 'text-[#ff8f26] hover:bg-orange-50 cursor-pointer'
                }`}
              >
                {account.domain}
              </button>

              {pathSegments.map((seg, idx) => {
                const segPath = pathSegments.slice(0, idx + 1).join('/');
                const isLast = idx === pathSegments.length - 1;
                return (
                  <span key={segPath} className="inline-flex items-center gap-1.5">
                    <span className="text-slate-400">/</span>
                    <button
                      type="button"
                      onClick={() => navigateTo(segPath)}
                      disabled={loading || isLast}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                        isLast
                          ? 'text-slate-900 bg-white border border-slate-200'
                          : 'text-[#ff8f26] hover:bg-orange-50 cursor-pointer'
                      }`}
                    >
                      {seg}
                    </button>
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-block text-[11px] font-mono text-slate-400 px-2.5 py-1 rounded-lg bg-white border border-slate-200/80">
                Read-Only · Protected
              </span>
              {currentPath !== '' && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => navigateTo(parentPath)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  ↑ Up
                </button>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => navigateTo(currentPath)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Refresh
              </button>
            </div>
          </div>

          {/* Explorer Body */}
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <LoadingSpinner className="w-4 h-4 text-[#ff8f26]" />
              <span>Loading website files...</span>
            </div>
          ) : loadError ? (
            <div className="p-6 text-xs text-amber-800 bg-amber-50 space-y-2">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={onRequestBackupHelp}
                className="font-semibold text-[#ff8f26] hover:underline cursor-pointer"
              >
                Need help? Request a backup export from our team →
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              This folder is empty.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {entries.map((entry) => (
                <div
                  key={entry.path}
                  className="px-5 sm:px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {entry.type === 'dir' ? (
                      <svg
                        className="w-4 h-4 text-[#ff8f26] flex-shrink-0"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M10 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V8a2 2 0 00-2-2h-8l-2-2z" />
                      </svg>
                    ) : (
                      <svg
                        className="w-4 h-4 text-slate-400 flex-shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                        />
                      </svg>
                    )}

                    {entry.type === 'dir' ? (
                      <button
                        type="button"
                        onClick={() => navigateTo(entry.path)}
                        className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-[#ff8f26] font-mono truncate cursor-pointer text-left"
                      >
                        {entry.name}/
                      </button>
                    ) : (
                      <span className="text-xs sm:text-sm text-slate-800 font-mono truncate">
                        {entry.name}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 flex-shrink-0">
                    {entry.type === 'file' && (
                      <span className="hidden sm:inline text-[11px] font-mono text-slate-400">
                        {formatBytes(entry.size)}
                      </span>
                    )}

                    {entry.type === 'dir' ? (
                      <button
                        type="button"
                        onClick={() => navigateTo(entry.path)}
                        className="text-xs font-semibold text-slate-600 hover:text-[#ff8f26] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 transition-colors cursor-pointer"
                      >
                        Open
                      </button>
                    ) : (
                      <a
                        href={fileDownloadUrl(entry.path)}
                        className="text-xs font-semibold text-[#ff8f26] hover:text-[#e57b18] px-2.5 py-1 rounded-lg bg-orange-50/70 hover:bg-orange-100/70 border border-orange-200/60 transition-colors"
                      >
                        Download
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Additional Shared Assets & Brand Vault (Logos, PDF Invoices, Custom Files) */}
      {vaultItems.length > 0 && (
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Brand Assets &amp; Shared Documents</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Additional files, logos, and documents shared by the Indeva team.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vaultItems.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-orange-50 text-[#ff8f26] border border-orange-200/60">
                      {item.category}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {formatDate(item.addedAt)}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-slate-900">{item.title}</h4>
                  {item.notes && (
                    <p className="text-xs text-slate-500 leading-relaxed">{item.notes}</p>
                  )}
                </div>

                <div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-white bg-[#0C1322] hover:bg-slate-800 transition-colors"
                  >
                    <span>Open / Download</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
