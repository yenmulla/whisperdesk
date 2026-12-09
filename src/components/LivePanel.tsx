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
  Zap,
  FileText,
} from 'lucide-react';
import { AiResponseEntry, PresetMode, TranscriptEntry } from '../types';
import { BrandLogo } from './BrandLogo';
import { MarkdownView } from './MarkdownView';

interface LivePanelProps {
  preset: PresetMode;
  onChangePreset: (preset: PresetMode) => void;
  onOpenNotes: () => void;
  isListening: boolean;
  isTranscribing: boolean;
  interviewerSpeaking: boolean;
  pendingQuestion: string;
  onAnswerPendingQuestion: () => void;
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
}

const MODE_OPTIONS: { id: PresetMode; label: string }[] = [
  { id: 'interview', label: 'Interview' },
  { id: 'meeting', label: 'Meeting' },
  { id: 'sales', label: 'Sales' },
  { id: 'coding', label: 'Coding' },
  { id: 'custom', label: 'Custom' },
];

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const LivePanel: React.FC<LivePanelProps> = ({
  preset,
  onChangePreset,
  onOpenNotes,
  isListening,
  isTranscribing,
  interviewerSpeaking,
  pendingQuestion,
  onAnswerPendingQuestion,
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
}) => {
  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [responseIndex, setResponseIndex] = useState(0);
  const [transcriptOpen, setTranscriptOpen] = useState(true);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const aiEndRef = useRef<HTMLDivElement>(null);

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

  const displayedResponse =
    aiResponses.length > 0
      ? aiResponses[Math.min(responseIndex, aiResponses.length - 1)]
      : null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* 1-Click Mode Switcher */}
      <div className="px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950 flex items-center gap-1">
        {MODE_OPTIONS.map((m) => {
          const active = preset === m.id;
          return (
            <button
              key={m.id}
              onClick={() => onChangePreset(m.id)}
              className={`flex-1 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                active
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-900'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Primary Control Bar: Start Listening + Record + Audio Sources */}
      <div className="px-3 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleListening}
            title={`Start or stop live transcription (${window.notemotion?.isMac ? 'Cmd' : 'Ctrl'}+Shift+M)`}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
              isListening
                ? 'bg-white text-black border-black hover:bg-neutral-100 dark:bg-black dark:text-white dark:border-white dark:hover:bg-neutral-900'
                : 'bg-black text-white border-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:border-white dark:hover:bg-neutral-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isListening
                  ? 'bg-black dark:bg-white animate-pulse'
                  : 'bg-white dark:bg-black'
              }`}
            />
            {isListening ? 'Stop Listening' : 'Start Listening'}
          </button>

          <button
            onClick={onToggleRecording}
            title={
              isRecording
                ? 'Stop & save full-screen video recording'
                : 'Record your screen + audio (overlay stays hidden in Stealth mode)'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              isRecording
                ? 'bg-black text-white border-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:border-white dark:hover:bg-neutral-200'
                : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 dark:bg-neutral-950 dark:text-neutral-200 dark:border-neutral-800 dark:hover:border-neutral-600 dark:hover:bg-neutral-900'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>{formatTimer(recordingSec)}</span>
              </>
            ) : (
              <>
                <Video className="w-3.5 h-3.5" />
                <span>Record</span>
              </>
            )}
          </button>

          {isListening && (
            <div className="flex items-center gap-1 ml-0.5">
              <div className="w-8 h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <div
                  className="h-full bg-black dark:bg-white transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.round(audioLevel * 100))}%` }}
                />
              </div>
              {isTranscribing && (
                <Loader2 className="w-3 h-3 text-neutral-700 dark:text-neutral-300 animate-spin" />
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
                ? 'Auto-Answer ON: Answers questions automatically as people speak'
                : `Auto-Answer OFF: Click Answer or press ${window.notemotion?.isMac ? 'Cmd' : 'Ctrl'}+Shift+Space manually`
            }
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
              autoAnswer
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : 'bg-white text-neutral-400 border-neutral-200 hover:text-neutral-700 hover:border-neutral-300 dark:bg-neutral-950 dark:text-neutral-500 dark:border-neutral-800 dark:hover:text-neutral-300'
            }`}
          >
            <Zap className="w-3 h-3" />
            Auto
          </button>
          <button
            onClick={onToggleSystem}
            disabled={isListening}
            title="Capture Call / Speaker Audio (Zoom, Teams, Meet)"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              captureSystem
                ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-black dark:border-neutral-100'
                : 'bg-white text-neutral-400 border-neutral-200 dark:bg-neutral-950 dark:text-neutral-500 dark:border-neutral-800'
            } ${isListening ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-85'}`}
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
                ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-black dark:border-neutral-100'
                : 'bg-white text-neutral-400 border-neutral-200 dark:bg-neutral-950 dark:text-neutral-500 dark:border-neutral-800'
            } ${isListening ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-85'}`}
          >
            {captureMic ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
            Mic
          </button>
        </div>
      </div>

      {/* Quick AI Action Pills */}
      <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 grid grid-cols-4 gap-1.5 bg-neutral-50/70 dark:bg-neutral-950">
        <button
          onClick={() => onTriggerAction('answer')}
          disabled={isStreaming}
          title={`Answer latest question (${window.notemotion?.isMac ? 'Cmd' : 'Ctrl'}+Shift+Space)`}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black border border-black dark:border-white text-[11px] font-semibold transition-colors disabled:opacity-40"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          Answer
        </button>

        <button
          onClick={() => onAnalyzeScreen()}
          disabled={isStreaming}
          title={`Capture & Analyze Screen (${window.notemotion?.isMac ? 'Cmd' : 'Ctrl'}+Shift+S)`}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-white hover:bg-neutral-100 text-black border border-neutral-900 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-white dark:border-neutral-200 text-[11px] font-semibold transition-colors disabled:opacity-40"
        >
          <Camera className="w-3.5 h-3.5 shrink-0" />
          Screen
        </button>

        <button
          onClick={() => onTriggerAction('followups')}
          disabled={isStreaming}
          title="Suggest smart follow-up questions"
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-white hover:bg-neutral-100 border border-neutral-200 hover:border-neutral-400 text-neutral-800 dark:bg-neutral-950 dark:hover:bg-neutral-900 dark:border-neutral-800 dark:hover:border-neutral-600 dark:text-neutral-200 text-[11px] font-medium transition-colors disabled:opacity-40"
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          Follow-up
        </button>

        <button
          onClick={() => onTriggerAction('recap')}
          disabled={isStreaming}
          title="Quick recap of conversation so far"
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-white hover:bg-neutral-100 border border-neutral-200 hover:border-neutral-400 text-neutral-800 dark:bg-neutral-950 dark:hover:bg-neutral-900 dark:border-neutral-800 dark:hover:border-neutral-600 dark:text-neutral-200 text-[11px] font-medium transition-colors disabled:opacity-40"
        >
          <ListChecks className="w-3.5 h-3.5 shrink-0" />
          Recap
        </button>
      </div>

      {/* Live Interviewer Question Capture Banner */}
      {(interviewerSpeaking || pendingQuestion.trim()) && (
        <div className="px-3.5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/90 dark:bg-neutral-900 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-black dark:text-white">
              <span
                className={`w-2 h-2 rounded-full bg-black dark:bg-white ${
                  interviewerSpeaking ? 'animate-pulse' : ''
                }`}
              />
              {interviewerSpeaking
                ? 'Interviewer asking... (waiting for end of question)'
                : 'Question captured — finalizing...'}
            </div>
            {pendingQuestion.trim() && (
              <p className="text-[11px] text-neutral-700 dark:text-neutral-300 mt-1 line-clamp-2 leading-snug">
                “{pendingQuestion}”
              </p>
            )}
          </div>
          {pendingQuestion.trim() && !isStreaming && (
            <button
              type="button"
              onClick={onAnswerPendingQuestion}
              className="shrink-0 px-2 py-1 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[10px] font-semibold transition-colors"
            >
              Answer Now
            </button>
          )}
        </div>
      )}

      {/* Main Workspace: AI Copilot + Collapsible Live Transcript */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* AI Copilot Card */}
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              AI Copilot
              {isStreaming && (
                <span className="text-[10px] font-normal normal-case text-neutral-500 dark:text-neutral-400 animate-pulse">
                  streaming...
                </span>
              )}
            </span>

            <div className="flex items-center gap-2">
              {aiResponses.length > 1 && !isStreaming && (
                <div className="flex items-center gap-1 text-[10px] text-neutral-500 dark:text-neutral-400">
                  <button
                    onClick={() => setResponseIndex((i) => Math.max(0, i - 1))}
                    disabled={responseIndex === 0}
                    className="p-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <span className="tabular-nums">
                    {responseIndex + 1}/{aiResponses.length}
                  </span>
                  <button
                    onClick={() =>
                      setResponseIndex((i) => Math.min(aiResponses.length - 1, i + 1))
                    }
                    disabled={responseIndex >= aiResponses.length - 1}
                    className="p-0.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              {displayedResponse && !isStreaming && (
                <button
                  onClick={() => handleCopy(displayedResponse.id, displayedResponse.response)}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                >
                  {copiedId === displayedResponse.id ? (
                    <>
                      <Check className="w-3 h-3" /> Copied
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
              <div className="bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-300 dark:border-neutral-700 rounded-lg p-3">
                {streamingText ? (
                  <MarkdownView content={streamingText} />
                ) : (
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-black dark:text-white" />
                    Thinking...
                  </span>
                )}
              </div>
            ) : displayedResponse ? (
              <div className="bg-neutral-50/80 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg p-3">
                <div className="flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400 mb-2 pb-1.5 border-b border-neutral-200 dark:border-neutral-800">
                  <span className="font-semibold text-black dark:text-white flex items-center gap-1.5">
                    {displayedResponse.hasScreenshot && <Monitor className="w-3 h-3" />}
                    {displayedResponse.action}
                  </span>
                  <span className="tabular-nums">{displayedResponse.timestamp}</span>
                </div>
                {displayedResponse.prompt && (
                  <div className="mb-2.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-700 dark:text-neutral-300 leading-snug">
                    <span className="font-bold text-black dark:text-white mr-1">Q:</span>
                    {displayedResponse.prompt}
                  </div>
                )}
                <MarkdownView content={displayedResponse.response} />
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-4">
                <BrandLogo className="w-10 h-10 mb-2.5" />
                <p className="text-xs font-semibold text-black dark:text-white mb-0.5">
                  Ready to assist
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-3.5 max-w-[270px]">
                  Pick a quick action below or type a question at the bottom.
                </p>
                <div className="w-full max-w-[270px] space-y-1.5">
                  <button
                    type="button"
                    onClick={onToggleListening}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[11px] font-semibold transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Mic className="w-3.5 h-3.5" />
                      {isListening ? 'Listening Live...' : 'Start Live Listening'}
                    </span>
                    <kbd className="text-[9px] font-mono opacity-70">{window.notemotion?.isMac ? 'Cmd' : 'Ctrl'}+Shift+M</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAnalyzeScreen()}
                    disabled={isStreaming}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 hover:border-neutral-400 text-black dark:bg-neutral-950 dark:hover:bg-neutral-900 dark:border-neutral-800 dark:hover:border-neutral-600 dark:text-white text-[11px] font-medium transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Camera className="w-3.5 h-3.5" />
                      Analyze My Screen
                    </span>
                    <kbd className="text-[9px] font-mono text-neutral-400">{window.notemotion?.isMac ? 'Cmd' : 'Ctrl'}+Shift+S</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNotes}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 hover:border-neutral-400 text-black dark:bg-neutral-950 dark:hover:bg-neutral-900 dark:border-neutral-800 dark:hover:border-neutral-600 dark:text-white text-[11px] font-medium transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5" />
                      Add Resume / Meeting Context
                    </span>
                    <span className="text-[10px] text-neutral-400">→</span>
                  </button>
                </div>
              </div>
            )}
            <div ref={aiEndRef} />
          </div>
        </div>

        {/* Collapsible Live Transcript Drawer */}
        <div
          className={`border-t border-neutral-200 dark:border-neutral-800 flex flex-col bg-neutral-50/70 dark:bg-neutral-950 transition-all ${
            transcriptOpen ? 'h-[34%] min-h-[110px]' : 'h-8'
          }`}
        >
          <div className="px-3.5 py-1.5 flex items-center justify-between shrink-0">
            <button
              onClick={() => setTranscriptOpen((v) => !v)}
              className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
            >
              {transcriptOpen ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
              Live Transcript
              <span className="px-1.5 py-0.2 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-semibold tabular-nums">
                {transcript.length}
              </span>
            </button>

            {transcript.length > 0 && transcriptOpen && (
              <button
                onClick={onClearTranscript}
                title="Clear transcript"
                className="text-[10px] text-neutral-500 hover:text-black dark:hover:text-white flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>

          {transcriptOpen && (
            <div className="flex-1 overflow-y-auto px-3.5 pb-2 space-y-1.5">
              {transcript.length === 0 ? (
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 text-center mt-3">
                  Live captions from your call &amp; microphone will appear here.
                </p>
              ) : (
                transcript.map((item) => (
                  <div
                    key={item.id}
                    className="text-xs leading-snug flex items-start gap-2 py-1.5 px-2 rounded-md bg-white dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-neutral-800"
                  >
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold mt-0.5 ${
                        item.speaker === 'Call'
                          ? 'bg-black text-white dark:bg-white dark:text-black'
                          : item.speaker === 'You'
                            ? 'bg-neutral-100 text-black border border-neutral-300 dark:bg-neutral-800 dark:text-white dark:border-neutral-700'
                            : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
                      }`}
                    >
                      {item.speaker}
                    </span>
                    <span className="text-neutral-900 dark:text-neutral-100 flex-1">
                      {item.text}
                    </span>
                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 shrink-0 mt-0.5 tabular-nums">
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
        className="p-2.5 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0a0a0a] flex items-center gap-1.5"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Ask AI anything, or type a quick note..."
          className="flex-1 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md px-3 py-2 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
        />
        <button
          type="button"
          onClick={handleAddNote}
          disabled={!inputText.trim()}
          title="Add as manual note to transcript"
          className="p-2 rounded-md bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 disabled:opacity-35 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="submit"
          disabled={!inputText.trim() || isStreaming}
          title="Ask AI"
          className="p-2 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black disabled:opacity-35 transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
