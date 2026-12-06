import React, { useMemo, useState } from 'react';
import { Dices, HelpCircle } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatCredits } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { StakeControls } from '../StakeControls';

interface DiceGameProps {
  balance: number;
  onGoToRedeem?: () => void;
}

type RollDirection = 'over' | 'under';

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

export const DiceGame: React.FC<DiceGameProps> = ({ balance, onGoToRedeem }) => {
  const [stake, setStake] = useState<string>('100');
  const [target, setTarget] = useState<number>(50);
  const [direction, setDirection] = useState<RollDirection>('over');
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [displayRoll, setDisplayRoll] = useState<number>(50.0);
  const [lastResult, setLastResult] = useState<DiceRollResult | null>(null);
  const [recentRolls, setRecentRolls] = useState<DiceRollResult[]>([]);
  const [stakeError, setStakeError] = useState<string | null>(null);

  const winChance = useMemo(() => (direction === 'over' ? 100 - target : target), [direction, target]);
  const multiplier = useMemo(() => Math.round((98 / winChance) * 100) / 100, [winChance]);
  const potentialPayout = useMemo(
    () => Math.round((Number(stake) || 0) * multiplier * 100) / 100,
    [stake, multiplier]
  );

  const handleRoll = () => {
    if (isRolling) return;
    setStakeError(null);

    const res = walletService.placeStake(Number(stake));
    if (!res.ok) {
      setStakeError(res.error || 'Invalid stake');
      return;
    }

    setIsRolling(true);
    soundFx.diceRoll();

    const finalRoll = rollCryptoDice();
    const won = direction === 'over' ? finalRoll > target : finalRoll < target;
    const payout = won ? Math.round(res.stake * multiplier * 100) / 100 : 0;

    const animStart = performance.now();
    const animDuration = 280;

    const animateStep = (now: number) => {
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
    };

    requestAnimationFrame(animateStep);
  };

  const trackGradient =
    direction === 'under'
      ? `linear-gradient(to right, #10b981 0%, #10b981 ${target}%, #1e293b ${target}%, #1e293b 100%)`
      : `linear-gradient(to right, #1e293b 0%, #1e293b ${target}%, #10b981 ${target}%, #10b981 100%)`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Roll Display & Target Slider */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-400">Recent Dice Rolls</div>
          {recentRolls.length === 0 ? (
            <p className="text-xs text-slate-500">Roll the dice to track your recent outcomes here.</p>
          ) : (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {recentRolls.map((r, i) => (
                <span
                  key={`${r.roll}-${i}`}
                  className={`px-2.5 py-1 rounded-lg font-mono tabular-nums text-xs font-semibold border shrink-0 ${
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
        </div>

        <div className="rounded-2xl bg-[#0B0F17] border border-white/10 p-6 text-center space-y-2">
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
                ? `Won +${formatCredits(lastResult.payout)} (${lastResult.multiplier.toFixed(2)}×)`
                : `Missed target · Lost ${formatCredits(lastResult.stake)}`}
            </div>
          )}
        </div>

        <div className="space-y-4">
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
              disabled={isRolling}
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

        <div className="grid grid-cols-3 gap-3 bg-[#0B0F17] border border-white/10 rounded-xl p-4">
          <div>
            <div className="text-[11px] text-slate-400">Win Chance</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-100">{winChance}%</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Multiplier</div>
            <div className="font-mono tabular-nums text-lg font-bold text-emerald-400">{multiplier.toFixed(2)}×</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Target Payout</div>
            <div className="font-mono tabular-nums text-lg font-bold text-amber-400">
              {formatCredits(potentialPayout)}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Mode Toggle, Stake & Rules */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">Direction</div>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#0B0F17] border border-white/10 rounded-xl">
              {(
                [
                  { id: 'over', label: `Roll Over ${target}` },
                  { id: 'under', label: `Roll Under ${target}` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isRolling}
                  onClick={() => {
                    soundFx.click();
                    setDirection(opt.id);
                  }}
                  className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    direction === opt.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <StakeControls
            stake={stake}
            onStakeChange={setStake}
            balance={balance}
            disabled={isRolling}
            error={stakeError}
            onGoToRedeem={onGoToRedeem}
          />

          <button
            type="button"
            disabled={isRolling}
            onClick={handleRoll}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            <Dices className="w-4 h-4" aria-hidden="true" />
            <span>{isRolling ? 'Rolling...' : `Roll Dice (${multiplier.toFixed(2)}×)`}</span>
          </button>
        </div>

        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <HelpCircle className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Dice Payout Formula</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Rolls draw uniformly from 0.00 to 100.00 via <span className="font-mono text-slate-200">crypto.getRandomValues()</span>. Payout scales dynamically with your chosen target:
          </p>
          <div className="rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 font-mono text-[11px] text-emerald-300">
            Multiplier = 98 ÷ WinChance(%)
          </div>
          <p className="text-xs text-slate-500">
            For example, Roll Over 50 gives a 50% win chance and a 1.96× multiplier; Roll Under 10 gives 10% and 9.80×.
          </p>
        </div>
      </div>
    </div>
  );
};
