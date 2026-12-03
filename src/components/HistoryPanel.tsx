import React, { useMemo, useState } from 'react';
import { Clock, FileDown, FolderOpen, PlusCircle, Search, Trash2 } from 'lucide-react';
import { MeetingSession } from '../types';

interface HistoryPanelProps {
  sessions: MeetingSession[];
  activeSessionId: string;
  onLoadSession: (session: MeetingSession) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
  onExportSession: (session: MeetingSession) => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  sessions,
  activeSessionId,
  onLoadSession,
  onNewSession,
  onDeleteSession,
  onExportSession,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.preset.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.transcript.some((t) => t.text.toLowerCase().includes(q))
    );
  }, [query, sessions]);

  return (
    <div className="flex flex-col h-full overflow-hidden p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-100">
          Sessions <span className="text-slate-400 font-normal">({sessions.length})</span>
        </span>
        <button
          onClick={onNewSession}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold shadow-sm shadow-indigo-500/25 transition-colors"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          New Session
        </button>
      </div>

      {/* Search Bar */}
      {sessions.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sessions or transcript..."
            className="w-full bg-white/[0.04] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400/70"
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-xs px-4">
            <Clock className="w-7 h-7 mb-2 opacity-35" />
            {sessions.length === 0
              ? 'No saved sessions yet. Conversations auto-save as soon as you capture transcript or AI answers.'
              : 'No sessions match your search.'}
          </div>
        ) : (
          filtered.map((s) => {
            const isActive = s.id === activeSessionId;
            return (
              <div
                key={s.id}
                className={`p-3 rounded-xl border transition-all ${
                  isActive
                    ? 'bg-indigo-500/15 border-indigo-400/45 shadow-sm'
                    : 'bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-white truncate">
                        {s.title || 'Untitled Session'}
                      </span>
                      {isActive && (
                        <span className="px-1.5 py-0.2 rounded-full bg-indigo-500/30 text-indigo-200 text-[9px] font-semibold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-2">
                      <span>{new Date(s.createdAt).toLocaleString()}</span>
                      <span className="uppercase px-1.5 py-0.5 rounded bg-white/[0.07] text-slate-300 font-semibold text-[9px]">
                        {s.preset}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      {s.transcript.length} lines · {s.aiResponses.length} AI answers
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onLoadSession(s)}
                      title="Open Session"
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-indigo-500/30 text-slate-300 hover:text-white transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onExportSession(s)}
                      title="Export to Markdown"
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-emerald-500/30 text-slate-300 hover:text-emerald-200 transition-colors"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteSession(s.id)}
                      title="Delete Session"
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
