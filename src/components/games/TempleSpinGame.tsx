import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Lock, Minus, Plus, RotateCw, Sparkles, Zap } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { AVIATOR_QUICK_CHIPS } from '../StakeControls';

interface TempleSpinGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

type ReelSymbolId = 'wild' | 'ruby' | 'sapphire' | 'emerald' | 'topaz' | 'mult50' | 'mult500';

interface ReelSymbolSpec {
  id: ReelSymbolId;
  label: string;
  lineMult: number;
  weightBps: number;
}

const MAIN_REEL_SYMBOLS: ReelSymbolSpec[] = [
  { id: 'wild', label: 'Wild', lineMult: 3.5, weightBps: 1100 },
  { id: 'ruby', label: 'Ruby', lineMult: 2.2, weightBps: 2000 },
  { id: 'sapphire', label: 'Sapphire', lineMult: 1.6, weightBps: 2200 },
  { id: 'emerald', label: 'Emerald', lineMult: 1.2, weightBps: 2350 },
  { id: 'topaz', label: 'Topaz', lineMult: 0.85, weightBps: 2350 },
];

const FOURTH_REEL_SYMBOLS: { id: ReelSymbolId; weightBps: number }[] = [
  { id: 'wild', weightBps: 1800 },
  { id: 'ruby', weightBps: 2600 },
  { id: 'sapphire', weightBps: 2600 },
  { id: 'emerald', weightBps: 1800 },
  { id: 'mult50', weightBps: 950 },
  { id: 'mult500', weightBps: 250 },
];

// 4 rows × 4 columns paylines (4 horizontal + 2 main diagonals)
const PAYLINES_3COL: [number, number][][] = [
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
    [3, 0],
    [3, 1],
    [3, 2],
  ],
  [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  [
    [3, 0],
    [2, 1],
    [1, 2],
  ],
];

const TUMBLED_STRIP: ReelSymbolId[] = [
  'ruby',
  'wild',
  'sapphire',
  'emerald',
  'topaz',
  'mult50',
  'ruby',
  'sapphire',
  'wild',
  'emerald',
  'topaz',
  'mult500',
];

function pickMainSymbol(): ReelSymbolId {
  const total = MAIN_REEL_SYMBOLS.reduce((acc, s) => acc + s.weightBps, 0);
  const roll = cryptoInt(total);
  let cursor = 0;
  for (const sym of MAIN_REEL_SYMBOLS) {
    cursor += sym.weightBps;
    if (roll < cursor) return sym.id;
  }
  return 'topaz';
}

function pickFourthSymbol(): ReelSymbolId {
  const total = FOURTH_REEL_SYMBOLS.reduce((acc, s) => acc + s.weightBps, 0);
  const roll = cryptoInt(total);
  let cursor = 0;
  for (const sym of FOURTH_REEL_SYMBOLS) {
    cursor += sym.weightBps;
    if (roll < cursor) return sym.id;
  }
  return 'ruby';
}

function createInitialGrid(): ReelSymbolId[][] {
  return [
    ['wild', 'ruby', 'sapphire', 'mult50'],
    ['ruby', 'wild', 'sapphire', 'mult500'],
    ['sapphire', 'emerald', 'wild', 'mult50'],
    ['topaz', 'ruby', 'emerald', 'wild'],
  ];
}

