import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Code2,
  Sliders,
  TrendingUp,
  Users,
} from 'lucide-react';
import { PresetMode } from '../types';
import { BrandLogo } from './BrandLogo';

interface QuickSetupProps {
  initialPreset: PresetMode;
  initialContext: string;
  onComplete: (payload: {
    preset: PresetMode;
    customContext: string;
  }) => Promise<void>;
  onSkip?: () => void;
}

const PRESET_CARDS: {
  id: PresetMode;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'interview', label: 'Interview', desc: 'Crisp STAR answers', icon: Briefcase },
  { id: 'meeting', label: 'Meeting', desc: 'Notes & action items', icon: Users },
  { id: 'sales', label: 'Sales Call', desc: 'Objection handling', icon: TrendingUp },
  { id: 'coding', label: 'Coding', desc: 'Code & complexity', icon: Code2 },
  { id: 'custom', label: 'Custom', desc: 'Your own rules', icon: Sliders },
];

export const QuickSetup: React.FC<QuickSetupProps> = ({
  initialPreset,
  initialContext,
  onComplete,
  onSkip,
}) => {
  const [preset, setPreset] = useState<PresetMode>(initialPreset);
  const [context, setContext] = useState(initialContext);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    await onComplete({
      preset,
      customContext: context.trim(),
    });
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto px-5 py-6 justify-between">
      <form onSubmit={handleStart} className="space-y-4">
        {/* Header */}
        <div className="flex items-center gap-2.5 mb-2">
          <BrandLogo className="w-8 h-8 shrink-0" />
          <div>
            <h1 className="text-sm font-bold tracking-tight text-black dark:text-white">
              Quick Setup
            </h1>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Pick your mode and start immediately
            </p>
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-black dark:text-white mb-1">
            What are you using WhisperDesk for?
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-3">
            You can switch modes anytime with one click.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {PRESET_CARDS.map(({ id, label, desc, icon: Icon }) => {
              const active = preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreset(id)}
                  className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                      : 'bg-white text-black border-neutral-200 hover:border-neutral-400 dark:bg-neutral-950 dark:text-white dark:border-neutral-800 dark:hover:border-neutral-600'
                  }`}
                >
                  <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-tight">{label}</div>
                    <div
                      className={`text-[10px] mt-0.5 leading-snug ${
                        active
                          ? 'text-neutral-300 dark:text-neutral-600'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-black dark:text-white mb-1">
            Brief Context{' '}
            <span className="font-normal text-neutral-400 dark:text-neutral-500">(optional)</span>
          </label>
          <textarea
            rows={3}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="e.g. Senior Frontend Engineer interview at Acme, React + TypeScript..."
            className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white resize-none leading-relaxed"
          />
        </div>

        <button
          type="submit"
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-xs font-semibold transition-colors"
        >
          Start Using WhisperDesk
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </form>

      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          className="mt-4 text-[11px] text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white text-center transition-colors"
        >
          Return to workspace
        </button>
      )}
    </div>
  );
};
