import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Minus, Play, Plus, ShieldAlert } from 'lucide-react';
import chickenHeroImg from '../../assets/images/chicken_3d_hero_1796646944526.jpg';
import carSedanImg from '../../assets/images/car_sedan_3d_1796646944755.jpg';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { AVIATOR_QUICK_CHIPS } from '../StakeControls';

interface ChickenRoadGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

type DifficultyId = 'easy' | 'medium' | 'hard' | 'hardcore';
type ChickenPhase = 'SETUP' | 'ACTIVE' | 'CRUSHING' | 'WON' | 'BUSTED';

interface DifficultySpec {
  id: DifficultyId;
  label: string;
  safeProbBps: number;
}

const TOTAL_LANES = 8;
const LANE_WIDTH_PX = 128;

const DIFFICULTIES: DifficultySpec[] = [
  { id: 'easy', label: 'Easy', safeProbBps: 8500 },
  { id: 'medium', label: 'Medium', safeProbBps: 7500 },
  { id: 'hard', label: 'Hard', safeProbBps: 6200 },
  { id: 'hardcore', label: 'Hardcore', safeProbBps: 4500 },
];

function laneMultiplier(safeProbBps: number, step: number): number {
  if (step <= 0) return 1.0;
  const p = safeProbBps / 10000;
  const raw = 0.96 / Math.pow(p, step);
  return Math.max(1.01, Math.floor(raw * 100) / 100);
}

const CAR_HUE_ROTATIONS = [0, 210, 35, 265, 145, 315, 25, 195];

