import React from 'react';
import { formatCredits } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface StakeControlsProps {
  stake: string;
  onStakeChange: (next: string) => void;
  balance: number;
  disabled?: boolean;
  minStake?: number;
  error?: string | null;
  onGoToRedeem?: () => void;
}

const PRESETS = [100, 500, 1000, 2500];

export const StakeControls: React.FC<StakeControlsProps> = ({
  stake,
  onStakeChange,
  balance,
  disabled = false,
  minStake = 10,
  error,
  onGoToRedeem,
}) => {
  const numericStake = Number(stake) || 0;

  const applyValue = (val: number) => {
    soundFx.click();
    const clamped = Math.max(minStake, Math.min(Math.floor(balance), Math.floor(val)));
    onStakeChange(String(balance < minStake ? Math.floor(balance) : clamped));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <label htmlFor="stake-input" className="font-medium text-slate-300">
          Stake Amount (₹)
        </label>
        <span className="tabular-nums font-mono">
          Avail: {formatCredits(balance)}
        </span>
      </div>

      <div className="flex items-stretch gap-2">
        <div className="relative flex-1">
          <input
            id="stake-input"
            type="number"
            inputMode="numeric"
            min={minStake}
            max={Math.max(minStake, Math.floor(balance))}
            step={10}
            value={stake}
            disabled={disabled}
            onChange={(e) => onStakeChange(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-white/10 text-slate-100 font-mono tabular-nums text-sm focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-50"
            placeholder="100"
          />
        </div>

        <button
          type="button"
          disabled={disabled || balance <= 0}
          onClick={() => applyValue(Math.max(minStake, numericStake / 2))}
          className="h-11 px-3 rounded-xl bg-[#1A2234] border border-white/10 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          1/2
        </button>
        <button
          type="button"
          disabled={disabled || balance <= 0}
          onClick={() => applyValue(Math.max(minStake, numericStake * 2))}
          className="h-11 px-3 rounded-xl bg-[#1A2234] border border-white/10 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          2×
        </button>
        <button
          type="button"
          disabled={disabled || balance <= 0}
          onClick={() => applyValue(balance)}
          className="h-11 px-3 rounded-xl bg-[#1A2234] border border-white/10 text-xs font-medium text-emerald-300 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          Max
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={disabled || balance < preset}
            onClick={() => applyValue(preset)}
            className={`h-10 rounded-xl border text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              numericStake === preset
                ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                : 'bg-[#0B0F17] border-white/10 text-slate-300 hover:border-white/25'
            } disabled:opacity-40`}
          >
            ₹{preset.toLocaleString('en-IN')}
          </button>
        ))}
      </div>

      {balance < minStake && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-200">
          <span>Balance too low ({formatCredits(balance)}) — redeem a code for +₹10,000.</span>
          {onGoToRedeem && (
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onGoToRedeem();
              }}
              className="font-semibold text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer underline underline-offset-2"
            >
              Redeem Code
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-400 font-medium">
          {error}
        </p>
      )}
    </div>
  );
};
