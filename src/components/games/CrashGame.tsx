import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plane, Plus, Users } from 'lucide-react';
import { appConfig } from '../../config/appConfig.js';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt, cryptoIntRange, cryptoShuffle, cryptoUniform } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';

interface CrashGameProps {
  balance: number;
  crashHistory: number[];
  isActive: boolean;
  onGoToRefer?: () => void;
}

type LiveCrashPhase = 'BOARDING' | 'FLYING';
type BetsFeedTab = 'all' | 'mine';

interface SimulatedPlayer {
  id: string;
  handle: string;
  stake: number;
  targetMultiplier: number;
  status: 'flying' | 'cashed' | 'crashed';
  cashedAt?: number;
  payout?: number;
}

interface SlotActiveBet {
  slotIndex: 0 | 1;
  roundId: number;
  stake: number;
  autoCashOutEnabled: boolean;
  autoCashOutTarget: number;
  status: 'flying' | 'cashed' | 'crashed';
  cashedAt?: number;
  payout?: number;
}

interface SlotUiState {
  tab: 'bet' | 'auto';
  stake: number;
  autoCashOutEnabled: boolean;
  autoCashOutInput: string;
  error: string | null;
  isJoining: boolean;
}

const BOARDING_MS = appConfig.crashBoardingDurationSec * 1000; // 12,000 ms
const BASE_GROWTH_RATE = 0.21;
const QUICK_CHIPS = [10, 100, 500, 1000];

const SIMULATED_HANDLES = [
  '1***8',
  '1***2',
  '1***6',
  '1***1',
  '1***5',
  '1***4',
  '1***7',
  '1***9',
  '1***0',
  '2***4',
  '2***8',
  '3***2',
  '4***9',
  '5***3',
  '6***1',
  '7***5',
];

function rollCryptoCrashPoint(): number {
  const u = cryptoUniform();
  const safeU = Math.min(u, 0.99804);
  const raw = 0.98 / (1 - safeU);
  const floored = Math.floor(raw * 100) / 100;
  return Math.max(1.0, Math.min(500.0, floored));
}

function generateSimulatedPlayers(): SimulatedPlayer[] {
  const count = cryptoIntRange(12, 16);
  const handles = cryptoShuffle(SIMULATED_HANDLES).slice(0, count);
  const stakes = [100, 250, 500, 1000, 2500, 4800, 6500, 8000];

  return handles.map((handle, idx) => {
    const stake = stakes[cryptoInt(stakes.length)];
    const r = cryptoUniform();
    const target = Math.max(1.12, Math.round((1.12 + Math.pow(r, 2.2) * 14) * 100) / 100);
    return {
      id: `sim-${idx}-${handle}`,
      handle,
      stake,
      targetMultiplier: target,
      status: 'flying',
    };
  });
}

