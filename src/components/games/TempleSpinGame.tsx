import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Minus, Plus, RotateCw, Zap } from 'lucide-react';
import templeGuardianImg from '../../assets/images/temple_guardian_3d_1796646944107.jpg';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { AVIATOR_QUICK_CHIPS } from '../StakeControls';

interface TempleSpinGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

type ReelSymbolId = 'wild' | 'ruby' | 'sapphire' | 'emerald' | 'topaz';

interface ReelSymbolSpec {
  id: ReelSymbolId;
  label: string;
  lineMult: number;
  weightBps: number;
}

const REEL_SYMBOLS: ReelSymbolSpec[] = [
  { id: 'wild', label: 'Guardian Wild', lineMult: 3.2, weightBps: 1200 },
  { id: 'ruby', label: 'Crimson Ruby', lineMult: 2.0, weightBps: 2000 },
  { id: 'sapphire', label: 'Royal Sapphire', lineMult: 1.5, weightBps: 2200 },
  { id: 'emerald', label: 'Jade Emerald', lineMult: 1.1, weightBps: 2300 },
  { id: 'topaz', label: 'Sun Topaz', lineMult: 0.75, weightBps: 2300 },
];

const BONUS_MULTIPLIERS: { mult: number; weightBps: number; badgeClass: string }[] = [
  { mult: 1, weightBps: 5600, badgeClass: 'from-slate-600 to-slate-800 text-amber-100' },
  { mult: 2, weightBps: 2300, badgeClass: 'from-sky-500 to-blue-800 text-white' },
  { mult: 5, weightBps: 1200, badgeClass: 'from-emerald-500 to-emerald-800 text-white' },
  { mult: 10, weightBps: 600, badgeClass: 'from-violet-500 to-purple-800 text-white' },
  { mult: 50, weightBps: 220, badgeClass: 'from-fuchsia-500 to-pink-700 text-white' },
  { mult: 500, weightBps: 65, badgeClass: 'from-amber-400 to-orange-600 text-slate-950' },
  { mult: 1000, weightBps: 15, badgeClass: 'from-yellow-300 via-amber-400 to-red-600 text-slate-950' },
];

