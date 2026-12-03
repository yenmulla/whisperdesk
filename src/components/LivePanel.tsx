import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Monitor,
  MonitorSpeaker,
  Sparkles,
  Camera,
  HelpCircle,
  ListChecks,
  Send,
  Copy,
  Check,
  Loader2,
  Trash2,
  Plus,
  Video,
  Square,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  KeyRound,
  ExternalLink,
  Zap,
} from 'lucide-react';
import { AiResponseEntry, TranscriptEntry } from '../types';
import { MarkdownView } from './MarkdownView';

interface LivePanelProps {
  isListening: boolean;
  isTranscribing: boolean;
  audioLevel: number;
  captureSystem: boolean;
  captureMic: boolean;
  onToggleSystem: () => void;
  onToggleMic: () => void;
  onToggleListening: () => void;
  isRecording: boolean;
  recordingSec: number;
  onToggleRecording: () => void;
  autoAnswer: boolean;
  onToggleAutoAnswer: () => void;
  transcript: TranscriptEntry[];
  onAddManualNote: (text: string) => void;
  onClearTranscript: () => void;
  aiResponses: AiResponseEntry[];
  streamingText: string;
  isStreaming: boolean;
  onTriggerAction: (action: 'answer' | 'followups' | 'recap' | 'custom', prompt?: string) => void;
  onAnalyzeScreen: (prompt?: string) => void;
  hasApiKey: boolean;
  onQuickSaveApiKey: (key: string) => Promise<void>;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const LivePanel: React.FC<LivePanelProps> = ({
  isListening,
  isTranscribing,
  audioLevel,
  captureSystem,
  captureMic,
  onToggleSystem,
  onToggleMic,
  onToggleListening,
  isRecording,
  recordingSec,
  onToggleRecording,
  autoAnswer,
  onToggleAutoAnswer,
  transcript,
  onAddManualNote,
  onClearTranscript,
  aiResponses,
  streamingText,
  isStreaming,
  onTriggerAction,
  onAnalyzeScreen,
  hasApiKey,
  onQuickSaveApiKey,
}) => {
  const [inputText, setInputText] = useState('');
  const [quickKey, setQuickKey] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [responseIndex, setResponseIndex] = useState(0);
  const [transcriptOpen, setTranscriptOpen] = useState(true);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const aiEndRef = useRef<HTMLDivElement>(null);

  // Automatically jump to newest AI response when a new one arrives
  useEffect(() => {
    if (aiResponses.length > 0) {
      setResponseIndex(aiResponses.length - 1);
    }
  }, [aiResponses.length]);

  useEffect(() => {
    if (transcriptOpen) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript.length, transcriptOpen]);

  useEffect(() => {
    if (isStreaming) {
      aiEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [streamingText, isStreaming]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onTriggerAction('custom', trimmed);
    setInputText('');
  };

  const handleAddNote = () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onAddManualNote(trimmed);
    setInputText('');
  };

  const handleQuickKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickKey.trim()) return;
    await onQuickSaveApiKey(quickKey.trim());
    setQuickKey('');
  };

