import React from 'react';
import {
  Eye,
  EyeOff,
  Minus,
  Power,
  Sparkles,
  MousePointerClick,
  Circle,
} from 'lucide-react';
import { AppSettings } from '../types';

interface TitleBarProps {
  settings: AppSettings;
  isClickThrough: boolean;
  isRecording: boolean;
  recordingSec: number;
  onStopRecording: () => void;
  onToggleStealth: () => void;
  onChangeOpacity: (val: number) => void;
  onHide: () => void;
  onQuit: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  settings,
  isClickThrough,
  isRecording,
  recordingSec,
  onStopRecording,
  onToggleStealth,
  onChangeOpacity,
  onHide,
  onQuit,
}) => {
  return (
    <header className="drag-region flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08] bg-slate-950/70 select-none">
      {/* Brand + Status Pills */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-white" />
        </div>
        <div className="leading-tight mr-0.5">
          <div className="text-xs font-bold tracking-tight text-white">
            Whisper<span className="text-indigo-400">Desk</span>
          </div>
          <div className="text-[9px] text-slate-400 tracking-wide uppercase">
            {settings.preset} copilot
          </div>
        </div>

        {/* Stealth / Visible Switch */}
        <button
          onClick={onToggleStealth}
          title={
            settings.stealthMode
              ? 'Stealth ON: Hidden from screen sharing & recordings. Click to make visible.'
              : 'Visible: Shown in screen sharing & recordings. Click to enable Stealth.'
          }
          className={`no-drag flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold transition-all border ${
            settings.stealthMode
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
          }`}
        >
          {settings.stealthMode ? (
            <EyeOff className="w-3 h-3" />
          ) : (
            <Eye className="w-3 h-3" />
          )}
          {settings.stealthMode ? 'Stealth' : 'Visible'}
        </button>

        {isRecording && (
          <button
            onClick={onStopRecording}
            title="Click to stop & save full-screen recording"
            className="no-drag flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30"
          >
            <Circle className="w-2.5 h-2.5 fill-rose-400 text-rose-400 animate-pulse" />
            {formatDuration(recordingSec)}
          </button>
        )}

        {isClickThrough && (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sky-500/20 text-sky-300 border border-sky-500/30">
            <MousePointerClick className="w-3 h-3" />
            Ghost
          </span>
        )}
      </div>

      {/* Opacity + Window Controls */}
      <div className="no-drag flex items-center gap-1.5">
        <input
          type="range"
          min={0.45}
          max={1}
          step={0.05}
          value={settings.opacity}
          onChange={(e) => onChangeOpacity(parseFloat(e.target.value))}
          title={`Opacity: ${Math.round(settings.opacity * 100)}%`}
          className="w-12 h-1 accent-indigo-400 cursor-pointer opacity-70 hover:opacity-100"
        />

        <button
          onClick={onHide}
          title="Hide to System Tray (Ctrl+Shift+H)"
          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onQuit}
          title="Quit WhisperDesk"
          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
        >
          <Power className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
