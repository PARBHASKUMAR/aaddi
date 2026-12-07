import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Flame, Leaf, Minus, Plus, RotateCw, Skull, Waves, Zap } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';

interface VortexGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

type VortexSymbolId = 'fire' | 'leaf' | 'water' | 'snail' | 'skull';

interface SymbolSpec {
  id: VortexSymbolId;
  label: string;
  weightBps: number;
  color: string;
  glow: string;
}

const SYMBOLS: SymbolSpec[] = [
  { id: 'water', label: 'Wave', weightBps: 2600, color: '#0ea5e9', glow: 'rgba(14,165,233,0.55)' },
  { id: 'leaf', label: 'Leaf', weightBps: 2100, color: '#22c55e', glow: 'rgba(34,197,94,0.55)' },
  { id: 'fire', label: 'Fire', weightBps: 1500, color: '#f97316', glow: 'rgba(249,115,22,0.6)' },
  { id: 'snail', label: 'Snail', weightBps: 2200, color: '#cbd5e1', glow: 'rgba(148,163,184,0.4)' },
  { id: 'skull', label: 'Death', weightBps: 1600, color: '#ef4444', glow: 'rgba(239,68,68,0.6)' },
];

const FIRE_STEPS = [3.9, 12.5, 28, 52, 85, 133, 200, 7.7];
const LEAF_STEPS = [2.5, 7.7, 16, 27.5, 44, 10, 4.85];
const WATER_STEPS = [1.55, 4.85, 7.0, 10.0, 14.5, 3.1];

const VORTEX_POPUP_CHIPS = [10, 50, 100, 500, 1000];

function pickVortexSymbol(): SymbolSpec {
  const total = SYMBOLS.reduce((acc, s) => acc + s.weightBps, 0);
  const roll = cryptoInt(total);
  let cursor = 0;
  for (const sym of SYMBOLS) {
    cursor += sym.weightBps;
    if (roll < cursor) return sym;
  }
  return SYMBOLS[0];
}

function buildRingArc(cx: number, cy: number, rOuter: number, rInner: number, startDeg: number, endDeg: number): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + rOuter * Math.cos(toRad(startDeg));
  const y1 = cy + rOuter * Math.sin(toRad(startDeg));
  const x2 = cx + rOuter * Math.cos(toRad(endDeg));
  const y2 = cy + rOuter * Math.sin(toRad(endDeg));
  const x3 = cx + rInner * Math.cos(toRad(endDeg));
  const y3 = cy + rInner * Math.sin(toRad(endDeg));
  const x4 = cx + rInner * Math.cos(toRad(startDeg));
  const y4 = cy + rInner * Math.sin(toRad(startDeg));

  return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
}

