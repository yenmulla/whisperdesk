import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { AppSettings, MeetingSession } from './types';

// Browser-only fallback so the UI can be previewed in Vite outside Electron
if (typeof window !== 'undefined' && !window.notemotion) {
  let mockSettings: AppSettings = {
    apiKey: 'preview-key',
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
    deviceId: 'preview-device',
    freeUsageDate: '',
    freeUsageSeconds: 0,
  };
  let mockSessions: MeetingSession[] = [];
  const noopUnsub = () => () => {};

  window.notemotion = {
    isMac: false,
    ensureMacPermissions: async () => ({ mic: 'granted', screen: 'granted' }),
    hideWindow: async () => {},
    minimizeWindow: async () => {},
    quitApp: async () => {},
    setOpacity: async (o) => {
      mockSettings = { ...mockSettings, opacity: o };
      return o;
    },
    setStealth: async (enabled) => {
      mockSettings = { ...mockSettings, stealthMode: enabled };
      return mockSettings;
    },
    toggleClickThrough: async () => false,
    getSettings: async () => mockSettings,
    saveSettings: async (partial) => {
      mockSettings = { ...mockSettings, ...partial };
      return mockSettings;
    },
    listSessions: async () => mockSessions,
    saveSession: async (session) => {
      const idx = mockSessions.findIndex((s) => s.id === session.id);
      if (idx >= 0) mockSessions[idx] = session;
      else mockSessions = [session, ...mockSessions];
      return mockSessions;
    },
    deleteSession: async (id) => {
      mockSessions = mockSessions.filter((s) => s.id !== id);
      return mockSessions;
    },
    exportSessionMarkdown: async () => ({ canceled: true }),
    captureScreen: async () => '',
    getEntitlement: async () => ({
      tier: 'free',
      plan: 'free',
      planName: 'Free Daily (5 min/day)',
      expiresAt: null,
      freeSecondsTotal: 300,
      freeSecondsUsed: 0,
      freeSecondsRemaining: 300,
      allowed: true,
    }),
    activateLicense: async () => ({ ok: true }),
    recordUsageHeartbeat: async () => ({
      tier: 'free',
      plan: 'free',
      planName: 'Free Daily (5 min/day)',
      expiresAt: null,
      freeSecondsTotal: 300,
      freeSecondsUsed: 15,
      freeSecondsRemaining: 285,
      allowed: true,
    }),
    startPaystackCheckout: async () => ({ ok: false, error: 'Preview mode' }),
    saveRecording: async () => ({ canceled: true }),
    openExternal: async (url) => {
      window.open(url, '_blank');
    },
    testConnection: async () => ({ ok: true, message: 'Preview mode' }),
    transcribeAudio: async () => '',
    streamAnswer: async () =>
      '### Key Talking Points\n- **Clear structure**: Start with the outcome, then walk through the architecture.\n- **Concise metrics**: Mention latency, reliability, and impact.',
    streamScreenAnalysis: async () => 'Screen analysis is available in the Electron desktop app.',
    summarizeMeeting: async () => '## Summary\n- Preview mode meeting summary.',
    onStreamChunk: noopUnsub,
    onHotkey: noopUnsub,
    onClickThroughChanged: noopUnsub,
    onSettingsUpdated: noopUnsub,
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
