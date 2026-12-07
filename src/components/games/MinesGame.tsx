import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Sparkles } from 'lucide-react';
import mineGemImg from '../../assets/images/mine_gem_3d_1796646945316.jpg';
import mineBombImg from '../../assets/images/mine_bomb_3d_1796646945427.jpg';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt, cryptoShuffle } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { AVIATOR_QUICK_CHIPS } from '../StakeControls';

interface MinesGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

type MinesPhase = 'SETUP' | 'ACTIVE' | 'WON' | 'BUSTED';
type BetTabMode = 'bet' | 'auto';

function calculateMinesMultiplier(mineCount: number, safeRevealed: number): number {
  if (safeRevealed <= 0) return 1;
  let prob = 1;
  for (let i = 0; i < safeRevealed; i += 1) {
    prob *= (25 - mineCount - i) / (25 - i);
  }
  const mult = 0.98 / prob;
  return Math.max(1.01, Math.floor(mult * 100) / 100);
}

function generateMineSet(mineCount: number): Set<number> {
  const indices = Array.from({ length: 25 }, (_, i) => i);
  const shuffled = cryptoShuffle(indices);
  return new Set(shuffled.slice(0, mineCount));
}

const MINE_PRESETS = [1, 3, 5, 10, 15];

export const MinesGame: React.FC<MinesGameProps> = ({ balance, onGoToRefer }) => {
  const [betTab, setBetTab] = useState<BetTabMode>('bet');
  const [stake, setStake] = useState<number>(100);
  const [mineCount, setMineCount] = useState<number>(3);
  const [autoTargetGems, setAutoTargetGems] = useState<number>(3);

  const [phase, setPhase] = useState<MinesPhase>('SETUP');
  const [activeStake, setActiveStake] = useState<number>(0);
  const [mines, setMines] = useState<Set<number>>(new Set());
  const [revealed, setRevealed] = useState<number[]>([]);
  const [hitMineIndex, setHitMineIndex] = useState<number | null>(null);
  const [stakeError, setStakeError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const autoTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
    };
  }, []);

  const safeTotal = 25 - mineCount;
  const gemsRevealed = revealed.length;
  const remainingGems = Math.max(0, safeTotal - gemsRevealed);
  const currentMultiplier = useMemo(
    () => calculateMinesMultiplier(mineCount, gemsRevealed),
    [mineCount, gemsRevealed]
  );
  const nextMultiplier = useMemo(
    () => (gemsRevealed < safeTotal ? calculateMinesMultiplier(mineCount, gemsRevealed + 1) : currentMultiplier),
    [mineCount, gemsRevealed, safeTotal, currentMultiplier]
  );

  const currentPayout = Math.round(activeStake * currentMultiplier * 100) / 100;
  const nextPayout = Math.round(activeStake * nextMultiplier * 100) / 100;

  const multiplierSteps = useMemo(() => {
    const start = Math.max(1, gemsRevealed);
    const steps: { hits: number; mult: number }[] = [];
    for (let h = start; h <= Math.min(safeTotal, start + 4); h += 1) {
      steps.push({ hits: h, mult: calculateMinesMultiplier(mineCount, h) });
    }
    return steps;
  }, [mineCount, gemsRevealed, safeTotal]);

  const adjustStake = (nextVal: number) => {
    if (phase === 'ACTIVE' || isLocked) return;
    soundFx.click();
    setStakeError(null);
    setStake(Math.max(10, Math.min(20000, Math.round(nextVal))));
  };

  const finishCashOut = (finalRevealedCount: number, roundStake: number, roundMineCount: number) => {
    if (finalRevealedCount < 1) return;
    setIsLocked(true);

    const finalMult = calculateMinesMultiplier(roundMineCount, finalRevealedCount);
    const payout = Math.round(roundStake * finalMult * 100) / 100;

    walletService.creditPayout(payout);
    walletService.recordHistory({
      type: 'game',
      game: 'Mines',
      stake: roundStake,
      multiplier: finalMult,
      payout,
      summary: `${roundMineCount} mines · Cashed out after ${finalRevealedCount} safe ${
        finalRevealedCount === 1 ? 'gem' : 'gems'
      } (${finalMult.toFixed(2)}×)`,
    });

    soundFx.cashOut();
    setPhase('WON');
    window.setTimeout(() => {
      if (mountedRef.current) setIsLocked(false);
    }, 180);
  };

  const handleStartRound = () => {
    if (isLocked || phase === 'ACTIVE') return;
    setIsLocked(true);
    setStakeError(null);

    const res = walletService.placeStake(stake);
    if (!res.ok) {
      setStakeError(res.error || 'Invalid stake');
      setIsLocked(false);
      return;
    }

    soundFx.click();
    const freshMines = generateMineSet(mineCount);
    setActiveStake(res.stake);
    setMines(freshMines);
    setRevealed([]);
    setHitMineIndex(null);
    setPhase('ACTIVE');

    if (betTab === 'auto') {
      const targetHits = Math.max(1, Math.min(25 - mineCount, autoTargetGems));
      const allIndices = cryptoShuffle(Array.from({ length: 25 }, (_, i) => i));
      const picks = allIndices.slice(0, targetHits);
      const revealedSeq: number[] = [];

      for (const tile of picks) {
        if (freshMines.has(tile)) {
          autoTimerRef.current = window.setTimeout(() => {
            if (!mountedRef.current) return;
            setRevealed(revealedSeq);
            setHitMineIndex(tile);
            setPhase('BUSTED');
            soundFx.mine();
            walletService.recordHistory({
              type: 'game',
              game: 'Mines',
              stake: res.stake,
              multiplier: 0,
              payout: 0,
              summary: `${mineCount} mines · Auto hit mine on #${tile + 1}`,
            });
            setIsLocked(false);
          }, 260);
          return;
        }
        revealedSeq.push(tile);
      }

      autoTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setRevealed(revealedSeq);
        finishCashOut(revealedSeq.length, res.stake, mineCount);
      }, 280);
      return;
    }

    window.setTimeout(() => {
      if (mountedRef.current) setIsLocked(false);
    }, 150);
  };

  const handleTileClick = (index: number) => {
    if (isLocked || phase !== 'ACTIVE') return;
    if (revealed.includes(index)) return;

    if (mines.has(index)) {
      setIsLocked(true);
      setHitMineIndex(index);
      setPhase('BUSTED');
      soundFx.mine();

      walletService.recordHistory({
        type: 'game',
        game: 'Mines',
        stake: activeStake,
        multiplier: 0,
        payout: 0,
        summary: `${mineCount} mines · Hit mine on tile #${index + 1} after ${revealed.length} safe reveals`,
      });

      window.setTimeout(() => {
        if (mountedRef.current) setIsLocked(false);
      }, 200);
      return;
    }

    const nextRevealed = [...revealed, index];
    setRevealed(nextRevealed);
    soundFx.gem(nextRevealed.length);

    if (nextRevealed.length === safeTotal) {
      finishCashOut(nextRevealed.length, activeStake, mineCount);
    }
  };

  const handleAutopick = () => {
    if (isLocked || phase !== 'ACTIVE') return;
    const candidates: number[] = [];
    for (let i = 0; i < 25; i += 1) {
      if (!revealed.includes(i)) candidates.push(i);
    }
    if (candidates.length === 0) return;
    const choice = candidates[cryptoInt(candidates.length)];
    handleTileClick(choice);
  };

  const isBoardRevealed = phase === 'WON' || phase === 'BUSTED';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: 5x5 Interactive Grid & 3-Column Telemetry */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-3 gap-3 bg-[#0B0F17] border border-white/10 rounded-xl p-3.5">
          <div>
            <div className="text-[11px] text-slate-400">Safe Gems</div>
            <div className="font-mono tabular-nums text-lg font-bold text-emerald-400">
              {gemsRevealed} <span className="text-xs font-normal text-slate-500">/ {safeTotal}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Mines Hidden</div>
            <div className="font-mono tabular-nums text-lg font-bold text-rose-400">{mineCount}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Live Multiplier</div>
            <div className="font-mono tabular-nums text-lg font-bold text-amber-400">
              {currentMultiplier.toFixed(2)}×
            </div>
          </div>
        </div>

        <div
          role="grid"
          aria-label="5 by 5 Mines grid"
          className="grid grid-cols-5 gap-2.5 sm:gap-3 max-w-md mx-auto"
        >
          {Array.from({ length: 25 }, (_, idx) => {
            const isSafeRevealed = revealed.includes(idx);
            const isMine = mines.has(idx);
            const isHitMine = hitMineIndex === idx;
            const showUnpicked = isBoardRevealed && !isSafeRevealed;

            let tileStyle =
              'bg-gradient-to-b from-[#2a344b] to-[#171d2c] border-white/15 hover:from-[#323e59] hover:border-emerald-400/55 shadow-[0_6px_0_#0b0e16,inset_0_1px_1px_rgba(255,255,255,0.2)] active:translate-y-0.5 text-slate-300';

            if (isSafeRevealed) {
              tileStyle =
                'bg-[#081511] border-emerald-400/75 shadow-[0_0_18px_rgba(16,185,129,0.45),inset_0_2px_6px_rgba(0,0,0,0.85)] translate-y-0.5';
            } else if (isHitMine) {
              tileStyle =
                'bg-[#1e080c] border-rose-500 shadow-[0_0_22px_rgba(244,63,94,0.6),inset_0_2px_8px_rgba(0,0,0,0.9)] translate-y-0.5';
            } else if (showUnpicked && isMine) {
              tileStyle = 'bg-[#120b10] border-rose-500/40 opacity-80';
            } else if (showUnpicked && !isMine) {
              tileStyle = 'bg-[#090e15] border-emerald-500/25 opacity-55';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={phase !== 'ACTIVE' || isSafeRevealed}
                onClick={() => handleTileClick(idx)}
                aria-label={`Tile ${idx + 1}${isSafeRevealed ? ' safe gem' : isHitMine ? ' mine hit' : ''}`}
                className={`aspect-square min-h-[54px] rounded-xl border overflow-hidden p-1 flex items-center justify-center transition-all duration-150 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${tileStyle}`}
              >
                {isSafeRevealed || (showUnpicked && !isMine) ? (
                  <img
                    src={mineGemImg}
                    alt="Emerald Gem"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-lg"
                  />
                ) : isHitMine || (showUnpicked && isMine) ? (
                  <img
                    src={mineBombImg}
                    alt="Naval Mine"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-lg"
                  />
                ) : (
                  <span className="w-3 h-3 rounded-full bg-white/15 shadow-inner" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Next Multiplier Progression</span>
            {phase === 'ACTIVE' && gemsRevealed < safeTotal && (
              <span className="font-mono tabular-nums text-emerald-300">
                Next Safe Tile: {nextMultiplier.toFixed(2)}× ({formatRupees(nextPayout)})
              </span>
            )}
          </div>
          <div className="grid grid-cols-5 gap-2">
            {multiplierSteps.map((step) => {
              const isCurrent = phase === 'ACTIVE' && step.hits === gemsRevealed;
              return (
                <div
                  key={step.hits}
                  className={`rounded-lg border px-2 py-2 text-center font-mono tabular-nums ${
                    isCurrent
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#0B0F17] border-white/10 text-slate-300'
                  }`}
                >
                  <div className="text-xs font-bold">{step.mult.toFixed(2)}×</div>
                  <div className="text-[10px] text-slate-400">{step.hits} hits</div>
                </div>
              );
            })}
          </div>
        </div>

        {(phase === 'WON' || phase === 'BUSTED') && (
          <div
            role="status"
            className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
              phase === 'WON'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
            }`}
          >
            <div>
              <div className="text-sm font-semibold">
                {phase === 'WON' ? `Cashed Out @ ${currentMultiplier.toFixed(2)}×` : 'Mine Triggered — Round Ended'}
              </div>
              <div className="text-xs opacity-80">
                {phase === 'WON'
                  ? `Revealed ${gemsRevealed} safe ${gemsRevealed === 1 ? 'gem' : 'gems'} (${remainingGems} unopened)`
                  : `Lost stake of ${formatRupees(activeStake)}`}
              </div>
            </div>
            <div className="font-mono tabular-nums text-base font-bold">
              {phase === 'WON' ? `+${formatRupees(currentPayout)}` : `-${formatRupees(activeStake)}`}
            </div>
          </div>
        )}
      </div>

      {/* Right: Unified Sky Aviator Betting Panel */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl bg-[#161922] border border-white/10 p-4 space-y-3.5">
          {/* Aviator Bet | Auto Switch Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-400">Mines Stake</span>
            <div className="inline-flex rounded-full bg-[#0b0e14] border border-white/10 p-0.5">
              {(['bet', 'auto'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={phase === 'ACTIVE'}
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

          {/* Aviator Left Stepper/Chips + Right Green Bet / Amber Cash Out Button */}
          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <div className="col-span-6 space-y-1.5">
              <div className="h-9 rounded-full bg-[#0b0e14] border border-white/10 px-1.5 flex items-center justify-between">
                <button
                  type="button"
                  disabled={phase === 'ACTIVE' || isLocked || stake <= 10}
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
                  disabled={phase === 'ACTIVE' || isLocked}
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
                    disabled={phase === 'ACTIVE' || isLocked || balance < chip}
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
              {phase === 'ACTIVE' ? (
                <button
                  type="button"
                  disabled={gemsRevealed < 1 || isLocked}
                  onClick={() => finishCashOut(gemsRevealed, activeStake, mineCount)}
                  className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-sm leading-tight flex flex-col items-center justify-center transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <span className="text-[11px] uppercase">
                    {gemsRevealed < 1 ? 'Pick 1 Gem' : 'Cash Out'}
                  </span>
                  <span className="tabular-nums">
                    {gemsRevealed < 1 ? `${currentMultiplier.toFixed(2)}×` : formatRupees(currentPayout)}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={handleStartRound}
                  className="w-full rounded-2xl bg-[#28a745] hover:bg-[#22c55e] text-white font-display font-black text-sm leading-tight flex flex-col items-center justify-center transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <span className="text-xs uppercase">{betTab === 'auto' ? 'Auto Bet' : 'Bet'}</span>
                  <span className="tabular-nums">{formatRupees(stake)}</span>
                </button>
              )}
            </div>
          </div>

          {/* Auto Target Gems Row when Auto Tab is Selected */}
          {betTab === 'auto' && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
              <label htmlFor="mines-auto-gems" className="text-slate-300 font-semibold">
                Auto Safe Picks
              </label>
              <select
                id="mines-auto-gems"
                disabled={phase === 'ACTIVE'}
                value={autoTargetGems}
                onChange={(e) => setAutoTargetGems(Number(e.target.value))}
                className="h-7 px-2.5 rounded-lg bg-[#0b0e14] border border-white/10 font-mono text-xs text-white"
              >
                {[1, 2, 3, 4, 5, 7, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} Gems ({calculateMinesMultiplier(mineCount, Math.min(n, 25 - mineCount)).toFixed(2)}×)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Mine Count Selector */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mine-count-select" className="font-medium text-slate-300">
                Mine Count (1–24)
              </label>
              <span className="font-mono tabular-nums text-slate-400">
                {mineCount} Mines · {25 - mineCount} Gems
              </span>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {MINE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={phase === 'ACTIVE'}
                  onClick={() => {
                    soundFx.click();
                    setMineCount(preset);
                  }}
                  className={`h-8 rounded-lg border font-mono text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                    mineCount === preset
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#0B0F17] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {preset}
                </button>
              ))}
              <select
                id="mine-count-select"
                disabled={phase === 'ACTIVE'}
                value={mineCount}
                onChange={(e) => setMineCount(Number(e.target.value))}
                aria-label="Custom mine count"
                className="h-8 rounded-lg bg-[#0B0F17] border border-white/10 text-slate-200 font-mono text-xs px-1 focus:outline-none focus:border-emerald-500 disabled:opacity-40"
              >
                {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {phase === 'ACTIVE' && (
            <button
              type="button"
              disabled={isLocked}
              onClick={handleAutopick}
              className="w-full h-10 rounded-xl bg-[#0b0e14] hover:bg-slate-800 border border-white/10 text-slate-200 font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Autopick Safe Tile</span>
            </button>
          )}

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