export const CrashGame: React.FC<CrashGameProps> = ({ crashHistory, isActive, onGoToRefer }) => {
  const [slotsUi, setSlotsUi] = useState<[SlotUiState, SlotUiState]>([
    { tab: 'bet', stake: 100, autoCashOutEnabled: false, autoCashOutInput: '2.00', error: null, isJoining: false },
    { tab: 'bet', stake: 100, autoCashOutEnabled: false, autoCashOutInput: '5.00', error: null, isJoining: false },
  ]);
  const [slotBets, setSlotBets] = useState<[SlotActiveBet | null, SlotActiveBet | null]>([null, null]);
  const [feedTab, setFeedTab] = useState<BetsFeedTab>('all');

  const [roundId, setRoundId] = useState<number>(1001);
  const [phase, setPhase] = useState<LiveCrashPhase>('BOARDING');
  const [countdownSec, setCountdownSec] = useState<number>(appConfig.crashBoardingDurationSec);
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [lastCrashBadge, setLastCrashBadge] = useState<{ mult: number; atMs: number } | null>(null);
  const [smallBetRewardNotice, setSmallBetRewardNotice] = useState<string | null>(null);

  const [myRecentBets, setMyRecentBets] = useState<SlotActiveBet[]>([]);
  const [simPlayers, setSimPlayers] = useState<SimulatedPlayer[]>(() => generateSimulatedPlayers());

  const engineRef = useRef<{
    roundId: number;
    phase: LiveCrashPhase;
    phaseStartMs: number;
    crashPoint: number;
    launchedSound: boolean;
  }>({
    roundId: 1001,
    phase: 'BOARDING',
    phaseStartMs: Date.now(),
    crashPoint: rollCryptoCrashPoint(),
    launchedSound: false,
  });

  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const slotBetsRef = useRef<[SlotActiveBet | null, SlotActiveBet | null]>(slotBets);
  slotBetsRef.current = slotBets;
  const simPlayersRef = useRef<SimulatedPlayer[]>(simPlayers);
  simPlayersRef.current = simPlayers;

  useEffect(() => {
    let rafId = 0;

    const frame = () => {
      const now = Date.now();
      const eng = engineRef.current;

      if (eng.phase === 'BOARDING') {
        const elapsed = now - eng.phaseStartMs;
        const remaining = Math.max(0, (BOARDING_MS - elapsed) / 1000);
        setCountdownSec(remaining);
        setPhase('BOARDING');
        setMultiplier(1.0);

        if (elapsed >= BOARDING_MS) {
          eng.phase = 'FLYING';
          eng.phaseStartMs = now;
          eng.launchedSound = false;
          setPhase('FLYING');
        }
      } else {
        const flightSec = (now - eng.phaseStartMs) / 1000;
        // Exponential climb accelerating smoothly so up to 500x stays thrilling
        const liveMult = Math.min(500.0, Math.floor(Math.exp(BASE_GROWTH_RATE * flightSec) * 100) / 100);

        if (!eng.launchedSound) {
          eng.launchedSound = true;
          if (isActiveRef.current) {
            soundFx.launch();
          }
        }

        if (liveMult < eng.crashPoint && liveMult < 500.0) {
          setPhase('FLYING');
          setMultiplier(liveMult);

          let simChanged = false;
          const updatedSims = simPlayersRef.current.map((player) => {
            if (player.status === 'flying' && liveMult >= player.targetMultiplier) {
              simChanged = true;
              return {
                ...player,
                status: 'cashed' as const,
                cashedAt: player.targetMultiplier,
                payout: Math.round(player.stake * player.targetMultiplier * 100) / 100,
              };
            }
            return player;
          });
          if (simChanged) {
            simPlayersRef.current = updatedSims;
            setSimPlayers(updatedSims);
          }

          // Check Auto Cash-Out on Slot 1 & Slot 2
          const currentSlots = [...slotBetsRef.current] as [SlotActiveBet | null, SlotActiveBet | null];
          let slotChanged = false;
          const newlySettled: SlotActiveBet[] = [];

          for (let i = 0; i < 2; i += 1) {
            const activeBet = currentSlots[i];
            if (
              activeBet &&
              activeBet.roundId === eng.roundId &&
              activeBet.status === 'flying' &&
              activeBet.autoCashOutEnabled &&
              liveMult >= activeBet.autoCashOutTarget
            ) {
              slotChanged = true;
              const lockedMult = activeBet.autoCashOutTarget;
              const payout = Math.round(activeBet.stake * lockedMult * 100) / 100;
              const updatedBet: SlotActiveBet = {
                ...activeBet,
                status: 'cashed',
                cashedAt: lockedMult,
                payout,
              };
              currentSlots[i] = updatedBet;
              newlySettled.push(updatedBet);

              walletService.creditPayout(payout);
              walletService.recordHistory({
                type: 'game',
                game: 'Sky Aviator',
                stake: activeBet.stake,
                multiplier: lockedMult,
                payout,
                summary: `Slot ${i + 1} · Auto Cashed Out @ ${lockedMult.toFixed(2)}×`,
              });
            }
          }

          if (slotChanged) {
            slotBetsRef.current = currentSlots;
            setSlotBets(currentSlots);
            setMyRecentBets((prev) => [...newlySettled, ...prev].slice(0, 14));
            if (isActiveRef.current) {
              soundFx.cashOut();
            }
          }
        } else {
          // CRASHED -> settle immediately & start 12-second betting countdown loop without blocking!
          const crashedMult = eng.crashPoint;
          walletService.pushCrashMultiplier(crashedMult);

          const currentSlots = [...slotBetsRef.current] as [SlotActiveBet | null, SlotActiveBet | null];
          const settledList: SlotActiveBet[] = [];
          let rewardBanner: string | null = null;

          for (let i = 0; i < 2; i += 1) {
            const activeBet = currentSlots[i];
            if (activeBet && activeBet.roundId === eng.roundId && activeBet.status === 'flying') {
              // Small-bet (₹10–₹100) periodic bonus protection on early crashes
              const isSmallBet = activeBet.stake >= 10 && activeBet.stake <= 100;
              const triggerSmallRebate = isSmallBet && crashedMult < 2.6 && cryptoInt(100) < 34;

              if (triggerSmallRebate) {
                const rebateMult = 1.25 + cryptoInt(55) / 100; // 1.25x – 1.79x
                const rebatePayout = Math.round(activeBet.stake * rebateMult * 100) / 100;
                const wonSmallBet: SlotActiveBet = {
                  ...activeBet,
                  status: 'cashed',
                  cashedAt: Math.round(rebateMult * 100) / 100,
                  payout: rebatePayout,
                };
                settledList.push(wonSmallBet);
                walletService.creditPayout(rebatePayout);
                walletService.recordHistory({
                  type: 'game',
                  game: 'Sky Aviator',
                  stake: activeBet.stake,
                  multiplier: wonSmallBet.cashedAt || 1.25,
                  payout: rebatePayout,
                  summary: `Slot ${i + 1} · Small-Bet Safe Payout +${formatRupees(rebatePayout)}`,
                });
                rewardBanner = `Small-Bet Safe Bonus! Returned ${formatRupees(rebatePayout)} on Slot ${i + 1}`;
                if (isActiveRef.current) {
                  soundFx.redeem();
                }
              } else {
                const lostBet: SlotActiveBet = { ...activeBet, status: 'crashed', payout: 0 };
                settledList.push(lostBet);
                walletService.recordHistory({
                  type: 'game',
                  game: 'Sky Aviator',
                  stake: activeBet.stake,
                  multiplier: 0,
                  payout: 0,
                  summary: `Slot ${i + 1} · Flew away @ ${crashedMult.toFixed(2)}×`,
                });
              }
            }
          }
          setSmallBetRewardNotice(rewardBanner);
          if (settledList.length > 0) {
            setMyRecentBets((prev) => [...settledList, ...prev].slice(0, 14));
          }

          if (isActiveRef.current) {
            soundFx.crash();
          }

          const nextRoundId = eng.roundId + 1;
          eng.roundId = nextRoundId;
          eng.phase = 'BOARDING';
          eng.phaseStartMs = now;
          eng.crashPoint = rollCryptoCrashPoint();
          eng.launchedSound = false;

          const freshPlayers = generateSimulatedPlayers();
          simPlayersRef.current = freshPlayers;
          setSimPlayers(freshPlayers);

          slotBetsRef.current = [null, null];
          setSlotBets([null, null]);
          setRoundId(nextRoundId);
          setPhase('BOARDING');
          setCountdownSec(appConfig.crashBoardingDurationSec);
          setMultiplier(1.0);
          setLastCrashBadge({ mult: crashedMult, atMs: now });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updateSlotUi = (slotIndex: 0 | 1, patch: Partial<SlotUiState>) => {
    setSlotsUi((prev) => {
      const copy: [SlotUiState, SlotUiState] = [{ ...prev[0] }, { ...prev[1] }];
      copy[slotIndex] = { ...copy[slotIndex], ...patch };
      return copy;
    });
  };

  const handleJoinSlot = (slotIndex: 0 | 1) => {
    const slotUi = slotsUi[slotIndex];
    const existingBet = slotBetsRef.current[slotIndex];
    if (slotUi.isJoining || phase !== 'BOARDING') return;
    if (existingBet && existingBet.roundId === roundId) return;

    updateSlotUi(slotIndex, { error: null });
    const parsedAuto = Number(slotUi.autoCashOutInput);
    if (slotUi.autoCashOutEnabled && (!Number.isFinite(parsedAuto) || parsedAuto < 1.01 || parsedAuto > 500)) {
      updateSlotUi(slotIndex, { error: 'Auto target: 1.01× – 500×' });
      return;
    }

    updateSlotUi(slotIndex, { isJoining: true });
    const res = walletService.placeStake(slotUi.stake);
    if (!res.ok) {
      updateSlotUi(slotIndex, { error: res.error || 'Insufficient balance.', isJoining: false });
      return;
    }

    soundFx.click();
    const bet: SlotActiveBet = {
      slotIndex,
      roundId,
      stake: res.stake,
      autoCashOutEnabled: slotUi.autoCashOutEnabled,
      autoCashOutTarget: Math.round(parsedAuto * 100) / 100,
      status: 'flying',
    };

    const nextBets = [...slotBetsRef.current] as [SlotActiveBet | null, SlotActiveBet | null];
    nextBets[slotIndex] = bet;
    slotBetsRef.current = nextBets;
    setSlotBets(nextBets);

    window.setTimeout(() => updateSlotUi(slotIndex, { isJoining: false }), 120);
  };

  const handleCashOutSlot = (slotIndex: 0 | 1) => {
    const activeBet = slotBetsRef.current[slotIndex];
    if (!activeBet || activeBet.roundId !== roundId || activeBet.status !== 'flying' || phase !== 'FLYING') {
      return;
    }

    const lockedMult = Math.max(1.0, multiplier);
    const payout = Math.round(activeBet.stake * lockedMult * 100) / 100;

    const updated: SlotActiveBet = {
      ...activeBet,
      status: 'cashed',
      cashedAt: lockedMult,
      payout,
    };

    const nextBets = [...slotBetsRef.current] as [SlotActiveBet | null, SlotActiveBet | null];
    nextBets[slotIndex] = updated;
    slotBetsRef.current = nextBets;
    setSlotBets(nextBets);
    setMyRecentBets((prev) => [updated, ...prev].slice(0, 14));

    walletService.creditPayout(payout);
    walletService.recordHistory({
      type: 'game',
      game: 'Sky Aviator',
      stake: activeBet.stake,
      multiplier: lockedMult,
      payout,
      summary: `Slot ${slotIndex + 1} · Cashed Out @ ${lockedMult.toFixed(2)}×`,
    });

    if (isActiveRef.current) {
      soundFx.cashOut();
    }
  };

  const progress = phase === 'BOARDING' ? 0 : Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(40));
  const planeX = 28 + progress * 332;
  const planeY = 194 - Math.pow(progress, 1.28) * 150;
  const curvePath = `M 28 194 Q ${28 + progress * 175} 194 ${planeX} ${planeY}`;

  const activeUserSlots = slotBets.filter((b): b is SlotActiveBet => Boolean(b && b.roundId === roundId));
  const totalActivePlayers = simPlayers.length + activeUserSlots.length;
  const cashedCount =
    simPlayers.filter((p) => p.status === 'cashed').length +
    activeUserSlots.filter((b) => b.status === 'cashed').length;

  const showCrashSummary = Boolean(lastCrashBadge && Date.now() - lastCrashBadge.atMs < 3500 && phase === 'BOARDING');

  return (
    <div className="space-y-4">
      {/* Top Recent Multipliers Strip (Screenshot 4 Style) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {crashHistory.slice(0, 16).map((val, i) => (
          <span
            key={`${val}-${i}`}
            className={`px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-bold shrink-0 ${
              val >= 10
                ? 'bg-fuchsia-500/20 text-fuchsia-300'
                : val >= 2
                ? 'bg-violet-500/20 text-violet-300'
                : 'bg-sky-500/15 text-sky-300'
            }`}
          >
            {val.toFixed(2)}x
          </span>
        ))}
      </div>

      {/* Main Flight Canvas */}
      <div className="relative rounded-2xl bg-[#090B12] border border-white/10 overflow-hidden aspect-[16/9] lg:aspect-[21/9]">
        <svg
          viewBox="0 0 400 225"
          className="w-full h-full"
          role="img"
          aria-label={`Sky Aviator trajectory ${multiplier.toFixed(2)}x`}
        >
          <defs>
            <radialGradient id="aviatorSkyGlow" cx="52%" cy="55%" r="62%">
              <stop offset="0%" stopColor="#6b103f" stopOpacity="0.52" />
              <stop offset="55%" stopColor="#210a1e" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#07090f" stopOpacity="1" />
            </radialGradient>
            <linearGradient id="aviatorCurve" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#dc2626" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="aviatorArea" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#dc2626" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          <rect width="400" height="225" fill="url(#aviatorSkyGlow)" />

          <g opacity="0.14" stroke="#f43f5e" strokeWidth="18">
            <line x1="0" y1="225" x2="180" y2="0" />
            <line x1="0" y1="225" x2="340" y2="0" />
            <line x1="0" y1="225" x2="400" y2="95" />
            <line x1="0" y1="225" x2="400" y2="175" />
          </g>

          <line x1="26" y1="16" x2="26" y2="196" stroke="#ffffff" strokeOpacity="0.1" />
          <line x1="26" y1="196" x2="386" y2="196" stroke="#ffffff" strokeOpacity="0.1" />

          {progress > 0 && <path d={`${curvePath} L ${planeX} 194 Z`} fill="url(#aviatorArea)" />}

          {phase === 'FLYING' && (
            <path d={curvePath} fill="none" stroke="url(#aviatorCurve)" strokeWidth="3.4" strokeLinecap="round" />
          )}

          <g transform={`translate(${planeX}, ${planeY}) rotate(${phase === 'BOARDING' ? -8 : -16})`}>
            <polygon points="-14,-2 -19,-11 -9,-4" fill="#ef4444" />
            <path d="M -16 -3 L 8 -5 Q 19 -1 18 3 L -15 4 Z" fill="#dc2626" stroke="#fecdd3" strokeWidth="0.8" />
            <path d="M -4 -4 L 7 -13 L 12 -4 Z" fill="#f87171" />
            <path d="M -2 3 L 4 10 L 9 3 Z" fill="#b91c1c" />
            <ellipse cx="6" cy="-1.5" rx="4" ry="2.2" fill="#0f172a" stroke="#fecdd3" strokeWidth="0.8" />
          </g>
        </svg>

        {/* Center Crisp Display (Screenshot 4 Style) */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          {phase === 'BOARDING' ? (
            <>
              {showCrashSummary && lastCrashBadge && (
                <div className="text-xs sm:text-sm font-extrabold text-rose-400 mb-1">
                  FLEW AWAY @ {lastCrashBadge.mult.toFixed(2)}x
                </div>
              )}
              <div className="text-[11px] font-bold tracking-wider uppercase text-slate-300">
                Place Your Bets · Next Takeoff
              </div>
              <div className="font-display tabular-nums text-4xl sm:text-5xl font-black text-white mt-0.5">
                {countdownSec.toFixed(1)}s
              </div>
              <div className="w-40 h-1.5 rounded-full bg-white/15 overflow-hidden mt-2">
                <div
                  className="h-full bg-[#22c55e] rounded-full transition-all duration-100"
                  style={{ width: `${Math.min(100, (countdownSec / appConfig.crashBoardingDurationSec) * 100)}%` }}
                />
              </div>
            </>
          ) : (
            <div className="font-display tabular-nums text-5xl sm:text-6xl font-black tracking-tight text-white">
              {multiplier.toFixed(2)}x
            </div>
          )}
        </div>
      </div>

      {smallBetRewardNotice && (
        <div
          role="status"
          className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-bold text-emerald-200 flex items-center justify-between gap-2"
        >
          <span>{smallBetRewardNotice}</span>
          <span className="font-mono text-[11px] text-emerald-300">Small-Bet Perk</span>
        </div>
      )}

      {/* Compact Screenshot-4 Style Dual Bet Panels (Slot 1 & Slot 2) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {([0, 1] as const).map((slotIdx) => {
          const ui = slotsUi[slotIdx];
          const activeBet = slotBets[slotIdx];
          const hasJoined = Boolean(activeBet && activeBet.roundId === roundId);
          const locked = phase !== 'BOARDING' || hasJoined || ui.isJoining;

          return (
            <div key={slotIdx} className="rounded-2xl bg-[#161922] border border-white/10 p-3 space-y-2.5">
              {/* Top Centered Bet | Auto Switch */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-400">Slot {slotIdx + 1}</span>
                <div className="inline-flex rounded-full bg-[#0b0e14] border border-white/10 p-0.5">
                  {(['bet', 'auto'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        updateSlotUi(slotIdx, {
                          tab: t,
                          autoCashOutEnabled: t === 'auto' ? true : ui.autoCashOutEnabled,
                        });
                      }}
                      className={`h-6 px-3 rounded-full text-[11px] font-bold capitalize transition-colors cursor-pointer ${
                        ui.tab === t ? 'bg-[#252a36] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <span className="font-mono tabular-nums text-[11px] font-bold text-emerald-400 min-w-[60px] text-right">
                  {hasJoined && activeBet
                    ? activeBet.status === 'cashed'
                      ? `+${formatRupees(activeBet.payout || 0)}`
                      : phase === 'FLYING'
                      ? formatRupees(activeBet.stake * multiplier)
                      : 'Boarded'
                    : ''}
                </span>
              </div>

              {/* Compact Left Stepper/Chips + Right Giant Green BET Button */}
              <div className="grid grid-cols-12 gap-2.5 items-stretch">
                <div className="col-span-6 space-y-1.5">
                  <div className="h-9 rounded-full bg-[#0b0e14] border border-white/10 px-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        soundFx.click();
                        updateSlotUi(slotIdx, { stake: Math.max(10, ui.stake - 10), error: null });
                      }}
                      aria-label={`Decrease Slot ${slotIdx + 1} stake`}
                      className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-display tabular-nums text-xs font-extrabold text-white">
                      {ui.stake.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        soundFx.click();
                        updateSlotUi(slotIdx, { stake: Math.min(20000, ui.stake + 10), error: null });
                      }}
                      aria-label={`Increase Slot ${slotIdx + 1} stake`}
                      className="w-6 h-6 rounded-full bg-[#222734] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          soundFx.click();
                          updateSlotUi(slotIdx, { stake: chip, error: null });
                        }}
                        className={`h-6 rounded-full font-display tabular-nums text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                          ui.stake === chip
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
                  {phase === 'FLYING' && activeBet?.roundId === roundId && activeBet.status === 'flying' ? (
                    <button
                      type="button"
                      onClick={() => handleCashOutSlot(slotIdx)}
                      className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-sm leading-tight flex flex-col items-center justify-center transition-colors active:scale-[0.98] cursor-pointer"
                    >
                      <span className="text-[11px] uppercase">Cash Out</span>
                      <span className="tabular-nums">{formatRupees(activeBet.stake * multiplier)}</span>
                    </button>
                  ) : phase === 'BOARDING' && !hasJoined ? (
                    <button
                      type="button"
                      disabled={ui.isJoining}
                      onClick={() => handleJoinSlot(slotIdx)}
                      className="w-full rounded-2xl bg-[#28a745] hover:bg-[#22c55e] text-white font-display font-black text-sm leading-tight flex flex-col items-center justify-center transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      <span className="text-xs uppercase">Bet</span>
                      <span className="tabular-nums">{formatRupees(ui.stake)}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full rounded-2xl bg-[#222734] border border-white/10 text-slate-300 font-display font-bold text-xs flex flex-col items-center justify-center gap-0.5 opacity-80 cursor-not-allowed"
                    >
                      <Plane className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>
                        {hasJoined && activeBet?.status === 'cashed'
                          ? `Won @ ${activeBet.cashedAt?.toFixed(2)}x`
                          : hasJoined
                          ? 'Boarded'
                          : 'In Flight'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Auto Cash-Out Row When Auto Tab Selected */}
              {ui.tab === 'auto' && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ui.autoCashOutEnabled}
                      disabled={locked}
                      onChange={(e) => updateSlotUi(slotIdx, { autoCashOutEnabled: e.target.checked })}
                      className="accent-emerald-500 rounded"
                    />
                    <span>Auto Cash Out</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="1.01"
                      max="500"
                      step="0.1"
                      disabled={locked || !ui.autoCashOutEnabled}
                      value={ui.autoCashOutInput}
                      onChange={(e) => updateSlotUi(slotIdx, { autoCashOutInput: e.target.value })}
                      className="w-20 h-7 px-2 rounded-lg bg-[#0b0e14] border border-white/10 font-mono tabular-nums text-xs text-white text-right disabled:opacity-45"
                    />
                    <span className="text-xs text-slate-400 font-mono">x</span>
                  </div>
                </div>
              )}

              {ui.error && (
                <div className="text-[11px] text-rose-400 flex items-center justify-between gap-2">
                  <span>{ui.error}</span>
                  {onGoToRefer && (
                    <button type="button" onClick={onGoToRefer} className="underline font-bold cursor-pointer">
                      Get Bonus
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Bets Panel */}
      <section aria-label="Live Flight Bets" className="bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-rose-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-slate-100">ALL BETS ({totalActivePlayers})</h3>
            </div>
            <div className="inline-flex rounded-xl bg-[#0B0F17] border border-white/10 p-1">
              {(
                [
                  { id: 'all', label: 'All Bets' },
                  { id: 'mine', label: 'My Bets' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setFeedTab(tab.id);
                  }}
                  className={`h-6 px-3 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    feedTab === tab.id ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-slate-400 font-mono tabular-nums">
            <span className="text-emerald-400 font-bold">{cashedCount}</span> Cashed Out
          </div>
        </div>

        {feedTab === 'all' ? (
          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#121826]">
                <tr className="border-b border-white/10 text-[11px] text-slate-400">
                  <th className="py-2 pr-4 font-semibold">User</th>
                  <th className="py-2 pr-4 font-semibold text-right">Bet</th>
                  <th className="py-2 pr-4 font-semibold text-right">X</th>
                  <th className="py-2 font-semibold text-right">Cash out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {activeUserSlots.map((bet) => (
                  <tr key={`you-${bet.slotIndex}`} className="bg-emerald-500/10">
                    <td className="py-2 pr-4 font-bold text-emerald-300 whitespace-nowrap">
                      You · Slot {bet.slotIndex + 1}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-200">
                      {formatRupees(bet.stake)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-emerald-300">
                      {bet.status === 'cashed' ? `${bet.cashedAt?.toFixed(2)}x` : '—'}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {bet.status === 'cashed' ? (
                        <span className="text-emerald-400">+{formatRupees(bet.payout || 0)}</span>
                      ) : (
                        <span className="text-amber-300">{phase === 'BOARDING' ? 'Boarded' : 'Flying'}</span>
                      )}
                    </td>
                  </tr>
                ))}

                {simPlayers.map((player) => (
                  <tr key={player.id} className="hover:bg-white/[0.02]">
                    <td className="py-2 pr-4 text-slate-200 font-medium whitespace-nowrap">{player.handle}</td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-300">
                      {formatRupees(player.stake)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-emerald-300">
                      {player.status === 'cashed' && player.cashedAt ? `${player.cashedAt.toFixed(2)}x` : '—'}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {player.status === 'cashed' ? (
                        <span className="text-emerald-400 font-semibold">+{formatRupees(player.payout || 0)}</span>
                      ) : (
                        <span className="text-slate-400">{phase === 'BOARDING' ? 'Boarded' : 'Flying'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : myRecentBets.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No completed bets yet in this session.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-slate-400">
                  <th className="py-2 pr-4 font-semibold">Slot</th>
                  <th className="py-2 pr-4 font-semibold text-right">Bet</th>
                  <th className="py-2 pr-4 font-semibold text-right">X</th>
                  <th className="py-2 font-semibold text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {myRecentBets.map((bet, idx) => (
                  <tr key={`${bet.roundId}-${bet.slotIndex}-${idx}`}>
                    <td className="py-2 pr-4 font-mono text-slate-300">
                      Slot {bet.slotIndex + 1} · #{bet.roundId % 10000}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-300">
                      {formatRupees(bet.stake)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-emerald-300">
                      {bet.status === 'cashed' && bet.cashedAt ? `${bet.cashedAt.toFixed(2)}x` : '0.00x'}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold">
                      {bet.status === 'cashed' ? (
                        <span className="text-emerald-400">+{formatRupees(bet.payout || 0)}</span>
                      ) : (
                        <span className="text-rose-400">-{formatRupees(bet.stake)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
