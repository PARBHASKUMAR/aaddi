import React, { useMemo, useState } from 'react';
import { Bomb, Gem, HelpCircle, Sparkles } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatCredits } from '../../types/arena';
import { cryptoInt, cryptoShuffle } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { StakeControls } from '../StakeControls';

interface MinesGameProps {
  balance: number;
  onGoToRedeem?: () => void;
}

type MinesPhase = 'SETUP' | 'ACTIVE' | 'WON' | 'BUSTED';

/**
 * Combinatorial Mines multiplier with transparent 2% house edge:
 * M(k) = 0.98 * product_{i=0..k-1} ((25 - i) / (25 - mineCount - i))
 */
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

export const MinesGame: React.FC<MinesGameProps> = ({ balance, onGoToRedeem }) => {
  const [stake, setStake] = useState<string>('100');
  const [mineCount, setMineCount] = useState<number>(3);
  const [phase, setPhase] = useState<MinesPhase>('SETUP');
  const [activeStake, setActiveStake] = useState<number>(0);
  const [mines, setMines] = useState<Set<number>>(new Set());
  const [revealed, setRevealed] = useState<number[]>([]);
  const [hitMineIndex, setHitMineIndex] = useState<number | null>(null);
  const [stakeError, setStakeError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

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

  const handleStartRound = () => {
    if (isLocked || phase === 'ACTIVE') return;
    setIsLocked(true);
    setStakeError(null);

    const res = walletService.placeStake(Number(stake));
    if (!res.ok) {
      setStakeError(res.error || 'Invalid stake');
      setIsLocked(false);
      return;
    }

    soundFx.click();
    setActiveStake(res.stake);
    setMines(generateMineSet(mineCount));
    setRevealed([]);
    setHitMineIndex(null);
    setPhase('ACTIVE');
    window.setTimeout(() => setIsLocked(false), 150);
  };

  const finishCashOut = (finalRevealedCount: number) => {
    if (isLocked || phase !== 'ACTIVE' || finalRevealedCount < 1) return;
    setIsLocked(true);

    const finalMult = calculateMinesMultiplier(mineCount, finalRevealedCount);
    const payout = Math.round(activeStake * finalMult * 100) / 100;

    walletService.creditPayout(payout);
    walletService.recordHistory({
      type: 'game',
      game: 'Mines',
      stake: activeStake,
      multiplier: finalMult,
      payout,
      summary: `${mineCount} mines · Cashed out after ${finalRevealedCount} safe ${
        finalRevealedCount === 1 ? 'gem' : 'gems'
      } (${finalMult.toFixed(2)}×)`,
    });

    soundFx.cashOut();
    setPhase('WON');
    window.setTimeout(() => setIsLocked(false), 180);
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

      window.setTimeout(() => setIsLocked(false), 200);
      return;
    }

    const nextRevealed = [...revealed, index];
    setRevealed(nextRevealed);
    soundFx.gem(nextRevealed.length);

    if (nextRevealed.length === safeTotal) {
      finishCashOut(nextRevealed.length);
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: 5x5 Interactive Grid & Telemetry */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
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
              'bg-[#1A2234] border-white/10 hover:bg-[#222d44] hover:border-emerald-500/40 text-slate-400';

            if (isSafeRevealed) {
              tileStyle = 'bg-emerald-500/15 border-emerald-500/60 text-emerald-400 scale-[0.98]';
            } else if (isHitMine) {
              tileStyle = 'bg-rose-500/25 border-rose-500 text-rose-400';
            } else if (showUnpicked && isMine) {
              tileStyle = 'bg-rose-500/10 border-rose-500/35 text-rose-400/80 opacity-80';
            } else if (showUnpicked && !isMine) {
              tileStyle = 'bg-[#0B0F17] border-white/10 text-emerald-400/40 opacity-60';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={phase !== 'ACTIVE' || isSafeRevealed}
                onClick={() => handleTileClick(idx)}
                aria-label={`Tile ${idx + 1}${isSafeRevealed ? ' safe gem' : isHitMine ? ' mine hit' : ''}`}
                className={`aspect-square min-h-[52px] rounded-xl border flex items-center justify-center transition-all duration-150 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${tileStyle}`}
              >
                {isSafeRevealed ? (
                  <Gem className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-400 drop-shadow" aria-hidden="true" />
                ) : isHitMine || (showUnpicked && isMine) ? (
                  <Bomb className="w-6 h-6 sm:w-7 sm:h-7 text-rose-400" aria-hidden="true" />
                ) : showUnpicked ? (
                  <Gem className="w-5 h-5 text-emerald-400/40" aria-hidden="true" />
                ) : (
                  <span className="font-mono text-sm font-semibold opacity-50">?</span>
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
                Next Safe Tile: {nextMultiplier.toFixed(2)}× ({formatCredits(nextPayout)})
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
                {phase === 'WON'
                  ? `Cashed Out @ ${currentMultiplier.toFixed(2)}×`
                  : 'Mine Triggered — Round Ended'}
              </div>
              <div className="text-xs opacity-80">
                {phase === 'WON'
                  ? `Revealed ${gemsRevealed} safe ${gemsRevealed === 1 ? 'gem' : 'gems'} (${remainingGems} unopened)`
                  : `Lost stake of ${formatCredits(activeStake)}`}
              </div>
            </div>
            <div className="font-mono tabular-nums text-base font-bold">
              {phase === 'WON' ? `+${formatCredits(currentPayout)}` : `-${formatCredits(activeStake)}`}
            </div>
          </div>
        )}
      </div>

      {/* Right: Stake, Mine Count, Action & Rules */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          <StakeControls
            stake={stake}
            onStakeChange={setStake}
            balance={balance}
            disabled={phase === 'ACTIVE' || isLocked}
            error={stakeError}
            onGoToRedeem={onGoToRedeem}
          />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mine-count-select" className="font-medium text-slate-300">
                Mine Count (1–24)
              </label>
              <span className="font-mono tabular-nums text-slate-400">
                {mineCount} Mines · {25 - mineCount} Gems
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {MINE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={phase === 'ACTIVE'}
                  onClick={() => {
                    soundFx.click();
                    setMineCount(preset);
                  }}
                  className={`h-10 rounded-xl border font-mono text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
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
                className="h-10 rounded-xl bg-[#0B0F17] border border-white/10 text-slate-200 font-mono text-xs px-1.5 focus:outline-none focus:border-emerald-500 disabled:opacity-40"
              >
                {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {phase === 'ACTIVE' ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={gemsRevealed < 1 || isLocked}
                onClick={() => finishCashOut(gemsRevealed)}
                className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {gemsRevealed < 1
                  ? 'Reveal at least 1 gem to Cash Out'
                  : `Cash Out · ${formatCredits(currentPayout)} (${currentMultiplier.toFixed(2)}×)`}
              </button>

              <button
                type="button"
                disabled={isLocked}
                onClick={handleAutopick}
                className="w-full h-11 rounded-xl bg-[#1A2234] hover:bg-slate-800 border border-white/10 text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Autopick Safe Tile</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isLocked}
              onClick={handleStartRound}
              className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {phase === 'SETUP' ? 'Start Mines Round' : 'Play Again'}
            </button>
          )}
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <HelpCircle className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Mines Combinatorial Math</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Each round shuffles {mineCount} mines across 25 tiles using Fisher-Yates with <span className="font-mono text-slate-200">crypto.getRandomValues()</span>. Every safe gem raises your multiplier by:
          </p>
          <div className="rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 font-mono text-[11px] text-emerald-300">
            Multiplier(k) = 0.98 ÷ ∏ [(25 − Mines − i) ÷ (25 − i)]
          </div>
          <p className="text-xs text-slate-500">
            Cash out anytime after 1 gem, or clear all {safeTotal} gems for an automatic maximum payout.
          </p>
        </div>
      </div>
    </div>
  );
};
