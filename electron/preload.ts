import { contextBridge, ipcRenderer } from 'electron';
import type { AppSettings, EntitlementState, MeetingSession, PlanId } from './storage';

const api = {
  // Platform info
  isMac: process.platform === 'darwin',
  ensureMacPermissions: (): Promise<{ mic: string; screen: string }> =>
    ipcRenderer.invoke('system:ensure-mac-permissions'),

  // Window controls
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  quitApp: () => ipcRenderer.invoke('window:quit'),
  setOpacity: (opacity: number) => ipcRenderer.invoke('window:set-opacity', opacity),
  setStealth: (enabled: boolean) => ipcRenderer.invoke('window:set-stealth', enabled),
  toggleClickThrough: () => ipcRenderer.invoke('window:toggle-click-through'),

  // Settings
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', partial),

  // Sessions
  listSessions: (): Promise<MeetingSession[]> => ipcRenderer.invoke('sessions:list'),
  saveSession: (session: MeetingSession): Promise<MeetingSession[]> =>
    ipcRenderer.invoke('sessions:save', session),
  deleteSession: (sessionId: string): Promise<MeetingSession[]> =>
    ipcRenderer.invoke('sessions:delete', sessionId),
  exportSessionMarkdown: (
    session: MeetingSession
  ): Promise<{ canceled: boolean; filePath?: string }> =>
    ipcRenderer.invoke('sessions:export-md', session),

  // Billing & Subscriptions (Paystack + 5 min/day Free Quota)
  getEntitlement: (): Promise<EntitlementState> => ipcRenderer.invoke('billing:get-entitlement'),
  activateLicense: (
    key: string
  ): Promise<{ ok: boolean; entitlement?: EntitlementState; error?: string }> =>
    ipcRenderer.invoke('billing:activate-license', key),
  recordUsageHeartbeat: (seconds: number): Promise<EntitlementState> =>
    ipcRenderer.invoke('billing:heartbeat', seconds),
  startPaystackCheckout: (payload: {
    email: string;
    plan: PlanId;
    referralCode?: string;
  }): Promise<{ ok: boolean; authorizationUrl?: string; reference?: string; error?: string }> =>
    ipcRenderer.invoke('billing:start-checkout', payload),

  // Screen capture & recording
  captureScreen: (): Promise<string> => ipcRenderer.invoke('screen:capture'),
  saveRecording: (bytes: Uint8Array): Promise<{ canceled: boolean; filePath?: string }> =>
    ipcRenderer.invoke('screen:save-recording', bytes),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:open-external', url),

  // AI & Transcription
  testConnection: (payload: {
    apiKey: string;
    model: string;
  }): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('ai:test-connection', payload),
  transcribeAudio: (payload: { base64Audio: string; mimeType: string }): Promise<string> =>
    ipcRenderer.invoke('ai:transcribe', payload),

  streamAnswer: (payload: {
    requestId: string;
    action: 'answer' | 'followups' | 'recap' | 'custom';
    userPrompt?: string;
    transcript: MeetingSession['transcript'];
    customContext?: string;
    preset?: AppSettings['preset'];
  }): Promise<string> => ipcRenderer.invoke('ai:stream-answer', payload),

  streamScreenAnalysis: (payload: {
    requestId: string;
    base64Png: string;
    userPrompt?: string;
    transcript: MeetingSession['transcript'];
    customContext?: string;
    preset?: AppSettings['preset'];
  }): Promise<string> => ipcRenderer.invoke('ai:stream-screen', payload),

  summarizeMeeting: (payload: {
    transcript: MeetingSession['transcript'];
    customContext?: string;
  }): Promise<string> => ipcRenderer.invoke('ai:summarize', payload),

  // Event listeners
  onStreamChunk: (cb: (data: { requestId: string; chunk: string }) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: { requestId: string; chunk: string }) =>
      cb(data);
    ipcRenderer.on('ai:stream-chunk', listener);
    return () => ipcRenderer.removeListener('ai:stream-chunk', listener);
  },

  onHotkey: (cb: (action: string) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, action: string) => cb(action);
    ipcRenderer.on('hotkey:triggered', listener);
    return () => ipcRenderer.removeListener('hotkey:triggered', listener);
  },

  onClickThroughChanged: (cb: (enabled: boolean) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, enabled: boolean) => cb(enabled);
    ipcRenderer.on('overlay:click-through-changed', listener);
    return () => ipcRenderer.removeListener('overlay:click-through-changed', listener);
  },

  onSettingsUpdated: (cb: (settings: AppSettings) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, settings: AppSettings) => cb(settings);
    ipcRenderer.on('settings:updated', listener);
    return () => ipcRenderer.removeListener('settings:updated', listener);
  },
};

contextBridge.exposeInMainWorld('notemotion', api);
