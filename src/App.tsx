import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, FileText, Radio, Settings } from 'lucide-react';
import { AppSettings, MeetingSession, PresetMode } from './types';
import { TitleBar } from './components/TitleBar';
import { LivePanel } from './components/LivePanel';
import { NotesPanel } from './components/NotesPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { useAudioCapture } from './hooks/useAudioCapture';
import { useScreenRecorder } from './hooks/useScreenRecorder';

type TabId = 'live' | 'notes' | 'history' | 'settings';

function nowTimeStr(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function createFreshSession(preset: PresetMode = 'interview', context = ''): MeetingSession {
  const now = new Date();
  return {
    id: `session-${Date.now()}`,
    title: `Session — ${now.toLocaleDateString()} ${now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    preset,
    context,
    transcript: [],
    aiResponses: [],
    summary: '',
  };
}

const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  stealthMode: true,
  opacity: 1,
  alwaysOnTop: true,
  preset: 'interview',
  customContext: '',
  chunkDurationSec: 5,
  autoAnswer: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('live');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<MeetingSession>(() => createFreshSession());
  const [sessions, setSessions] = useState<MeetingSession[]>([]);
  const [isClickThrough, setIsClickThrough] = useState(false);

  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: 'error' | 'success' } | null>(null);

  const activeRequestIdRef = useRef<string | null>(null);
  const isStreamingRef = useRef(false);
  const autoAnswerTimerRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const showToast = useCallback((text: string, kind: 'error' | 'success' = 'error') => {
    const clean = text.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '');
    setToast({ text: clean, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.text === clean ? null : prev));
    }, 4500);
  }, []);

  // Load initial settings and session history
  useEffect(() => {
    (async () => {
      try {
        const [loadedSettings, loadedSessions] = await Promise.all([
          window.notemotion.getSettings(),
          window.notemotion.listSessions(),
        ]);
        setSettings(loadedSettings);
        setSessions(loadedSessions);
        setSession((prev) => ({
          ...prev,
          preset: loadedSettings.preset,
          context: loadedSettings.customContext,
        }));
      } catch (err) {
        console.error('Initialization error:', err);
      }
    })();
  }, []);

  const persistSession = useCallback(async (target: MeetingSession) => {
    if (
      target.transcript.length === 0 &&
      target.aiResponses.length === 0 &&
      !target.summary.trim()
    ) {
      return;
    }
    const updatedList = await window.notemotion.saveSession({
      ...target,
      updatedAt: new Date().toISOString(),
    });
    setSessions(updatedList);
  }, []);

  const handleTriggerAction = useCallback(
    async (
      action: 'answer' | 'followups' | 'recap' | 'custom',
      userPrompt?: string,
      overrideTranscript?: MeetingSession['transcript']
    ) => {
      if (isStreamingRef.current) return;
      const reqId = `req-${Date.now()}`;
      activeRequestIdRef.current = reqId;
      isStreamingRef.current = true;
      setIsStreaming(true);
      setStreamingText('');
      setActiveTab('live');

      const labelMap = {
        answer: 'AI Answer',
        followups: 'Follow-up Questions',
        recap: 'Quick Recap',
        custom: 'Custom Question',
      };

      try {
        const current = sessionRef.current;
        const fullText = await window.notemotion.streamAnswer({
          requestId: reqId,
          action,
          userPrompt,
          transcript: overrideTranscript ?? current.transcript,
          customContext: current.context,
          preset: current.preset,
        });

        setSession((prev) => {
          const next: MeetingSession = {
            ...prev,
            updatedAt: new Date().toISOString(),
            aiResponses: [
              ...prev.aiResponses,
              {
                id: reqId,
                timestamp: nowTimeStr(),
                action: labelMap[action],
                prompt: userPrompt || '',
                response: fullText,
              },
            ],
          };
          persistSession(next);
          return next;
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), 'error');
      } finally {
        activeRequestIdRef.current = null;
        isStreamingRef.current = false;
        setIsStreaming(false);
        setStreamingText('');
      }
    },
    [persistSession, showToast]
  );

  const handleTranscriptChunk = useCallback(
    (speaker: 'Call' | 'You', text: string) => {
      const newEntry = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTimeStr(),
        speaker,
        text,
      };

      setSession((prev) => {
        const next: MeetingSession = {
          ...prev,
          updatedAt: new Date().toISOString(),
          transcript: [...prev.transcript, newEntry],
        };
        persistSession(next);
        return next;
      });

      // Automatically trigger an AI answer after any new speech line when Auto is ON
      if (
        settingsRef.current.autoAnswer &&
        settingsRef.current.apiKey.trim() &&
        text.trim().length >= 3
      ) {
        if (autoAnswerTimerRef.current !== null) {
          window.clearTimeout(autoAnswerTimerRef.current);
        }
        autoAnswerTimerRef.current = window.setTimeout(() => {
          autoAnswerTimerRef.current = null;
          if (!isStreamingRef.current && settingsRef.current.autoAnswer) {
            handleTriggerAction('answer', undefined, sessionRef.current.transcript);
          }
        }, 900);
      }
    },
    [handleTriggerAction, persistSession]
  );

  const audio = useAudioCapture({
    chunkDurationSec: settings.chunkDurationSec,
    onTranscript: handleTranscriptChunk,
    onError: (msg) => showToast(msg, 'error'),
  });

  const recorder = useScreenRecorder({
    onSaved: (filePath) => showToast(`Recording saved: ${filePath}`, 'success'),
    onError: (msg) => showToast(msg, 'error'),
  });

  const handleAnalyzeScreen = useCallback(
    async (userPrompt?: string) => {
      if (isStreamingRef.current) return;
      const reqId = `screen-${Date.now()}`;
      activeRequestIdRef.current = reqId;
      isStreamingRef.current = true;
      setIsStreaming(true);
      setStreamingText('');
      setActiveTab('live');

      try {
        const base64Png = await window.notemotion.captureScreen();
        const current = sessionRef.current;
        const fullText = await window.notemotion.streamScreenAnalysis({
          requestId: reqId,
          base64Png,
          userPrompt,
          transcript: current.transcript,
          customContext: current.context,
          preset: current.preset,
        });

        setSession((prev) => {
          const next: MeetingSession = {
            ...prev,
            updatedAt: new Date().toISOString(),
            aiResponses: [
              ...prev.aiResponses,
              {
                id: reqId,
                timestamp: nowTimeStr(),
                action: 'Screen Analysis',
                prompt: userPrompt || 'Analyze current screen',
                response: fullText,
                hasScreenshot: true,
              },
            ],
          };
          persistSession(next);
          return next;
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), 'error');
      } finally {
        activeRequestIdRef.current = null;
        isStreamingRef.current = false;
        setIsStreaming(false);
        setStreamingText('');
      }
    },
    [persistSession, showToast]
  );

  useEffect(() => {
    const unsubChunk = window.notemotion.onStreamChunk(({ requestId, chunk }) => {
      if (requestId === activeRequestIdRef.current) {
        setStreamingText((prev) => prev + chunk);
      }
    });

    const unsubClick = window.notemotion.onClickThroughChanged((enabled) => {
      setIsClickThrough(enabled);
    });

    const unsubSettings = window.notemotion.onSettingsUpdated((updated) => {
      setSettings(updated);
    });

    return () => {
      unsubChunk();
      unsubClick();
      unsubSettings();
    };
  }, []);

  useEffect(() => {
    const unsubHotkey = window.notemotion.onHotkey((action) => {
      if (action === 'quick-answer') {
        handleTriggerAction('answer');
      } else if (action === 'analyze-screen') {
        handleAnalyzeScreen();
      } else if (action === 'toggle-audio') {
        audio.toggleListening();
      }
    });
    return unsubHotkey;
  }, [audio, handleAnalyzeScreen, handleTriggerAction]);

  const handleSaveSettings = async (partial: Partial<AppSettings>) => {
    const updated = await window.notemotion.saveSettings(partial);
    setSettings(updated);
  };

  const handleUpdateSession = (partial: Partial<MeetingSession>) => {
    setSession((prev) => {
      const next = { ...prev, ...partial, updatedAt: new Date().toISOString() };
      if (partial.preset || partial.context !== undefined) {
        window.notemotion
          .saveSettings({
            preset: next.preset,
            customContext: next.context,
          })
          .then(setSettings)
          .catch(() => {});
      }
      return next;
    });
  };

  const handleGenerateSummary = async () => {
    if (isSummarizing) return;
    setIsSummarizing(true);
    try {
      const summary = await window.notemotion.summarizeMeeting({
        transcript: session.transcript,
        customContext: session.context,
      });
      const updated = { ...session, summary, updatedAt: new Date().toISOString() };
      setSession(updated);
      await persistSession(updated);
      showToast('Meeting notes generated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleExportMarkdown = async (target: MeetingSession) => {
    try {
      const res = await window.notemotion.exportSessionMarkdown(target);
      if (!res.canceled && res.filePath) {
        showToast(`Exported to ${res.filePath}`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleAddManualNote = (text: string) => {
    setSession((prev) => {
      const next: MeetingSession = {
        ...prev,
        updatedAt: new Date().toISOString(),
        transcript: [
          ...prev.transcript,
          {
            id: `note-${Date.now()}`,
            timestamp: nowTimeStr(),
            speaker: 'Note',
            text,
          },
        ],
      };
      persistSession(next);
      return next;
    });
  };

  return (
    <div className="hud-shell h-screen w-screen flex flex-col overflow-hidden border border-white/15 shadow-2xl">
      <TitleBar
        settings={settings}
        isClickThrough={isClickThrough}
        isRecording={recorder.isRecording}
        recordingSec={recorder.elapsedSec}
        onStopRecording={recorder.stopRecording}
        onToggleStealth={async () => {
          const updated = await window.notemotion.setStealth(!settings.stealthMode);
          setSettings(updated);
        }}
        onChangeOpacity={async (val) => {
          const clamped = await window.notemotion.setOpacity(val);
          setSettings((prev) => ({ ...prev, opacity: clamped }));
        }}
        onHide={() => window.notemotion.hideWindow()}
        onQuit={() => window.notemotion.quitApp()}
      />

      {/* Toast Banner */}
      {toast && (
        <div
          className={`mx-3 mt-2 px-3 py-1.5 rounded-lg text-[11px] flex items-center justify-between border ${
            toast.kind === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-100'
              : 'bg-rose-500/20 border-rose-500/40 text-rose-100'
          }`}
        >
          <span className="truncate">{toast.text}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 opacity-75 hover:opacity-100 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'live' && (
          <LivePanel
            isListening={audio.isListening}
            isTranscribing={audio.isTranscribing}
            audioLevel={audio.audioLevel}
            captureSystem={audio.captureSystem}
            captureMic={audio.captureMic}
            onToggleSystem={() => audio.setCaptureSystem((v) => !v)}
            onToggleMic={() => audio.setCaptureMic((v) => !v)}
            onToggleListening={audio.toggleListening}
            isRecording={recorder.isRecording}
            recordingSec={recorder.elapsedSec}
            onToggleRecording={recorder.toggleRecording}
            autoAnswer={settings.autoAnswer}
            onToggleAutoAnswer={() => handleSaveSettings({ autoAnswer: !settings.autoAnswer })}
            transcript={session.transcript}
            onAddManualNote={handleAddManualNote}
            onClearTranscript={() => setSession((prev) => ({ ...prev, transcript: [] }))}
            aiResponses={session.aiResponses}
            streamingText={streamingText}
            isStreaming={isStreaming}
            onTriggerAction={handleTriggerAction}
            onAnalyzeScreen={handleAnalyzeScreen}
            hasApiKey={Boolean(settings.apiKey.trim())}
            onQuickSaveApiKey={async (key) => {
              await handleSaveSettings({ apiKey: key });
              showToast('Gemini API key connected!', 'success');
            }}
          />
        )}

        {activeTab === 'notes' && (
          <NotesPanel
            session={session}
            onUpdateSession={handleUpdateSession}
            onGenerateSummary={handleGenerateSummary}
            onSaveSession={() => persistSession(session)}
            onExportMarkdown={() => handleExportMarkdown(session)}
            isSummarizing={isSummarizing}
          />
        )}

        {activeTab === 'history' && (
          <HistoryPanel
            sessions={sessions}
            activeSessionId={session.id}
            onLoadSession={(s) => {
              setSession(s);
              setActiveTab('live');
            }}
            onNewSession={() => {
              setSession(createFreshSession(settings.preset, settings.customContext));
              setActiveTab('live');
            }}
            onDeleteSession={async (id) => {
              const next = await window.notemotion.deleteSession(id);
              setSessions(next);
            }}
            onExportSession={handleExportMarkdown}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPanel settings={settings} onSaveSettings={handleSaveSettings} />
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav className="grid grid-cols-4 border-t border-white/[0.08] bg-slate-950/90">
        {(
          [
            { id: 'live', label: 'Live', icon: Radio },
            { id: 'notes', label: 'Notes', icon: FileText },
            { id: 'history', label: 'History', icon: Clock },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center py-2 text-[10px] font-semibold transition-all ${
                active
                  ? 'text-indigo-400 bg-indigo-500/[0.12] border-t-2 border-indigo-400'
                  : 'text-slate-400 hover:text-slate-200 border-t-2 border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 mb-0.5" />
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
