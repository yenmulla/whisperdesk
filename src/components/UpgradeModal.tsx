import React, { useState } from 'react';
import { Check, CreditCard, KeyRound, Loader2, X } from 'lucide-react';
import { EntitlementState, PlanId } from '../types';

interface UpgradeModalProps {
  open: boolean;
  entitlement: EntitlementState;
  limitReached?: boolean;
  onClose: () => void;
  onActivated: (entitlement: EntitlementState) => void;
}

const PLANS: { id: PlanId; name: string; price: string; sub: string; badge?: string }[] = [
  { id: '1m', name: '1 Month', price: '$5', sub: 'Billed monthly' },
  { id: '6m', name: '6 Months', price: '$25', sub: '$4.17/mo · Save 17%', badge: 'Popular' },
  { id: '1y', name: '1 Year', price: '$40', sub: '$3.33/mo · Save 33%', badge: 'Best Value' },
];

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  open,
  entitlement,
  limitReached,
  onClose,
  onActivated,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('6m');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [licenseKey, setLicenseKey] = useState('');
  const [paying, setPaying] = useState(false);
  const [activating, setActivating] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  if (!open) return null;

  const handlePaystack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setPaying(true);
    setMessage(null);
    try {
      const res = await window.notemotion.startPaystackCheckout({
        email: email.trim(),
        plan: selectedPlan,
        referralCode: referralCode.trim() || undefined,
      });
      if (!res.ok) {
        setMessage({ text: res.error || 'Could not open Paystack checkout.', isError: true });
      } else {
        setMessage({
          text: 'Paystack checkout opened in your browser. Paste your License Key below once paid.',
        });
      }
    } finally {
      setPaying(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) return;
    setActivating(true);
    setMessage(null);
    try {
      const res = await window.notemotion.activateLicense(licenseKey.trim());
      if (!res.ok || !res.entitlement) {
        setMessage({ text: res.error || 'Invalid license key.', isError: true });
      } else {
        onActivated(res.entitlement);
        setLicenseKey('');
        onClose();
      }
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-[390px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0a0a0a] text-black dark:text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold tracking-tight">
              {limitReached
                ? "Today's 5 Free Minutes Are Up"
                : entitlement.tier === 'pro'
                  ? 'WhisperDesk Pro Active'
                  : 'Upgrade to WhisperDesk Pro'}
            </h2>
            <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
              {entitlement.tier === 'pro' && entitlement.expiresAt
                ? `${entitlement.planName} · Valid until ${new Date(entitlement.expiresAt).toLocaleDateString()}`
                : 'Unlock unlimited daily listening, answers & screen vision via Paystack (USD)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-black dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Plan Picker */}
          <div className="grid grid-cols-3 gap-1.5">
            {PLANS.map((p) => {
              const active = selectedPlan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlan(p.id)}
                  className={`relative p-2.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                      : 'bg-neutral-50 text-black border-neutral-200 hover:border-neutral-400 dark:bg-neutral-900 dark:text-white dark:border-neutral-800 dark:hover:border-neutral-600'
                  }`}
                >
                  {p.badge && (
                    <span
                      className={`block text-[8px] font-bold uppercase tracking-wider mb-1 ${
                        active
                          ? 'text-neutral-300 dark:text-neutral-600'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {p.badge}
                    </span>
                  )}
                  <div className="text-base font-extrabold leading-none">{p.price}</div>
                  <div className="text-[10px] font-semibold mt-1">{p.name}</div>
                  <div
                    className={`text-[9px] mt-0.5 leading-tight ${
                      active
                        ? 'text-neutral-300 dark:text-neutral-600'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {p.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Paystack Checkout Form */}
          <form onSubmit={handlePaystack} className="space-y-2">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email for Paystack receipt & license..."
              className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md px-3 py-2 text-xs text-black dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-black dark:focus:border-white"
            />
            <input
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              placeholder="Referral code (optional)"
              className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md px-3 py-1.5 text-xs font-mono text-black dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-black dark:focus:border-white"
            />
            <button
              type="submit"
              disabled={paying || !email.trim()}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-md bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              {paying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CreditCard className="w-3.5 h-3.5" />
              )}
              Pay with Paystack ({PLANS.find((p) => p.id === selectedPlan)?.price} USD)
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-2 text-[10px] text-neutral-400 uppercase tracking-wider">
            <div className="flex-1 h-px bg-neutral-200 dark:bg-neutral-800" />
            <span>Already have a license key?</span>
            <div className="flex-1 h-px bg-neutral-200 dark:bg-neutral-800" />
          </div>

          {/* License Activation Form */}
          <form onSubmit={handleActivate} className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <KeyRound className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                placeholder="WD-XXXX-XXXX-XXXX-XXXX"
                className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md pl-8 pr-2.5 py-2 text-xs font-mono text-black dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-black dark:focus:border-white"
              />
            </div>
            <button
              type="submit"
              disabled={activating || !licenseKey.trim()}
              className="px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 hover:border-black dark:hover:border-white text-xs font-semibold text-black dark:text-white disabled:opacity-40 flex items-center gap-1 transition-colors"
            >
              {activating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
              Activate
            </button>
          </form>

          {message && (
            <div
              className={`px-2.5 py-2 rounded-md border text-[11px] leading-snug ${
                message.isError
                  ? 'bg-neutral-100 dark:bg-neutral-900 border-black dark:border-white text-black dark:text-white font-medium'
                  : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
