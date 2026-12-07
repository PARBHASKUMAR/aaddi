import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Minus, Play, Plus, ShieldAlert } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';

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

const CAR_PALETTE = [
  { body: '#e11d48', roof: '#9f1239' },
  { body: '#0284c7', roof: '#075985' },
  { body: '#d97706', roof: '#92400e' },
  { body: '#7c3aed', roof: '#5b21b6' },
  { body: '#059669', roof: '#065f46' },
  { body: '#db2777', roof: '#9d174d' },
  { body: '#ea580c', roof: '#9a3412' },
  { body: '#2563eb', roof: '#1e40af' },
];

export const ChickenRoadGame: React.FC<ChickenRoadGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<number>(50);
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

  // Smooth horizontal camera pan tracking active chicken lane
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
      }, 420);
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
          <div className="text-sm font-bold text-amber-300">{spec.label}</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Lane</div>
          <div className="font-mono tabular-nums text-sm font-bold text-slate-100">
            {currentLane} / {TOTAL_LANES}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-400">Multiplier</div>
          <div className="font-mono tabular-nums text-sm font-bold text-emerald-400">{currentMult.toFixed(2)}×</div>
        </div>
      </div>

      {/* Single-Line Camera-Tracked Highway Viewport (Screenshot 3 Style) */}
      <div
        ref={viewportRef}
        className="relative rounded-2xl bg-[#3c4149] border border-white/15 overflow-hidden h-[250px] select-none shadow-inner"
      >
        <div
          className="flex flex-nowrap h-full transition-transform duration-300 ease-out"
          style={{
            width: `${totalTrackWidth}px`,
            transform: `translateX(-${cameraOffset}px)`,
          }}
        >
          {/* Start Curb */}
          <div
            style={{ width: `${LANE_WIDTH_PX}px` }}
            className="shrink-0 h-full bg-gradient-to-b from-[#64748b] to-[#475569] border-r-4 border-amber-400/70 p-3 flex flex-col items-center justify-between"
          >
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-100">Start</span>
            <div className="my-auto">
              {currentLane === 0 ? (
                <Chicken3DSprite state="idle" />
              ) : (
                <span className="text-xs font-mono text-white/70">Safe Curb</span>
              )}
            </div>
            <span className="text-[11px] font-mono font-bold text-white/85">1.00×</span>
          </div>

          {/* 8 Single-Line Asphalt Lanes */}
          {laneMultipliers.map((mult, idx) => {
            const laneNum = idx + 1;
            const isChickenHere = currentLane === laneNum;
            const isPassed = currentLane > laneNum && bustedLane !== laneNum;
            const isHit = bustedLane === laneNum;
            const isNext = phase === 'ACTIVE' && currentLane + 1 === laneNum;
            const carStyle = CAR_PALETTE[idx % CAR_PALETTE.length];

            return (
              <div
                key={laneNum}
                style={{ width: `${LANE_WIDTH_PX}px` }}
                className={`relative shrink-0 h-full border-r-2 border-dashed border-white/30 px-2 py-3 flex flex-col items-center justify-between transition-colors ${
                  isHit ? 'bg-[#3b1c24]' : isNext ? 'bg-[#3f4654]' : 'bg-[#353a42]'
                }`}
              >
                {/* Incoming / Crushing Vehicle */}
                <div className="relative h-14 w-full flex items-start justify-center z-20 pointer-events-none">
                  <div className={isHit ? 'animate-car-rush' : ''}>
                    <RealisticTopCar bodyColor={carStyle.body} roofColor={carStyle.roof} headlightsOn={isHit} />
                  </div>
                </div>

                {/* Skid Marks & Feathers When Crushed */}
                {isHit && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
                    <div className="w-8 h-36 bg-black/45 rounded-full blur-[1px]" />
                  </div>
                )}

                {/* Manhole Pad or 3D Chicken */}
                <div className="relative z-10 my-auto flex flex-col items-center justify-center">
                  {isChickenHere ? (
                    <Chicken3DSprite state={isHit ? 'crushed' : 'idle'} />
                  ) : (
                    <div
                      className={`w-16 h-16 rounded-full border-4 flex items-center justify-center font-mono tabular-nums text-xs font-black shadow-inner ${
                        isPassed
                          ? 'bg-emerald-600/35 border-emerald-400 text-emerald-200'
                          : isNext
                          ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                          : 'bg-[#2a2f36] border-[#525866] text-slate-200'
                      }`}
                    >
                      {mult >= 100 ? `${Math.round(mult)}×` : `${mult.toFixed(2)}×`}
                    </div>
                  )}
                </div>

                <span className="text-[11px] font-mono font-semibold text-slate-300">Lane {laneNum}</span>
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
          <div className="font-mono tabular-nums text-base font-black">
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

      {/* Compact Screenshot-3 Style Bottom Control Bar */}
      <div className="bg-[#121826] border border-white/10 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        {/* Left: Stake & Difficulty */}
        <div className="md:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-xl bg-[#0B0F17] border border-white/10 px-2 h-10 gap-2">
              <button
                type="button"
                disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
                onClick={() => adjustStake(stake - 10)}
                aria-label="Decrease stake"
                className="w-7 h-7 rounded-lg bg-[#1a2234] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-sm font-black text-white min-w-[72px] text-center">
                {formatRupees(stake)}
              </span>
              <button
                type="button"
                disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
                onClick={() => adjustStake(stake + 10)}
                aria-label="Increase stake"
                className="w-7 h-7 rounded-lg bg-[#1a2234] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
              onClick={() => adjustStake(stake * 0.5)}
              className="h-10 px-3 rounded-xl bg-[#0B0F17] border border-white/10 text-xs font-bold text-slate-200 hover:border-white/25 cursor-pointer disabled:opacity-40"
            >
              ×0.5
            </button>
            <button
              type="button"
              disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
              onClick={() => adjustStake(Math.min(balance || 1000, stake * 2))}
              className="h-10 px-3 rounded-xl bg-[#0B0F17] border border-white/10 text-xs font-bold text-slate-200 hover:border-white/25 cursor-pointer disabled:opacity-40"
            >
              ×2.0
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                type="button"
                disabled={phase === 'ACTIVE' || phase === 'CRUSHING'}
                onClick={() => {
                  soundFx.click();
                  setDifficulty(d.id);
                }}
                className={`h-9 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 ${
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

        {/* Right: Primary Play / Step / Cash Out */}
        <div className="md:col-span-5 flex flex-col gap-2">
          {phase === 'ACTIVE' || phase === 'CRUSHING' ? (
            <>
              <button
                type="button"
                disabled={phase === 'CRUSHING' || currentLane >= TOTAL_LANES}
                onClick={handleStepForward}
                className="w-full h-12 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <span>Go Lane {currentLane + 1} ({nextMult.toFixed(2)}×)</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={phase === 'CRUSHING' || currentLane < 1}
                onClick={handleManualCashOut}
                className="w-full h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs transition-colors disabled:opacity-40 cursor-pointer"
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
              className="w-full h-14 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] text-slate-950 font-black text-base flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              <span>{phase === 'SETUP' ? 'Play' : 'Play Again'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const Chicken3DSprite: React.FC<{ state: 'idle' | 'crushed' }> = ({ state }) => (
  <div className={state === 'crushed' ? 'animate-chicken-squash relative' : 'relative'}>
    <svg viewBox="0 0 64 64" className="w-16 h-16 drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]" aria-hidden="true">
      <defs>
        <radialGradient id="chicken3dBody" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </radialGradient>
      </defs>

      {/* Scattered feathers when crushed */}
      {state === 'crushed' && (
        <g opacity="0.9">
          <ellipse cx="10" cy="48" rx="6" ry="2.5" fill="#ffffff" transform="rotate(-24 10 48)" />
          <ellipse cx="54" cy="46" rx="6" ry="2.5" fill="#f8fafc" transform="rotate(28 54 46)" />
          <ellipse cx="32" cy="54" rx="14" ry="5" fill="#991b1b" opacity="0.45" />
        </g>
      )}

      {/* Feet */}
      <path d="M24 49 L24 57 M20 57 L27 57" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
      <path d="M39 49 L39 57 M36 57 L43 57" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />

      {/* Plump 3D Shaded Body */}
      <ellipse cx="31" cy="36" rx="17" ry="16" fill="url(#chicken3dBody)" />
      {/* Wing */}
      <ellipse cx="19" cy="37" rx="7" ry="10" fill="#cbd5e1" opacity="0.85" />

      {/* Red Comb & Wattle */}
      <path d="M24 12 C23 4, 30 4, 31 11 C33 4, 40 6, 39 14 L25 16 Z" fill="#ef4444" />
      <ellipse cx="40" cy="31" rx="3.5" ry="5" fill="#dc2626" />

      {/* Head */}
      <circle cx="33" cy="23" r="12" fill="url(#chicken3dBody)" />

      {/* Wide Comical Eyes (Screenshot 3 style) */}
      {state === 'crushed' ? (
        <>
          <path d="M28 19 L33 24 M33 19 L28 24" stroke="#991b1b" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M36 19 L41 24 M41 19 L36 24" stroke="#991b1b" strokeWidth="2.4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="30" cy="21" r="4.3" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="38" cy="21" r="4.3" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="31" cy="21" r="1.8" fill="#0f172a" />
          <circle cx="39" cy="21" r="1.8" fill="#0f172a" />
        </>
      )}

      {/* Beak */}
      <polygon points="41,24 52,27 41,30" fill="#f59e0b" stroke="#d97706" strokeWidth="0.8" />
    </svg>
  </div>
);

const RealisticTopCar: React.FC<{ bodyColor: string; roofColor: string; headlightsOn: boolean }> = ({
  bodyColor,
  roofColor,
  headlightsOn,
}) => (
  <svg viewBox="0 0 56 64" className="w-12 h-14 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]" aria-hidden="true">
    {/* Wheels */}
    <rect x="6" y="12" width="5" height="12" rx="2" fill="#0f172a" />
    <rect x="45" y="12" width="5" height="12" rx="2" fill="#0f172a" />
    <rect x="6" y="40" width="5" height="12" rx="2" fill="#0f172a" />
    <rect x="45" y="40" width="5" height="12" rx="2" fill="#0f172a" />
    {/* Metallic Body */}
    <rect x="10" y="6" width="36" height="52" rx="9" fill={bodyColor} stroke="#e2e8f0" strokeOpacity="0.35" strokeWidth="1.2" />
    {/* Windshield + Roof */}
    <rect x="14" y="16" width="28" height="24" rx="6" fill={roofColor} />
    <path d="M 15 36 L 41 36 L 39 45 L 17 45 Z" fill="#0f172a" opacity="0.85" />
    {/* Headlights facing down toward chicken */}
    <rect x="13" y="53" width="8" height="4" rx="1.5" fill="#fef08a" />
    <rect x="35" y="53" width="8" height="4" rx="1.5" fill="#fef08a" />
    {headlightsOn && (
      <g opacity="0.4">
        <polygon points="13,57 21,57 25,64 9,64" fill="#fef08a" />
        <polygon points="35,57 43,57 47,64 31,64" fill="#fef08a" />
      </g>
    )}
  </svg>
);