const Gem3DCell: React.FC<{ symbol: ReelSymbolId; highlighted: boolean }> = ({ symbol, highlighted }) => (
  <div
    className={`relative aspect-square rounded-xl p-1 bg-gradient-to-b from-[#fcd34d] via-[#d97706] to-[#78350f] shadow-[0_5px_12px_rgba(0,0,0,0.65),inset_0_1px_2px_rgba(255,255,255,0.65)] transition-transform duration-150 ${
      highlighted ? 'ring-2 ring-yellow-200 scale-[1.04]' : ''
    }`}
  >
    <div className="w-full h-full rounded-lg bg-gradient-to-b from-[#2b1708] via-[#1b0f05] to-[#0e0702] border border-amber-300/35 flex items-center justify-center p-1 relative overflow-hidden">
      {symbol === 'wild' ? (
        <div className="w-full h-full rounded-lg bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-800 border border-yellow-200 flex flex-col items-center justify-center shadow-[inset_0_2px_6px_rgba(255,255,255,0.65)]">
          <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-red-900 drop-shadow" aria-hidden="true" />
          <span className="font-display text-[9px] font-black tracking-wider text-red-950 uppercase leading-none mt-0.5">
            WILD
          </span>
        </div>
      ) : symbol === 'mult50' || symbol === 'mult500' ? (
        <div
          className={`w-full h-full rounded-full border-2 flex flex-col items-center justify-center shadow-[0_0_16px_rgba(251,191,36,0.65)] ${
            symbol === 'mult500'
              ? 'bg-gradient-to-b from-yellow-200 via-amber-400 to-red-600 border-yellow-100 text-slate-950'
              : 'bg-gradient-to-b from-fuchsia-400 via-purple-600 to-indigo-900 border-fuchsia-200 text-white'
          }`}
        >
          <span className="font-display text-xs sm:text-sm font-black leading-none">
            {symbol === 'mult500' ? '500×' : '50×'}
          </span>
          <span className="text-[8px] font-bold uppercase tracking-wider opacity-85">Boost</span>
        </div>
      ) : symbol === 'ruby' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(239,68,68,0.6)]" aria-hidden="true">
          <defs>
            <radialGradient id="rubyFacet4x4" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#fecaca" />
              <stop offset="35%" stopColor="#ef4444" />
              <stop offset="80%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#450a0a" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="24" fill="url(#rubyFacet4x4)" stroke="#fca5a5" strokeWidth="2" />
          <polygon points="32,12 46,22 46,42 32,52 18,42 18,22" fill="none" stroke="#fee2e2" strokeOpacity="0.6" strokeWidth="1.5" />
          <ellipse cx="24" cy="21" rx="5" ry="2.6" fill="#ffffff" opacity="0.7" transform="rotate(-25 24 21)" />
        </svg>
      ) : symbol === 'sapphire' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(59,130,246,0.6)]" aria-hidden="true">
          <defs>
            <radialGradient id="sapphireFacet4x4" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#dbeafe" />
              <stop offset="35%" stopColor="#3b82f6" />
              <stop offset="80%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#172554" />
            </radialGradient>
          </defs>
          <polygon points="22,8 42,8 56,22 56,42 42,56 22,56 8,42 8,22" fill="url(#sapphireFacet4x4)" stroke="#93c5fd" strokeWidth="2" />
          <ellipse cx="24" cy="20" rx="5" ry="2.4" fill="#ffffff" opacity="0.72" transform="rotate(-25 24 20)" />
        </svg>
      ) : symbol === 'emerald' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(16,185,129,0.6)]" aria-hidden="true">
          <defs>
            <radialGradient id="emeraldFacet4x4" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#d1fae5" />
              <stop offset="38%" stopColor="#10b981" />
              <stop offset="85%" stopColor="#047857" />
              <stop offset="100%" stopColor="#022c22" />
            </radialGradient>
          </defs>
          <rect x="12" y="10" width="40" height="44" rx="8" fill="url(#emeraldFacet4x4)" stroke="#6ee7b7" strokeWidth="2" />
          <ellipse cx="24" cy="19" rx="5" ry="2.2" fill="#ffffff" opacity="0.7" transform="rotate(-20 24 19)" />
        </svg>
      ) : (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(245,158,11,0.55)]" aria-hidden="true">
          <defs>
            <radialGradient id="topazFacet4x4" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="38%" stopColor="#f59e0b" />
              <stop offset="85%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#451a03" />
            </radialGradient>
          </defs>
          <polygon points="32,8 54,32 32,56 10,32" fill="url(#topazFacet4x4)" stroke="#fde68a" strokeWidth="2" />
          <ellipse cx="27" cy="22" rx="4.5" ry="2" fill="#ffffff" opacity="0.75" transform="rotate(-28 27 22)" />
        </svg>
      )}
    </div>
  </div>
);