  const displayedResponse =
    aiResponses.length > 0
      ? aiResponses[Math.min(responseIndex, aiResponses.length - 1)]
      : null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Quick First-Time Onboarding Card if API Key is missing */}
      {!hasApiKey && (
        <div className="mx-3 mt-3 p-3 rounded-xl bg-gradient-to-br from-indigo-500/15 via-violet-500/10 to-slate-900/80 border border-indigo-400/25 shadow-lg">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
              Connect Google Gemini to Start
            </span>
            <button
              onClick={() => window.notemotion.openExternal('https://aistudio.google.com/apikey')}
              className="text-[10px] font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
            >
              Get free key <ExternalLink className="w-2.5 h-2.5" />
            </button>
          </div>
          <form onSubmit={handleQuickKeySubmit} className="flex items-center gap-1.5">
            <input
              type="password"
              value={quickKey}
              onChange={(e) => setQuickKey(e.target.value)}
              placeholder="Paste your Gemini API key (AIza...)"
              className="flex-1 bg-slate-950/80 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={!quickKey.trim()}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              Connect
            </button>
          </form>
        </div>
      )}

      {/* Primary Control Bar: Listen Live + Record Full Screen + Audio Sources */}
      <div className="px-3 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleListening}
            title="Live transcription of Call + Mic (Ctrl+Shift+M)"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isListening
                ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30'
                : 'bg-indigo-600 text-white hover:bg-indigo-500 shadow-sm shadow-indigo-500/30'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isListening ? 'bg-rose-400 animate-pulse' : 'bg-white'
              }`}
            />
            {isListening ? 'Stop' : 'Listen Live'}
          </button>

          {/* Built-in Full-Screen Recorder */}
          <button
            onClick={onToggleRecording}
            title={
              isRecording
                ? 'Stop & save full-screen video recording'
                : 'Record your entire screen + audio (overlay stays hidden in Stealth mode)'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              isRecording
                ? 'bg-rose-600/30 border-rose-500/50 text-rose-100 hover:bg-rose-600/40'
                : 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3 h-3 fill-rose-400 text-rose-400" />
                <span>{formatTimer(recordingSec)}</span>
              </>
            ) : (
              <>
                <Video className="w-3.5 h-3.5 text-indigo-300" />
                <span>Record</span>
              </>
            )}
          </button>

          {isListening && (
            <div className="flex items-center gap-1 ml-0.5">
              <div className="w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-indigo-400 transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.round(audioLevel * 100))}%` }}
                />
              </div>
              {isTranscribing && (
                <Loader2 className="w-3 h-3 text-indigo-400 animate-spin" />
              )}
            </div>
          )}
        </div>

        {/* Source Pills + Auto-Answer Toggle */}
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleAutoAnswer}
            title={
              autoAnswer
                ? 'Auto-Answer ON: Automatically answers detected questions in real time'
                : 'Auto-Answer OFF: Click Answer or press Ctrl+Shift+Space manually'
            }
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
              autoAnswer
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                : 'bg-white/[0.03] border-white/10 text-slate-500 hover:bg-white/10'
            }`}
          >
            <Zap className="w-3 h-3" />
            Auto
          </button>
          <button
            onClick={onToggleSystem}
            disabled={isListening}
            title="Capture System Audio (Zoom / Teams / Meet speakers)"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              captureSystem
                ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200'
                : 'bg-white/[0.03] border-white/10 text-slate-500'
            } ${isListening ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/10'}`}
          >
            <MonitorSpeaker className="w-3 h-3" />
            Call
          </button>
          <button
            onClick={onToggleMic}
            disabled={isListening}
            title="Capture Your Microphone"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              captureMic
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                : 'bg-white/[0.03] border-white/10 text-slate-500'
            } ${isListening ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/10'}`}
          >
            {captureMic ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
            Mic
          </button>
        </div>
      </div>

      {/* Quick AI Action Pills */}
      <div className="px-3 py-2 border-b border-white/[0.08] grid grid-cols-4 gap-1.5 bg-white/[0.015]">
        <button
          onClick={() => onTriggerAction('answer')}
          disabled={isStreaming}
          title="Answer latest question (Ctrl+Shift+Space)"
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-100 text-[11px] font-semibold transition-all disabled:opacity-40"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0 text-indigo-300" />
          Answer
        </button>

        <button
          onClick={() => onAnalyzeScreen()}
          disabled={isStreaming}
          title="Capture & Analyze Screen (Ctrl+Shift+S)"
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-violet-100 text-[11px] font-semibold transition-all disabled:opacity-40"
        >
          <Camera className="w-3.5 h-3.5 shrink-0 text-violet-300" />
          Screen
        </button>

        <button
          onClick={() => onTriggerAction('followups')}
          disabled={isStreaming}
          title="Suggest smart follow-up questions"
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-medium transition-all disabled:opacity-40"
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0 text-slate-300" />
          Follow-up
        </button>

        <button
          onClick={() => onTriggerAction('recap')}
          disabled={isStreaming}
          title="Quick recap of conversation so far"
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-medium transition-all disabled:opacity-40"
        >
          <ListChecks className="w-3.5 h-3.5 shrink-0 text-slate-300" />
          Recap
        </button>
      </div>

      {/* Main Workspace: AI Copilot + Collapsible Live Transcript */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* AI Copilot Card */}
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-white/[0.05]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              AI Copilot
              {isStreaming && (
                <span className="text-[10px] font-normal normal-case text-indigo-300/80 animate-pulse">
                  streaming...
                </span>
              )}
            </span>

            <div className="flex items-center gap-2">
              {aiResponses.length > 1 && !isStreaming && (
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <button
                    onClick={() => setResponseIndex((i) => Math.max(0, i - 1))}
                    disabled={responseIndex === 0}
                    className="p-0.5 rounded hover:bg-white/10 disabled:opacity-30"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <span>
                    {responseIndex + 1}/{aiResponses.length}
                  </span>
                  <button
                    onClick={() =>
                      setResponseIndex((i) => Math.min(aiResponses.length - 1, i + 1))
                    }
                    disabled={responseIndex >= aiResponses.length - 1}
                    className="p-0.5 rounded hover:bg-white/10 disabled:opacity-30"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              {displayedResponse && !isStreaming && (
                <button
                  onClick={() => handleCopy(displayedResponse.id, displayedResponse.response)}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  {copiedId === displayedResponse.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3.5 py-2.5">
            {isStreaming ? (
              <div className="bg-indigo-500/[0.08] border border-indigo-400/20 rounded-xl p-3">
                {streamingText ? (
                  <MarkdownView content={streamingText} />
                ) : (
                  <span className="text-xs text-slate-400 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                    Thinking...
                  </span>
                )}
              </div>
            ) : displayedResponse ? (
              <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-3">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-2 pb-1.5 border-b border-white/[0.06]">
                  <span className="font-semibold text-indigo-300 flex items-center gap-1.5">
                    {displayedResponse.hasScreenshot && <Monitor className="w-3 h-3" />}
                    {displayedResponse.action}
                  </span>
                  <span>{displayedResponse.timestamp}</span>
                </div>
                <MarkdownView content={displayedResponse.response} />
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-5 py-6">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-400/20 flex items-center justify-center mb-2.5">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                </div>
                <p className="text-xs font-medium text-slate-200 mb-1">Ready when you are</p>
                <p className="text-[11px] text-slate-400 leading-relaxed max-w-[290px]">
                  Click <strong className="text-slate-200">Listen Live</strong> for real-time
                  transcription, <strong className="text-slate-200">Record</strong> for full-screen
                  video, or press{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-slate-200">
                    Ctrl+Shift+Space
                  </kbd>{' '}
                  for instant answers.
                </p>
              </div>
            )}
            <div ref={aiEndRef} />
          </div>
        </div>

        {/* Collapsible Live Transcript Drawer */}
        <div
          className={`border-t border-white/[0.08] flex flex-col bg-slate-950/40 transition-all ${
            transcriptOpen ? 'h-[38%] min-h-[120px]' : 'h-8'
          }`}
        >
          <div className="px-3.5 py-1.5 flex items-center justify-between shrink-0">
            <button
              onClick={() => setTranscriptOpen((v) => !v)}
              className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200"
            >
              {transcriptOpen ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
              Live Transcript
              <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-slate-300 font-semibold">
                {transcript.length}
              </span>
            </button>

            {transcript.length > 0 && transcriptOpen && (
              <button
                onClick={onClearTranscript}
                title="Clear transcript"
                className="text-[10px] text-slate-500 hover:text-rose-300 flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>

          {transcriptOpen && (
            <div className="flex-1 overflow-y-auto px-3.5 pb-2 space-y-1.5">
              {transcript.length === 0 ? (
                <p className="text-[11px] text-slate-500 text-center mt-3">
                  Live captions from your call & microphone will stream here.
                </p>
              ) : (
                transcript.map((item) => (
                  <div
                    key={item.id}
                    className="text-xs leading-snug flex items-start gap-2 py-1 px-2 rounded-lg bg-white/[0.02] border border-white/[0.04]"
                  >
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold mt-0.5 ${
                        item.speaker === 'Call'
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : item.speaker === 'You'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-600/30 text-slate-300'
                      }`}
                    >
                      {item.speaker}
                    </span>
                    <span className="text-slate-200 flex-1">{item.text}</span>
                    <span className="text-[10px] text-slate-500 shrink-0 mt-0.5">
                      {item.timestamp}
                    </span>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Command Input */}
      <form
        onSubmit={handleAskSubmit}
        className="p-2.5 border-t border-white/[0.08] bg-slate-950/75 flex items-center gap-1.5"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Ask AI anything, or type a note..."
          className="flex-1 bg-white/[0.05] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400/70 transition-colors"
        />
        <button
          type="button"
          onClick={handleAddNote}
          disabled={!inputText.trim()}
          title="Add as manual note to transcript"
          className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 disabled:opacity-35 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="submit"
          disabled={!inputText.trim() || isStreaming}
          title="Ask AI"
          className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-35 shadow-sm shadow-indigo-500/25 transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
