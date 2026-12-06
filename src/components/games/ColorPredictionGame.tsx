import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, HelpCircle, ShieldCheck } from 'lucide-react';
import { appConfig } from '../../config/appConfig.js';
import { walletService } from '../../services/walletService.js';
import { ColorRoundRecord, formatCredits } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { StakeControls } from '../StakeControls';

interface ColorPredictionGameProps {
  balance: number;
  recentRounds: ColorRoundRecord[];
  isActive: boolean;
  onGoToRedeem?: () => void;
}

type SelectionType =
  | { kind: 'color'; value: 'green' | 'violet' | 'red'; label: string }
  | { kind: 'number'; value: number; label: string }
  | { kind: 'size'; value: 'Big' | 'Small'; label: string };

interface ActiveEntry {
  id: string;
  selection: SelectionType;
  stake: number;
}

interface RoundOutcomeSummary {
  roundId: string;
  drawnNumber: number;
  drawnColor: ColorRoundRecord['color'];
  drawnSize: 'Big' | 'Small';
  totalStaked: number;
  totalPayout: number;
}

type RoundPhase = 'OPEN' | 'LOCKED' | 'SETTLING';

function resolveColorForNumber(num: number): ColorRoundRecord['color'] {
  if (num === 0) return 'violet-red';
  if (num === 5) return 'violet-green';
  return num % 2 === 1 ? 'green' : 'red';
}