const Center3DEmblem: React.FC<{ symbol: VortexSymbolId; isSpinning: boolean }> = ({ symbol, isSpinning }) => {
  if (isSpinning) {
    return (
      <div className="flex flex-col items-center justify-center">
        <RotateCw className="w-8 h-8 text-fuchsia-300 animate-spin drop-shadow-[0_0_12px_rgba(217,70,239,0.85)]" />
      </div>
    );
  }

  if (symbol === 'fire') {
    return (
      <div className="flex flex-col items-center justify-center">
        <div className="w-11 h-11 rounded-full bg-gradient-to-b from-amber-300 via-orange-500 to-red-700 p-0.5 shadow-[0_6px_16px_rgba(249,115,22,0.75)] flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-gradient-to-br from-orange-500 to-red-900 flex items-center justify-center">
            <Flame className="w-6 h-6 text-amber-100 drop-shadow" aria-hidden="true" />
          </div>
        </div>
        <span className="mt-0.5 text-[10px] font-display font-black uppercase tracking-wider text-orange-300">
          Fire
        </span>
      </div>
    );
  }

  if (symbol === 'leaf') {
    return (
      <div className="flex flex-col items-center justify-center">
        <div className="w-11 h-11 rounded-full bg-gradient-to-b from-lime-300 via-emerald-500 to-emerald-800 p-0.5 shadow-[0_6px_16px_rgba(34,197,94,0.7)] flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-gradient-to-br from-emerald-500 to-green-950 flex items-center justify-center">
            <Leaf className="w-6 h-6 text-emerald-100 drop-shadow" aria-hidden="true" />
          </div>
        </div>
        <span className="mt-0.5 text-[10px] font-display font-black uppercase tracking-wider text-emerald-300">
          Leaf
        </span>
      </div>
    );
  }

  if (symbol === 'water') {
    return (
      <div className="flex flex-col items-center justify-center">
        <div className="w-11 h-11 rounded-full bg-gradient-to-b from-cyan-200 via-sky-500 to-blue-800 p-0.5 shadow-[0_6px_16px_rgba(14,165,233,0.75)] flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-gradient-to-br from-sky-500 to-blue-950 flex items-center justify-center">
            <Waves className="w-6 h-6 text-cyan-100 drop-shadow" aria-hidden="true" />
          </div>
        </div>
        <span className="mt-0.5 text-[10px] font-display font-black uppercase tracking-wider text-sky-300">
          Wave
        </span>
      </div>
    );
  }

  if (symbol === 'snail') {
    return (
      <div className="flex flex-col items-center justify-center">
        <div className="w-11 h-11 rounded-full bg-gradient-to-b from-slate-200 via-slate-500 to-slate-800 p-0.5 shadow-[0_6px_16px_rgba(148,163,184,0.55)] flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-gradient-to-br from-slate-600 to-slate-900 flex items-center justify-center">
            <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow" aria-hidden="true">
              <defs>
                <radialGradient id="snailShell3d" cx="35%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="55%" stopColor="#94a3b8" />
                  <stop offset="100%" stopColor="#334155" />
                </radialGradient>
              </defs>
              <path d="M5 25 Q18 27 30 23 Q32 20 29 19 L27 14 M29 19 L32 15" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <circle cx="15" cy="17" r="8" fill="url(#snailShell3d)" stroke="#e2e8f0" strokeWidth="1" />
              <path d="M15 17 m-4 0 a 4 4 0 1 0 8 0 a 3 3 0 1 0 -6 0" fill="none" stroke="#1e293b" strokeWidth="1.6" />
            </svg>
          </div>
        </div>
        <span className="mt-0.5 text-[10px] font-display font-black uppercase tracking-wider text-slate-200">
          Snail · Stop
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded-full bg-gradient-to-b from-rose-300 via-red-600 to-rose-950 p-0.5 shadow-[0_6px_18px_rgba(239,68,68,0.85)] flex items-center justify-center">
        <div className="w-full h-full rounded-full bg-gradient-to-br from-red-700 to-black flex items-center justify-center">
          <Skull className="w-6 h-6 text-rose-100 drop-shadow" aria-hidden="true" />
        </div>
      </div>
      <span className="mt-0.5 text-[10px] font-display font-black uppercase tracking-wider text-rose-300">
        Death · Reset
      </span>
    </div>
  );
};

export const VortexGame: React.FC<VortexGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<number>(100);
  const [turboMode, setTurboMode] = useState<boolean>(false);
  const [chipPopupOpen, setChipPopupOpen] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [fireStep, setFireStep] = useState<number>(0);
  const [leafStep, setLeafStep] = useState<number>(0);
  const [waterStep, setWaterStep] = useState<number>(0);

  const [potAmount, setPotAmount] = useState<number>(0);
  const [totalBetInRun, setTotalBetInRun] = useState<number>(0);
  const [partPaidOut, setPartPaidOut] = useState<number>(0);
  const [coreRotation, setCoreRotation] = useState<number>(0);
  const [centerSymbol, setCenterSymbol] = useState<VortexSymbolId | null>(null);
  const [lastOutcome, setLastOutcome] = useState<{
    symbol: VortexSymbolId;
    label: string;
    detail: string;
    multText?: string;
  } | null>(null);

  const mountedRef = useRef(true);
  const timerRef = useRef<number | null>(null);
  const holdActiveRef = useRef(false);
  const holdLoopTimerRef = useRef<number | null>(null);
  const chipMenuRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef({
    stake,
    turboMode,
    isSpinning,
    fireStep,
    leafStep,
    waterStep,
    potAmount,
    totalBetInRun,
  });
  stateRef.current = { stake, turboMode, isSpinning, fireStep, leafStep, waterStep, potAmount, totalBetInRun };

  useEffect(() => {
    mountedRef.current = true;
    const handleOutside = (e: MouseEvent) => {
      if (chipMenuRef.current && !chipMenuRef.current.contains(e.target as Node)) {
        setChipPopupOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => {
      mountedRef.current = false;
      holdActiveRef.current = false;
      window.removeEventListener('mousedown', handleOutside);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (holdLoopTimerRef.current !== null) window.clearTimeout(holdLoopTimerRef.current);
    };
  }, []);

  const spinDurationMs = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 140;
    }
    return turboMode ? 440 : 880;
  }, [turboMode]);

  const adjustStake = (nextVal: number) => {
    if (isSpinning) return;
    soundFx.click();
    setErrorMsg(null);
    setStake(Math.max(10, Math.min(20000, Math.round(nextVal))));
  };

  const triggerSingleSpin = () => {
    const snap = stateRef.current;
    if (snap.isSpinning) return;
    setErrorMsg(null);
    setChipPopupOpen(false);

    const res = walletService.placeStake(snap.stake);
    if (!res.ok) {
      holdActiveRef.current = false;
      setErrorMsg(res.error || 'Insufficient balance.');
      return;
    }

    setIsSpinning(true);
    soundFx.launch();

    const outcome = pickVortexSymbol();
    const spinTurns = snap.turboMode ? 2 : 3;
    const randomOffset = cryptoInt(360);
    setCoreRotation((prev) => prev + spinTurns * 360 + randomOffset);

    const duration =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? 140
        : snap.turboMode
        ? 440
        : 880;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!mountedRef.current) return;

      const cur = stateRef.current;
      const nextTotalBet = Math.round((cur.totalBetInRun + res.stake) * 100) / 100;
      setCenterSymbol(outcome.id);

      if (outcome.id === 'fire') {
        const nextStep = Math.min(FIRE_STEPS.length, cur.fireStep + 1);
        const mult = FIRE_STEPS[nextStep - 1];
        const added = Math.round(res.stake * mult * 100) / 100;
        const nextPot = Math.round((cur.potAmount + added) * 100) / 100;
        setFireStep(nextStep);
        setPotAmount(nextPot);
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'fire',
          label: `Fire +${mult}×`,
          multText: `+${formatRupees(added)}`,
          detail: `Fire Ring ${nextStep}/${FIRE_STEPS.length}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'leaf') {
        const nextStep = Math.min(LEAF_STEPS.length, cur.leafStep + 1);
        const mult = LEAF_STEPS[nextStep - 1];
        const added = Math.round(res.stake * mult * 100) / 100;
        const nextPot = Math.round((cur.potAmount + added) * 100) / 100;
        setLeafStep(nextStep);
        setPotAmount(nextPot);
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'leaf',
          label: `Leaf +${mult}×`,
          multText: `+${formatRupees(added)}`,
          detail: `Leaf Ring ${nextStep}/${LEAF_STEPS.length}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'water') {
        const nextStep = Math.min(WATER_STEPS.length, cur.waterStep + 1);
        const mult = WATER_STEPS[nextStep - 1];
        const added = Math.round(res.stake * mult * 100) / 100;
        const nextPot = Math.round((cur.potAmount + added) * 100) / 100;
        setWaterStep(nextStep);
        setPotAmount(nextPot);
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'water',
          label: `Wave +${mult}×`,
          multText: `+${formatRupees(added)}`,
          detail: `Wave Ring ${nextStep}/${WATER_STEPS.length}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'snail') {
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'snail',
          label: 'Snail · Frozen',
          multText: '₹0',
          detail: 'Rings paused — no gain this spin.',
        });
        soundFx.click();
      } else {
        const wipedPot = cur.potAmount;
        holdActiveRef.current = false;
        setFireStep(0);
        setLeafStep(0);
        setWaterStep(0);
        setPotAmount(0);
        setTotalBetInRun(0);
        setPartPaidOut(0);
        setLastOutcome({
          symbol: 'skull',
          label: 'Death · Game Over',
          multText: 'RESET',
          detail: wipedPot > 0 ? `Lost ${formatRupees(wipedPot)} pot. All rings reset.` : 'All rings reset to zero.',
        });
        soundFx.crash();

        walletService.recordHistory({
          type: 'game',
          game: 'Vortex Wheel',
          stake: nextTotalBet,
          multiplier: 0,
          payout: 0,
          summary: `Skull hit · All rings reset`,
        });
      }

      setIsSpinning(false);

      if (holdActiveRef.current && outcome.id !== 'skull') {
        holdLoopTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current && holdActiveRef.current) {
            triggerSingleSpin();
          }
        }, 180);
      }
    }, duration);
  };

  const handleSpinPointerDown = () => {
    holdActiveRef.current = true;
    triggerSingleSpin();
  };

  const handleSpinPointerEnd = () => {
    holdActiveRef.current = false;
    if (holdLoopTimerRef.current !== null) {
      window.clearTimeout(holdLoopTimerRef.current);
      holdLoopTimerRef.current = null;
    }
  };

  const handleCashOut = () => {
    if (isSpinning || potAmount <= 0) return;
    const payout = Math.round(potAmount * 100) / 100;
    const effectiveStake = Math.max(stake, totalBetInRun);
    const mult = effectiveStake > 0 ? Math.round((payout / effectiveStake) * 100) / 100 : 1;

    walletService.creditPayout(payout);
    walletService.recordHistory({
      type: 'game',
      game: 'Vortex Wheel',
      stake: effectiveStake,
      multiplier: mult,
      payout,
      summary: `Cashed Out Vortex · ${formatRupees(payout)}`,
    });

    soundFx.cashOut();
    setFireStep(0);
    setLeafStep(0);
    setWaterStep(0);
    setPotAmount(0);
    setTotalBetInRun(0);
    setPartPaidOut(0);
    setCenterSymbol(null);
    setLastOutcome({
      symbol: 'fire',
      label: `Cashed Out ${formatRupees(payout)}`,
      detail: 'Added to balance. Rings reset.',
    });
  };

  const handlePartPayOut = () => {
    if (isSpinning || potAmount < 2) return;
    const half = Math.round(potAmount * 0.5 * 100) / 100;
    const remaining = Math.round((potAmount - half) * 100) / 100;

    walletService.creditPayout(half);
    walletService.recordHistory({
      type: 'game',
      game: 'Vortex Wheel',
      stake: 0,
      multiplier: 1,
      payout: half,
      summary: `Part PayOut · Banked ${formatRupees(half)}`,
    });

    soundFx.redeem();
    setPotAmount(remaining);
    setPartPaidOut((prev) => Math.round((prev + half) * 100) / 100);
    setLastOutcome({
      symbol: 'leaf',
      label: `Part PayOut +${formatRupees(half)}`,
      detail: `${formatRupees(remaining)} remains active!`,
    });
  };

  // Uniform ("ek barabar") rotation timing across all 3 rings & center core
  const uniformTransition = `transform ${spinDurationMs}ms cubic-bezier(0.16, 1, 0.3, 1)`;
  const fireRot = -((fireStep * (360 / FIRE_STEPS.length)) % 360);
  const leafRot = -((leafStep * (360 / LEAF_STEPS.length)) % 360);
  const waterRot = -((waterStep * (360 / WATER_STEPS.length)) % 360);

  return (
    <div className="max-w-xl mx-auto">
      {/* Exact Vortex Screenshot Dark Metallic Stage */}
      <div className="relative rounded-3xl bg-gradient-to-b from-[#171920] via-[#12141a] to-[#0c0d12] border border-white/15 overflow-hidden px-4 sm:px-6 pt-5 pb-4 space-y-4 shadow-[0_28px_65px_rgba(0,0,0,0.75)]">
        {/* Radial Sunburst Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            background:
              'repeating-conic-gradient(from 0deg at 50% 36%, rgba(255,255,255,0.06) 0deg 9deg, transparent 9deg 20deg)',
          }}
        />

        {/* Centered Top Emblem Matching Vortex Logo */}
        <div className="relative z-10 flex flex-col items-center justify-center">
          <div className="font-display text-2xl sm:text-3xl font-black italic tracking-wider bg-gradient-to-r from-violet-400 via-fuchsia-200 to-white bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(168,85,247,0.45)]">
            VORTEX
          </div>
          <span className="text-[9px] font-display font-bold tracking-[0.26em] uppercase text-slate-400 -mt-1">
            Official Game
          </span>
        </div>

        {/* 3D Concentric Wheel with Centered Outcome Hub */}
        <div className="relative z-10 flex items-center justify-center">
          <div
            className="w-full max-w-[350px] aspect-square relative rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.85),inset_0_2px_8px_rgba(255,255,255,0.12)]"
            style={{
              background: 'radial-gradient(circle at 35% 28%, #2d313d 0%, #161820 55%, #090a0e 100%)',
            }}
          >
            <svg viewBox="0 0 360 360" className="w-full h-full" role="img" aria-label="Vortex 3D Concentric Wheel">
              <defs>
                <radialGradient id="bezel3d" cx="35%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#3c4252" />
                  <stop offset="48%" stopColor="#191c24" />
                  <stop offset="100%" stopColor="#090a0e" />
                </radialGradient>
                <linearGradient id="fireActive3d" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="50%" stopColor="#c2410c" />
                  <stop offset="100%" stopColor="#7c2d12" />
                </linearGradient>
                <linearGradient id="leafActive3d" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4ade80" />
                  <stop offset="50%" stopColor="#15803d" />
                  <stop offset="100%" stopColor="#052e16" />
                </linearGradient>
                <linearGradient id="waveActive3d" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="50%" stopColor="#0369a1" />
                  <stop offset="100%" stopColor="#082f49" />
                </linearGradient>
                <linearGradient id="ringRecess3d" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#262934" />
                  <stop offset="100%" stopColor="#12141b" />
                </linearGradient>
                <filter id="orbDrop3d" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity="0.85" />
                </filter>
              </defs>

              <circle cx="180" cy="180" r="176" fill="url(#bezel3d)" stroke="#444b5c" strokeWidth="3.5" />
              <circle cx="180" cy="180" r="170" fill="#0d0f15" stroke="#000000" strokeWidth="2" />

              {/* Outer Ring: Fire (8 slots) */}
              <g
                style={{
                  transform: `rotate(${fireRot}deg)`,
                  transformOrigin: '180px 180px',
                  transition: uniformTransition,
                }}
              >
                {FIRE_STEPS.map((mult, idx) => {
                  const slice = 360 / FIRE_STEPS.length;
                  const start = idx * slice - slice / 2;
                  const end = start + slice;
                  const active = idx < fireStep;
                  const midRad = ((start + slice / 2 - 90) * Math.PI) / 180;
                  const lx = 180 + 148 * Math.cos(midRad);
                  const ly = 180 + 148 * Math.sin(midRad);
                  return (
                    <g key={`fire-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 168, 127, start, end)}
                        fill={active ? 'url(#fireActive3d)' : 'url(#ringRecess3d)'}
                        stroke={active ? '#fdba74' : '#2e3342'}
                        strokeWidth="1.5"
                      />
                      <text
                        x={lx}
                        y={ly + 4}
                        textAnchor="middle"
                        fill={active ? '#fff7ed' : '#9ca3af'}
                        fontSize="10"
                        fontWeight="800"
                        fontFamily="DM Sans, sans-serif"
                        transform={`rotate(${start + slice / 2}, ${lx}, ${ly})`}
                      >
                        {mult}×
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Middle Ring: Leaf (7 slots) */}
              <g
                style={{
                  transform: `rotate(${leafRot}deg)`,
                  transformOrigin: '180px 180px',
                  transition: uniformTransition,
                }}
              >
                {LEAF_STEPS.map((mult, idx) => {
                  const slice = 360 / LEAF_STEPS.length;
                  const start = idx * slice - slice / 2;
                  const end = start + slice;
                  const active = idx < leafStep;
                  const midRad = ((start + slice / 2 - 90) * Math.PI) / 180;
                  const lx = 180 + 106 * Math.cos(midRad);
                  const ly = 180 + 106 * Math.sin(midRad);
                  return (
                    <g key={`leaf-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 123, 87, start, end)}
                        fill={active ? 'url(#leafActive3d)' : 'url(#ringRecess3d)'}
                        stroke={active ? '#86efac' : '#2c3140'}
                        strokeWidth="1.5"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fill={active ? '#f0fdf4' : '#9ca3af'}
                        fontSize="9.5"
                        fontWeight="800"
                        fontFamily="DM Sans, sans-serif"
                        transform={`rotate(${start + slice / 2}, ${lx}, ${ly})`}
                      >
                        {mult}×
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Inner Ring: Wave (6 slots) */}
              <g
                style={{
                  transform: `rotate(${waterRot}deg)`,
                  transformOrigin: '180px 180px',
                  transition: uniformTransition,
                }}
              >
                {WATER_STEPS.map((mult, idx) => {
                  const slice = 360 / WATER_STEPS.length;
                  const start = idx * slice - slice / 2;
                  const end = start + slice;
                  const active = idx < waterStep;
                  const midRad = ((start + slice / 2 - 90) * Math.PI) / 180;
                  const lx = 180 + 69 * Math.cos(midRad);
                  const ly = 180 + 69 * Math.sin(midRad);
                  return (
                    <g key={`wave-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 83, 52, start, end)}
                        fill={active ? 'url(#waveActive3d)' : 'url(#ringRecess3d)'}
                        stroke={active ? '#7dd3fc' : '#292e3d'}
                        strokeWidth="1.5"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fill={active ? '#f0f9ff' : '#9ca3af'}
                        fontSize="9"
                        fontWeight="800"
                        fontFamily="DM Sans, sans-serif"
                        transform={`rotate(${start + slice / 2}, ${lx}, ${ly})`}
                      >
                        {mult}×
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* 12-o'clock Element Orbs */}
              <g filter="url(#orbDrop3d)">
                <circle cx="180" cy="31" r="12" fill="#0f172a" stroke="#fb923c" strokeWidth="2.4" />
                <circle cx="180" cy="31" r="7" fill="url(#fireActive3d)" />
                <circle cx="177.5" cy="28.5" r="2" fill="#ffffff" opacity="0.7" />
              </g>

              <g filter="url(#orbDrop3d)">
                <circle cx="180" cy="74" r="11" fill="#0f172a" stroke="#4ade80" strokeWidth="2.2" />
                <circle cx="180" cy="74" r="6.2" fill="url(#leafActive3d)" />
                <circle cx="177.5" cy="71.5" r="1.8" fill="#ffffff" opacity="0.7" />
              </g>

              <g filter="url(#orbDrop3d)">
                <circle cx="180" cy="112" r="10" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
                <circle cx="180" cy="112" r="5.5" fill="url(#waveActive3d)" />
                <circle cx="178" cy="110" r="1.6" fill="#ffffff" opacity="0.7" />
              </g>

              {/* 6-o'clock Bottom Glow Rim */}
              <path d="M 155 224 A 46 46 0 0 0 205 224" fill="none" stroke="#ef4444" strokeOpacity="0.65" strokeWidth="4" strokeLinecap="round" />

              {/* Center Core Housing */}
              <circle cx="180" cy="180" r="50" fill="url(#bezel3d)" stroke="#64748b" strokeWidth="2.5" />
              <circle cx="180" cy="180" r="45" fill="#0b0d13" stroke="#1e293b" strokeWidth="2" />
              <g
                style={{
                  transform: `rotate(${coreRotation}deg)`,
                  transformOrigin: '180px 180px',
                  transition: uniformTransition,
                }}
              >
                <circle cx="180" cy="180" r="41" fill="none" stroke="#a855f7" strokeOpacity="0.4" strokeWidth="2" strokeDasharray="8 6" />
              </g>
            </svg>

            {/* Centered Live Landed Outcome Display */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[92px] h-[92px] rounded-full bg-gradient-to-b from-[#232734] to-[#0a0c12] border border-white/15 shadow-[inset_0_4px_12px_rgba(255,255,255,0.12),0_10px_25px_rgba(0,0,0,0.85)] flex items-center justify-center p-1 text-center">
                {centerSymbol ? (
                  <Center3DEmblem symbol={centerSymbol} isSpinning={isSpinning} />
                ) : isSpinning ? (
                  <Center3DEmblem symbol="fire" isSpinning />
                ) : (
                  <div className="flex flex-col items-center justify-center">
                    <RotateCw className="w-6 h-6 text-slate-300 opacity-80" aria-hidden="true" />
                    <span className="mt-1 text-[10px] font-display font-bold text-slate-300 uppercase">Ready</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {lastOutcome && (
          <div
            role="status"
            className={`relative z-10 rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-semibold ${
              lastOutcome.symbol === 'skull'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                : lastOutcome.symbol === 'snail'
                ? 'bg-slate-800/80 border-slate-500 text-slate-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <span>{lastOutcome.label}</span>
            <span className="opacity-85 text-right">{lastOutcome.detail}</span>
          </div>
        )}

        {errorMsg && (
          <div className="relative z-10 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {onGoToRefer && (
              <button type="button" onClick={onGoToRefer} className="underline font-bold cursor-pointer">
                Get Bonus
              </button>
            )}
          </div>
        )}

        {/* Exact Vortex Screenshot Bottom Cluster */}
        <div className="relative z-10 pt-1 space-y-4">
          {/* Row 1: [Chips Popup Button]  (-) Bet Amount (+)  [Turbo Zap Button] */}
          <div className="flex items-center justify-center gap-3 sm:gap-5">
            {/* Quick-Chip Popover Trigger */}
            <div ref={chipMenuRef} className="relative">
              <button
                type="button"
                disabled={isSpinning}
                onClick={() => {
                  soundFx.click();
                  setChipPopupOpen((v) => !v);
                }}
                aria-label="Open bet chip selector"
                className="w-11 h-11 rounded-full bg-gradient-to-b from-[#2a2e39] to-[#151820] border border-white/15 shadow-[0_6px_14px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.18)] flex items-center justify-center text-slate-200 hover:border-violet-400/50 cursor-pointer disabled:opacity-45 transition-all"
              >
                <Coins className="w-4 h-4" aria-hidden="true" />
              </button>

              {chipPopupOpen && (
                <div className="absolute bottom-13 left-0 z-30 w-52 rounded-2xl bg-[#1a1d26] border border-white/15 p-2.5 shadow-2xl space-y-1.5">
                  <div className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-400 px-1">
                    Select Bet Chip
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {VORTEX_POPUP_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={balance < chip}
                        onClick={() => {
                          adjustStake(chip);
                          setChipPopupOpen(false);
                        }}
                        className={`h-8 rounded-lg font-display tabular-nums text-xs font-bold cursor-pointer disabled:opacity-35 transition-colors ${
                          stake === chip
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#0e1017] text-slate-200 border border-white/10 hover:border-violet-400/50'
                        }`}
                      >
                        ₹{chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* (-) Bet Amount (+) */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isSpinning || stake <= 10}
                onClick={() => adjustStake(stake - 10)}
                aria-label="Decrease bet amount"
                className="w-10 h-10 rounded-full bg-gradient-to-b from-[#2a2e39] to-[#151820] border border-white/15 shadow-[0_6px_14px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.16)] flex items-center justify-center text-slate-200 hover:border-white/30 cursor-pointer disabled:opacity-40"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="min-w-[92px] text-center">
                <div className="text-[10px] text-slate-400 font-medium leading-tight">Bet Amount</div>
                <div className="font-display tabular-nums text-sm font-black text-white leading-tight mt-0.5">
                  {formatRupees(stake)}
                </div>
              </div>

              <button
                type="button"
                disabled={isSpinning}
                onClick={() => adjustStake(stake + 10)}
                aria-label="Increase bet amount"
                className="w-10 h-10 rounded-full bg-gradient-to-b from-[#2a2e39] to-[#151820] border border-white/15 shadow-[0_6px_14px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.16)] flex items-center justify-center text-slate-200 hover:border-white/30 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Turbo Lightning Toggle */}
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => {
                soundFx.click();
                setTurboMode((v) => !v);
              }}
              aria-label={turboMode ? 'Disable Turbo spin' : 'Enable Turbo spin'}
              title={turboMode ? 'Turbo On' : 'Turbo Off'}
              className={`w-11 h-11 rounded-full border shadow-[0_6px_14px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.18)] flex items-center justify-center cursor-pointer transition-all disabled:opacity-45 ${
                turboMode
                  ? 'bg-gradient-to-b from-violet-500 to-purple-800 border-violet-300 text-white shadow-[0_0_18px_rgba(168,85,247,0.65)]'
                  : 'bg-gradient-to-b from-[#2a2e39] to-[#151820] border-white/15 text-slate-300 hover:border-violet-400/50'
              }`}
            >
              <Zap className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Row 2: [CASH OUT] — Large Glowing Purple [HOLD TO SPIN] — [PART PAYOUT] */}
          <div className="flex items-center justify-center gap-4 sm:gap-6">
            {/* Circular CASH OUT */}
            <button
              type="button"
              disabled={isSpinning || potAmount <= 0}
              onClick={handleCashOut}
              className={`w-16 h-16 rounded-full border font-display font-black text-[10px] leading-tight uppercase flex flex-col items-center justify-center transition-all shadow-[0_10px_24px_rgba(0,0,0,0.65),inset_0_2px_2px_rgba(255,255,255,0.18)] cursor-pointer disabled:cursor-not-allowed ${
                potAmount > 0 && !isSpinning
                  ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 border-amber-200 text-slate-950 hover:brightness-105'
                  : 'bg-gradient-to-b from-[#282c36] to-[#14171f] border-white/10 text-slate-500'
              }`}
            >
              <span>CASH</span>
              <span>OUT</span>
            </button>

            {/* Giant Glowing Purple HOLD TO SPIN Orb */}
            <button
              type="button"
              disabled={isSpinning || stake > balance}
              onPointerDown={handleSpinPointerDown}
              onPointerUp={handleSpinPointerEnd}
              onPointerLeave={handleSpinPointerEnd}
              onPointerCancel={handleSpinPointerEnd}
              aria-label="Hold or tap to spin Vortex"
              className="relative w-24 h-24 rounded-full bg-gradient-to-b from-[#b845ff] via-[#8b2cf5] to-[#5b11b8] border-2 border-fuchsia-300/75 shadow-[0_0_32px_rgba(168,85,247,0.75),inset_0_3px_8px_rgba(255,255,255,0.4)] flex flex-col items-center justify-center text-white transition-transform active:scale-95 disabled:opacity-60 cursor-pointer select-none"
            >
              <span className="text-[7.5px] font-display font-black tracking-[0.16em] uppercase text-fuchsia-100/90">
                Hold To Spin
              </span>
              <RotateCw
                className={`w-7 h-7 my-0.5 text-white drop-shadow ${isSpinning ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="text-[7.5px] font-display font-black tracking-[0.16em] uppercase text-fuchsia-100/90">
                {isSpinning ? 'Spinning' : 'Spin'}
              </span>
            </button>

            {/* Circular PART PAYOUT (50%) */}
            <button
              type="button"
              disabled={isSpinning || potAmount < 2}
              onClick={handlePartPayOut}
              aria-label="Part PayOut 50 percent"
              title="Bank 50% of active pot"
              className={`w-16 h-16 rounded-full border font-display font-black text-[10px] leading-tight flex flex-col items-center justify-center transition-all shadow-[0_10px_24px_rgba(0,0,0,0.65),inset_0_2px_2px_rgba(255,255,255,0.18)] cursor-pointer disabled:cursor-not-allowed ${
                potAmount >= 2 && !isSpinning
                  ? 'bg-gradient-to-b from-[#343b4d] to-[#181c26] border-emerald-400/65 text-emerald-300 hover:border-emerald-300'
                  : 'bg-gradient-to-b from-[#282c36] to-[#14171f] border-white/10 text-slate-500'
              }`}
            >
              <RotateCw className="w-4 h-4 mb-0.5" aria-hidden="true" />
              <span className="text-[9px]">50%</span>
            </button>
          </div>

          {/* Row 3: Payout & Part PayOut Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10 px-2">
            <div>
              <div className="text-[11px] text-slate-400 font-medium">Payout</div>
              <div className="font-display tabular-nums text-sm font-black text-white">
                {formatRupees(potAmount)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400 font-medium">Part PayOut</div>
              <div className="font-display tabular-nums text-sm font-black text-emerald-300">
                {partPaidOut > 0 ? formatRupees(partPaidOut) : '-'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
