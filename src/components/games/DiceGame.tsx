import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Minus, Plus } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { AVIATOR_QUICK_CHIPS } from '../StakeControls';

interface DiceGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

type RollDirection = 'over' | 'under';
type BetTabMode = 'bet' | 'auto';

interface DiceRollResult {
  roll: number;
  target: number;
  direction: RollDirection;
  won: boolean;
  multiplier: number;
  stake: number;
  payout: number;
}

function rollCryptoDice(): number {
  return cryptoInt(10001) / 100;
}

export const DiceGame: React.FC<DiceGameProps> = ({ balance, onGoToRefer }) => {
  const [betTab, setBetTab] = useState<BetTabMode>('bet');
  const [stake, setStake] = useState<number>(100);
  const [target, setTarget] = useState<number>(50);
  const [direction, setDirection] = useState<RollDirection>('over');
  const [autoRollsCount, setAutoRollsCount] = useState<number>(5);
  const [autoRemaining, setAutoRemaining] = useState<number>(0);

  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [displayRoll, setDisplayRoll] = useState<number>(50.0);
  const [lastResult, setLastResult] = useState<DiceRollResult | null>(null);
  const [recentRolls, setRecentRolls] = useState<DiceRollResult[]>([]);
  const [stakeError, setStakeError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const autoStopRef = useRef(false);
  const nextAutoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      autoStopRef.current = true;
      if (nextAutoTimerRef.current !== null) window.clearTimeout(nextAutoTimerRef.current);
    };
  }, []);

  const winChance = useMemo(() => (direction === 'over' ? 100 - target : target), [direction, target]);
  const multiplier = useMemo(() => Math.round((98 / winChance) * 100) / 100, [winChance]);
  const potentialPayout = useMemo(() => Math.round(stake * multiplier * 100) / 100, [stake, multiplier]);

  const adjustStake = (nextVal: number) => {
    if (isRolling || autoRemaining > 0) return;
    soundFx.click();
    setStakeError(null);
    setStake(Math.max(10, Math.min(20000, Math.round(nextVal))));
  };

  const executeSingleRoll = (remainingQueue: number) => {
    if (!mountedRef.current) return;
    setStakeError(null);

    const res = walletService.placeStake(stake);
    if (!res.ok) {
      setStakeError(res.error || 'Invalid stake');
      setAutoRemaining(0);
      autoStopRef.current = true;
      return;
    }

    setIsRolling(true);
    soundFx.diceRoll();

    const finalRoll = rollCryptoDice();
    const won = direction === 'over' ? finalRoll > target : finalRoll < target;
    const payout = won ? Math.round(res.stake * multiplier * 100) / 100 : 0;

    const animStart = performance.now();
    const animDuration = 260;

    const animateStep = (now: number) => {
      if (!mountedRef.current) return;
      const elapsed = now - animStart;
      if (elapsed < animDuration) {
        setDisplayRoll(cryptoInt(10001) / 100);
        requestAnimationFrame(animateStep);
        return;
      }

      setDisplayRoll(finalRoll);

      if (won) {
        walletService.creditPayout(payout);
        soundFx.cashOut();
      } else {
        soundFx.crash();
      }

      walletService.recordHistory({
        type: 'game',
        game: 'Dice Over/Under',
        stake: res.stake,
        multiplier: won ? multiplier : 0,
        payout,
        summary: `Rolled ${finalRoll.toFixed(2)} (${direction === 'over' ? '>' : '<'} ${target}) · ${
          won ? `Won ${multiplier.toFixed(2)}×` : 'Missed'
        }`,
      });

      const record: DiceRollResult = {
        roll: finalRoll,
        target,
        direction,
        won,
        multiplier,
        stake: res.stake,
        payout,
      };
      setLastResult(record);
      setRecentRolls((prev) => [record, ...prev].slice(0, 12));
      setIsRolling(false);

      if (remainingQueue > 0 && !autoStopRef.current) {
        setAutoRemaining(remainingQueue);
        nextAutoTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current && !autoStopRef.current) {
            executeSingleRoll(remainingQueue - 1);
          }
        }, 280);
      } else {
        setAutoRemaining(0);
      }
    };

    requestAnimationFrame(animateStep);
  };

  const handleRollTrigger = () => {
    if (isRolling) return;
    if (autoRemaining > 0) {
      autoStopRef.current = true;
      setAutoRemaining(0);
      if (nextAutoTimerRef.current !== null) window.clearTimeout(nextAutoTimerRef.current);
      return;
    }

    autoStopRef.current = false;
    if (betTab === 'auto') {
      const count = Math.max(1, autoRollsCount - 1);
      setAutoRemaining(count);
      executeSingleRoll(count);
    } else {
      executeSingleRoll(0);
    }
  };

  const trackGradient =
    direction === 'under'
      ? `linear-gradient(to right, #10b981 0%, #10b981 ${target}%, #1e293b ${target}%, #1e293b 100%)`
      : `linear-gradient(to right, #1e293b 0%, #1e293b ${target}%, #10b981 ${target}%, #10b981 100%)`;

  const locked = isRolling || autoRemaining > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Identical #121826 Stage & 3-Column Telemetry Bar (Matching Mines) */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-3 gap-3 bg-[#0B0F17] border border-white/10 rounded-xl p-3.5">
          <div>
            <div className="text-[11px] text-slate-400">Win Chance</div>
            <div className="font-mono tabular-nums text-lg font-bold text-emerald-400">{winChance}%</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Multiplier</div>
            <div className="font-mono tabular-nums text-lg font-bold text-amber-400">{multiplier.toFixed(2)}×</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Target Payout</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-100">
              {formatRupees(potentialPayout)}
            </div>
          </div>
        </div>

        {/* Recent Rolls Strip */}
        {recentRolls.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {recentRolls.map((r, i) => (
              <span
                key={`${r.roll}-${i}`}
                className={`px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-bold border shrink-0 ${
                  r.won
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                }`}
              >
                {r.roll.toFixed(2)}
              </span>
            ))}
          </div>
        )}

        {/* Main Roll Outcome Card */}
        <div className="rounded-2xl bg-[#0B0F17] border border-white/10 p-6 text-center space-y-2 shadow-inner">
          <div className="text-xs text-slate-400">
            {isRolling
              ? 'Rolling 0.00 – 100.00...'
              : lastResult
              ? `${lastResult.direction === 'over' ? 'Roll Over' : 'Roll Under'} ${lastResult.target}`
              : 'Target Range 0.00 – 100.00'}
          </div>
          <div
            className={`font-mono tabular-nums text-5xl sm:text-6xl font-extrabold tracking-tight ${
              isRolling
                ? 'text-slate-200'
                : lastResult
                ? lastResult.won
                  ? 'text-emerald-400'
                  : 'text-rose-400'
                : 'text-slate-100'
            }`}
          >
            {displayRoll.toFixed(2)}
          </div>
          {lastResult && !isRolling && (
            <div className={`text-sm font-semibold ${lastResult.won ? 'text-emerald-300' : 'text-rose-300'}`}>
              {lastResult.won
                ? `Won +${formatRupees(lastResult.payout)} (${lastResult.multiplier.toFixed(2)}×)`
                : `Missed target · Lost ${formatRupees(lastResult.stake)}`}
            </div>
          )}
        </div>

        {/* Target Threshold Slider */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="dice-target-slider" className="font-medium text-slate-300">
              Target Threshold (5 – 95)
            </label>
            <span className="font-mono tabular-nums text-emerald-400 font-semibold">
              {direction === 'over' ? `Over ${target}` : `Under ${target}`}
            </span>
          </div>

          <div className="relative pt-6 pb-2">
            {lastResult && (
              <div
                style={{ left: `${Math.min(98, Math.max(2, displayRoll))}%` }}
                className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none transition-all duration-150"
              >
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                    lastResult.won ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'
                  }`}
                >
                  {displayRoll.toFixed(1)}
                </span>
              </div>
            )}

            <input
              id="dice-target-slider"
              type="range"
              min={5}
              max={95}
              step={1}
              value={target}
              disabled={locked}
              onChange={(e) => setTarget(Number(e.target.value))}
              style={{ background: trackGradient, borderRadius: '9999px' }}
              className="w-full h-2.5 arena-slider"
            />

            <div className="flex justify-between text-[11px] font-mono text-slate-500 mt-2">
              <span>0</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Identical Sky Aviator Betting Panel (Matches Mines & Aviator) */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl bg-[#161922] border border-white/10 p-4 space-y-3.5">
          {/* Aviator Bet | Auto Switch Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-400">Dice Stake</span>
            <div className="inline-flex rounded-full bg-[#0b0e14] border border-white/10 p-0.5">
              {(['bet', 'auto'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    soundFx.click();
                    setBetTab(t);
                  }}
                  className={`h-6 px-3.5 rounded-full text-[11px] font-bold capitalize transition-colors cursor-pointer disabled:opacity-45 ${
                    betTab === t ? 'bg-[#252a36] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <span className="font-mono tabular-nums text-[11px] font-bold text-emerald-400">
              {formatRupees(balance)}
            </span>
          </div>

          {/* Aviator Left Stepper/Chips + Right Green Bet Button */}
          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <div className="col-span-6 space-y-1.5">
              <div className="h-9 rounded-full bg-[#0b0e14] border border-white/10 px-1.5 flex items-center justify-between">
                <button
                  type="button"
                  disabled={locked || stake <= 10}
                  onClick={() => adjustStake(stake - 10)}
                  aria-label="Decrease bet amount"
                  className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-display tabular-nums text-xs font-extrabold text-white">
                  {stake.toFixed(2)}
                </span>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => adjustStake(stake + 10)}
                  aria-label="Increase bet amount"
                  className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1">
                {AVIATOR_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={locked || balance < chip}
                    onClick={() => adjustStake(chip)}
                    className={`h-6 rounded-full font-display tabular-nums text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                      stake === chip
                        ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[#0b0e14] text-slate-300 border border-white/10 hover:border-white/25'
                    }`}
                  >
                    {chip.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-6 flex">
              {autoRemaining > 0 ? (
                <button
                  type="button"
                  onClick={handleRollTrigger}
                  className="w-full rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-display font-black text-sm leading-tight flex flex-col items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="text-xs uppercase">Stop Auto</span>
                  <span className="tabular-nums text-[11px]">{autoRemaining} left</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isRolling}
                  onClick={handleRollTrigger}
                  className="w-full rounded-2xl bg-[#28a745] hover:bg-[#22c55e] text-white font-display font-black text-sm leading-tight flex flex-col items-center justify-center transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <span className="flex items-center gap-1 text-xs uppercase">
                    <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isRolling ? 'Rolling' : betTab === 'auto' ? `Auto (${autoRollsCount})` : 'Bet & Roll'}</span>
                  </span>
                  <span className="tabular-nums">{formatRupees(stake)}</span>
                </button>
              )}
            </div>
          </div>

          {/* Auto Roll Count Row when Auto Tab is Selected */}
          {betTab === 'auto' && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
              <label htmlFor="dice-auto-rolls" className="text-slate-300 font-semibold">
                Auto Rolls
              </label>
              <select
                id="dice-auto-rolls"
                disabled={locked}
                value={autoRollsCount}
                onChange={(e) => setAutoRollsCount(Number(e.target.value))}
                className="h-7 px-2.5 rounded-lg bg-[#0b0e14] border border-white/10 font-mono text-xs text-white"
              >
                {[3, 5, 10, 20].map((n) => (
                  <option key={n} value={n}>
                    {n} Rolls
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Direction Selector */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-xs font-medium text-slate-300">Direction</div>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B0F17] border border-white/10 rounded-xl">
              {(
                [
                  { id: 'over', label: `Roll Over ${target}` },
                  { id: 'under', label: `Roll Under ${target}` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    soundFx.click();
                    setDirection(opt.id);
                  }}
                  className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 ${
                    direction === opt.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {stakeError && (
            <div className="text-[11px] text-rose-400 flex items-center justify-between gap-2">
              <span>{stakeError}</span>
              {onGoToRefer && (
                <button type="button" onClick={onGoToRefer} className="underline font-bold cursor-pointer">
                  Get Bonus
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
