import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, HelpCircle, Rocket, Users } from 'lucide-react';
import { appConfig } from '../../config/appConfig.js';
import { walletService } from '../../services/walletService.js';
import { formatCredits } from '../../types/arena';
import { cryptoInt, cryptoIntRange, cryptoShuffle, cryptoUniform } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { StakeControls } from '../StakeControls';

interface CrashGameProps {
  balance: number;
  crashHistory: number[];
  isActive: boolean;
  onGoToRedeem?: () => void;
}

type LiveCrashPhase = 'BOARDING' | 'FLYING' | 'CRASHED';

interface SimulatedPlayer {
  id: string;
  handle: string;
  stake: number;
  targetMultiplier: number;
  status: 'flying' | 'cashed' | 'crashed';
  cashedAt?: number;
  payout?: number;
}

interface UserRoundBet {
  roundId: number;
  stake: number;
  autoCashOutEnabled: boolean;
  autoCashOutTarget: number;
  status: 'flying' | 'cashed' | 'crashed';
  cashedAt?: number;
  payout?: number;
}

const CYCLE_MS = appConfig.crashCycleDurationSec * 1000;
const BOARDING_MS = appConfig.crashBoardingDurationSec * 1000;
const GROWTH_RATE = 0.18; // M(t) = exp(0.18 * t): 2x at 3.85s, 10x at 12.8s, 50x at 21.7s

const SIMULATED_HANDLES = [
  'ApexPilot',
  'Nova_88',
  'KestrelX',
  'OrionDrift',
  'Vega_42',
  'PulseRunner',
  'Zephyr9',
  'HeliosAir',
  'Astra_77',
  'CobaltJet',
  'Solstice',
  'EchoVector',
  'Titan_04',
  'ZenithOps',
  'LyraFlight',
  'Falcon_21',
  'NebulaK',
  'Quasar_15',
  'Stratos',
  'Aether_63',
  'DeltaWing',
  'Mirage_11',
  'NimbusPro',
  'AtlasCrew',
];

/**
 * Unpredictable crash point generated strictly via crypto.getRandomValues().
 * Inverse-uniform distribution with 2% edge, capped at 50.00x so every flight
 * resolves cleanly within the 22s live window of the 30s synchronized loop.
 */
function rollCryptoCrashPoint(): number {
  const u = cryptoUniform();
  const safeU = Math.min(u, 0.9804);
  const raw = 0.98 / (1 - safeU);
  const floored = Math.floor(raw * 100) / 100;
  return Math.max(1.0, Math.min(50.0, floored));
}

function generateSimulatedPlayers(): SimulatedPlayer[] {
  const count = cryptoIntRange(14, 22);
  const handles = cryptoShuffle(SIMULATED_HANDLES).slice(0, count);
  const stakes = [50, 100, 150, 250, 400, 500, 750, 1000, 1500, 2000];

  return handles.map((handle, idx) => {
    const stake = stakes[cryptoInt(stakes.length)];
    // Varied realistic exit targets between 1.18x and 8.50x
    const r = cryptoUniform();
    const target = Math.max(1.15, Math.round((1.15 + Math.pow(r, 1.8) * 7.5) * 100) / 100);
    return {
      id: `sim-${idx}-${handle}`,
      handle,
      stake,
      targetMultiplier: target,
      status: 'flying',
    };
  });
}

