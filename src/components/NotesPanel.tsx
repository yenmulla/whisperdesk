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
        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
          Session Title
        </label>
        <input
          type="text"
          value={session.title}
          onChange={(e) => onUpdateSession({ title: e.target.value })}
          placeholder="e.g. Product Manager Interview — Acme Corp"
          className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md px-3 py-2 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
        />
      </div>

      {/* Mode Preset Cards */}
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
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
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                  active
                    ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                    : 'bg-white text-neutral-600 border-neutral-200 hover:text-black hover:border-neutral-400 dark:bg-neutral-950 dark:text-neutral-400 dark:border-neutral-800 dark:hover:text-white dark:hover:border-neutral-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Context */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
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
                className="text-[10px] font-medium text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
              >
                {tpl.label}
              </button>
            ))}
            {session.context.trim() && (
              <button
                type="button"
                onClick={() => onUpdateSession({ context: '' })}
                className="text-[10px] font-medium text-neutral-500 hover:text-black dark:hover:text-white px-1.5 py-0.5 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <textarea
          rows={4}
          value={session.context}
          onChange={(e) => onUpdateSession({ context: e.target.value })}
          placeholder="Paste your resume, job description, or meeting agenda here so WhisperDesk tailors every answer specifically to you..."
          className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white resize-none leading-relaxed transition-colors"
        />
      </div>

      {/* Structured Meeting Summary */}
      <div className="flex-1 flex flex-col min-h-[160px]">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              AI Meeting Notes
            </label>
            {session.summary.trim() && (
              <button
                type="button"
                onClick={() => setPreviewSummary((v) => !v)}
                className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 text-neutral-700 dark:text-neutral-300 transition-colors"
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
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[11px] font-semibold disabled:opacity-35 transition-colors"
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
          <div className="flex-1 overflow-y-auto bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg p-3">
            <MarkdownView content={session.summary} />
          </div>
        ) : (
          <textarea
            value={session.summary}
            onChange={(e) => onUpdateSession({ summary: e.target.value })}
            placeholder="Capture a few transcript lines, then click 'Generate Notes' to build structured Markdown meeting notes—or write your own here..."
            className="flex-1 w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white resize-none leading-relaxed transition-colors"
          />
        )}
      </div>

      {/* Save & Export Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={handleSave}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 text-black dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:border-neutral-700 dark:text-white text-xs font-semibold transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          {savedNotice ? 'Saved!' : 'Save Session'}
        </button>
        <button
          onClick={onExportMarkdown}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black border border-black dark:border-white text-xs font-semibold transition-colors"
        >
          <FileDown className="w-3.5 h-3.5" />
          Export Markdown
        </button>
      </div>
    </div>
  );
};
