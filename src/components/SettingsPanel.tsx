import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Keyboard,
  Loader2,
  Save,
  Shield,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AppSettings } from '../types';

interface SettingsPanelProps {
  settings: AppSettings;
  onSaveSettings: (partial: Partial<AppSettings>) => Promise<void>;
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
    className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${
      checked ? 'bg-indigo-500' : 'bg-slate-700'
    }`}
  >
    <span
      className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform absolute top-[3px] ${
        checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ settings, onSaveSettings }) => {
  const [apiKey, setApiKey] = useState(settings.apiKey);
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
      setStealthPreview(`data:image/png;base64,${b64}`);
    } finally {
      setCheckingStealth(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3.5 space-y-3.5">
      {/* AI Engine Card */}
      <form
        onSubmit={handleSave}
        className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-3"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
            <KeyRound className="w-3.5 h-3.5" />
            Google Gemini API
          </span>
          <button
            type="button"
            onClick={() => window.notemotion.openExternal('https://aistudio.google.com/apikey')}
            className="text-[10px] font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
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
            className="w-full bg-slate-950/70 border border-white/10 rounded-lg pl-3 pr-9 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400/70"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
          >
            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Model Selector */}
        <div>
          <label className="block text-[11px] font-medium text-slate-300 mb-1">Model</label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full bg-slate-950/90 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-400/70"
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
            <span className="font-medium text-slate-300">Live Transcription Chunk</span>
            <span className="text-indigo-300 font-semibold">{chunkDurationSec}s</span>
          </div>
          <input
            type="range"
            min={3}
            max={10}
            step={1}
            value={chunkDurationSec}
            onChange={(e) => setChunkDurationSec(Number(e.target.value))}
            className="w-full accent-indigo-500"
          />
        </div>

        {testResult && (
          <div
            className={`px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-1.5 border ${
              testResult.ok
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{testResult.message}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTest}
            disabled={!apiKey.trim() || testing}
            className="px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 disabled:opacity-40 flex items-center gap-1.5 transition-colors"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Test Key
          </button>
          <button
            type="submit"
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm shadow-indigo-500/25 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {saved ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Overlay & Privacy Card */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
          <Shield className="w-3.5 h-3.5" />
          Overlay & Privacy
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-200">Stealth Mode</div>
            <div className="text-[10px] text-slate-400">
              Hides overlay from Zoom, Teams, Meet, OBS, taskbar & Alt+Tab
            </div>
          </div>
          <ToggleSwitch
            checked={settings.stealthMode}
            onChange={(v) => onSaveSettings({ stealthMode: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-200">Always On Top</div>
            <div className="text-[10px] text-slate-400">
              Keep WhisperDesk floating above your other windows
            </div>
          </div>
          <ToggleSwitch
            checked={settings.alwaysOnTop}
            onChange={(v) => onSaveSettings({ alwaysOnTop: v })}
          />
        </div>

        {/* Live Stealth Verification */}
        <div className="pt-1 border-t border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400">
              See what others see when recording your screen:
            </span>
            <button
              type="button"
              onClick={handleVerifyStealth}
              disabled={checkingStealth}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-[10px] font-semibold transition-colors"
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
                className="w-full rounded-lg border border-white/10"
              />
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>
                  {settings.stealthMode
                    ? 'WhisperDesk should be completely invisible above.'
                    : 'Stealth is OFF — WhisperDesk is visible above.'}
                </span>
                <button
                  type="button"
                  onClick={() => setStealthPreview(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Global Hotkeys Card */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1">
          <Keyboard className="w-3.5 h-3.5 text-indigo-400" />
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
            <span className="text-slate-400">{desc}</span>
            <kbd className="px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/10 text-slate-200 font-mono text-[10px]">
              {keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
};
