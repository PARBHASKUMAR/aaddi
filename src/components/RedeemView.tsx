import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Lock, Ticket, XCircle } from 'lucide-react';
import { appConfig } from '../config/appConfig.js';
import { walletService } from '../services/walletService.js';
import { formatCredits } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface RedeemViewProps {
  balance: number;
  redeemedCodes: Record<string, string>;
  onOpenVault: () => void;
}

export const RedeemView: React.FC<RedeemViewProps> = ({ balance, redeemedCodes, onOpenVault }) => {
  const [codeInput, setCodeInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const redeemedList = Object.entries(redeemedCodes).sort((a, b) => b[1].localeCompare(a[1]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);

    const res = await walletService.redeemCode(codeInput);
    if (res.ok) {
      soundFx.redeem();
      setCodeInput('');
    } else {
      soundFx.mine();
    }

    setFeedback({ ok: res.ok, message: res.message });
    window.setTimeout(() => setIsSubmitting(false), 200);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Redeem Form */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-7 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Single-Use Voucher</span>
            <span aria-hidden="true">·</span>
            <span>+{formatCredits(appConfig.redeemAmount)} Virtual Balance</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-100">Redeem Arena Code</h2>
          <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
            Enter any valid <span className="font-mono text-slate-200">CF-XXXX-XXXX</span> code to instantly add{' '}
            <strong className="text-emerald-400">{formatCredits(appConfig.redeemAmount)}</strong> to your
            virtual balance. Each of the {appConfig.totalRedeemCodes.toLocaleString()} codes can only be redeemed once.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="redeem-code-input" className="block text-xs font-medium text-slate-300">
              Voucher Code
            </label>
            <div className="relative">
              <Ticket
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="redeem-code-input"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="CF-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                maxLength={14}
                className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#0B0F17] border border-white/15 text-slate-100 font-mono text-base tracking-wider uppercase placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto px-6 h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Validating Code...' : `Claim ${formatCredits(appConfig.redeemAmount)}`}
          </button>
        </form>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border p-4 flex items-start gap-3 ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="text-sm font-medium">{feedback.message}</div>
          </div>
        )}
      </div>

      {/* Right: Wallet Summary & Owner Vault Access */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-400">Current Virtual Balance</div>
            <div className="font-mono tabular-nums text-3xl font-bold text-emerald-400">
              {formatCredits(balance)}
            </div>
            <div className="text-xs text-slate-500">{appConfig.disclaimerText}</div>
          </div>

          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Codes Claimed in This Browser</span>
              <span className="font-mono tabular-nums text-slate-200">
                {redeemedList.length} / {appConfig.totalRedeemCodes}
              </span>
            </div>

            {redeemedList.length > 0 && (
              <ul className="space-y-2 max-h-44 overflow-y-auto">
                {redeemedList.map(([code, ts]) => (
                  <li
                    key={code}
                    className="flex items-center justify-between text-xs bg-[#0B0F17] border border-white/10 rounded-lg px-3 py-2"
                  >
                    <span className="font-mono text-emerald-300">{code}</span>
                    <span className="text-slate-500 font-mono">
                      {new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <KeyRound className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Need Test Codes as Owner?</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Open the PIN-protected Code Vault to browse all 1,000 generated codes, copy an unused voucher, or export the full list as CSV or TXT.
          </p>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenVault();
            }}
            className="w-full h-11 rounded-xl bg-[#1A2234] hover:bg-slate-800 border border-white/10 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Open Code Vault (Owner View)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