function evaluateEntryPayout(entry: ActiveEntry, drawnNumber: number): { won: boolean; multiplier: number; payout: number } {
  const { selection, stake } = entry;
  const isOdd = drawnNumber % 2 === 1;
  const isViolet = drawnNumber === 0 || drawnNumber === 5;
  const size: 'Big' | 'Small' = drawnNumber >= 5 ? 'Big' : 'Small';

  if (selection.kind === 'number') {
    if (selection.value === drawnNumber) {
      return { won: true, multiplier: 9, payout: Math.round(stake * 9 * 100) / 100 };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  if (selection.kind === 'size') {
    if (selection.value === size) {
      return { won: true, multiplier: 2, payout: Math.round(stake * 2 * 100) / 100 };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  if (selection.value === 'violet') {
    if (isViolet) {
      return { won: true, multiplier: 4.5, payout: Math.round(stake * 4.5 * 100) / 100 };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  if (selection.value === 'green') {
    if (drawnNumber === 5) {
      return { won: true, multiplier: 1.5, payout: Math.round(stake * 1.5 * 100) / 100 };
    }
    if (isOdd) {
      return { won: true, multiplier: 2, payout: Math.round(stake * 2 * 100) / 100 };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  if (selection.value === 'red') {
    if (drawnNumber === 0) {
      return { won: true, multiplier: 1.5, payout: Math.round(stake * 1.5 * 100) / 100 };
    }
    if (!isOdd) {
      return { won: true, multiplier: 2, payout: Math.round(stake * 2 * 100) / 100 };
    }
    return { won: false, multiplier: 0, payout: 0 };
  }

  return { won: false, multiplier: 0, payout: 0 };
}

function getBallClasses(num: number): string {
  if (num === 0) {
    return 'bg-gradient-to-br from-rose-500 via-rose-500 to-violet-500 text-white border-white/25';
  }
  if (num === 5) {
    return 'bg-gradient-to-br from-emerald-500 via-emerald-500 to-violet-500 text-white border-white/25';
  }
  if (num % 2 === 1) {
    return 'bg-emerald-500 text-slate-950 border-emerald-300/40';
  }
  return 'bg-rose-500 text-white border-rose-300/40';
}

export const ColorPredictionGame: React.FC<ColorPredictionGameProps> = ({
  balance,
  recentRounds,
  isActive,
  onGoToRedeem,
}) => {
  const duration = appConfig.colorRoundDurationSec;
  const lockWindow = appConfig.colorLockWindowSec;

  const [secondsLeft, setSecondsLeft] = useState<number>(duration);
  const [phase, setPhase] = useState<RoundPhase>('OPEN');
  const [roundCounter, setRoundCounter] = useState<number>(111);
  const [stake, setStake] = useState<string>('100');
  const [selection, setSelection] = useState<SelectionType>({ kind: 'color', value: 'green', label: 'Green' });
  const [entries, setEntries] = useState<ActiveEntry[]>([]);
  const [stakeError, setStakeError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<RoundOutcomeSummary | null>(null);

  const entriesRef = useRef<ActiveEntry[]>(entries);
  entriesRef.current = entries;
  const roundCounterRef = useRef<number>(roundCounter);
  roundCounterRef.current = roundCounter;
  const settledRoundRef = useRef<number>(-1);
  const secondsLeftRef = useRef<number>(duration);
  const settleTimeoutRef = useRef<number | null>(null);
  const isActiveRef = useRef<boolean>(isActive);
  isActiveRef.current = isActive;

  const currentRoundId = useMemo(
    () => `20261205${String(roundCounter).padStart(3, '0')}`,
    [roundCounter]
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = secondsLeftRef.current;

      if (current > 1) {
        const next = current - 1;
        secondsLeftRef.current = next;
        setSecondsLeft(next);
        if (next <= lockWindow) {
          setPhase('LOCKED');
          if (isActiveRef.current) {
            soundFx.tick();
          }
        } else {
          setPhase('OPEN');
        }
        return;
      }

      if (current === 1) {
        secondsLeftRef.current = 0;
        setSecondsLeft(0);
        setPhase('SETTLING');

        if (settledRoundRef.current !== roundCounterRef.current) {
          settledRoundRef.current = roundCounterRef.current;

          const drawnNumber = cryptoInt(10);
          const drawnColor = resolveColorForNumber(drawnNumber);
          const drawnSize: 'Big' | 'Small' = drawnNumber >= 5 ? 'Big' : 'Small';
          const roundId = `20261205${String(roundCounterRef.current).padStart(3, '0')}`;

          const activeEntries = entriesRef.current;
          let totalStaked = 0;
          let totalPayout = 0;

          activeEntries.forEach((entry) => {
            totalStaked += entry.stake;
            const res = evaluateEntryPayout(entry, drawnNumber);
            totalPayout += res.payout;

            walletService.recordHistory({
              type: 'game',
              game: 'Color Prediction',
              stake: entry.stake,
              multiplier: res.multiplier,
              payout: res.payout,
              summary: `Round ${roundId} · Picked ${entry.selection.label} · Result ${drawnNumber} (${drawnColor.replace('-', '+')})`,
            });
          });

          if (totalPayout > 0) {
            walletService.creditPayout(totalPayout);
            if (isActiveRef.current) soundFx.cashOut();
          } else if (activeEntries.length > 0 && isActiveRef.current) {
            soundFx.mine();
          }

          walletService.pushColorRound({
            roundId,
            number: drawnNumber,
            color: drawnColor,
            size: drawnSize,
            timestamp: new Date().toISOString(),
          });

          setLastOutcome({
            roundId,
            drawnNumber,
            drawnColor,
            drawnSize,
            totalStaked,
            totalPayout: Math.round(totalPayout * 100) / 100,
          });
          setEntries([]);

          settleTimeoutRef.current = window.setTimeout(() => {
            secondsLeftRef.current = duration;
            setRoundCounter((c) => c + 1);
            setPhase('OPEN');
            setSecondsLeft(duration);
          }, 1600);
        }
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      if (settleTimeoutRef.current !== null) {
        window.clearTimeout(settleTimeoutRef.current);
        settleTimeoutRef.current = null;
      }
    };
  }, [duration, lockWindow]);

  const handlePlaceEntry = () => {
    if (isSubmitting || phase !== 'OPEN') return;
    setIsSubmitting(true);
    setStakeError(null);

    const parsedStake = Number(stake);
    const result = walletService.placeStake(parsedStake);

    if (!result.ok) {
      setStakeError(result.error || 'Unable to place entry.');
      setIsSubmitting(false);
      return;
    }

    soundFx.click();
    setEntries((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${cryptoInt(100000)}`,
        selection,
        stake: result.stake,
      },
    ]);

    window.setTimeout(() => setIsSubmitting(false), 180);
  };

  const formattedTimer = `00:${String(secondsLeft).padStart(2, '0')}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Primary Interactive Arena */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>Round {currentRoundId}</span>
              <span aria-hidden="true">·</span>
              <span>30s Fast Cycle</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md ${
                  phase === 'OPEN'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : phase === 'LOCKED'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-violet-500/15 text-violet-300'
                }`}
              >
                {phase === 'OPEN' ? 'Open for Entries' : phase === 'LOCKED' ? 'Locked (No New Entries)' : 'Settling Result'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-[#0B0F17] border border-white/10 rounded-xl px-4 py-2.5">
            <Clock className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-[11px] text-slate-400 leading-none mb-1">Time Remaining</div>
              <div
                className={`font-mono tabular-nums text-xl font-bold leading-none ${
                  phase === 'LOCKED' ? 'text-amber-400' : phase === 'SETTLING' ? 'text-violet-300' : 'text-slate-100'
                }`}
              >
                {formattedTimer}
              </div>
            </div>
          </div>
        </div>

        {/* Recent Round History Badges */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-400">Recent Round Outcomes</div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {recentRounds.slice(0, 10).map((round, idx) => (
              <div
                key={`${round.roundId}-${idx}`}
                title={`Round ${round.roundId}: ${round.number} (${round.color}, ${round.size})`}
                className="flex flex-col items-center gap-1 shrink-0"
              >
                <span
                  className={`w-9 h-9 rounded-full border flex items-center justify-center font-mono tabular-nums text-sm font-bold shadow-sm ${getBallClasses(
                    round.number
                  )}`}
                >
                  {round.number}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">{round.size[0]}</span>
              </div>
            ))}
          </div>
        </div>

        {lastOutcome && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0B0F17] border border-white/10 p-4"
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-10 h-10 rounded-full border flex items-center justify-center font-mono tabular-nums text-base font-bold ${getBallClasses(
                  lastOutcome.drawnNumber
                )}`}
              >
                {lastOutcome.drawnNumber}
              </span>
              <div>
                <div className="text-xs text-slate-400">
                  Round {lastOutcome.roundId} Settled · {lastOutcome.drawnSize}
                </div>
                <div className="text-sm font-semibold text-slate-100 capitalize">
                  Result: {lastOutcome.drawnColor.replace('-', ' + ')} ({lastOutcome.drawnNumber})
                </div>
              </div>
            </div>

            {lastOutcome.totalStaked > 0 ? (
              <div className="text-right font-mono tabular-nums">
                <div className="text-xs text-slate-400">Your Return</div>
                <div
                  className={`text-sm font-bold ${
                    lastOutcome.totalPayout > 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {lastOutcome.totalPayout > 0
                    ? `+${formatCredits(lastOutcome.totalPayout)}`
                    : `-${formatCredits(lastOutcome.totalStaked)}`}
                </div>
              </div>
            ) : (
              <span className="text-xs text-slate-400">No entry placed</span>
            )}
          </div>
        )}

        {/* Color Buttons */}
        <div className="space-y-2.5">
          <div className="text-xs font-medium text-slate-300">1. Choose Color (or pick a specific number below)</div>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { value: 'green', label: 'Green', mult: '2×', bg: 'bg-emerald-600 hover:bg-emerald-500 text-white' },
                { value: 'violet', label: 'Violet', mult: '4.5×', bg: 'bg-violet-600 hover:bg-violet-500 text-white' },
                { value: 'red', label: 'Red', mult: '2×', bg: 'bg-rose-600 hover:bg-rose-500 text-white' },
              ] as const
            ).map((btn) => {
              const active = selection.kind === 'color' && selection.value === btn.value;
              return (
                <button
                  key={btn.value}
                  type="button"
                  disabled={phase !== 'OPEN'}
                  onClick={() => {
                    soundFx.click();
                    setSelection({ kind: 'color', value: btn.value, label: btn.label });
                  }}
                  className={`h-12 px-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-50 ${
                    btn.bg
                  } ${active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#121826]' : ''}`}
                >
                  <span>{btn.label}</span>
                  <span className="font-mono text-xs opacity-90">{btn.mult}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 0-9 Number Grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Or Pick Exact Number (9× Payout)</span>
            <button
              type="button"
              disabled={phase !== 'OPEN'}
              onClick={() => {
                soundFx.click();
                const rand = cryptoInt(10);
                setSelection({ kind: 'number', value: rand, label: `Number ${rand}` });
              }}
              className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer disabled:opacity-40"
            >
              Random Number
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2.5 bg-[#0B0F17] border border-white/10 rounded-xl p-3">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
              const active = selection.kind === 'number' && selection.value === num;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={phase !== 'OPEN'}
                  aria-label={`Select number ${num}`}
                  onClick={() => {
                    soundFx.click();
                    setSelection({ kind: 'number', value: num, label: `Number ${num}` });
                  }}
                  className={`h-12 rounded-xl border flex items-center justify-center font-mono tabular-nums text-base font-bold transition-transform active:scale-95 cursor-pointer disabled:opacity-50 ${getBallClasses(
                    num
                  )} ${active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0B0F17] scale-[1.03]' : 'opacity-90 hover:opacity-100'}`}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>

        {/* Big / Small Size Selector */}
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              { value: 'Big', desc: '5–9 · 2×', style: 'bg-amber-500/15 border-amber-500/40 text-amber-300' },
              { value: 'Small', desc: '0–4 · 2×', style: 'bg-sky-500/15 border-sky-500/40 text-sky-300' },
            ] as const
          ).map((sz) => {
            const active = selection.kind === 'size' && selection.value === sz.value;
            return (
              <button
                key={sz.value}
                type="button"
                disabled={phase !== 'OPEN'}
                onClick={() => {
                  soundFx.click();
                  setSelection({ kind: 'size', value: sz.value, label: `${sz.value} (${sz.value === 'Big' ? '5-9' : '0-4'})` });
                }}
                className={`h-12 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                  active ? `${sz.style} ring-2 ring-white/80` : 'bg-[#0B0F17] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <span>{sz.value}</span>
                <span className="font-mono text-xs opacity-80">{sz.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Control & Rules Column */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Place Round Entry</h2>
            <span className="text-xs font-mono text-emerald-400">Pick: {selection.label}</span>
          </div>

          <StakeControls
            stake={stake}
            onStakeChange={setStake}
            balance={balance}
            disabled={phase !== 'OPEN' || isSubmitting}
            error={stakeError}
            onGoToRedeem={onGoToRedeem}
          />

          <button
            type="button"
            disabled={phase !== 'OPEN' || isSubmitting}
            onClick={handlePlaceEntry}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {phase === 'OPEN'
              ? `Submit Entry (${formatCredits(Number(stake) || 0)})`
              : phase === 'LOCKED'
              ? `Locked (${secondsLeft}s)`
              : 'Settling Round...'}
          </button>

          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Current Round Entries</span>
              <span className="font-mono tabular-nums">{entries.length}</span>
            </div>
            {entries.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No active entries for Round {currentRoundId}. Choose a color, number, or size and submit before the 5s lock.
              </p>
            ) : (
              <ul className="space-y-2 max-h-40 overflow-y-auto">
                {entries.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between text-xs bg-[#0B0F17] border border-white/10 rounded-lg px-3 py-2"
                  >
                    <span className="font-medium text-slate-200">{item.selection.label}</span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      {formatCredits(item.stake)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <HelpCircle className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Rules & Payout Math</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-400 leading-relaxed">
            <li>• Every 30s round draws an unbiased integer 0–9 via <span className="font-mono text-slate-300">crypto.getRandomValues()</span>.</li>
            <li>• <strong className="text-slate-200">Green (1, 3, 7, 9)</strong> pays 2× · <strong className="text-slate-200">Red (2, 4, 6, 8)</strong> pays 2×.</li>
            <li>• <strong className="text-slate-200">Violet (0 or 5)</strong> pays 4.5×. If 0 lands, Red pays 1.5×; if 5 lands, Green pays 1.5×.</li>
            <li>• <strong className="text-slate-200">Exact Number (0–9)</strong> pays 9× · <strong className="text-slate-200">Big (5–9) / Small (0–4)</strong> pays 2×.</li>
          </ul>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500/80" aria-hidden="true" />
            <span>Entries lock cleanly during the final 5 seconds to prevent late submissions.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
