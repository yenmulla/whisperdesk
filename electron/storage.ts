import { app, dialog } from 'electron';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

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

export const DEFAULT_BACKEND_URL = 'https://whisperdesk-api.whisperdesk-api.workers.dev';
export const FREE_DAILY_SECONDS = 300; // 5 minutes every day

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
  backendUrl: DEFAULT_BACKEND_URL,
  licenseKey: '',
  deviceId: '',
  freeUsageDate: '',
  freeUsageSeconds: 0,
};

const RETIRED_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash']);
let cachedSettings: AppSettings | null = null;

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'notemotion-settings.json');
}

function getSessionsPath(): string {
  return path.join(app.getPath('userData'), 'notemotion-sessions.json');
}

export function loadSettings(): AppSettings {
  if (cachedSettings) return cachedSettings;
  try {
    const filePath = getSettingsPath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
      const loaded = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      if (RETIRED_MODELS.has(loaded.model)) {
        loaded.model = DEFAULT_SETTINGS.model;
      }
      if (!loaded.backendUrl || !loaded.backendUrl.trim()) {
        loaded.backendUrl = DEFAULT_BACKEND_URL;
      }
      if (!loaded.deviceId) {
        loaded.deviceId = crypto.randomUUID();
        fs.writeFileSync(filePath, JSON.stringify(loaded, null, 2), 'utf-8');
      }
      cachedSettings = loaded;
      return loaded;
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
  cachedSettings = { ...DEFAULT_SETTINGS, deviceId: crypto.randomUUID() };
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(cachedSettings, null, 2), 'utf-8');
  } catch {
    // ignore initial write errors
  }
  return cachedSettings;
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const merged = { ...loadSettings(), ...partial };
  cachedSettings = merged;
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(merged, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
  return merged;
}

export function loadSessions(): MeetingSession[] {
  try {
    const filePath = getSessionsPath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Failed to load sessions:', err);
  }
  return [];
}

export function saveSession(session: MeetingSession): MeetingSession[] {
  const sessions = loadSessions();
  const idx = sessions.findIndex((s) => s.id === session.id);
  if (idx >= 0) {
    sessions[idx] = session;
  } else {
    sessions.unshift(session);
  }
  // Keep latest 100 sessions
  const trimmed = sessions.slice(0, 100);
  try {
    fs.writeFileSync(getSessionsPath(), JSON.stringify(trimmed, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save sessions:', err);
  }
  return trimmed;
}

export function deleteSession(sessionId: string): MeetingSession[] {
  const sessions = loadSessions().filter((s) => s.id !== sessionId);
  try {
    fs.writeFileSync(getSessionsPath(), JSON.stringify(sessions, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to delete session:', err);
  }
  return sessions;
}

export function formatSessionMarkdown(session: MeetingSession): string {
  const lines: string[] = [];
  lines.push(`# ${session.title || 'Untitled Session'}`);
  lines.push('');
  lines.push(`- **Date:** ${new Date(session.createdAt).toLocaleString()}`);
  lines.push(`- **Mode:** ${session.preset}`);
  lines.push('');

  if (session.context?.trim()) {
    lines.push('## Context');
    lines.push(session.context.trim());
    lines.push('');
  }

  if (session.summary?.trim()) {
    lines.push('## AI Summary');
    lines.push(session.summary.trim());
    lines.push('');
  }

  if (session.aiResponses.length > 0) {
    lines.push('## AI Insights & Answers');
    lines.push('');
    for (const item of session.aiResponses) {
      lines.push(`### [${item.timestamp}] ${item.action}${item.hasScreenshot ? ' (Screen Capture)' : ''}`);
      if (item.prompt) {
        lines.push(`> ${item.prompt}`);
        lines.push('');
      }
      lines.push(item.response);
      lines.push('');
    }
  }

  if (session.transcript.length > 0) {
    lines.push('## Transcript');
    lines.push('');
    for (const entry of session.transcript) {
      lines.push(`- **[${entry.timestamp}] ${entry.speaker}:** ${entry.text}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export async function exportSessionMarkdown(
  session: MeetingSession
): Promise<{ canceled: boolean; filePath?: string }> {
  const safeName = (session.title || 'notemotion-session')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .trim();
  const result = await dialog.showSaveDialog({
    title: 'Export Session as Markdown',
    defaultPath: `${safeName}.md`,
    filters: [
      { name: 'Markdown Files', extensions: ['md'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  const md = formatSessionMarkdown(session);
  fs.writeFileSync(result.filePath, md, 'utf-8');
  return { canceled: false, filePath: result.filePath };
}