export const TempleSpinGame: React.FC<TempleSpinGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<number>(100);
  const [turboMode, setTurboMode] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [colSpinning, setColSpinning] = useState<[boolean, boolean, boolean, boolean]>([
    false,
    false,
    false,
    false,
  ]);
  const [grid, setGrid] = useState<ReelSymbolId[][]>(() => createInitialGrid());
  const [winningCells, setWinningCells] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState<number>(0);
  const [statusLabel, setStatusLabel] = useState<string>('Bet above ₹10 to unlock 4th 50×/500× Bonus Column');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const isFourthUnlocked = stake > 10;

  const baseColMs = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 120;
    }
    return turboMode ? 420 : 820;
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

    const fourthOpen = res.stake > 10;
    setIsSpinning(true);
    setColSpinning([true, true, true, fourthOpen]);
    setWinningCells(new Set());
    setLastWin(0);
    setStatusLabel(fourthOpen ? 'All 4×4 Temple Reels spinning...' : '3×4 Reels spinning (4th locked at ₹10)...');
    soundFx.launch();

    // True unbiased 0.1% (1 in 1000) Grand Jackpot Roll where 50x / 500x + matching paylines land
    const jackpotHit = cryptoInt(1000) === 0;

    let finalGrid: ReelSymbolId[][];
    if (jackpotHit) {
      const megaBoost: ReelSymbolId = cryptoInt(5) === 0 ? 'mult500' : 'mult50';
      finalGrid = [
        ['wild', 'wild', 'wild', megaBoost],
        ['ruby', 'ruby', 'ruby', 'wild'],
        ['sapphire', 'sapphire', 'sapphire', megaBoost],
        ['wild', 'wild', 'wild', 'mult500'],
      ];
    } else {
      finalGrid = Array.from({ length: 4 }, () => [
        pickMainSymbol(),
        pickMainSymbol(),
        pickMainSymbol(),
        fourthOpen ? pickFourthSymbol() : 'mult50',
      ]);
    }

    const stepGap = turboMode ? 120 : 210;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    [0, 1, 2, 3].forEach((colIdx) => {
      const tId = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setGrid((prev) =>
          prev.map((row, rIdx) => {
            const copy = [...row];
            copy[colIdx] = finalGrid[rIdx][colIdx];
            return copy;
          })
        );
        setColSpinning((prev) => {
          const next = [...prev] as [boolean, boolean, boolean, boolean];
          next[colIdx] = false;
          return next;
        });
        soundFx.click();

        if (colIdx === 3) {
          // Settle complete 4x4 spin
          let totalLineMult = 0;
          const winKeys = new Set<string>();

          PAYLINES_3COL.forEach((line) => {
            const syms = line.map(([r, c]) => finalGrid[r][c]);
            const nonWild = syms.filter((s) => s !== 'wild');
            let matchedSym: ReelSymbolId | null = null;
            if (nonWild.length === 0) {
              matchedSym = 'wild';
            } else if (nonWild.every((s) => s === nonWild[0])) {
              matchedSym = nonWild[0];
            }

            if (matchedSym) {
              const spec = MAIN_REEL_SYMBOLS.find((x) => x.id === matchedSym);
              if (spec) {
                let rowBoost = 1;
                line.forEach(([r, c]) => winKeys.add(`${r}-${c}`));

                // Check 4th column if unlocked (> ₹10 bet)
                if (fourthOpen) {
                  const rowIdx = line[0][0];
                  const fourthSym = finalGrid[rowIdx][3];
                  if (fourthSym === 'mult500') {
                    rowBoost = 500;
                    winKeys.add(`${rowIdx}-3`);
                  } else if (fourthSym === 'mult50') {
                    rowBoost = 50;
                    winKeys.add(`${rowIdx}-3`);
                  } else if (fourthSym === 'wild' || fourthSym === matchedSym) {
                    rowBoost = 2.5;
                    winKeys.add(`${rowIdx}-3`);
                  }
                }

                totalLineMult += spec.lineMult * rowBoost;
              }
            }
          });

          const effectiveMult = Math.round(totalLineMult * 100) / 100;
          const payout =
            effectiveMult > 0 ? Math.min(res.stake * 1000, Math.round(res.stake * effectiveMult * 100) / 100) : 0;

          setWinningCells(winKeys);
          setLastWin(payout);

          if (payout > 0) {
            walletService.creditPayout(payout);
            soundFx.cashOut();
            setStatusLabel(
              jackpotHit
                ? `0.1% MEGA JACKPOT! Won ${formatRupees(payout)}!`
                : `Temple Win! ${effectiveMult.toFixed(2)}× · +${formatRupees(payout)}`
            );
          } else {
            setStatusLabel(
              fourthOpen
                ? 'No payline match · Spin again!'
                : 'No payline match · Raise bet above ₹10 to unlock 50×/500× Reel'
            );
          }

          walletService.recordHistory({
            type: 'game',
            game: 'Temple 4×4',
            stake: res.stake,
            multiplier: payout > 0 ? effectiveMult : 0,
            payout,
            summary:
              payout > 0
                ? `${jackpotHit ? '0.1% Jackpot · ' : ''}Temple 4×4 · Won ${formatRupees(payout)}`
                : `Temple 4×4 · No line match`,
          });

          setIsSpinning(false);
        }
      }, baseColMs + colIdx * stepGap);
      timersRef.current.push(tId);
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Centered Full-Width 4x4 Golden Temple Reel Machine (Zero Blocking Side Image) */}
      <div
        className="relative rounded-3xl overflow-hidden border border-amber-500/45 shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-3.5 sm:p-5"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(251,191,36,0.28) 0%, rgba(146,64,14,0.35) 45%, rgba(17,12,24,0.98) 85%)',
        }}
      >
        <div className="rounded-2xl bg-gradient-to-b from-[#6b4423] via-[#4a2e16] to-[#2c190b] p-3 sm:p-4 border-2 border-[#c28e4f]/65 shadow-[inset_0_2px_12px_rgba(255,215,140,0.28),0_18px_40px_rgba(0,0,0,0.75)] space-y-3">
          {/* Carved Temple Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#2b1709] via-[#4a2b13] to-[#2b1709] border border-amber-400/35">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm sm:text-base font-black tracking-wide bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-transparent">
                TEMPLE GUARDIAN 4×4
              </span>
              <span className="font-mono text-[11px] font-bold text-amber-300/90">0.1% Jackpot</span>
            </div>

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

          {/* 4x4 Visible Tumbling Columns */}
          <div className="grid grid-cols-4 gap-2 sm:gap-3 bg-[#140b05] rounded-2xl p-2.5 sm:p-3 border border-amber-500/35 shadow-inner">
            {[0, 1, 2, 3].map((colIdx) => {
              const isColLocked = colIdx === 3 && !isFourthUnlocked;
              const isColTumbling = colSpinning[colIdx];

              return (
                <div
                  key={colIdx}
                  className={`relative rounded-xl overflow-hidden ${
                    colIdx === 3
                      ? 'bg-gradient-to-b from-[#450a0a]/90 via-[#6b1414]/80 to-[#450a0a]/90 p-1 border border-amber-400/45'
                      : ''
                  }`}
                >
                  {isColTumbling ? (
                    <div className="aspect-[1/4] overflow-hidden relative rounded-lg">
                      <div className="animate-reel-tumble flex flex-col gap-2">
                        {TUMBLED_STRIP.map((sym, sIdx) => (
                          <Gem3DCell key={`tumble-${colIdx}-${sIdx}`} symbol={sym} highlighted={false} />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-rows-4 gap-2">
                      {[0, 1, 2, 3].map((rowIdx) => (
                        <Gem3DCell
                          key={`${rowIdx}-${colIdx}`}
                          symbol={grid[rowIdx][colIdx]}
                          highlighted={winningCells.has(`${rowIdx}-${colIdx}`)}
                        />
                      ))}
                    </div>
                  )}

                  {/* Lock Veil on 4th Column when Bet <= ₹10 */}
                  {isColLocked && (
                    <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-2 text-center gap-1.5">
                      <span className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-300/60 flex items-center justify-center text-amber-300">
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="font-display text-[11px] font-black text-amber-200 leading-tight">
                        Bet &gt; ₹10
                      </span>
                      <span className="text-[10px] text-amber-300/85 leading-tight">
                        Unlocks 50× / 500×
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Status + Balance & WIN Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#1b0f07]/95 border border-amber-400/25 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
              <Sparkles className="w-3.5 h-3.5 text-yellow-400 shrink-0" aria-hidden="true" />
              <span>{statusLabel}</span>
            </div>

            <div className="flex items-center gap-4 ml-auto font-display tabular-nums">
              <div>
                <span className="text-[10px] text-amber-200/70 uppercase mr-1.5">Balance</span>
                <span className="text-xs sm:text-sm font-black text-white">{formatRupees(balance)}</span>
              </div>
              <div>
                <span className="text-[10px] text-amber-300 uppercase mr-1.5">Win</span>
                <span className="text-xs sm:text-sm font-black text-yellow-300">{formatRupees(lastWin)}</span>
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

      {/* Unified Aviator-Style Bet Bar + Golden SPIN Trigger */}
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
