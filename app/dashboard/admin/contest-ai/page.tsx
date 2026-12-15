"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Users,
  UserCheck,
  UserX,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import AdminSidebar from '@/components/admin/AdminSidebar';

interface ContestAiLog {
  _id: string;
  sessionId: string;
  viewerType: 'registered' | 'guest' | string;
  userId?: string | null;
  userName?: string | null;
  guestKey?: string | null;
  message: string;
  reply?: string | null;
  status: 'success' | 'error' | 'rate_limited' | 'disconnected' | string;
  errorDetail?: string | null;
  endpoint?: string;
  cacheHit?: boolean;
  quotaUsed?: number;
  quotaRemaining?: number;
  ttfbMs?: number | null;
  totalMs?: number | null;
  createdAt: string;
}

interface ContestAiLogResponse {
  success: boolean;
  storage?: string;
  totalLogs: number;
  uniqueRegisteredUsers: number;
  uniqueGuests: number;
  statusCounts?: Record<string, number>;
  logs: ContestAiLog[];
}

const STATUS_BADGES: Record<string, string> = {
  success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  rate_limited: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  error: 'bg-red-500/10 text-red-400 border-red-500/20',
  disconnected: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
};

export default function AdminContestAiLogsPage() {
  const [data, setData] = useState<ContestAiLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [viewerFilter, setViewerFilter] = useState<string>('');
  const [userIdFilter, setUserIdFilter] = useState<string>('');
  const [limit, setLimit] = useState<number>(50);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (statusFilter) params.set('status', statusFilter);
    if (viewerFilter) params.set('viewerType', viewerFilter);
    if (userIdFilter.trim()) params.set('userId', userIdFilter.trim());

    const res = await fetch(`/api/admin/contest-ai-logs?${params.toString()}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || `HTTP ${res.status}`);
    }
    return json as ContestAiLogResponse;
  }, [limit, statusFilter, viewerFilter, userIdFilter]);

  const handleRefresh = async () => {
    setLoading(true);
    setError('');
    try {
      const json = await loadLogs();
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Contest AI logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadLogs()
      .then((json) => {
        if (!cancelled) {
          setError('');
          setData(json);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load Contest AI logs');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadLogs]);

  const statusCounts = data?.statusCounts || {};

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex">
      <AdminSidebar activeTab="contest-ai" />

      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <MessageSquare className="w-5 h-5 text-violet-400" />
              <h1 className="text-xl font-semibold tracking-tight text-white">
                Contest AI Logs
              </h1>
              {data?.storage && (
                <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                  {data.storage}
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-400 mt-1">
              Live usage telemetry, quota tracking, and error diagnostics from Contest AI.
            </p>
          </div>

          <button
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Total Logged Turns</span>
              <Users className="w-4 h-4 text-zinc-500" />
            </div>
            <p className="text-2xl font-semibold text-white mt-2 tabular-nums">
              {data?.totalLogs ?? '—'}
            </p>
          </div>

          <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Unique Registered</span>
              <UserCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-semibold text-white mt-2 tabular-nums">
              {data?.uniqueRegisteredUsers ?? '—'}
            </p>
          </div>

          <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Unique Guests</span>
              <UserX className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-2xl font-semibold text-white mt-2 tabular-nums">
              {data?.uniqueGuests ?? '—'}
            </p>
          </div>

          <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Health Breakdown</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs font-mono">
              <span className="text-emerald-400">OK: {statusCounts.success ?? 0}</span>
              <span className="text-amber-400">429: {statusCounts.rate_limited ?? 0}</span>
              <span className="text-red-400">ERR: {statusCounts.error ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 bg-zinc-900/40 border border-zinc-800/80 rounded-xl p-3.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-zinc-600"
          >
            <option value="">All Statuses</option>
            <option value="success">Success</option>
            <option value="rate_limited">Rate Limited</option>
            <option value="error">Error</option>
            <option value="disconnected">Disconnected</option>
          </select>

          <select
            value={viewerFilter}
            onChange={(e) => setViewerFilter(e.target.value)}
            className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-zinc-600"
          >
            <option value="">All Viewers</option>
            <option value="registered">Registered Users</option>
            <option value="guest">Guests</option>
          </select>

          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-zinc-600"
          >
            <option value={50}>Last 50</option>
            <option value={100}>Last 100</option>
            <option value={200}>Last 200</option>
          </select>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userIdFilter}
              onChange={(e) => setUserIdFilter(e.target.value)}
              placeholder="Filter by exact userId..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-3 py-1.5 text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
            />
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-center gap-3 text-sm text-red-300">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Logs List */}
        {loading && !data ? (
          <div className="flex items-center justify-center py-20 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading Contest AI logs...</span>
          </div>
        ) : (
          <div className="space-y-3">
            {(data?.logs || []).length === 0 ? (
              <div className="text-center py-14 rounded-xl border border-zinc-800/80 bg-zinc-900/30 text-sm text-zinc-500">
                No chat logs match the current filters.
              </div>
            ) : (
              (data?.logs || []).map((log) => {
                const isExpanded = expandedId === log._id;
                const badgeClass =
                  STATUS_BADGES[log.status] || 'bg-zinc-800 text-zinc-300 border-zinc-700';

                return (
                  <div
                    key={log._id}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : log._id)}
                      className="w-full text-left p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-zinc-900/70 transition-colors"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${badgeClass}`}
                          >
                            {log.status}
                          </span>
                          <span className="text-xs font-medium text-white">
                            {log.viewerType === 'registered'
                              ? log.userName || log.userId || 'Registered User'
                              : `Guest (${log.guestKey?.slice(0, 8) || 'anon'})`}
                          </span>
                          {log.cacheHit !== undefined && (
                            <span className="text-[11px] font-mono text-zinc-500">
                              {log.cacheHit ? 'cache:hit' : 'cache:miss'}
                            </span>
                          )}
                          {log.quotaUsed !== undefined && (
                            <span className="text-[11px] font-mono text-zinc-500">
                              quota:{log.quotaUsed}/{(log.quotaUsed ?? 0) + (log.quotaRemaining ?? 0)}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-zinc-300 truncate">{log.message}</p>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-zinc-500 font-mono flex-shrink-0">
                        {typeof log.totalMs === 'number' && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {Math.round(log.totalMs)}ms
                          </span>
                        )}
                        <span>
                          {new Date(log.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-zinc-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-zinc-800/80 bg-zinc-950/60 p-4 space-y-3 text-sm">
                        <div>
                          <div className="text-[11px] font-mono uppercase text-zinc-500 mb-1">
                            User Prompt
                          </div>
                          <p className="text-zinc-200 whitespace-pre-wrap">{log.message}</p>
                        </div>

                        {log.reply && (
                          <div>
                            <div className="text-[11px] font-mono uppercase text-zinc-500 mb-1">
                              Assistant Reply
                            </div>
                            <p className="text-zinc-300 whitespace-pre-wrap leading-relaxed">
                              {log.reply}
                            </p>
                          </div>
                        )}

                        {log.errorDetail && (
                          <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-300 font-mono">
                            {log.errorDetail}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-4 pt-2 border-t border-zinc-800/60 text-[11px] font-mono text-zinc-500">
                          <span>sessionId: {log.sessionId}</span>
                          {log.userId && <span>userId: {log.userId}</span>}
                          {log.endpoint && <span>endpoint: {log.endpoint}</span>}
                          {typeof log.ttfbMs === 'number' && (
                            <span>ttfb: {Math.round(log.ttfbMs)}ms</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
