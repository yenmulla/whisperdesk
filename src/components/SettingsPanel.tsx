import React, { useState } from 'react';
import {
  CheckCircle2,
  Contrast,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Keyboard,
  Loader2,
  Moon,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  XCircle,
} from 'lucide-react';
import { AppSettings, EntitlementState } from '../types';

interface SettingsPanelProps {
  settings: AppSettings;
  entitlement: EntitlementState;
  onSaveSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onChangeOpacity: (val: number) => Promise<void>;
  onOpenQuickSetup: () => void;
  onOpenUpgrade: () => void;
}

const MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Recommended — fastest & multimodal)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Balanced speed & quality)' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro (Best for complex coding & interviews)' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash Latest (Auto-updated)' },
];

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (next: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`w-9 h-5 rounded-full transition-colors relative shrink-0 border ${
      checked
        ? 'bg-black border-black dark:bg-white dark:border-white'
        : 'bg-neutral-200 border-neutral-300 dark:bg-neutral-800 dark:border-neutral-700'
    }`}
  >
    <span
      className={`block w-3.5 h-3.5 rounded-full shadow transition-transform absolute top-[2px] ${
        checked
          ? 'translate-x-[18px] bg-white dark:bg-black'
          : 'translate-x-[2px] bg-white dark:bg-neutral-400'
      }`}
    />
  </button>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  entitlement,
  onSaveSettings,
  onChangeOpacity,
  onOpenQuickSetup,
  onOpenUpgrade,
}) => {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [backendUrl, setBackendUrl] = useState(settings.backendUrl);
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(settings.model);
  const [chunkDurationSec, setChunkDurationSec] = useState(settings.chunkDurationSec);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [stealthPreview, setStealthPreview] = useState<string | null>(null);
  const [checkingStealth, setCheckingStealth] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      apiKey: apiKey.trim(),
      backendUrl: backendUrl.trim(),
      model,
      chunkDurationSec,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await window.notemotion.testConnection({ apiKey: apiKey.trim(), model });
    setTestResult(res);
    setTesting(false);
  };

  const handleVerifyStealth = async () => {
    setCheckingStealth(true);
    try {
      const b64 = await window.notemotion.captureScreen();
      setStealthPreview(`data:image/jpeg;base64,${b64}`);
    } finally {
      setCheckingStealth(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3.5 space-y-3.5">
      {/* Subscription & Paystack License Card */}
      <div className="p-3 rounded-lg bg-neutral-50/80 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-black dark:text-white">
            <CreditCard className="w-3.5 h-3.5" />
            Subscription
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black text-white dark:bg-white dark:text-black">
            {entitlement.tier === 'pro' ? entitlement.planName : 'Free · 5 min/day'}
          </span>
        </div>
        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
          {entitlement.tier === 'pro' && entitlement.expiresAt
            ? `Active until ${new Date(entitlement.expiresAt).toLocaleDateString()}.`
            : `${Math.floor(entitlement.freeSecondsRemaining / 60)}m ${entitlement.freeSecondsRemaining % 60}s remaining today. Upgrade for $5/mo, $25/6mo, or $40/yr.`}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="flex-1 py-1.5 px-3 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-xs font-semibold transition-colors"
          >
            {entitlement.tier === 'pro' ? 'Manage / Renew License' : 'Upgrade via Paystack / Enter Key'}
          </button>
        </div>
        <div>
          <label className="block text-[10px] font-medium text-neutral-500 dark:text-neutral-400 mb-1">
            Managed Backend URL (Cloudflare Worker)
          </label>
          <input
            type="url"
            value={backendUrl}
            onChange={(e) => setBackendUrl(e.target.value)}
            placeholder="https://whisperdesk-api.<account>.workers.dev"
            className="w-full bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md px-2.5 py-1.5 text-[11px] font-mono text-black dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-black dark:focus:border-white"
          />
        </div>
      </div>

      {/* Quick Setup Banner */}
      <button
        type="button"
        onClick={onOpenQuickSetup}
        className="w-full p-3 rounded-lg bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black flex items-center justify-between transition-colors"
      >
        <span className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Run 2-Step Quick Setup
        </span>
        <span className="text-[11px] opacity-75">Mode &amp; API Key →</span>
      </button>

      {/* Appearance Card */}
      <div className="p-3 rounded-lg bg-neutral-50/80 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-black dark:text-white">
          <Contrast className="w-3.5 h-3.5" />
          Appearance
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onSaveSettings({ theme: 'light' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold border transition-colors ${
              settings.theme === 'light'
                ? 'bg-black text-white border-black'
                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400 dark:bg-neutral-950 dark:text-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-600'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            White &amp; Black
          </button>
          <button
            type="button"
            onClick={() => onSaveSettings({ theme: 'dark' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold border transition-colors ${
              settings.theme === 'dark'
                ? 'bg-white text-black border-white'
                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400 dark:bg-neutral-950 dark:text-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-600'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Black &amp; White
          </button>
        </div>

        {/* Window Opacity */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Window Opacity
            </span>
            <span className="text-black dark:text-white font-semibold tabular-nums">
              {Math.round(settings.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.45}
            max={1}
            step={0.05}
            value={settings.opacity}
            onChange={(e) => onChangeOpacity(parseFloat(e.target.value))}
            className="w-full accent-black dark:accent-white"
          />
        </div>
      </div>

      {/* AI Engine Card */}
      <form
        onSubmit={handleSave}
        className="p-3 rounded-lg bg-neutral-50/80 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-black dark:text-white">
            <KeyRound className="w-3.5 h-3.5" />
            Google Gemini API
          </span>
          <button
            type="button"
            onClick={() => window.notemotion.openExternal('https://aistudio.google.com/apikey')}
            className="text-[10px] font-medium text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white underline underline-offset-2 flex items-center gap-1"
          >
            Get free API key <ExternalLink className="w-2.5 h-2.5" />
          </button>
        </div>

        <div className="relative">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setTestResult(null);
            }}
            placeholder="Paste your Gemini API key (AIza...)"
            className="w-full bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md pl-3 pr-9 py-2 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-black dark:hover:text-white"
          >
            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Model Selector */}
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Model
          </label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-md px-2.5 py-2 text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Transcription Interval */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Live Transcription Chunk
            </span>
            <span className="text-black dark:text-white font-semibold tabular-nums">
              {chunkDurationSec}s
            </span>
          </div>
          <input
            type="range"
            min={3}
            max={10}
            step={1}
            value={chunkDurationSec}
            onChange={(e) => setChunkDurationSec(Number(e.target.value))}
            className="w-full accent-black dark:accent-white"
          />
        </div>

        {testResult && (
          <div
            className={`px-2.5 py-1.5 rounded-md text-[11px] flex items-center gap-1.5 border ${
              testResult.ok
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : 'bg-white text-black border-black dark:bg-neutral-950 dark:text-white dark:border-neutral-400'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate font-medium">{testResult.message}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={!apiKey.trim() || testing}
            className="px-3 py-2 rounded-md bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-black dark:text-white disabled:opacity-40 flex items-center gap-1.5 transition-colors"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Test Key
          </button>
          <button
            type="submit"
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-xs font-semibold transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {saved ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Overlay & Privacy Card */}
      <div className="p-3 rounded-lg bg-neutral-50/80 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-black dark:text-white">
          <Shield className="w-3.5 h-3.5" />
          Overlay &amp; Privacy
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-black dark:text-white">Stealth Mode</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
              Hides overlay from Zoom, Teams, Meet, OBS, taskbar &amp; Alt+Tab
            </div>
          </div>
          <ToggleSwitch
            checked={settings.stealthMode}
            onChange={(v) => onSaveSettings({ stealthMode: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-black dark:text-white">Always On Top</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
              Keep WhisperDesk floating above your other windows
            </div>
          </div>
          <ToggleSwitch
            checked={settings.alwaysOnTop}
            onChange={(v) => onSaveSettings({ alwaysOnTop: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-black dark:text-white">
              Auto-Answer Questions
            </div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
              Automatically generate answers as speech is transcribed
            </div>
          </div>
          <ToggleSwitch
            checked={settings.autoAnswer}
            onChange={(v) => onSaveSettings({ autoAnswer: v })}
          />
        </div>

        {/* Live Stealth Verification */}
        <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
              See what others see when recording your screen:
            </span>
            <button
              type="button"
              onClick={handleVerifyStealth}
              disabled={checkingStealth}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-black dark:text-white text-[10px] font-semibold transition-colors shrink-0"
            >
              {checkingStealth ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
              Verify Stealth
            </button>
          </div>
          {stealthPreview && (
            <div className="space-y-1">
              <img
                src={stealthPreview}
                alt="Screen capture preview"
                className="w-full rounded-md border border-neutral-200 dark:border-neutral-800"
              />
              <div className="flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400">
                <span>
                  {settings.stealthMode
                    ? 'WhisperDesk should be completely invisible above.'
                    : 'Stealth is OFF — WhisperDesk is visible above.'}
                </span>
                <button
                  type="button"
                  onClick={() => setStealthPreview(null)}
                  className="text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white underline underline-offset-2"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Global Hotkeys Card */}
      <div className="p-3 rounded-lg bg-neutral-50/80 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-black dark:text-white mb-1">
          <Keyboard className="w-3.5 h-3.5" />
          Windows Global Hotkeys
        </div>
        {[
          ['Ctrl + Shift + H', 'Show / Hide overlay'],
          ['Ctrl + Shift + Space', 'Instant AI answer from transcript'],
          ['Ctrl + Shift + S', 'Capture & analyze screen'],
          ['Ctrl + Shift + M', 'Start / Stop live audio listening'],
          ['Ctrl + Shift + X', 'Toggle click-through (ghost mode)'],
        ].map(([keys, desc]) => (
          <div key={keys} className="flex items-center justify-between text-[11px]">
            <span className="text-neutral-600 dark:text-neutral-400">{desc}</span>
            <kbd className="px-2 py-0.5 rounded bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-black dark:text-white font-mono text-[10px]">
              {keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
};
