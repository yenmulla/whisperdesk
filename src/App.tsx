import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, FileText, Radio, Settings } from 'lucide-react';
import { AppSettings, EntitlementState, MeetingSession, PresetMode } from './types';
import { TitleBar } from './components/TitleBar';
import { LivePanel } from './components/LivePanel';
import { NotesPanel } from './components/NotesPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { QuickSetup } from './components/QuickSetup';
import { UpgradeModal } from './components/UpgradeModal';
import { useAudioCapture } from './hooks/useAudioCapture';
import { useScreenRecorder } from './hooks/useScreenRecorder';
import { isInterviewerQuestion, looksIncomplete } from './utils/questionDetector';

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
  theme: 'light',
  backendUrl: '',
  licenseKey: '',
  deviceId: '',
  freeUsageDate: '',
  freeUsageSeconds: 0,
};

const DEFAULT_ENTITLEMENT: EntitlementState = {
  tier: 'free',
  plan: 'free',
  planName: 'Free Daily (5 min/day)',
  expiresAt: null,
  freeSecondsTotal: 300,
  freeSecondsUsed: 0,
  freeSecondsRemaining: 300,
  allowed: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('live');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [entitlement, setEntitlement] = useState<EntitlementState>(DEFAULT_ENTITLEMENT);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [showQuickSetup, setShowQuickSetup] = useState(false);
  const [session, setSession] = useState<MeetingSession>(() => createFreshSession());
  const [sessions, setSessions] = useState<MeetingSession[]>([]);
  const [isClickThrough, setIsClickThrough] = useState(false);

  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [toast, setToast] = useState<{ text: string; kind: 'error' | 'success' } | null>(null);

  const activeRequestIdRef = useRef<string | null>(null);
  const isStreamingRef = useRef(false);
  const autoAnswerTimerRef = useRef<number | null>(null);
  const pendingQuestionRef = useRef('');
  const interviewerSpeakingRef = useRef(false);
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

  // Sync monochrome light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Load initial settings and session history
  useEffect(() => {
    (async () => {
      try {
        const [loadedSettings, loadedSessions, loadedEntitlement] = await Promise.all([
          window.notemotion.getSettings(),
          window.notemotion.listSessions(),
          window.notemotion.getEntitlement(),
        ]);
        setSettings(loadedSettings);
        setSessions(loadedSessions);
        setEntitlement(loadedEntitlement);
        setSession((prev) => ({
          ...prev,
          preset: loadedSettings.preset,
          context: loadedSettings.customContext,
        }));
        if (!loadedSettings.apiKey.trim() && !loadedSettings.backendUrl.trim()) {
          setShowQuickSetup(true);
        }
      } catch (err) {
        console.error('Initialization error:', err);
      } finally {
        setSettingsLoaded(true);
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
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('FREE_LIMIT_REACHED')) {
          setLimitReached(true);
          setUpgradeOpen(true);
          showToast("Today's 5 free minutes are up. Upgrade via Paystack to continue.", 'error');
        } else {
          showToast(msg, 'error');
        }
      } finally {
        activeRequestIdRef.current = null;
        isStreamingRef.current = false;
        setIsStreaming(false);
        setStreamingText('');
      }
    },
    [persistSession, showToast]
  );

  const clearPendingQuestion = useCallback(() => {
    if (autoAnswerTimerRef.current !== null) {
      window.clearTimeout(autoAnswerTimerRef.current);
      autoAnswerTimerRef.current = null;
    }
    pendingQuestionRef.current = '';
    setPendingQuestion('');
  }, []);

  const scheduleQuestionFinalize = useCallback(
    (delayMs: number) => {
      if (autoAnswerTimerRef.current !== null) {
        window.clearTimeout(autoAnswerTimerRef.current);
      }
      autoAnswerTimerRef.current = window.setTimeout(() => {
        autoAnswerTimerRef.current = null;
        // If interviewer started speaking again, keep waiting until they finish
        if (interviewerSpeakingRef.current) return;

        const fullQuestion = pendingQuestionRef.current.trim();
        if (!fullQuestion) return;

        if (
          settingsRef.current.autoAnswer &&
          (settingsRef.current.apiKey.trim() || settingsRef.current.backendUrl.trim()) &&
          !isStreamingRef.current &&
          isInterviewerQuestion(fullQuestion)
        ) {
          pendingQuestionRef.current = '';
          setPendingQuestion('');
          handleTriggerAction('answer', fullQuestion, sessionRef.current.transcript);
        } else if (!isInterviewerQuestion(fullQuestion)) {
          // Small talk / backchannel ("okay", "got it") — discard cleanly
          pendingQuestionRef.current = '';
          setPendingQuestion('');
        }
      }, delayMs);
    },
    [handleTriggerAction]
  );

  const handleSpeechStateChange = useCallback(
    (speaker: 'Call' | 'You', speaking: boolean) => {
      if (speaker === 'Call') {
        interviewerSpeakingRef.current = speaking;
        if (speaking) {
          // Interviewer resumed speaking — cancel premature finalize timer so we capture the full question
          if (autoAnswerTimerRef.current !== null) {
            window.clearTimeout(autoAnswerTimerRef.current);
            autoAnswerTimerRef.current = null;
          }
        } else if (pendingQuestionRef.current.trim()) {
          // Interviewer stopped speaking — finalize immediately if complete, or brief wait if trailing
          const delay = looksIncomplete(pendingQuestionRef.current) ? 1100 : 120;
          scheduleQuestionFinalize(delay);
        }
      }
    },
    [scheduleQuestionFinalize]
  );

  const handleTranscriptChunk = useCallback(
    (speaker: 'Call' | 'You', text: string, meta?: { turnEnded: boolean }) => {
      const clean = text.trim();
      if (!clean) return;

      const newEntry = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTimeStr(),
        speaker,
        text: clean,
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

      // Only accumulate & auto-answer interviewer ('Call') speech, from start to end of question
      if (speaker === 'Call') {
        const combined = pendingQuestionRef.current
          ? `${pendingQuestionRef.current} ${clean}`
          : clean;
        pendingQuestionRef.current = combined;
        setPendingQuestion(combined);

        // Wait if interviewer is still speaking or mid-chunk
        if (interviewerSpeakingRef.current || meta?.turnEnded === false) {
          if (autoAnswerTimerRef.current !== null) {
            window.clearTimeout(autoAnswerTimerRef.current);
            autoAnswerTimerRef.current = null;
          }
          return;
        }

        // Interviewer finished this turn: finalize immediately if complete, or wait slightly if trailing off
        const delay = looksIncomplete(combined) ? 1100 : 120;
        scheduleQuestionFinalize(delay);
      } else if (speaker === 'You' && pendingQuestionRef.current.trim()) {
        // User started answering — clear any stale un-triggered buffer
        clearPendingQuestion();
      }
    },
    [clearPendingQuestion, persistSession, scheduleQuestionFinalize]
  );

  const audio = useAudioCapture({
    chunkDurationSec: settings.chunkDurationSec,
    onTranscript: handleTranscriptChunk,
    onSpeechStateChange: handleSpeechStateChange,
    onError: (msg) => {
      if (msg.includes('FREE_LIMIT_REACHED')) {
        setLimitReached(true);
        setUpgradeOpen(true);
      } else {
        showToast(msg, 'error');
      }
    },
  });

  // Live 5 min/day free-tier countdown & server heartbeat while listening
  useEffect(() => {
    if (!audio.isListening || entitlement.tier === 'pro') return;
    let tickCount = 0;
    const interval = window.setInterval(() => {
      tickCount++;
      setEntitlement((prev) => {
        if (prev.tier === 'pro') return prev;
        const nextRem = Math.max(0, prev.freeSecondsRemaining - 1);
        if (nextRem === 0) {
          audio.stopListening();
          setLimitReached(true);
          setUpgradeOpen(true);
        }
        return {
          ...prev,
          freeSecondsUsed: prev.freeSecondsUsed + 1,
          freeSecondsRemaining: nextRem,
          allowed: nextRem > 0,
        };
      });
      if (tickCount % 15 === 0) {
        window.notemotion
          .recordUsageHeartbeat(15)
          .then((serverEnt) => {
            setEntitlement(serverEnt);
            if (!serverEnt.allowed) {
              audio.stopListening();
              setLimitReached(true);
              setUpgradeOpen(true);
            }
          })
          .catch(() => {});
      }
    }, 1000);
    return () => {
      window.clearInterval(interval);
      const remainder = tickCount % 15;
      if (remainder > 0) {
        window.notemotion.recordUsageHeartbeat(remainder).then(setEntitlement).catch(() => {});
      }
    };
  }, [audio.isListening, audio.stopListening, entitlement.tier]);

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
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('FREE_LIMIT_REACHED')) {
          setLimitReached(true);
          setUpgradeOpen(true);
          showToast("Today's 5 free minutes are up. Upgrade via Paystack to continue.", 'error');
        } else {
          showToast(msg, 'error');
        }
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
    <div className="hud-shell h-screen w-screen flex flex-col overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-2xl">
      <TitleBar
        settings={settings}
        entitlement={entitlement}
        isClickThrough={isClickThrough}
        isRecording={recorder.isRecording}
        recordingSec={recorder.elapsedSec}
        onStopRecording={recorder.stopRecording}
        onToggleStealth={async () => {
          const updated = await window.notemotion.setStealth(!settings.stealthMode);
          setSettings(updated);
        }}
        onToggleTheme={() =>
          handleSaveSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onOpenUpgrade={() => {
          setLimitReached(false);
          setUpgradeOpen(true);
        }}
        onHide={() => window.notemotion.hideWindow()}
        onQuit={() => window.notemotion.quitApp()}
      />

      {/* Toast Banner */}
      {toast && (
        <div
          className={`mx-3 mt-2 px-3 py-1.5 rounded-lg text-[11px] flex items-center justify-between border ${
            toast.kind === 'success'
              ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-black dark:border-white'
              : 'bg-neutral-100 text-neutral-950 border-neutral-900 dark:bg-neutral-900 dark:text-white dark:border-neutral-400'
          }`}
        >
          <span className="truncate font-medium">{toast.text}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 opacity-70 hover:opacity-100 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {settingsLoaded && showQuickSetup ? (
          <QuickSetup
            initialPreset={session.preset}
            initialContext={session.context}
            initialApiKey={settings.apiKey}
            model={settings.model}
            onComplete={async ({ preset, customContext, apiKey }) => {
              await handleSaveSettings({ preset, customContext, apiKey });
              setSession((prev) => ({
                ...prev,
                preset,
                context: customContext,
                updatedAt: new Date().toISOString(),
              }));
              setShowQuickSetup(false);
              setActiveTab('live');
              showToast('WhisperDesk is ready! Click Start Listening anytime.', 'success');
            }}
            onSkip={settings.apiKey.trim() ? () => setShowQuickSetup(false) : undefined}
          />
        ) : (
          <>
            {activeTab === 'live' && (
              <LivePanel
                preset={session.preset}
                onChangePreset={(preset) => handleUpdateSession({ preset })}
                onOpenNotes={() => setActiveTab('notes')}
                isListening={audio.isListening}
                isTranscribing={audio.isTranscribing}
                interviewerSpeaking={audio.interviewerSpeaking}
                pendingQuestion={pendingQuestion}
                onAnswerPendingQuestion={() => {
                  const q = pendingQuestionRef.current.trim();
                  clearPendingQuestion();
                  handleTriggerAction('answer', q || undefined, sessionRef.current.transcript);
                }}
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
              <SettingsPanel
                settings={settings}
                entitlement={entitlement}
                onSaveSettings={async (partial) => {
                  await handleSaveSettings(partial);
                  const freshEnt = await window.notemotion.getEntitlement();
                  setEntitlement(freshEnt);
                }}
                onChangeOpacity={async (val) => {
                  const clamped = await window.notemotion.setOpacity(val);
                  setSettings((prev) => ({ ...prev, opacity: clamped }));
                }}
                onOpenQuickSetup={() => setShowQuickSetup(true)}
                onOpenUpgrade={() => {
                  setLimitReached(false);
                  setUpgradeOpen(true);
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Tab Bar (hidden during first-time setup) */}
      {!showQuickSetup && (
        <nav className="grid grid-cols-4 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0a0a0a]">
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
                className={`flex flex-col items-center justify-center py-2 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'text-black dark:text-white bg-neutral-100/80 dark:bg-neutral-900 border-t-2 border-black dark:border-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white border-t-2 border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 mb-0.5" />
                {label}
              </button>
            );
          })}
        </nav>
      )}
      <UpgradeModal
        open={upgradeOpen}
        entitlement={entitlement}
        limitReached={limitReached}
        onClose={() => setUpgradeOpen(false)}
        onActivated={(nextEnt) => {
          setEntitlement(nextEnt);
          setLimitReached(false);
          showToast('WhisperDesk Pro activated! Unlimited access unlocked.', 'success');
        }}
      />
    </div>
  );
}
