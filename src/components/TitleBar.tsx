import React from 'react';
import {
  Eye,
  EyeOff,
  Minus,
  Moon,
  Power,
  Sun,
  MousePointerClick,
  Circle,
} from 'lucide-react';
import { AppSettings, EntitlementState } from '../types';
import { BrandLogo } from './BrandLogo';

interface TitleBarProps {
  settings: AppSettings;
  entitlement: EntitlementState;
  isClickThrough: boolean;
  isRecording: boolean;
  recordingSec: number;
  onStopRecording: () => void;
  onToggleStealth: () => void;
  onToggleTheme: () => void;
  onOpenUpgrade: () => void;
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
  entitlement,
  isClickThrough,
  isRecording,
  recordingSec,
  onStopRecording,
  onToggleStealth,
  onToggleTheme,
  onOpenUpgrade,
  onHide,
  onQuit,
}) => {
  const isDark = settings.theme === 'dark';

  return (
    <header className="drag-region flex items-center justify-between px-3.5 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0a0a0a] select-none">
      {/* Brand + Status Pills */}
      <div className="flex items-center gap-2 min-w-0">
        <BrandLogo className="w-7 h-7 shrink-0" />
        <div className="leading-tight mr-0.5">
          <div className="text-xs font-bold tracking-tight text-black dark:text-white">
            Whisper<span className="font-normal text-neutral-500 dark:text-neutral-400">Desk</span>
          </div>
          <div className="text-[9px] text-neutral-500 dark:text-neutral-400 tracking-wider uppercase font-medium">
            {settings.preset} mode
          </div>
        </div>

        {/* Visible ON/OFF Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={!settings.stealthMode}
          onClick={onToggleStealth}
          title={
            !settings.stealthMode
              ? `Visible ON: Shown in screen sharing & ${window.notemotion?.isMac ? 'Dock' : 'taskbar'}. Toggle OFF to hide (Stealth).`
              : `Visible OFF (Stealth): Hidden from screen sharing, recordings & ${window.notemotion?.isMac ? 'Dock' : 'taskbar'}. Toggle ON to show.`
          }
          className="no-drag flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-semibold transition-colors border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-black dark:text-white hover:border-neutral-400 dark:hover:border-neutral-600"
        >
          {!settings.stealthMode ? (
            <Eye className="w-3 h-3" />
          ) : (
            <EyeOff className="w-3 h-3 text-neutral-400 dark:text-neutral-500" />
          )}
          <span>Visible</span>
          <span
            className={`w-6 h-3.5 rounded-full relative transition-colors flex items-center ${
              !settings.stealthMode
                ? 'bg-black dark:bg-white'
                : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <span
              className={`block w-2.5 h-2.5 rounded-full transition-transform ${
                !settings.stealthMode
                  ? 'translate-x-[12px] bg-white dark:bg-black'
                  : 'translate-x-[2px] bg-white dark:bg-neutral-300'
              }`}
            />
          </span>
        </button>

        {isRecording && (
          <button
            onClick={onStopRecording}
            title="Click to stop & save full-screen recording"
            className="no-drag flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black text-white border border-black dark:bg-white dark:text-black dark:border-white hover:opacity-85 transition-opacity"
          >
            <Circle className="w-2 h-2 fill-current animate-pulse" />
            {formatDuration(recordingSec)}
          </button>
        )}

        {isClickThrough && (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-800 border border-neutral-300 dark:bg-neutral-900 dark:text-neutral-200 dark:border-neutral-700">
            <MousePointerClick className="w-3 h-3" />
            Ghost
          </span>
        )}
      </div>

      {/* Plan Pill + Theme Toggle + Window Controls */}
      <div className="no-drag flex items-center gap-1">
        <button
          onClick={onOpenUpgrade}
          title={
            entitlement.tier === 'pro'
              ? `${entitlement.planName} active`
              : 'Free daily access: 5 minutes/day. Click to upgrade via Paystack.'
          }
          className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors tabular-nums ${
            entitlement.tier === 'pro'
              ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
              : entitlement.freeSecondsRemaining <= 60
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : 'bg-neutral-50 text-neutral-800 border-neutral-200 hover:border-neutral-400 dark:bg-neutral-900 dark:text-neutral-200 dark:border-neutral-800 dark:hover:border-neutral-600'
          }`}
        >
          {entitlement.tier === 'pro'
            ? 'Pro'
            : `${formatDuration(entitlement.freeSecondsRemaining)} free`}
        </button>

        <button
          onClick={onToggleTheme}
          title={
            isDark
              ? 'Switch to White & Black (Light Mode)'
              : 'Switch to Black & White (Dark Mode)'
          }
          aria-label="Toggle black and white theme"
          className="flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-600 text-[10px] font-semibold transition-colors mr-0.5"
        >
          {isDark ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>

        <button
          onClick={onHide}
          title={
            window.notemotion?.isMac
              ? 'Hide to Menu Bar (Cmd+Shift+H)'
              : 'Hide to System Tray (Ctrl+Shift+H)'
          }
          className="p-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onQuit}
          title="Quit WhisperDesk"
          className="p-1.5 rounded-md hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-neutral-500 dark:text-neutral-400 transition-colors"
        >
          <Power className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
