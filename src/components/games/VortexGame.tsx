import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Leaf, Minus, Plus, RotateCw, Skull, Waves, Zap } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { AVIATOR_QUICK_CHIPS } from '../StakeControls';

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

const FIRE_STEPS = [3.9, 7.5, 12.5, 28, 52, 85, 133, 200];
const LEAF_STEPS = [2.5, 5.2, 7.7, 16, 27.5, 44, 65];
const WATER_STEPS = [1.55, 3.1, 4.85, 7.0, 10.0, 14.5];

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
      <div className="flex flex-col items-center justify-center animate-pulse">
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const spinDurationMs = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 120;
    }
    return turboMode ? 420 : 1050;
  }, [turboMode]);

  const adjustStake = (nextVal: number) => {
    if (isSpinning) return;
    soundFx.click();
    setErrorMsg(null);
    setStake(Math.max(10, Math.min(20000, Math.round(nextVal))));
  };

  const handleSpin = () => {
    if (isSpinning) return;
    setErrorMsg(null);

    const res = walletService.placeStake(stake);
    if (!res.ok) {
      setErrorMsg(res.error || 'Insufficient balance.');
      return;
    }

    setIsSpinning(true);
    soundFx.launch();

    const outcome = pickVortexSymbol();
    const spinTurns = turboMode ? 2 : 4;
    const randomOffset = cryptoInt(360);
    setCoreRotation((prev) => prev + spinTurns * 360 + randomOffset);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!mountedRef.current) return;

      const nextTotalBet = Math.round((totalBetInRun + res.stake) * 100) / 100;
      setCenterSymbol(outcome.id);

      if (outcome.id === 'fire') {
        const nextStep = Math.min(FIRE_STEPS.length, fireStep + 1);
        const mult = FIRE_STEPS[nextStep - 1];
        const added = Math.round(res.stake * mult * 100) / 100;
        const nextPot = Math.round((potAmount + added) * 100) / 100;
        setFireStep(nextStep);
        setPotAmount(nextPot);
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'fire',
          label: `Fire +${mult}×`,
          multText: `+${formatRupees(added)}`,
          detail: `Fire Ring stepped to ${nextStep}/${FIRE_STEPS.length}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'leaf') {
        const nextStep = Math.min(LEAF_STEPS.length, leafStep + 1);
        const mult = LEAF_STEPS[nextStep - 1];
        const added = Math.round(res.stake * mult * 100) / 100;
        const nextPot = Math.round((potAmount + added) * 100) / 100;
        setLeafStep(nextStep);
        setPotAmount(nextPot);
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'leaf',
          label: `Leaf +${mult}×`,
          multText: `+${formatRupees(added)}`,
          detail: `Leaf Ring stepped to ${nextStep}/${LEAF_STEPS.length}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'water') {
        const nextStep = Math.min(WATER_STEPS.length, waterStep + 1);
        const mult = WATER_STEPS[nextStep - 1];
        const added = Math.round(res.stake * mult * 100) / 100;
        const nextPot = Math.round((potAmount + added) * 100) / 100;
        setWaterStep(nextStep);
        setPotAmount(nextPot);
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'water',
          label: `Wave +${mult}×`,
          multText: `+${formatRupees(added)}`,
          detail: `Wave Ring stepped to ${nextStep}/${WATER_STEPS.length}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'snail') {
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'snail',
          label: 'Snail · Frozen',
          multText: '₹0',
          detail: 'Game stopped here — no gain, rings stayed paused.',
        });
        soundFx.click();
      } else {
        const wipedPot = potAmount;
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
    }, spinDurationMs);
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
      detail: 'Added to balance. Rings reset for next spin.',
    });
  };

  const handlePartPayOut = () => {
    if (isSpinning || potAmount < 2) return;
    const half = Math.round((potAmount * 0.5) * 100) / 100;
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
      detail: `Remaining ${formatRupees(remaining)} stays active!`,
    });
  };

  const fireRot = -((fireStep * (360 / 8)) % 360);
  const leafRot = -((leafStep * (360 / 7)) % 360);
  const waterRot = -((waterStep * (360 / 6)) % 360);

  return (
    <div className="max-w-3xl mx-auto">
      {/* 3D Brushed-Obsidian Metallic Vortex Stage */}
      <div className="relative rounded-3xl bg-gradient-to-b from-[#1a1f2d] via-[#121620] to-[#0a0d14] border border-white/15 overflow-hidden p-4 sm:p-6 space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        {/* Radial Sunburst */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            background:
              'repeating-conic-gradient(from 0deg at 50% 40%, rgba(255,255,255,0.06) 0deg 10deg, transparent 10deg 22deg)',
          }}
        />

        {/* Top Emblem & Turbo */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="font-display text-xl sm:text-2xl font-black italic tracking-wider bg-gradient-to-r from-violet-300 via-fuchsia-200 to-white bg-clip-text text-transparent drop-shadow">
            VORTEX
          </div>

          <button
            type="button"
            disabled={isSpinning}
            onClick={() => {
              soundFx.click();
              setTurboMode((v) => !v);
            }}
            className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              turboMode
                ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                : 'bg-[#0b0e14] border-white/10 text-slate-300 hover:border-white/25'
            }`}
          >
            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{turboMode ? 'Turbo On' : 'Turbo'}</span>
          </button>
        </div>

        {/* 3D Concentric Wheel with Centered Outcome Hub */}
        <div className="relative z-10 flex items-center justify-center">
          <div
            className="w-full max-w-[360px] aspect-square relative rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.8),inset_0_2px_8px_rgba(255,255,255,0.12)]"
            style={{
              background: 'radial-gradient(circle at 35% 28%, #2e3446 0%, #161a24 55%, #090b10 100%)',
            }}
          >
            <svg viewBox="0 0 360 360" className="w-full h-full" role="img" aria-label="Vortex 3D Concentric Wheel">
              <defs>
                <radialGradient id="bezel3d" cx="35%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#3e465c" />
                  <stop offset="48%" stopColor="#191e2a" />
                  <stop offset="100%" stopColor="#090b10" />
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
                  <stop offset="0%" stopColor="#262c3b" />
                  <stop offset="100%" stopColor="#11151e" />
                </linearGradient>
                <filter id="orbDrop3d" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity="0.85" />
                </filter>
              </defs>

              <circle cx="180" cy="180" r="176" fill="url(#bezel3d)" stroke="#4b556b" strokeWidth="3.5" />
              <circle cx="180" cy="180" r="170" fill="#0d1018" stroke="#000000" strokeWidth="2" />

              {/* Outer Ring: Fire (8 slots) */}
              <g
                style={{
                  transform: `rotate(${fireRot}deg)`,
                  transformOrigin: '180px 180px',
                  transition: 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {FIRE_STEPS.map((mult, idx) => {
                  const start = idx * (360 / 8) - 360 / 16;
                  const end = start + 360 / 8;
                  const active = idx < fireStep;
                  const midRad = ((start + 360 / 16 - 90) * Math.PI) / 180;
                  const lx = 180 + 148 * Math.cos(midRad);
                  const ly = 180 + 148 * Math.sin(midRad);
                  return (
                    <g key={`fire-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 168, 127, start, end)}
                        fill={active ? 'url(#fireActive3d)' : 'url(#ringRecess3d)'}
                        stroke={active ? '#fdba74' : '#31394d'}
                        strokeWidth="1.6"
                      />
                      <text
                        x={lx}
                        y={ly + 4}
                        textAnchor="middle"
                        fill={active ? '#fff7ed' : '#cbd5e1'}
                        fontSize="10.5"
                        fontWeight="800"
                        fontFamily="DM Sans, sans-serif"
                        transform={`rotate(${start + 360 / 16}, ${lx}, ${ly})`}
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
                  transition: 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {LEAF_STEPS.map((mult, idx) => {
                  const slice = 360 / 7;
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
                        stroke={active ? '#86efac' : '#2e364a'}
                        strokeWidth="1.6"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fill={active ? '#f0fdf4' : '#cbd5e1'}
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
                  transition: 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {WATER_STEPS.map((mult, idx) => {
                  const slice = 360 / 6;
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
                        stroke={active ? '#7dd3fc' : '#2c3447'}
                        strokeWidth="1.6"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fill={active ? '#f0f9ff' : '#cbd5e1'}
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

              {/* Glossy 3D Element Orbs at 12-o'clock */}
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

              {/* 3D Center Core Housing */}
              <circle cx="180" cy="180" r="50" fill="url(#bezel3d)" stroke="#64748b" strokeWidth="2.5" />
              <circle cx="180" cy="180" r="45" fill="#0b0e16" stroke="#1e293b" strokeWidth="2" />
              <g
                style={{
                  transform: `rotate(${coreRotation}deg)`,
                  transformOrigin: '180px 180px',
                  transition: `transform ${spinDurationMs}ms cubic-bezier(0.14, 0.86, 0.22, 1)`,
                }}
              >
                <circle cx="180" cy="180" r="41" fill="none" stroke="#a855f7" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="8 6" />
              </g>
            </svg>

            {/* Centered Live Landed Outcome Display Right Inside Wheel Core */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[92px] h-[92px] rounded-full bg-gradient-to-b from-[#1e2433] to-[#0a0d14] border border-white/15 shadow-[inset_0_4px_12px_rgba(255,255,255,0.12),0_10px_25px_rgba(0,0,0,0.85)] flex items-center justify-center p-1 text-center">
                {centerSymbol ? (
                  <Center3DEmblem symbol={centerSymbol} isSpinning={isSpinning} />
                ) : isSpinning ? (
                  <Center3DEmblem symbol="fire" isSpinning />
                ) : (
                  <div className="flex flex-col items-center justify-center">
                    <RotateCw className="w-6 h-6 text-violet-300 opacity-85" aria-hidden="true" />
                    <span className="mt-1 text-[10px] font-display font-bold text-slate-300 uppercase">Ready</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Ring Progress Strip */}
        <div className="relative z-10 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2 flex items-center justify-center gap-2">
            <Flame className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
            <span className="font-display tabular-nums text-xs font-extrabold text-slate-200">
              {fireStep}/{FIRE_STEPS.length}
            </span>
          </div>
          <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2 flex items-center justify-center gap-2">
            <Leaf className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="font-display tabular-nums text-xs font-extrabold text-slate-200">
              {leafStep}/{LEAF_STEPS.length}
            </span>
          </div>
          <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2 flex items-center justify-center gap-2">
            <Waves className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="font-display tabular-nums text-xs font-extrabold text-slate-200">
              {waterStep}/{WATER_STEPS.length}
            </span>
          </div>
        </div>

        {lastOutcome && (
          <div
            role="status"
            className={`relative z-10 rounded-xl border px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold ${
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

        {/* Unified Sky-Aviator Style Bet Bar + Cash Out / SPIN / Part PayOut */}
        <div className="relative z-10 rounded-2xl bg-[#161922] border border-white/10 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="sm:col-span-5">
              <div className="h-9 rounded-full bg-[#0b0e14] border border-white/10 px-1.5 flex items-center justify-between">
                <button
                  type="button"
                  disabled={isSpinning || stake <= 10}
                  onClick={() => adjustStake(stake - 10)}
                  aria-label="Decrease bet amount"
                  className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-display tabular-nums text-xs font-extrabold text-white">
                  {formatRupees(stake)}
                </span>
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => adjustStake(stake + 10)}
                  aria-label="Increase bet amount"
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
                  disabled={isSpinning || balance < chip}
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

          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <button
              type="button"
              disabled={isSpinning || potAmount <= 0}
              onClick={handleCashOut}
              className="col-span-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-xs leading-tight py-2.5 px-2 flex flex-col items-center justify-center transition-colors disabled:bg-[#222734] disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>CASH OUT</span>
              <span className="tabular-nums text-[11px]">{formatRupees(potAmount)}</span>
            </button>

            <button
              type="button"
              disabled={isSpinning || stake > balance}
              onClick={handleSpin}
              className="col-span-6 rounded-2xl bg-[#28a745] hover:bg-[#22c55e] text-white font-display font-black text-sm leading-tight py-2.5 px-3 flex flex-col items-center justify-center transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-md"
            >
              <span className="flex items-center gap-1.5 uppercase">
                <RotateCw className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isSpinning ? 'Spinning' : 'Bet & Spin'}</span>
              </span>
              <span className="tabular-nums text-xs opacity-95">{formatRupees(stake)}</span>
            </button>

            <button
              type="button"
              disabled={isSpinning || potAmount < 2}
              onClick={handlePartPayOut}
              className="col-span-3 rounded-2xl bg-[#222734] hover:bg-slate-700 border border-white/10 text-slate-200 font-display font-black text-[11px] leading-tight py-2.5 px-2 flex flex-col items-center justify-center transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>PART PAY</span>
              <span className="tabular-nums text-amber-300">
                {partPaidOut > 0 ? formatRupees(partPaidOut) : '50%'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
