export type PresetMode = 'interview' | 'meeting' | 'sales' | 'coding' | 'custom';
export type ThemeMode = 'light' | 'dark';
export type PlanId = '1m' | '6m' | '1y';

export interface EntitlementState {
  tier: 'pro' | 'free';
  plan: PlanId | 'free';
  planName: string;
  expiresAt: string | null;
  freeSecondsTotal: number;
  freeSecondsUsed: number;
  freeSecondsRemaining: number;
  allowed: boolean;
}

export interface AppSettings {
  apiKey: string;
  model: string;
  stealthMode: boolean;
  opacity: number;
  alwaysOnTop: boolean;
  preset: PresetMode;
  customContext: string;
  chunkDurationSec: number;
  autoAnswer: boolean;
  theme: ThemeMode;
  backendUrl: string;
  licenseKey: string;
  deviceId: string;
  freeUsageDate: string;
  freeUsageSeconds: number;
}

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  speaker: 'Call' | 'You' | 'Note';
  text: string;
}

export interface AiResponseEntry {
  id: string;
  timestamp: string;
  action: string;
  prompt: string;
  response: string;
  hasScreenshot?: boolean;
}

export interface MeetingSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  preset: PresetMode;
  context: string;
  transcript: TranscriptEntry[];
  aiResponses: AiResponseEntry[];
  summary: string;
}

export interface NoteMotionApi {
  isMac: boolean;
  ensureMacPermissions: () => Promise<{ mic: string; screen: string }>;
  hideWindow: () => Promise<void>;
  minimizeWindow: () => Promise<void>;
  quitApp: () => Promise<void>;
  setOpacity: (opacity: number) => Promise<number>;
  setStealth: (enabled: boolean) => Promise<AppSettings>;
  toggleClickThrough: () => Promise<boolean>;

  getSettings: () => Promise<AppSettings>;
  saveSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;

  listSessions: () => Promise<MeetingSession[]>;
  saveSession: (session: MeetingSession) => Promise<MeetingSession[]>;
  deleteSession: (sessionId: string) => Promise<MeetingSession[]>;
  exportSessionMarkdown: (
    session: MeetingSession
  ) => Promise<{ canceled: boolean; filePath?: string }>;

  captureScreen: () => Promise<string>;
  getEntitlement: () => Promise<EntitlementState>;
  activateLicense: (
    key: string
  ) => Promise<{ ok: boolean; entitlement?: EntitlementState; error?: string }>;
  recordUsageHeartbeat: (seconds: number) => Promise<EntitlementState>;
  startPaystackCheckout: (payload: {
    email: string;
    plan: PlanId;
    referralCode?: string;
  }) => Promise<{ ok: boolean; authorizationUrl?: string; reference?: string; error?: string }>;
  saveRecording: (bytes: Uint8Array) => Promise<{ canceled: boolean; filePath?: string }>;
  openExternal: (url: string) => Promise<void>;
  testConnection: (payload: {
    apiKey: string;
    model: string;
  }) => Promise<{ ok: boolean; message: string }>;
  transcribeAudio: (payload: { base64Audio: string; mimeType: string }) => Promise<string>;
  streamAnswer: (payload: {
    requestId: string;
    action: 'answer' | 'followups' | 'recap' | 'custom';
    userPrompt?: string;
    transcript: TranscriptEntry[];
    customContext?: string;
    preset?: PresetMode;
  }) => Promise<string>;
  streamScreenAnalysis: (payload: {
    requestId: string;
    base64Png: string;
    userPrompt?: string;
    transcript: TranscriptEntry[];
    customContext?: string;
    preset?: PresetMode;
  }) => Promise<string>;
  summarizeMeeting: (payload: {
    transcript: TranscriptEntry[];
    customContext?: string;
  }) => Promise<string>;

  onStreamChunk: (cb: (data: { requestId: string; chunk: string }) => void) => () => void;
  onHotkey: (cb: (action: string) => void) => () => void;
  onClickThroughChanged: (cb: (enabled: boolean) => void) => () => void;
  onSettingsUpdated: (cb: (settings: AppSettings) => void) => () => void;
}

declare global {
  interface Window {
    notemotion: NoteMotionApi;
  }
}