const PAYLINES: [number, number][][] = [
  [
    [0, 0],
    [0, 1],
    [0, 2],
  ],
  [
    [1, 0],
    [1, 1],
    [1, 2],
  ],
  [
    [2, 0],
    [2, 1],
    [2, 2],
  ],
  [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  [
    [2, 0],
    [1, 1],
    [0, 2],
  ],
];

function pickReelSymbol(): ReelSymbolId {
  const total = REEL_SYMBOLS.reduce((acc, s) => acc + s.weightBps, 0);
  const roll = cryptoInt(total);
  let cursor = 0;
  for (const sym of REEL_SYMBOLS) {
    cursor += sym.weightBps;
    if (roll < cursor) return sym.id;
  }
  return 'topaz';
}

function pickSideMultiplier(): number {
  const total = BONUS_MULTIPLIERS.reduce((acc, m) => acc + m.weightBps, 0);
  const roll = cryptoInt(total);
  let cursor = 0;
  for (const m of BONUS_MULTIPLIERS) {
    cursor += m.weightBps;
    if (roll < cursor) return m.mult;
  }
  return 1;
}

function createInitialGrid(): ReelSymbolId[][] {
  return [
    ['wild', 'ruby', 'sapphire'],
    ['wild', 'ruby', 'sapphire'],
    ['wild', 'ruby', 'sapphire'],
  ];
}

const Gem3DCell: React.FC<{ symbol: ReelSymbolId; highlighted: boolean; spinning: boolean }> = ({
  symbol,
  highlighted,
  spinning,
}) => {
  return (
    <div
      className={`relative aspect-square rounded-xl p-1 bg-gradient-to-b from-[#fcd34d] via-[#d97706] to-[#78350f] shadow-[0_6px_14px_rgba(0,0,0,0.65),inset_0_1px_2px_rgba(255,255,255,0.65)] transition-transform duration-150 ${
        highlighted ? 'ring-2 ring-yellow-200 scale-[1.03]' : ''
      } ${spinning ? 'animate-pulse' : ''}`}
    >
      <div className="w-full h-full rounded-lg bg-gradient-to-b from-[#291709] via-[#1c1006] to-[#0f0803] border border-amber-300/35 flex items-center justify-center p-1.5 relative overflow-hidden">
        {symbol === 'wild' ? (
          <div className="w-full h-full rounded-lg bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-800 border border-yellow-200 flex flex-col items-center justify-center shadow-[inset_0_2px_6px_rgba(255,255,255,0.65)]">
            <Crown className="w-6 h-6 sm:w-7 sm:h-7 text-red-900 drop-shadow" aria-hidden="true" />
            <span className="font-display text-[9px] sm:text-[10px] font-black tracking-wider text-red-950 uppercase leading-none mt-0.5">
              WILD
            </span>
          </div>
        ) : symbol === 'ruby' ? (
          <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(239,68,68,0.6)]" aria-hidden="true">
            <defs>
              <radialGradient id="rubyFacet3d" cx="38%" cy="32%" r="65%">
                <stop offset="0%" stopColor="#fecaca" />
                <stop offset="35%" stopColor="#ef4444" />
                <stop offset="80%" stopColor="#991b1b" />
                <stop offset="100%" stopColor="#450a0a" />
              </radialGradient>
            </defs>
            <circle cx="32" cy="32" r="24" fill="url(#rubyFacet3d)" stroke="#fca5a5" strokeWidth="2" />
            <polygon points="32,12 46,22 46,42 32,52 18,42 18,22" fill="none" stroke="#fee2e2" strokeOpacity="0.6" strokeWidth="1.5" />
            <polygon points="32,19 40,26 40,38 32,45 24,38 24,26" fill="#f87171" opacity="0.35" />
            <ellipse cx="24" cy="21" rx="5" ry="2.6" fill="#ffffff" opacity="0.7" transform="rotate(-25 24 21)" />
          </svg>
        ) : symbol === 'sapphire' ? (
          <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(59,130,246,0.6)]" aria-hidden="true">
            <defs>
              <radialGradient id="sapphireFacet3d" cx="38%" cy="32%" r="65%">
                <stop offset="0%" stopColor="#dbeafe" />
                <stop offset="35%" stopColor="#3b82f6" />
                <stop offset="80%" stopColor="#1d4ed8" />
                <stop offset="100%" stopColor="#172554" />
              </radialGradient>
            </defs>
            <polygon points="22,8 42,8 56,22 56,42 42,56 22,56 8,42 8,22" fill="url(#sapphireFacet3d)" stroke="#93c5fd" strokeWidth="2" />
            <polygon points="25,18 39,18 46,25 46,39 39,46 25,46 18,39 18,25" fill="#60a5fa" opacity="0.35" stroke="#eff6ff" strokeOpacity="0.6" strokeWidth="1.2" />
            <ellipse cx="24" cy="20" rx="5" ry="2.4" fill="#ffffff" opacity="0.72" transform="rotate(-25 24 20)" />
          </svg>
        ) : symbol === 'emerald' ? (
          <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(16,185,129,0.6)]" aria-hidden="true">
            <defs>
              <radialGradient id="emeraldFacet3d" cx="38%" cy="32%" r="65%">
                <stop offset="0%" stopColor="#d1fae5" />
                <stop offset="38%" stopColor="#10b981" />
                <stop offset="85%" stopColor="#047857" />
                <stop offset="100%" stopColor="#022c22" />
              </radialGradient>
            </defs>
            <rect x="12" y="10" width="40" height="44" rx="8" fill="url(#emeraldFacet3d)" stroke="#6ee7b7" strokeWidth="2" />
            <rect x="20" y="18" width="24" height="28" rx="4" fill="#34d399" opacity="0.32" stroke="#ecfdf5" strokeOpacity="0.65" strokeWidth="1.2" />
            <ellipse cx="24" cy="19" rx="5" ry="2.2" fill="#ffffff" opacity="0.7" transform="rotate(-20 24 19)" />
          </svg>
        ) : (
          <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(245,158,11,0.55)]" aria-hidden="true">
            <defs>
              <radialGradient id="topazFacet3d" cx="38%" cy="32%" r="65%">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="38%" stopColor="#f59e0b" />
                <stop offset="85%" stopColor="#b45309" />
                <stop offset="100%" stopColor="#451a03" />
              </radialGradient>
            </defs>
            <polygon points="32,8 54,32 32,56 10,32" fill="url(#topazFacet3d)" stroke="#fde68a" strokeWidth="2" />
            <polygon points="32,18 44,32 32,46 20,32" fill="#fbbf24" opacity="0.35" stroke="#fffbeb" strokeOpacity="0.7" strokeWidth="1.2" />
            <ellipse cx="27" cy="22" rx="4.5" ry="2" fill="#ffffff" opacity="0.75" transform="rotate(-28 27 22)" />
          </svg>
        )}
      </div>
    </div>
  );
};

