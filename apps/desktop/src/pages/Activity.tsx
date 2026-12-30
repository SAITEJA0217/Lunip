import React, { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import type { ActivityLogEntry } from '@avesya/shared';

interface ActivityProps {
  logs: ActivityLogEntry[];
  onClearLogs: () => Promise<void>;
}

export const Activity: React.FC<ActivityProps> = ({ logs, onClearLogs }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      const matchesStatus = statusFilter === 'all' || log.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        log.rawCommand.toLowerCase().includes(q) ||
        log.intent.toLowerCase().includes(q) ||
        log.message.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [logs, search, statusFilter]);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Activity &amp; History
          </h1>
          <p className="mt-1 text-sm text-[#8A96A8]">
            Local SQLite audit log of all executed commands and workflow runs.
          </p>
        </div>
        <button
          onClick={onClearLogs}
          className="flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#0E1422] px-3 py-2 text-xs font-medium text-[#8A96A8] hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
          <span>Clear History</span>
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#8A96A8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by command, intent, or message..."
            className="w-full rounded-lg border border-[#1E293B] bg-[#0E1422] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] placeholder-[#8A96A8] focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#1E293B] bg-[#0E1422] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
          <option value="pending_confirmation">Pending Confirmation</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#0E1422]">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#8A96A8]">
            No activity logs match your filter.
          </div>
        ) : (
          <div className="divide-y divide-[#1E293B]">
            {filtered.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#F8FAFC]">
                      {log.rawCommand}
                    </span>
                    <span className="rounded bg-[#07090F] px-2 py-0.5 text-[11px] text-[#8A96A8]">
                      {log.detectedLanguage}
                    </span>
                    <span className="rounded bg-[#07090F] px-2 py-0.5 text-[11px] text-[#2563EB]">
                      {log.intent}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#8A96A8]">{log.message}</p>
                  {log.errorDetails && (
                    <p className="mt-1 text-xs text-rose-400">
                      Error: {log.errorDetails}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      log.status === 'success'
                        ? 'bg-[#2563EB]/15 text-[#2563EB]'
                        : log.status === 'pending_confirmation'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {log.status}
                  </span>
                  <div className="mt-1 text-[11px] text-[#8A96A8]">
                    {new Date(log.createdAt).toLocaleString()} • {log.durationMs}ms
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