export const CrashGame: React.FC<CrashGameProps> = ({ balance, crashHistory, isActive, onGoToRedeem }) => {
  const [stake, setStake] = useState<string>('100');
  const [autoCashOutEnabled, setAutoCashOutEnabled] = useState<boolean>(false);
  const [autoCashOutInput, setAutoCashOutInput] = useState<string>('2.00');
  const [stakeError, setStakeError] = useState<string | null>(null);

  const [roundId, setRoundId] = useState<number>(() => Math.floor(Date.now() / CYCLE_MS));
  const [phase, setPhase] = useState<LiveCrashPhase>('BOARDING');
  const [countdownSec, setCountdownSec] = useState<number>(appConfig.crashBoardingDurationSec);
  const [nextRoundSec, setNextRoundSec] = useState<number>(0);
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [crashPoint, setCrashPoint] = useState<number>(1.0);
  const [explosionAgeMs, setExplosionAgeMs] = useState<number>(0);

  const [userBet, setUserBet] = useState<UserRoundBet | null>(null);
  const [simPlayers, setSimPlayers] = useState<SimulatedPlayer[]>(() => generateSimulatedPlayers());
  const [isJoining, setIsJoining] = useState(false);

  const activeRoundRef = useRef<{
    roundId: number;
    crashPoint: number;
    settledCrash: boolean;
    launchedSoundPlayed: boolean;
  }>({
    roundId: Math.floor(Date.now() / CYCLE_MS),
    crashPoint: rollCryptoCrashPoint(),
    settledCrash: false,
    launchedSoundPlayed: false,
  });

  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const userBetRef = useRef<UserRoundBet | null>(userBet);
  userBetRef.current = userBet;
  const simPlayersRef = useRef<SimulatedPlayer[]>(simPlayers);
  simPlayersRef.current = simPlayers;

  useEffect(() => {
    let rafId = 0;

    const frame = () => {
      const now = Date.now();
      const currentRoundId = Math.floor(now / CYCLE_MS);
      const elapsedMs = now % CYCLE_MS;

      // Transition into a fresh 30-second synchronized round
      if (activeRoundRef.current.roundId !== currentRoundId) {
        const freshCrash = rollCryptoCrashPoint();
        activeRoundRef.current = {
          roundId: currentRoundId,
          crashPoint: freshCrash,
          settledCrash: false,
          launchedSoundPlayed: false,
        };

        const freshPlayers = generateSimulatedPlayers();
        simPlayersRef.current = freshPlayers;
        setSimPlayers(freshPlayers);
        setRoundId(currentRoundId);
        setCrashPoint(freshCrash);
        setExplosionAgeMs(0);

        if (userBetRef.current && userBetRef.current.roundId !== currentRoundId) {
          userBetRef.current = null;
          setUserBet(null);
        }
      }

      const round = activeRoundRef.current;
      const remainingCycleSec = Math.max(0, (CYCLE_MS - elapsedMs) / 1000);
      setNextRoundSec(remainingCycleSec);

      if (elapsedMs < BOARDING_MS) {
        setPhase('BOARDING');
        setCountdownSec(Math.max(0, (BOARDING_MS - elapsedMs) / 1000));
        setMultiplier(1.0);
        setExplosionAgeMs(0);
      } else {
        const flightElapsedSec = (elapsedMs - BOARDING_MS) / 1000;
        const liveMult = Math.floor(Math.exp(GROWTH_RATE * flightElapsedSec) * 100) / 100;
        const crashDurationSec = Math.log(Math.max(1, round.crashPoint)) / GROWTH_RATE;
        const crashElapsedMs = BOARDING_MS + crashDurationSec * 1000;

        if (elapsedMs < crashElapsedMs && liveMult < round.crashPoint) {
          if (!round.launchedSoundPlayed) {
            round.launchedSoundPlayed = true;
            if (isActiveRef.current) {
              soundFx.launch();
            }
          }

          setPhase('FLYING');
          setMultiplier(liveMult);

          // Update simulated player cash-outs organically
          let simChanged = false;
          const updatedSims = simPlayersRef.current.map((player) => {
            if (player.status === 'flying' && liveMult >= player.targetMultiplier) {
              simChanged = true;
              const winPayout = Math.round(player.stake * player.targetMultiplier * 100) / 100;
              return {
                ...player,
                status: 'cashed' as const,
                cashedAt: player.targetMultiplier,
                payout: winPayout,
              };
            }
            return player;
          });
          if (simChanged) {
            simPlayersRef.current = updatedSims;
            setSimPlayers(updatedSims);
          }

          // Check player Auto Cash-Out
          const activeBet = userBetRef.current;
          if (
            activeBet &&
            activeBet.roundId === currentRoundId &&
            activeBet.status === 'flying' &&
            activeBet.autoCashOutEnabled &&
            liveMult >= activeBet.autoCashOutTarget
          ) {
            const lockedMult = activeBet.autoCashOutTarget;
            const payout = Math.round(activeBet.stake * lockedMult * 100) / 100;
            const updatedBet: UserRoundBet = {
              ...activeBet,
              status: 'cashed',
              cashedAt: lockedMult,
              payout,
            };
            userBetRef.current = updatedBet;
            setUserBet(updatedBet);

            walletService.creditPayout(payout);
            walletService.recordHistory({
              type: 'game',
              game: 'Crash',
              stake: activeBet.stake,
              multiplier: lockedMult,
              payout,
              summary: `Round #${currentRoundId % 10000} · Auto Cashed Out @ ${lockedMult.toFixed(2)}×`,
            });
            if (isActiveRef.current) {
              soundFx.cashOut();
            }
          }
        } else {
          // Crashed state until end of 30s synchronized loop
          setPhase('CRASHED');
          setMultiplier(round.crashPoint);
          setExplosionAgeMs(Math.max(0, elapsedMs - crashElapsedMs));

          if (!round.settledCrash) {
            round.settledCrash = true;
            walletService.pushCrashMultiplier(round.crashPoint);

            const crashedSims = simPlayersRef.current.map((player) =>
              player.status === 'flying' ? { ...player, status: 'crashed' as const } : player
            );
            simPlayersRef.current = crashedSims;
            setSimPlayers(crashedSims);

            const activeBet = userBetRef.current;
            if (activeBet && activeBet.roundId === currentRoundId && activeBet.status === 'flying') {
              const lostBet: UserRoundBet = { ...activeBet, status: 'crashed', payout: 0 };
              userBetRef.current = lostBet;
              setUserBet(lostBet);

              walletService.recordHistory({
                type: 'game',
                game: 'Crash',
                stake: activeBet.stake,
                multiplier: 0,
                payout: 0,
                summary: `Round #${currentRoundId % 10000} · Crashed @ ${round.crashPoint.toFixed(2)}×`,
              });
            }

            if (isActiveRef.current && elapsedMs - crashElapsedMs < 400) {
              soundFx.crash();
            }
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleJoinRound = () => {
    if (isJoining || phase !== 'BOARDING') return;
    if (userBet && userBet.roundId === roundId) return;

    setStakeError(null);
    const parsedAuto = Number(autoCashOutInput);
    if (autoCashOutEnabled && (!Number.isFinite(parsedAuto) || parsedAuto < 1.01)) {
      setStakeError('Auto Cash-Out target must be 1.01× or higher.');
      return;
    }

    setIsJoining(true);
    const res = walletService.placeStake(Number(stake));
    if (!res.ok) {
      setStakeError(res.error || 'Invalid stake.');
      setIsJoining(false);
      return;
    }

    soundFx.click();
    const bet: UserRoundBet = {
      roundId,
      stake: res.stake,
      autoCashOutEnabled,
      autoCashOutTarget: Math.round(parsedAuto * 100) / 100,
      status: 'flying',
    };
    userBetRef.current = bet;
    setUserBet(bet);
    window.setTimeout(() => setIsJoining(false), 160);
  };

  const handleManualCashOut = () => {
    const activeBet = userBetRef.current;
    if (!activeBet || activeBet.roundId !== roundId || activeBet.status !== 'flying' || phase !== 'FLYING') {
      return;
    }

    const lockedMult = Math.max(1.0, multiplier);
    const payout = Math.round(activeBet.stake * lockedMult * 100) / 100;

    const updated: UserRoundBet = {
      ...activeBet,
      status: 'cashed',
      cashedAt: lockedMult,
      payout,
    };
    userBetRef.current = updated;
    setUserBet(updated);

    walletService.creditPayout(payout);
    walletService.recordHistory({
      type: 'game',
      game: 'Crash',
      stake: activeBet.stake,
      multiplier: lockedMult,
      payout,
      summary: `Round #${roundId % 10000} · Cashed Out @ ${lockedMult.toFixed(2)}×`,
    });

    if (isActiveRef.current) {
      soundFx.cashOut();
    }
  };

  // Smooth curve position (0..1)
  const progress = phase === 'BOARDING' ? 0 : Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(12));
  const rocketX = 32 + progress * 324;
  const rocketY = 192 - Math.pow(progress, 1.32) * 148;
  const curvePath = `M 32 192 Q ${32 + progress * 175} 192 ${rocketX} ${rocketY}`;

  // Thrust trail particles along recent trajectory
  const thrustParticles = useMemo(() => {
    if (phase !== 'FLYING') return [];
    const pts = [];
    for (let i = 1; i <= 6; i += 1) {
      const p = Math.max(0, progress - i * 0.032);
      const x = 32 + p * 324;
      const y = 192 - Math.pow(p, 1.32) * 148;
      pts.push({ x, y, r: Math.max(1.2, 4.4 - i * 0.55), opacity: Math.max(0.15, 0.85 - i * 0.12) });
    }
    return pts;
  }, [phase, progress]);

  // Explosion burst rays
  const explosionProgress = phase === 'CRASHED' ? Math.min(1, explosionAgeMs / 850) : 0;
  const explosionShards = useMemo(() => {
    if (phase !== 'CRASHED' || explosionProgress >= 1) return [];
    return Array.from({ length: 10 }, (_, idx) => {
      const angle = (idx / 10) * Math.PI * 2;
      const dist = 8 + explosionProgress * 44;
      return {
        cx: rocketX + Math.cos(angle) * dist,
        cy: rocketY + Math.sin(angle) * dist,
        r: Math.max(1, 3.8 * (1 - explosionProgress)),
        opacity: Math.max(0, 1 - explosionProgress),
      };
    });
  }, [phase, explosionProgress, rocketX, rocketY]);

  const hasJoinedCurrent = Boolean(userBet && userBet.roundId === roundId);
  const totalActivePlayers = simPlayers.length + (hasJoinedCurrent ? 1 : 0);
  const cashedCount =
    simPlayers.filter((p) => p.status === 'cashed').length + (userBet?.status === 'cashed' ? 1 : 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Synchronized Flight Canvas & History */}
        <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Top Sync Bar + Recent Crash Chips */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="font-mono font-semibold text-emerald-400">Live Round #{roundId % 10000}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-400">
                30s Sync Loop
              </span>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-400">
              {phase === 'BOARDING'
                ? `Launching in ${countdownSec.toFixed(1)}s`
                : `Next Boarding: ${nextRoundSec.toFixed(1)}s`}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {crashHistory.slice(0, 10).map((val, i) => (
              <span
                key={`${val}-${i}`}
                className={`px-2.5 py-1 rounded-lg font-mono tabular-nums text-xs font-semibold shrink-0 border ${
                  val >= 2
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                }`}
              >
                {val.toFixed(2)}×
              </span>
            ))}
          </div>

          {/* Tactical Rocket SVG Trajectory Stage */}
          <div className="relative rounded-2xl bg-[#070A11] border border-white/10 overflow-hidden aspect-[16/10] sm:aspect-[16/9]">
            <svg
              viewBox="0 0 400 225"
              className="w-full h-full"
              role="img"
              aria-label={`Live Crash trajectory ${multiplier.toFixed(2)}x`}
            >
              <defs>
                <linearGradient id="liveCrashTrail" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                  <stop offset="65%" stopColor="#34d399" stopOpacity="0.95" />
                  <stop offset="100%" stopColor={phase === 'CRASHED' ? '#f43f5e' : '#a7f3d0'} stopOpacity="1" />
                </linearGradient>
                <linearGradient id="liveCrashFill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={phase === 'CRASHED' ? '#f43f5e' : '#10b981'} stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#070A11" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="rocketBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#94a3b8" />
                </linearGradient>
                <linearGradient id="plasmaJet" x1="100%" y1="50%" x2="0%" y2="50%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="40%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                </linearGradient>
                <filter id="glowBlur" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Starfield */}
              <circle cx="48" cy="34" r="1" fill="#94a3b8" opacity="0.45" />
              <circle cx="118" cy="62" r="1.2" fill="#e2e8f0" opacity="0.35" />
              <circle cx="212" cy="28" r="1" fill="#e2e8f0" opacity="0.55" />
              <circle cx="322" cy="46" r="1.4" fill="#94a3b8" opacity="0.4" />
              <circle cx="282" cy="108" r="1" fill="#94a3b8" opacity="0.3" />
              <circle cx="76" cy="140" r="1" fill="#94a3b8" opacity="0.25" />

              {/* Altitude gridlines */}
              {[54, 100, 146, 192].map((y, idx) => (
                <g key={y}>
                  <line x1="28" y1={y} x2="378" y2={y} stroke="#ffffff" strokeOpacity="0.06" strokeDasharray="3 4" />
                  <text x="383" y={y + 3} fill="#64748b" fontSize="8" fontFamily="JetBrains Mono, monospace">
                    {['10×', '5×', '2×', '1×'][idx]}
                  </text>
                </g>
              ))}

              {/* Area fill */}
              {progress > 0 && <path d={`${curvePath} L ${rocketX} 192 Z`} fill="url(#liveCrashFill)" />}

              {/* Glowing flight path */}
              {phase !== 'BOARDING' && (
                <path
                  d={curvePath}
                  fill="none"
                  stroke="url(#liveCrashTrail)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  filter="url(#glowBlur)"
                />
              )}

              {/* Glowing plasma thrust trail particles */}
              {thrustParticles.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.r}
                  fill={i % 2 === 0 ? '#34d399' : '#fbbf24'}
                  opacity={pt.opacity}
                  filter="url(#glowBlur)"
                />
              ))}

              {/* Tactical Rocket Model */}
              {phase !== 'CRASHED' && (
                <g transform={`translate(${rocketX}, ${rocketY}) rotate(${phase === 'BOARDING' ? -18 : -30})`}>
                  {phase === 'FLYING' && (
                    <>
                      <ellipse cx="-20" cy="0" rx="16" ry="5.5" fill="url(#plasmaJet)" filter="url(#glowBlur)" />
                      <ellipse cx="-14" cy="0" rx="8" ry="2.6" fill="#ecfdf5" opacity="0.9" />
                    </>
                  )}
                  {/* Swept delta fins */}
                  <polygon points="-8,-4 -15,-11 -3,-5" fill="#10b981" />
                  <polygon points="-8,4 -15,11 -3,5" fill="#10b981" />
                  {/* Fuselage */}
                  <path
                    d="M -10 -5 L 6 -5 Q 15 0 6 5 L -10 5 Z"
                    fill="url(#rocketBodyGrad)"
                  />
                  {/* Nose cone accent */}
                  <path d="M 5 -4.5 Q 16 0 5 4.5 Z" fill="#10b981" />
                  {/* Cockpit viewport */}
                  <circle cx="2" cy="0" r="2.2" fill="#0f172a" stroke="#34d399" strokeWidth="1" />
                </g>
              )}

              {/* Crash Explosion Animation */}
              {phase === 'CRASHED' && (
                <g>
                  <circle
                    cx={rocketX}
                    cy={rocketY}
                    r={10 + explosionProgress * 38}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth={Math.max(0.5, 3 * (1 - explosionProgress))}
                    opacity={Math.max(0, 1 - explosionProgress)}
                  />
                  <circle
                    cx={rocketX}
                    cy={rocketY}
                    r={6 + explosionProgress * 22}
                    fill="#fb923c"
                    opacity={Math.max(0, 0.55 * (1 - explosionProgress))}
                    filter="url(#glowBlur)"
                  />
                  {explosionShards.map((shard, idx) => (
                    <circle
                      key={idx}
                      cx={shard.cx}
                      cy={shard.cy}
                      r={shard.r}
                      fill={idx % 2 === 0 ? '#f43f5e' : '#fbbf24'}
                      opacity={shard.opacity}
                    />
                  ))}
                </g>
              )}
            </svg>

            {/* Center Telemetry Overlay */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
              {phase === 'BOARDING' ? (
                <>
                  <div className="text-xs font-semibold text-emerald-400 mb-1">BOARDING OPEN</div>
                  <div className="font-mono tabular-nums text-4xl sm:text-5xl font-extrabold text-slate-100">
                    {countdownSec.toFixed(1)}s
                  </div>
                  <div className="mt-1.5 text-xs text-slate-300">Place stake before rocket launch</div>
                </>
              ) : (
                <>
                  <div
                    className={`font-mono tabular-nums text-4xl sm:text-5xl font-extrabold tracking-tight ${
                      phase === 'CRASHED'
                        ? 'text-rose-400'
                        : userBet?.status === 'cashed'
                        ? 'text-emerald-400'
                        : 'text-slate-100'
                    }`}
                  >
                    {multiplier.toFixed(2)}×
                  </div>
                  <div className="mt-1.5 text-xs sm:text-sm font-medium text-slate-300">
                    {phase === 'FLYING' && userBet?.status === 'flying'
                      ? `Your Live Payout: ${formatCredits(userBet.stake * multiplier)}`
                      : phase === 'FLYING' && userBet?.status === 'cashed'
                      ? `Cashed Out @ ${userBet.cashedAt?.toFixed(2)}× (+${formatCredits(userBet.payout || 0)})`
                      : phase === 'FLYING'
                      ? 'Live Flight in Progress'
                      : `Crashed @ ${crashPoint.toFixed(2)}× · Next boarding in ${nextRoundSec.toFixed(1)}s`}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Player Round Outcome Callout */}
          {userBet && userBet.roundId === roundId && userBet.status !== 'flying' && (
            <div
              role="status"
              className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                userBet.status === 'cashed'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              }`}
            >
              <div>
                <div className="text-sm font-semibold">
                  {userBet.status === 'cashed'
                    ? `Escaped @ ${userBet.cashedAt?.toFixed(2)}×`
                    : `Crashed @ ${crashPoint.toFixed(2)}×`}
                </div>
                <div className="text-xs opacity-80">
                  {userBet.status === 'cashed'
                    ? 'Payout credited to your virtual wallet'
                    : `Lost ${formatCredits(userBet.stake)}`}
                </div>
              </div>
              <div className="font-mono tabular-nums text-base font-bold">
                {userBet.status === 'cashed'
                  ? `+${formatCredits(userBet.payout || 0)}`
                  : `-${formatCredits(userBet.stake)}`}
              </div>
            </div>
          )}
        </div>

        {/* Right: Join / Auto Cash-Out Controls & Rules */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
            <StakeControls
              stake={stake}
              onStakeChange={setStake}
              balance={balance}
              disabled={phase !== 'BOARDING' || hasJoinedCurrent || isJoining}
              error={stakeError}
              onGoToRedeem={onGoToRedeem}
            />

            {/* Optional Auto Cash-Out */}
            <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="auto-cashout-toggle" className="text-xs font-medium text-slate-200 cursor-pointer">
                  Auto Cash-Out Target
                </label>
                <button
                  id="auto-cashout-toggle"
                  type="button"
                  role="switch"
                  aria-checked={autoCashOutEnabled}
                  disabled={phase !== 'BOARDING' || hasJoinedCurrent}
                  onClick={() => {
                    soundFx.click();
                    setAutoCashOutEnabled((v) => !v);
                  }}
                  className={`h-7 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                    autoCashOutEnabled
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#121826] border border-white/10 text-slate-400'
                  }`}
                >
                  {autoCashOutEnabled ? 'Enabled' : 'Off'}
                </button>
              </div>

              {autoCashOutEnabled && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1.01"
                    max="50"
                    step="0.1"
                    disabled={phase !== 'BOARDING' || hasJoinedCurrent}
                    value={autoCashOutInput}
                    onChange={(e) => setAutoCashOutInput(e.target.value)}
                    aria-label="Auto cash-out multiplier"
                    className="flex-1 h-10 px-3 rounded-lg bg-[#121826] border border-white/10 text-slate-100 font-mono tabular-nums text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  />
                  <span className="text-xs font-mono text-slate-400">× multiplier</span>
                </div>
              )}
            </div>

            {phase === 'FLYING' && userBet?.roundId === roundId && userBet.status === 'flying' ? (
              <button
                type="button"
                onClick={handleManualCashOut}
                className="w-full h-12 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors active:scale-[0.99] cursor-pointer"
              >
                Cash Out Now · {formatCredits(userBet.stake * multiplier)}
              </button>
            ) : phase === 'BOARDING' && !hasJoinedCurrent ? (
              <button
                type="button"
                disabled={isJoining}
                onClick={handleJoinRound}
                className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <Rocket className="w-4 h-4" aria-hidden="true" />
                <span>Join Live Round ({countdownSec.toFixed(1)}s)</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full h-12 rounded-xl bg-[#1A2234] border border-white/10 text-slate-300 font-semibold text-sm flex items-center justify-center gap-2 opacity-80 cursor-not-allowed"
              >
                <Flame className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>
                  {hasJoinedCurrent && userBet?.status === 'flying'
                    ? 'Boarded — Launching Soon'
                    : hasJoinedCurrent && userBet?.status === 'cashed'
                    ? `Locked @ ${userBet.cashedAt?.toFixed(2)}×`
                    : `Next Boarding in ${nextRoundSec.toFixed(1)}s`}
                </span>
              </button>
            )}
          </div>

          <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <HelpCircle className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>30s Live Crash Rules & RNG</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Rounds run continuously on a synchronized 30-second loop: 8s boarding followed by live flight. Each round&apos;s crash point is drawn unpredictably via <span className="font-mono text-slate-200">crypto.getRandomValues()</span>:
            </p>
            <div className="rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 font-mono text-[11px] text-emerald-300">
              Crash Point = clamp(0.98 ÷ (1 − u), 1.00×, 50.00×)
            </div>
          </div>
        </div>
      </div>

      {/* Live Active-Players Counter & Simulated Player List */}
      <section aria-label="Live Round Players" className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-slate-100">Live Round Players</h3>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
            <span className="text-emerald-400 font-semibold">{totalActivePlayers} Active</span>
            <span aria-hidden="true">·</span>
            <span>{cashedCount} Cashed Out</span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#121826]">
              <tr className="border-b border-white/10 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Player</th>
                <th className="py-2.5 pr-4 font-medium text-right">Bet</th>
                <th className="py-2.5 pr-4 font-medium text-right">Multiplier</th>
                <th className="py-2.5 font-medium text-right">Status / Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {hasJoinedCurrent && userBet && (
                <tr className="bg-emerald-500/10">
                  <td className="py-2.5 pr-4 font-semibold text-emerald-300 whitespace-nowrap">
                    You {userBet.autoCashOutEnabled ? `(Auto ${userBet.autoCashOutTarget.toFixed(2)}×)` : ''}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-200">
                    {formatCredits(userBet.stake)}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-300">
                    {userBet.status === 'cashed' ? `${userBet.cashedAt?.toFixed(2)}×` : '—'}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                    {userBet.status === 'cashed' ? (
                      <span className="text-emerald-400">+{formatCredits(userBet.payout || 0)}</span>
                    ) : userBet.status === 'crashed' ? (
                      <span className="text-rose-400">Crashed</span>
                    ) : (
                      <span className="text-amber-300">{phase === 'BOARDING' ? 'Boarded' : 'In Flight'}</span>
                    )}
                  </td>
                </tr>
              )}

              {simPlayers.map((player) => (
                <tr key={player.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-4 text-slate-200 font-medium whitespace-nowrap">{player.handle}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-300">
                    {formatCredits(player.stake)}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-300">
                    {player.status === 'cashed' && player.cashedAt ? `${player.cashedAt.toFixed(2)}×` : '—'}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {player.status === 'cashed' ? (
                      <span className="text-emerald-400 font-semibold">+{formatCredits(player.payout || 0)}</span>
                    ) : player.status === 'crashed' ? (
                      <span className="text-rose-400">Crashed</span>
                    ) : (
                      <span className="text-slate-400">{phase === 'BOARDING' ? 'Boarded' : 'In Flight'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