export const ChickenRoadGame: React.FC<ChickenRoadGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<number>(100);
  const [difficulty, setDifficulty] = useState<DifficultyId>('easy');
  const [phase, setPhase] = useState<ChickenPhase>('SETUP');
  const [activeStake, setActiveStake] = useState<number>(0);
  const [currentLane, setCurrentLane] = useState<number>(0);
  const [bustedLane, setBustedLane] = useState<number | null>(null);
  const [stakeError, setStakeError] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(560);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const updateWidth = () => {
      if (viewportRef.current) {
        setViewportWidth(viewportRef.current.clientWidth || 560);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => {
      window.removeEventListener('resize', updateWidth);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const spec = useMemo(
    () => DIFFICULTIES.find((d) => d.id === difficulty) || DIFFICULTIES[0],
    [difficulty]
  );

  const laneMultipliers = useMemo(
    () => Array.from({ length: TOTAL_LANES }, (_, idx) => laneMultiplier(spec.safeProbBps, idx + 1)),
    [spec.safeProbBps]
  );

  const currentMult = currentLane > 0 ? laneMultipliers[currentLane - 1] : 1.0;
  const nextMult = currentLane < TOTAL_LANES ? laneMultipliers[currentLane] : currentMult;
  const currentPayout = Math.round(activeStake * currentMult * 100) / 100;

  const totalTrackWidth = (TOTAL_LANES + 1) * LANE_WIDTH_PX;
  const chickenCenterX = currentLane * LANE_WIDTH_PX + LANE_WIDTH_PX / 2;
  const maxScroll = Math.max(0, totalTrackWidth - viewportWidth);
  const cameraOffset = Math.min(maxScroll, Math.max(0, chickenCenterX - viewportWidth * 0.42));

  const adjustStake = (nextVal: number) => {
    if (phase === 'ACTIVE' || phase === 'CRUSHING') return;
    soundFx.click();
    setStakeError(null);
    setStake(Math.max(10, Math.min(20000, Math.round(nextVal))));
  };

  const handleStart = () => {
    if (phase === 'ACTIVE' || phase === 'CRUSHING') return;
    setStakeError(null);

    const res = walletService.placeStake(stake);
    if (!res.ok) {
      setStakeError(res.error || 'Insufficient balance.');
      return;
    }

    soundFx.click();
    setActiveStake(res.stake);
    setCurrentLane(0);
    setBustedLane(null);
    setPhase('ACTIVE');
  };

  const completeCashOut = (laneReached: number) => {
    if (laneReached < 1) return;
    const mult = laneMultipliers[laneReached - 1];
    const payout = Math.round(activeStake * mult * 100) / 100;

    walletService.creditPayout(payout);
    walletService.recordHistory({
      type: 'game',
      game: 'Chicken Road',
      stake: activeStake,
      multiplier: mult,
      payout,
      summary: `${spec.label} · Crossed ${laneReached}/${TOTAL_LANES} lanes @ ${mult.toFixed(2)}×`,
    });

    soundFx.cashOut();
    setPhase('WON');
  };

  const handleStepForward = () => {
    if (phase !== 'ACTIVE' || currentLane >= TOTAL_LANES) return;
    const targetLane = currentLane + 1;
    const roll = cryptoInt(10000);
    const isSafe = roll < spec.safeProbBps;

    if (!isSafe) {
      setCurrentLane(targetLane);
      setBustedLane(targetLane);
      setPhase('CRUSHING');
      soundFx.crash();

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setPhase('BUSTED');
        walletService.recordHistory({
          type: 'game',
          game: 'Chicken Road',
          stake: activeStake,
          multiplier: 0,
          payout: 0,
          summary: `${spec.label} · Crushed on Lane ${targetLane}`,
        });
      }, 440);
      return;
    }

    setCurrentLane(targetLane);
    soundFx.gem(targetLane);

    if (targetLane === TOTAL_LANES) {
      completeCashOut(targetLane);
    }
  };

  const handleManualCashOut = () => {
    if (phase !== 'ACTIVE' || currentLane < 1) return;
    completeCashOut(currentLane);
  };

  return (
    <div className="space-y-4">
      {/* Top Status Strip */}
      <div className="grid grid-cols-3 gap-3 bg-[#121826] border border-white/10 rounded-xl p-3.5">
        <div>
          <div className="text-[11px] text-slate-400">Difficulty</div>
          <div className="font-display text-sm font-bold text-amber-300">{spec.label}</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Lane</div>
          <div className="font-display tabular-nums text-sm font-bold text-slate-100">
            {currentLane} / {TOTAL_LANES}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-400">Multiplier</div>
          <div className="font-display tabular-nums text-sm font-bold text-emerald-400">{currentMult.toFixed(2)}×</div>
        </div>
      </div>

      {/* Single-Line Camera-Tracked 3D Asphalt Highway Viewport */}
      <div
        ref={viewportRef}
        className="relative rounded-2xl border border-white/15 overflow-hidden h-[265px] select-none shadow-[inset_0_8px_24px_rgba(0,0,0,0.65)]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.06) 0%, transparent 65%), linear-gradient(180deg, #272b33 0%, #3a404c 50%, #242830 100%)',
        }}
      >
        <div
          className="flex flex-nowrap h-full transition-transform duration-300 ease-out"
          style={{
            width: `${totalTrackWidth}px`,
            transform: `translateX(-${cameraOffset}px)`,
          }}
        >
          {/* Start Stone Curb */}
          <div
            style={{ width: `${LANE_WIDTH_PX}px` }}
            className="shrink-0 h-full bg-gradient-to-b from-[#64748b] via-[#475569] to-[#334155] border-r-4 border-amber-400/80 p-3 flex flex-col items-center justify-between shadow-inner"
          >
            <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-slate-100">
              Start
            </span>
            <div className="my-auto">
              {currentLane === 0 ? (
                <Chicken3DCutout state="idle" />
              ) : (
                <span className="text-xs font-display font-bold text-white/70">Curb</span>
              )}
            </div>
            <span className="text-[11px] font-display font-bold text-white/90">1.00×</span>
          </div>

          {/* 8 Single-Line Realistic Asphalt Lanes */}
          {laneMultipliers.map((mult, idx) => {
            const laneNum = idx + 1;
            const isChickenHere = currentLane === laneNum;
            const isPassed = currentLane > laneNum && bustedLane !== laneNum;
            const isHit = bustedLane === laneNum;
            const isNext = phase === 'ACTIVE' && currentLane + 1 === laneNum;
            const hueDeg = CAR_HUE_ROTATIONS[idx % CAR_HUE_ROTATIONS.length];

            return (
              <div
                key={laneNum}
                style={{ width: `${LANE_WIDTH_PX}px` }}
                className={`relative shrink-0 h-full border-r-2 border-dashed border-white/30 px-2 py-3 flex flex-col items-center justify-between transition-colors ${
                  isHit ? 'bg-[#3b151e]/85' : isNext ? 'bg-white/[0.04]' : 'bg-transparent'
                }`}
              >
                {/* Realistic 3D Oncoming Sedan Car */}
                <div className="relative h-20 w-full flex items-start justify-center z-20 pointer-events-none">
                  <div className={isHit ? 'animate-car-rush' : ''}>
                    <div className="relative w-14 h-20 rounded-xl overflow-hidden shadow-[0_12px_20px_rgba(0,0,0,0.7)] border border-white/15">
                      <img
                        src={carSedanImg}
                        alt=""
                        referrerPolicy="no-referrer"
                        style={{ filter: `hue-rotate(${hueDeg}deg) saturate(1.15)` }}
                        className="w-full h-full object-cover scale-125"
                      />
                    </div>
                  </div>
                </div>

                {/* Skid Marks + Red Crush Impact */}
                {isHit && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
                    <div className="w-10 h-44 bg-gradient-to-b from-black/75 via-rose-950/60 to-black/75 rounded-full blur-[1px]" />
                  </div>
                )}

                {/* 3D Metallic Manhole Pad or 3D Chicken */}
                <div className="relative z-10 my-auto flex flex-col items-center justify-center">
                  {isChickenHere ? (
                    <Chicken3DCutout state={isHit ? 'crushed' : 'idle'} />
                  ) : (
                    <div
                      className={`w-[68px] h-[68px] rounded-full flex items-center justify-center font-display tabular-nums text-xs font-black transition-all ${
                        isPassed
                          ? 'bg-gradient-to-b from-emerald-500 to-emerald-800 border-2 border-emerald-300 text-white shadow-[0_6px_14px_rgba(16,185,129,0.5),inset_0_2px_4px_rgba(255,255,255,0.4)]'
                          : isNext
                          ? 'bg-gradient-to-b from-amber-400/35 to-amber-700/50 border-2 border-amber-300 text-amber-100 shadow-[0_6px_14px_rgba(245,158,11,0.35),inset_0_2px_4px_rgba(255,255,255,0.3)]'
                          : 'bg-gradient-to-b from-[#49505e] to-[#232730] border-4 border-[#5b6374] text-slate-100 shadow-[0_6px_12px_rgba(0,0,0,0.6),inset_0_3px_6px_rgba(255,255,255,0.16)]'
                      }`}
                    >
                      {mult >= 100 ? `${Math.round(mult)}×` : `${mult.toFixed(2)}×`}
                    </div>
                  )}
                </div>

                <span className="text-[11px] font-display font-semibold text-slate-300">Lane {laneNum}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Round Result Banner */}
      {(phase === 'WON' || phase === 'BUSTED') && (
        <div
          role="status"
          className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
            phase === 'WON'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {phase === 'WON' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" aria-hidden="true" />
            )}
            <div>
              <div className="text-sm font-bold">
                {phase === 'WON'
                  ? `Cashed Out on Lane ${currentLane} (${currentMult.toFixed(2)}×)`
                  : `Crushed on Lane ${bustedLane}`}
              </div>
              <div className="text-xs opacity-80">
                {phase === 'WON' ? 'Winnings credited' : `Stake lost: ${formatRupees(activeStake)}`}
              </div>
            </div>
          </div>
          <div className="font-display tabular-nums text-base font-black">
            {phase === 'WON' ? `+${formatRupees(currentPayout)}` : `-${formatRupees(activeStake)}`}
          </div>
        </div>
      )}

      {stakeError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between">
          <span>{stakeError}</span>
          {onGoToRefer && (
            <button type="button" onClick={onGoToRefer} className="underline font-bold cursor-pointer">
              Get Bonus
            </button>
          )}
        </div>
      )}

      {/* Unified Aviator-Style Compact Bottom Control Bar */}
      <div className="bg-[#161922] border border-white/10 rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
        <div className="md:col-span-7 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-5">
              <div className="h-9 rounded-full bg-[#0b0e14] border border-white/10 px-1.5 flex items-center justify-between">
                <button
                  type="button"
                  disabled={phase === 'ACTIVE' || phase === 'CRUSHING' || stake <= 10}
                  onClick={() => adjustStake(stake - 10)}
                  aria-label="Decrease stake"
                  className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-display tabular-nums text-xs font-extrabold text-white">
                  {formatRupees(stake)}
                </span>
                <button
                  type="button"
                  disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
                  onClick={() => adjustStake(stake + 10)}
                  aria-label="Increase stake"
                  className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-7 grid grid-cols-4 gap-1.5">
              {AVIATOR_QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={phase === 'ACTIVE' || phase === 'CRUSHING' || balance < chip}
                  onClick={() => adjustStake(chip)}
                  className={`h-8 rounded-full font-display tabular-nums text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                    stake === chip
                      ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/45'
                      : 'bg-[#0b0e14] text-slate-300 border border-white/10 hover:border-white/25'
                  }`}
                >
                  {chip.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                type="button"
                disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
                onClick={() => {
                  soundFx.click();
                  setDifficulty(d.id);
                }}
                className={`h-8 rounded-full border text-xs font-display font-bold transition-colors cursor-pointer disabled:opacity-45 ${
                  difficulty === d.id
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-[#0B0F17] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Play / Step / Cash Out */}
        <div className="md:col-span-5 flex flex-col gap-2">
          {phase === 'ACTIVE' || phase === 'CRUSHING' ? (
            <>
              <button
                type="button"
                disabled={phase === 'CRUSHING' || currentLane >= TOTAL_LANES}
                onClick={handleStepForward}
                className="w-full h-12 rounded-2xl bg-[#28a745] hover:bg-[#22c55e] text-white font-display font-black text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <span>Go Lane {currentLane + 1} ({nextMult.toFixed(2)}×)</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={phase === 'CRUSHING' || currentLane < 1}
                onClick={handleManualCashOut}
                className="w-full h-10 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-xs transition-colors disabled:opacity-40 cursor-pointer"
              >
                {currentLane < 1
                  ? 'Cross Lane 1 to Cash Out'
                  : `Cash Out · ${formatRupees(currentPayout)}`}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              className="w-full h-14 rounded-2xl bg-[#28a745] hover:bg-[#22c55e] text-white font-display font-black text-sm uppercase leading-tight flex flex-col items-center justify-center transition-colors active:scale-[0.99] cursor-pointer shadow-sm"
            >
              <span className="flex items-center gap-1.5">
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{phase === 'SETUP' ? 'Bet & Cross' : 'Bet Again'}</span>
              </span>
              <span className="tabular-nums text-xs opacity-95">{formatRupees(stake)}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const Chicken3DCutout: React.FC<{ state: 'idle' | 'crushed' }> = ({ state }) => (
  <div className={state === 'crushed' ? 'animate-chicken-squash relative' : 'relative'}>
    <div
      className={`w-16 h-16 rounded-full overflow-hidden border-2 shadow-[0_10px_22px_rgba(0,0,0,0.65)] transition-transform ${
        state === 'crushed' ? 'border-rose-500 brightness-75' : 'border-amber-200/75'
      }`}
    >
      <img
        src={chickenHeroImg}
        alt="3D Chicken"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover scale-110"
      />
    </div>
  </div>
);
