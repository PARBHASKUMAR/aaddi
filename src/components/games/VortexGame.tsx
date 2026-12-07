import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Leaf, Minus, Plus, RotateCw, ShieldAlert, Skull, Waves, Zap } from 'lucide-react';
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
  { id: 'water', label: 'Wave', weightBps: 2600, color: '#0ea5e9', glow: 'rgba(14,165,233,0.45)' },
  { id: 'leaf', label: 'Leaf', weightBps: 2100, color: '#22c55e', glow: 'rgba(34,197,94,0.45)' },
  { id: 'fire', label: 'Fire', weightBps: 1500, color: '#f97316', glow: 'rgba(249,115,22,0.5)' },
  { id: 'snail', label: 'Snail', weightBps: 2200, color: '#94a3b8', glow: 'rgba(148,163,184,0.3)' },
  { id: 'skull', label: 'Death', weightBps: 1600, color: '#ef4444', glow: 'rgba(239,68,68,0.5)' },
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

const STAKE_CHIPS = [10, 50, 100, 500];

export const VortexGame: React.FC<VortexGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<number>(50);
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
  const [lastOutcome, setLastOutcome] = useState<{
    symbol: VortexSymbolId;
    label: string;
    detail: string;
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

  const adjustStake = (delta: number) => {
    if (isSpinning) return;
    soundFx.click();
    setErrorMsg(null);
    setStake((prev) => Math.max(10, Math.min(10000, prev + delta)));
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
          label: `Fire Ring +${mult}×`,
          detail: `Pot increased by +${formatRupees(added)}`,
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
          label: `Leaf Ring +${mult}×`,
          detail: `Pot increased by +${formatRupees(added)}`,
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
          label: `Wave Ring +${mult}×`,
          detail: `Pot increased by +${formatRupees(added)}`,
        });
        soundFx.gem(nextStep);
      } else if (outcome.id === 'snail') {
        // Snail: freezes in place — no gain, no reset
        setTotalBetInRun(nextTotalBet);
        setLastOutcome({
          symbol: 'snail',
          label: 'Snail · Paused',
          detail: 'No gain this spin — ring progress kept safe.',
        });
        soundFx.click();
      } else {
        // Death / Skull: game over, wipe pot & reset all 3 rings
        const wipedPot = potAmount;
        setFireStep(0);
        setLeafStep(0);
        setWaterStep(0);
        setPotAmount(0);
        setTotalBetInRun(0);
        setPartPaidOut(0);
        setLastOutcome({
          symbol: 'skull',
          label: 'Death · All Reset',
          detail: wipedPot > 0 ? `Lost ${formatRupees(wipedPot)} pot. Rings reset.` : 'Rings reset to zero.',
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
    setLastOutcome({
      symbol: 'fire',
      label: `Cashed Out ${formatRupees(payout)}`,
      detail: 'Added to your balance. Rings reset for a new run.',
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
      detail: `Remaining pot ${formatRupees(remaining)} stays active!`,
    });
  };

  const fireRot = -((fireStep * (360 / 8)) % 360);
  const leafRot = -((leafStep * (360 / 7)) % 360);
  const waterRot = -((waterStep * (360 / 6)) % 360);

  return (
    <div className="max-w-3xl mx-auto">
      {/* Dark Brushed Vortex Stage (Inspired by Screenshot 2) */}
      <div className="relative rounded-3xl bg-[#14171f] border border-white/10 overflow-hidden p-4 sm:p-7 space-y-5 shadow-2xl">
        {/* Sunburst Rays Background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            background:
              'repeating-conic-gradient(from 0deg at 50% 42%, rgba(255,255,255,0.06) 0deg 12deg, transparent 12deg 24deg)',
          }}
        />

        {/* Top Emblem & Turbo */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="font-display text-xl sm:text-2xl font-black italic tracking-wider bg-gradient-to-r from-violet-400 via-fuchsia-300 to-white bg-clip-text text-transparent">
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

        {/* Concentric 3-Ring Brushed-Obsidian Wheel */}
        <div className="relative z-10 flex items-center justify-center">
          <div className="w-full max-w-[350px] aspect-square relative">
            <svg viewBox="0 0 360 360" className="w-full h-full" role="img" aria-label="Vortex 3-Ring Wheel">
              <defs>
                <radialGradient id="obsidianWheel" cx="50%" cy="50%" r="52%">
                  <stop offset="0%" stopColor="#1e222e" />
                  <stop offset="70%" stopColor="#141822" />
                  <stop offset="100%" stopColor="#0b0d13" />
                </radialGradient>
                <radialGradient id="purpleCoreGrad" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#a855f7" />
                  <stop offset="100%" stopColor="#6d28d9" />
                </radialGradient>
              </defs>

              <circle cx="180" cy="180" r="174" fill="url(#obsidianWheel)" stroke="#2c3140" strokeWidth="4" />

              {/* Outer Ring: Fire (8 slots) */}
              <g
                style={{
                  transform: `rotate(${fireRot}deg)`,
                  transformOrigin: '180px 180px',
                  transition: 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {FIRE_STEPS.map((mult, idx) => {
                  const start = idx * (360 / 8) - (360 / 16);
                  const end = start + 360 / 8;
                  const active = idx < fireStep;
                  const midRad = (((start + 360 / 16) - 90) * Math.PI) / 180;
                  const lx = 180 + 148 * Math.cos(midRad);
                  const ly = 180 + 148 * Math.sin(midRad);
                  return (
                    <g key={`fire-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 169, 127, start, end)}
                        fill={active ? '#7c2d12' : '#181c26'}
                        stroke={active ? '#f97316' : '#2d3344'}
                        strokeWidth="1.8"
                      />
                      <text
                        x={lx}
                        y={ly + 4}
                        textAnchor="middle"
                        fill={active ? '#fed7aa' : '#94a3b8'}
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
                  const midRad = (((start + slice / 2) - 90) * Math.PI) / 180;
                  const lx = 180 + 106 * Math.cos(midRad);
                  const ly = 180 + 106 * Math.sin(midRad);
                  return (
                    <g key={`leaf-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 124, 87, start, end)}
                        fill={active ? '#14532d' : '#151922'}
                        stroke={active ? '#22c55e' : '#2b3040'}
                        strokeWidth="1.8"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fill={active ? '#bbf7d0' : '#94a3b8'}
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
                  const midRad = (((start + slice / 2) - 90) * Math.PI) / 180;
                  const lx = 180 + 68 * Math.cos(midRad);
                  const ly = 180 + 68 * Math.sin(midRad);
                  return (
                    <g key={`wave-${idx}`}>
                      <path
                        d={buildRingArc(180, 180, 84, 51, start, end)}
                        fill={active ? '#0c4a6e' : '#12161f'}
                        stroke={active ? '#38bdf8' : '#292f3f'}
                        strokeWidth="1.8"
                      />
                      <text
                        x={lx}
                        y={ly + 3.5}
                        textAnchor="middle"
                        fill={active ? '#bae6fd' : '#94a3b8'}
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

              {/* Fixed Top Orb Trackers (Matching Screenshot 2) */}
              <circle cx="180" cy="32" r="11" fill="#0f172a" stroke="#f97316" strokeWidth="2.2" />
              <circle cx="180" cy="32" r="6" fill="#f97316" />

              <circle cx="180" cy="74" r="10" fill="#0f172a" stroke="#22c55e" strokeWidth="2.2" />
              <circle cx="180" cy="74" r="5.5" fill="#22c55e" />

              <circle cx="180" cy="112" r="9.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
              <circle cx="180" cy="112" r="5" fill="#38bdf8" />

              {/* Rotating Center Vortex Core */}
              <circle cx="180" cy="180" r="46" fill="#0d1018" stroke="#3b3f54" strokeWidth="3" />
              <g
                style={{
                  transform: `rotate(${coreRotation}deg)`,
                  transformOrigin: '180px 180px',
                  transition: `transform ${spinDurationMs}ms cubic-bezier(0.14, 0.86, 0.22, 1)`,
                }}
              >
                <circle cx="180" cy="180" r="36" fill="url(#purpleCoreGrad)" opacity="0.22" />
                <path
                  d="M 180 152 C 196 154, 206 168, 200 184 C 194 198, 174 202, 164 190 C 156 178, 164 162, 178 164 C 188 166, 190 178, 182 182"
                  fill="none"
                  stroke="#c084fc"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </g>
            </svg>
          </div>
        </div>

        {/* Ring Progress Pills + Last Outcome Banner */}
        <div className="relative z-10 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2.5 flex items-center justify-center gap-2">
            <Flame className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums text-xs font-bold text-slate-200">
              {fireStep}/{FIRE_STEPS.length}
            </span>
          </div>
          <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2.5 flex items-center justify-center gap-2">
            <Leaf className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums text-xs font-bold text-slate-200">
              {leafStep}/{LEAF_STEPS.length}
            </span>
          </div>
          <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2.5 flex items-center justify-center gap-2">
            <Waves className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums text-xs font-bold text-slate-200">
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
                ? 'bg-slate-800/80 border-slate-600 text-slate-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {lastOutcome.symbol === 'skull' ? (
                <Skull className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : lastOutcome.symbol === 'snail' ? (
                <ShieldAlert className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
              ) : (
                <Flame className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <span>{lastOutcome.label}</span>
            </div>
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

        {/* Bottom Screenshot-2 Control Cluster: Bet Amount, Cash Out, SPIN, Part PayOut */}
        <div className="relative z-10 pt-2 border-t border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => adjustStake(-10)}
              aria-label="Decrease bet amount"
              className="w-10 h-10 rounded-full bg-[#1f2430] hover:bg-[#2a3142] border border-white/10 flex items-center justify-center text-white cursor-pointer disabled:opacity-40"
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="px-4 py-1.5 rounded-xl bg-[#0b0e14] border border-white/10 text-center min-w-[126px]">
              <div className="text-[10px] text-slate-400 font-semibold">Bet Amount</div>
              <div className="font-mono tabular-nums text-sm font-black text-white">{formatRupees(stake)}</div>
            </div>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => adjustStake(10)}
              aria-label="Increase bet amount"
              className="w-10 h-10 rounded-full bg-[#1f2430] hover:bg-[#2a3142] border border-white/10 flex items-center justify-center text-white cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 ml-1">
              {STAKE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isSpinning}
                  onClick={() => {
                    soundFx.click();
                    setStake(chip);
                  }}
                  className={`h-8 px-2.5 rounded-lg font-mono text-[11px] font-bold border cursor-pointer ${
                    stake === chip
                      ? 'bg-violet-500/25 border-violet-400 text-white'
                      : 'bg-[#0b0e14] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  ₹{chip}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={isSpinning || potAmount <= 0}
              onClick={handleCashOut}
              className="w-24 h-20 rounded-full bg-[#1f2430] hover:bg-emerald-500 hover:text-slate-950 border border-white/15 text-slate-200 font-black text-xs leading-tight flex flex-col items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>CASH</span>
              <span>OUT</span>
            </button>

            <button
              type="button"
              disabled={isSpinning || stake > balance}
              onClick={handleSpin}
              className="w-24 h-24 rounded-full bg-gradient-to-br from-fuchsia-500 via-violet-600 to-purple-700 hover:from-fuchsia-400 hover:to-purple-600 text-white shadow-[0_0_28px_rgba(168,85,247,0.55)] border-2 border-violet-300/60 font-black text-xs flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform disabled:opacity-50 cursor-pointer"
            >
              <RotateCw className={`w-6 h-6 ${isSpinning ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isSpinning ? 'SPIN...' : 'SPIN'}</span>
            </button>

            <button
              type="button"
              disabled={isSpinning || potAmount < 2}
              onClick={handlePartPayOut}
              className="w-24 h-20 rounded-full bg-[#1f2430] hover:bg-amber-400 hover:text-slate-950 border border-white/15 text-slate-200 font-black text-xs leading-tight flex flex-col items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>PART</span>
              <span>PAYOUT</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center pt-1">
            <div className="rounded-xl bg-[#0b0e14] border border-white/10 py-2 px-3">
              <div className="text-[11px] text-slate-400">Active Payout</div>
              <div className="font-mono tabular-nums text-sm font-black text-emerald-400">
                {formatRupees(potAmount)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0b0e14] border border-white/10 py-2 px-3">
              <div className="text-[11px] text-slate-400">Part PayOut Banked</div>
              <div className="font-mono tabular-nums text-sm font-black text-amber-300">
                {partPaidOut > 0 ? formatRupees(partPaidOut) : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
