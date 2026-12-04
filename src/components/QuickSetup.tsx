import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Sliders,
  TrendingUp,
  Users,
} from 'lucide-react';
import { PresetMode } from '../types';
import { BrandLogo } from './BrandLogo';

interface QuickSetupProps {
  initialPreset: PresetMode;
  initialContext: string;
  initialApiKey: string;
  model: string;
  onComplete: (payload: {
    preset: PresetMode;
    customContext: string;
    apiKey: string;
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
  initialApiKey,
  model,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [preset, setPreset] = useState<PresetMode>(initialPreset);
  const [context, setContext] = useState(initialContext);
  const [apiKey, setApiKey] = useState(initialApiKey);
  const [showKey, setShowKey] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setError('Please paste your Gemini API key to continue.');
      return;
    }

    setVerifying(true);
    setError(null);
    try {
      const res = await window.notemotion.testConnection({ apiKey: trimmed, model });
      if (!res.ok) {
        setError(res.message || 'API key check failed. Please verify your key.');
        setVerifying(false);
        return;
      }
      await onComplete({
        preset,
        customContext: context.trim(),
        apiKey: trimmed,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify API key.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto px-5 py-6 justify-between">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="w-8 h-8 shrink-0" />
            <div>
              <h1 className="text-sm font-bold tracking-tight text-black dark:text-white">
                Quick Setup
              </h1>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Ready in 2 quick steps
              </p>
            </div>
          </div>

          {/* Step Indicator */}
          <div className="flex items-center gap-1.5 text-[10px] font-semibold">
            <span
              className={`px-2 py-0.5 rounded-full border ${
                step === 1
                  ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                  : 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800'
              }`}
            >
              1. Mode
            </span>
            <span
              className={`px-2 py-0.5 rounded-full border ${
                step === 2
                  ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                  : 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800'
              }`}
            >
              2. Connect
            </span>
          </div>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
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
                <span className="font-normal text-neutral-400 dark:text-neutral-500">
                  (optional)
                </span>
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
              type="button"
              onClick={() => setStep(2)}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-xs font-semibold transition-colors"
            >
              Continue to Connect AI
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleFinish} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-black dark:text-white flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Connect Google Gemini
                </span>
                <button
                  type="button"
                  onClick={() =>
                    window.notemotion.openExternal('https://aistudio.google.com/apikey')
                  }
                  className="text-[11px] font-semibold text-black dark:text-white underline underline-offset-2 flex items-center gap-1 hover:opacity-75"
                >
                  Get free key <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Paste your free Google AI Studio key below. It stays stored locally on your PC.
              </p>

              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setError(null);
                  }}
                  placeholder="Paste API key (AIza...)"
                  autoFocus
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-md pl-3 pr-9 py-2 text-xs text-black dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-black dark:hover:text-white"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {error && (
                <div className="px-2.5 py-1.5 rounded-md border border-black dark:border-white bg-white dark:bg-black text-[11px] font-medium text-black dark:text-white">
                  {error}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-3.5 py-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={verifying || !apiKey.trim()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-xs font-semibold disabled:opacity-40 transition-colors"
              >
                {verifying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Verify &amp; Start
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Footer skip option when re-opening setup */}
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
