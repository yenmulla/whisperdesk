import React, { useState } from 'react';
import {
  Briefcase,
  Code2,
  Eye,
  FileDown,
  Loader2,
  Pencil,
  Save,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MeetingSession, PresetMode } from '../types';
import { MarkdownView } from './MarkdownView';

interface NotesPanelProps {
  session: MeetingSession;
  onUpdateSession: (partial: Partial<MeetingSession>) => void;
  onGenerateSummary: () => Promise<void>;
  onSaveSession: () => Promise<void>;
  onExportMarkdown: () => Promise<void>;
  isSummarizing: boolean;
}

const PRESETS: { id: PresetMode; label: string; desc: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'interview', label: 'Interview', desc: 'First-person STAR answers', icon: Briefcase },
  { id: 'meeting', label: 'Meeting', desc: 'Actionable notes & points', icon: Users },
  { id: 'sales', label: 'Sales', desc: 'Objection & discovery help', icon: TrendingUp },
  { id: 'coding', label: 'Coding', desc: 'Algorithms & complexity', icon: Code2 },
  { id: 'custom', label: 'Custom', desc: 'Follows your instructions', icon: Sliders },
];

const CONTEXT_TEMPLATES: { label: string; text: string }[] = [
  {
    label: '+ Interview Template',
    text: 'Role: [Job Title]\nCompany: [Company Name]\nMy Key Experience:\n- \n- \nStrengths / Projects to highlight:\n- ',
  },
  {
    label: '+ Meeting Template',
    text: 'Meeting Goal: [Topic]\nAttendees: [Names]\nKey Agenda Items:\n- \n- ',
  },
];

export const NotesPanel: React.FC<NotesPanelProps> = ({
  session,
  onUpdateSession,
  onGenerateSummary,
  onSaveSession,
  onExportMarkdown,
  isSummarizing,
}) => {
  const [savedNotice, setSavedNotice] = useState(false);
  const [previewSummary, setPreviewSummary] = useState(false);

  const handleSave = async () => {
    await onSaveSession();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3.5 space-y-3.5">
      {/* Session Title */}
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
          Session Title
        </label>
        <input
          type="text"
          value={session.title}
          onChange={(e) => onUpdateSession({ title: e.target.value })}
          placeholder="e.g. Product Manager Interview — Acme Corp"
          className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-400/70"
        />
      </div>

      {/* Mode Preset Cards */}
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
          AI Copilot Mode
        </label>
        <div className="grid grid-cols-5 gap-1.5">
          {PRESETS.map(({ id, label, desc, icon: Icon }) => {
            const active = session.preset === id;
            return (
              <button
                key={id}
                onClick={() => onUpdateSession({ preset: id })}
                title={desc}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[10px] font-semibold border transition-all ${
                  active
                    ? 'bg-indigo-500/25 border-indigo-400/60 text-white shadow-sm shadow-indigo-500/20'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-indigo-300' : 'text-slate-400'}`} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Context */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Background Context
          </label>
          <div className="flex items-center gap-1.5">
            {CONTEXT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() =>
                  onUpdateSession({
                    context: session.context ? `${session.context}\n\n${tpl.text}` : tpl.text,
                  })
                }
                className="text-[10px] text-indigo-300 hover:text-indigo-200 px-1.5 py-0.5 rounded bg-indigo-500/10 hover:bg-indigo-500/20 transition-colors"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>
        <textarea
          rows={4}
          value={session.context}
          onChange={(e) => onUpdateSession({ context: e.target.value })}
          placeholder="Paste your resume, job description, or meeting agenda here so WhisperDesk tailors every answer specifically to you..."
          className="w-full bg-white/[0.04] border border-white/10 rounded-xl p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400/70 resize-none leading-relaxed"
        />
      </div>

      {/* Structured Meeting Summary */}
      <div className="flex-1 flex flex-col min-h-[160px]">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              AI Meeting Notes
            </label>
            {session.summary.trim() && (
              <button
                type="button"
                onClick={() => setPreviewSummary((v) => !v)}
                className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/10 text-slate-300"
              >
                {previewSummary ? (
                  <>
                    <Pencil className="w-2.5 h-2.5" /> Edit
                  </>
                ) : (
                  <>
                    <Eye className="w-2.5 h-2.5" /> Preview
                  </>
                )}
              </button>
            )}
          </div>
          <button
            onClick={async () => {
              await onGenerateSummary();
              setPreviewSummary(true);
            }}
            disabled={isSummarizing || session.transcript.length === 0}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold disabled:opacity-40 transition-colors"
          >
            {isSummarizing ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            Generate Notes
          </button>
        </div>

        {previewSummary && session.summary.trim() ? (
          <div className="flex-1 overflow-y-auto bg-white/[0.03] border border-white/10 rounded-xl p-3">
            <MarkdownView content={session.summary} />
          </div>
        ) : (
          <textarea
            value={session.summary}
            onChange={(e) => onUpdateSession({ summary: e.target.value })}
            placeholder="Capture a few transcript lines, then click 'Generate Notes' to build structured Markdown meeting notes—or write your own here..."
            className="flex-1 w-full bg-slate-950/60 border border-white/10 rounded-xl p-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400/70 resize-none leading-relaxed"
          />
        )}
      </div>

      {/* Save & Export Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={handleSave}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/10 text-xs font-semibold text-slate-100 transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          {savedNotice ? 'Saved!' : 'Save Session'}
        </button>
        <button
          onClick={onExportMarkdown}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-xs font-semibold text-emerald-200 transition-colors"
        >
          <FileDown className="w-3.5 h-3.5" />
          Export Markdown
        </button>
      </div>
    </div>
  );
};
