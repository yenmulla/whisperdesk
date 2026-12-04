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
        <span className="text-xs font-bold text-black dark:text-white">
          Sessions{' '}
          <span className="text-neutral-500 dark:text-neutral-400 font-normal">
            ({sessions.length})
          </span>
        </span>
        <button
          onClick={onNewSession}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[11px] font-semibold transition-colors"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          New Session
        </button>
      </div>

      {/* Search Bar */}
      {sessions.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sessions or transcript..."
            className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 dark:text-neutral-400 text-xs px-4">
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
                className={`p-3 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-neutral-50 dark:bg-neutral-900 border-black dark:border-white'
                    : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-black dark:text-white truncate">
                        {s.title || 'Untitled Session'}
                      </span>
                      {isActive && (
                        <span className="px-1.5 py-0.2 rounded-full bg-black text-white dark:bg-white dark:text-black text-[9px] font-semibold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1 flex items-center gap-2">
                      <span>{new Date(s.createdAt).toLocaleString()}</span>
                      <span className="uppercase px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-semibold text-[9px]">
                        {s.preset}
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-1">
                      {s.transcript.length} lines · {s.aiResponses.length} AI answers
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onLoadSession(s)}
                      title="Open Session"
                      className="p-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-neutral-700 dark:text-neutral-300 transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onExportSession(s)}
                      title="Export to Markdown"
                      className="p-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-neutral-700 dark:text-neutral-300 transition-colors"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteSession(s.id)}
                      title="Delete Session"
                      className="p-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-neutral-700 dark:text-neutral-300 transition-colors"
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
