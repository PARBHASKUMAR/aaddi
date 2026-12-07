import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatRupees } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface StakeControlsProps {
  stake: string;
  onStakeChange: (next: string) => void;
  balance: number;
  disabled?: boolean;
  minStake?: number;
  error?: string | null;
  onGoToRefer?: () => void;
  inputId?: string;
  compact?: boolean;
}

export const AVIATOR_QUICK_CHIPS = [10, 100, 500, 1000];

export const StakeControls: React.FC<StakeControlsProps> = ({
  stake,
  onStakeChange,
  balance,
  disabled = false,
  minStake = 10,
  error,
  onGoToRefer,
  inputId = 'stake-input',
  compact = false,
}) => {
  const numericStake = Number(stake) || 0;

  const applyValue = (val: number) => {
    soundFx.click();
    const maxCap = Math.max(minStake, Math.floor(balance));
    const clamped = Math.max(minStake, Math.min(maxCap, Math.floor(val)));
    onStakeChange(String(balance < minStake ? Math.max(minStake, Math.floor(val)) : clamped));
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="flex items-center justify-between text-xs text-slate-400">
        <label htmlFor={inputId} className="font-display font-bold text-slate-300">
          Bet Amount
        </label>
        <span className="font-display tabular-nums text-[11px] font-semibold text-slate-400">
          Avail: <strong className="text-emerald-400">{formatRupees(balance)}</strong>
        </span>
      </div>

      {/* Aviator-Style Rounded Stepper */}
      <div className="h-10 rounded-full bg-[#0B0F17] border border-white/10 px-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={disabled || numericStake <= minStake}
          onClick={() => applyValue(Math.max(minStake, numericStake - 10))}
          aria-label="Decrease bet amount"
          className="w-7 h-7 rounded-full bg-[#222734] hover:bg-[#2d3446] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0"
        >
          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <div className="flex-1 flex items-center justify-center gap-0.5 min-w-0">
          <span className="font-display text-xs font-extrabold text-slate-400">₹</span>
          <input
            id={inputId}
            type="number"
            inputMode="numeric"
            min={minStake}
            max={Math.max(minStake, Math.floor(balance))}
            step={10}
            value={stake}
            disabled={disabled}
            onChange={(e) => onStakeChange(e.target.value)}
            className="w-24 bg-transparent text-center font-display tabular-nums text-sm font-extrabold text-white focus:outline-none disabled:opacity-50"
            placeholder="100"
          />
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => applyValue(numericStake + 10)}
          aria-label="Increase bet amount"
          className="w-7 h-7 rounded-full bg-[#222734] hover:bg-[#2d3446] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Aviator-Style 10 / 100 / 500 / 1,000 Chip Row */}
      <div className="grid grid-cols-4 gap-1.5">
        {AVIATOR_QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={disabled || balance < chip}
            onClick={() => applyValue(chip)}
            className={`h-7 rounded-full font-display tabular-nums text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              numericStake === chip
                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50'
                : 'bg-[#0B0F17] text-slate-300 border border-white/10 hover:border-white/25'
            } disabled:opacity-40`}
          >
            {chip.toLocaleString('en-IN')}
          </button>
        ))}
      </div>

      {balance < minStake && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-200">
          <span>Low balance ({formatRupees(balance)})</span>
          {onGoToRefer && (
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onGoToRefer();
              }}
              className="font-semibold text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer underline underline-offset-2"
            >
              Refer &amp; Earn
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