export const TempleSpinGame: React.FC<TempleSpinGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<number>(100);
  const [turboMode, setTurboMode] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [grid, setGrid] = useState<ReelSymbolId[][]>(() => createInitialGrid());
  const [sideMult, setSideMult] = useState<number>(50);
  const [winningCells, setWinningCells] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState<number>(0);
  const [statusLabel, setStatusLabel] = useState<string>('Match 3 gems on any line · Center multiplier multiplies wins');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const spinDurationMs = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 120;
    }
    return turboMode ? 360 : 880;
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
    setWinningCells(new Set());
    setLastWin(0);
    setStatusLabel('Reels spinning...');
    soundFx.launch();

    const finalGrid: ReelSymbolId[][] = Array.from({ length: 3 }, () => [
      pickReelSymbol(),
      pickReelSymbol(),
      pickReelSymbol(),
    ]);
    const finalMult = pickSideMultiplier();

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!mountedRef.current) return;

      setGrid(finalGrid);
      setSideMult(finalMult);

      let totalLineMult = 0;
      const winKeys = new Set<string>();

      PAYLINES.forEach((line) => {
        const syms = line.map(([r, c]) => finalGrid[r][c]);
        const nonWild = syms.filter((s) => s !== 'wild');
        let matchedSym: ReelSymbolId | null = null;
        if (nonWild.length === 0) {
          matchedSym = 'wild';
        } else if (nonWild.every((s) => s === nonWild[0])) {
          matchedSym = nonWild[0];
        }

        if (matchedSym) {
          const spec = REEL_SYMBOLS.find((x) => x.id === matchedSym);
          if (spec) {
            totalLineMult += spec.lineMult;
            line.forEach(([r, c]) => winKeys.add(`${r}-${c}`));
          }
        }
      });

      const effectiveMult = Math.round(totalLineMult * finalMult * 100) / 100;
      const payout = effectiveMult > 0 ? Math.min(res.stake * 1000, Math.round(res.stake * effectiveMult * 100) / 100) : 0;

      setWinningCells(winKeys);
      setLastWin(payout);

      if (payout > 0) {
        walletService.creditPayout(payout);
        soundFx.cashOut();
        setStatusLabel(`Temple Win! ${effectiveMult.toFixed(2)}× (${finalMult}× Bonus Orb)`);
      } else {
        soundFx.click();
        setStatusLabel(`No payline match (${finalMult}× Bonus Orb) · Spin again`);
      }

      walletService.recordHistory({
        type: 'game',
        game: 'Temple Spin',
        stake: res.stake,
        multiplier: payout > 0 ? effectiveMult : 0,
        payout,
        summary:
          payout > 0
            ? `Temple Spin · ${finalMult}× Orb · Won ${formatRupees(payout)}`
            : `Temple Spin · No line match`,
      });

      setIsSpinning(false);
    }, spinDurationMs);
  };

  const sideBonusIndex = BONUS_MULTIPLIERS.findIndex((m) => m.mult === sideMult);
  const prevBonus = BONUS_MULTIPLIERS[(sideBonusIndex - 1 + BONUS_MULTIPLIERS.length) % BONUS_MULTIPLIERS.length];
  const currBonus = BONUS_MULTIPLIERS[Math.max(0, sideBonusIndex)];
  const nextBonus = BONUS_MULTIPLIERS[(sideBonusIndex + 1) % BONUS_MULTIPLIERS.length];

  return (
    <div className="space-y-4">
      {/* Golden Temple Sunset 3D Stage (Inspired by Screenshot 2) */}
      <div
        className="relative rounded-3xl overflow-hidden border border-amber-500/40 shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-3 sm:p-5"
        style={{
          background:
            'radial-gradient(circle at 75% 45%, rgba(251,191,36,0.38) 0%, rgba(180,83,9,0.35) 38%, rgba(28,16,38,0.96) 80%)',
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center relative z-10">
          {/* Left: Carved Stone Frame + 3x3 Gem Reels + 4th Multiplier Reel */}
          <div className="lg:col-span-8 rounded-2xl bg-gradient-to-b from-[#6b4423] via-[#4a2e16] to-[#2c190b] p-2.5 sm:p-3.5 border-2 border-[#b4834b]/60 shadow-[inset_0_2px_10px_rgba(255,215,140,0.28),0_16px_35px_rgba(0,0,0,0.75)] space-y-2.5">
            {/* Carved Temple Header */}
            <div className="flex items-center justify-between px-2 py-1 rounded-xl bg-gradient-to-r from-[#2b1709] via-[#4a2b13] to-[#2b1709] border border-amber-400/35">
              <span className="font-display text-sm sm:text-base font-black tracking-wide bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-transparent">
                TEMPLE GUARDIAN 1000×
              </span>
              <button
                type="button"
                disabled={isSpinning}
                onClick={() => {
                  soundFx.click();
                  setTurboMode((v) => !v);
                }}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  turboMode
                    ? 'bg-amber-400 text-slate-950 border-amber-200'
                    : 'bg-black/35 text-amber-200 border-amber-400/30'
                }`}
              >
                <Zap className="w-3 h-3" aria-hidden="true" />
                <span>{turboMode ? 'Turbo' : 'Normal'}</span>
              </button>
            </div>

            {/* 3x3 Gem Grid + 4th Bonus Multiplier Column */}
            <div className="grid grid-cols-12 gap-2 items-stretch bg-[#140b05] rounded-xl p-2 border border-amber-500/30 shadow-inner">
              <div className="col-span-9 grid grid-cols-3 gap-1.5 sm:gap-2">
                {grid.map((row, rIdx) =>
                  row.map((sym, cIdx) => (
                    <Gem3DCell
                      key={`${rIdx}-${cIdx}`}
                      symbol={sym}
                      highlighted={winningCells.has(`${rIdx}-${cIdx}`)}
                      spinning={isSpinning}
                    />
                  ))
                )}
              </div>

              {/* 4th Column: 500x / 1000x Side Multiplier Reel */}
              <div className="col-span-3 rounded-xl bg-gradient-to-b from-[#450a0a] via-[#7f1d1d] to-[#450a0a] border border-amber-400/45 p-1.5 flex flex-col items-center justify-between gap-1.5">
                <div
                  className={`w-full flex-1 rounded-lg bg-gradient-to-b ${prevBonus.badgeClass} opacity-65 flex items-center justify-center font-display text-xs sm:text-sm font-black shadow-inner`}
                >
                  {prevBonus.mult}×
                </div>

                {/* Highlighted Center Active Multiplier */}
                <div
                  className={`w-full flex-[1.2] rounded-xl bg-gradient-to-b ${currBonus.badgeClass} border-2 border-yellow-200 shadow-[0_0_20px_rgba(250,204,21,0.75)] flex items-center justify-center font-display text-base sm:text-xl font-black ${
                    isSpinning ? 'animate-pulse' : ''
                  }`}
                >
                  {currBonus.mult}×
                </div>

                <div
                  className={`w-full flex-1 rounded-lg bg-gradient-to-b ${nextBonus.badgeClass} opacity-65 flex items-center justify-center font-display text-xs sm:text-sm font-black shadow-inner`}
                >
                  {nextBonus.mult}×
                </div>
              </div>
            </div>

            {/* Carved Stone Bottom WIN & Balance Strip */}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#1b0f07]/90 border border-amber-400/25 px-3 py-2 text-center">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-200/75 font-bold">Balance</div>
                <div className="font-display tabular-nums text-sm font-black text-white">
                  {formatRupees(balance)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">WIN</div>
                <div className="font-display tabular-nums text-sm font-black text-yellow-300">
                  {formatRupees(lastWin)}
                </div>
              </div>
            </div>
          </div>

          {/* Right: 3D Standing Golden Temple Guardian Artwork */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <div className="w-full max-w-[260px] lg:max-w-full aspect-[3/4] rounded-2xl overflow-hidden border border-amber-400/40 shadow-[0_18px_40px_rgba(0,0,0,0.75)] relative">
              <img
                src={templeGuardianImg}
                alt="3D Golden Temple Guardian"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 to-transparent flex items-end justify-center p-2.5">
                <span className="font-display text-xs font-extrabold text-amber-200 text-center">
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          {onGoToRefer && (
            <button type="button" onClick={onGoToRefer} className="underline font-bold cursor-pointer">
              Get Bonus
            </button>
          )}
        </div>
      )}

      {/* Unified Aviator-Style Bet Bar + Embossed Circular Golden SPIN Button */}
      <div className="bg-[#161922] border border-white/10 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-8 space-y-2">
          <div className="h-10 rounded-full bg-[#0b0e14] border border-white/10 px-1.5 flex items-center justify-between">
            <button
              type="button"
              disabled={isSpinning || stake <= 10}
              onClick={() => adjustStake(stake - 10)}
              aria-label="Decrease bet amount"
              className="w-7 h-7 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-display tabular-nums text-sm font-extrabold text-white">
              Bet {formatRupees(stake)}
            </span>
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => adjustStake(stake + 10)}
              aria-label="Increase bet amount"
              className="w-7 h-7 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {AVIATOR_QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isSpinning || balance < chip}
                onClick={() => adjustStake(chip)}
                className={`h-8 rounded-full font-display tabular-nums text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                  stake === chip
                    ? 'bg-amber-400/25 text-amber-200 border border-amber-400/60'
                    : 'bg-[#0b0e14] text-slate-300 border border-white/10 hover:border-white/25'
                }`}
              >
                {chip.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-4 flex justify-center sm:justify-end">
          <button
            type="button"
            disabled={isSpinning || stake > balance}
            onClick={handleSpin}
            className="w-full sm:w-44 h-16 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 hover:from-amber-200 hover:to-amber-600 text-slate-950 font-display font-black text-sm uppercase leading-tight flex items-center justify-center gap-2 border-2 border-yellow-200/80 shadow-[0_8px_24px_rgba(245,158,11,0.45)] active:scale-[0.98] transition-transform disabled:opacity-50 cursor-pointer"
          >
            <RotateCw className={`w-5 h-5 ${isSpinning ? 'animate-spin' : ''}`} aria-hidden="true" />
            <div className="text-left">
              <div>{isSpinning ? 'Spinning...' : 'Spin'}</div>
              <div className="tabular-nums text-[11px] font-extrabold opacity-85">{formatRupees(stake)}</div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
