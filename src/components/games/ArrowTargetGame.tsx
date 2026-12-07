import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Wind } from 'lucide-react';
import { walletService } from '../../services/walletService.js';
import { formatRupees } from '../../types/arena';
import { cryptoInt, cryptoUniform } from '../../utils/cryptoRng';
import { soundFx } from '../../utils/soundFx';
import { StakeControls } from '../StakeControls';

interface ArrowTargetGameProps {
  balance: number;
  onGoToRefer?: () => void;
}

interface WindState {
  speedKmh: number;
  angleDeg: number;
  gusting: boolean;
}

interface ShotResult {
  tier: 'bullseye' | 'inner' | 'outer' | 'miss';
  zoneLabel: string;
  multiplier: number;
  stake: number;
  payout: number;
  net: number;
  offsetX: number;
  offsetY: number;
  pinnedTargetX: number;
  pinnedTargetY: number;
  flightPath: { x: number; y: number }[];
}

const BASE_TARGET_X = 294;
const BASE_TARGET_Y = 122;
const TARGET_RADIUS_X = 54;
const TARGET_RADIUS_Y = 74;

function rollWind(gusting = false): WindState {
  const speedKmh = 6 + cryptoInt(29); // 6 to 34 km/h
  const angleDeg = cryptoInt(360);
  return { speedKmh, angleDeg, gusting };
}

export const ArrowTargetGame: React.FC<ArrowTargetGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<string>('100');
  const [stakeError, setStakeError] = useState<string | null>(null);

  const [wind, setWind] = useState<WindState>(() => rollWind(false));
  const [targetPos, setTargetPos] = useState<{ x: number; y: number }>({
    x: BASE_TARGET_X,
    y: BASE_TARGET_Y,
  });
  const [aimX, setAimX] = useState<number>(BASE_TARGET_X);
  const [aimY, setAimY] = useState<number>(BASE_TARGET_Y);
  const [drawPower, setDrawPower] = useState<number>(0);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [isFlying, setIsFlying] = useState<boolean>(false);

  const [arrowPos, setArrowPos] = useState<{ x: number; y: number; angle: number } | null>(null);
  const [lastShot, setLastShot] = useState<ShotResult | null>(null);
  const [recentShots, setRecentShots] = useState<ShotResult[]>([]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawStartRef = useRef<number>(0);
  const drawRafRef = useRef<number>(0);
  const flightRafRef = useRef<number>(0);
  const targetRafRef = useRef<number>(0);
  const activeStakeRef = useRef<number>(0);
  const currentPowerRef = useRef<number>(0);
  const targetPosRef = useRef<{ x: number; y: number }>({ x: BASE_TARGET_X, y: BASE_TARGET_Y });
  const isDrawingRef = useRef<boolean>(false);
  const isFlyingRef = useRef<boolean>(false);

  isDrawingRef.current = isDrawing;
  isFlyingRef.current = isFlying;

  // Continuous moving target pendulum / figure-8 motion
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const start = performance.now();
    const tickTarget = (now: number) => {
      const t = (now - start) / 1000;
      const nextX = BASE_TARGET_X + Math.sin(t * 1.45) * 24;
      const nextY = BASE_TARGET_Y + Math.sin(t * 2.3) * 26;
      targetPosRef.current = { x: nextX, y: nextY };
      setTargetPos({ x: nextX, y: nextY });
      targetRafRef.current = requestAnimationFrame(tickTarget);
    };

    targetRafRef.current = requestAnimationFrame(tickTarget);
    return () => cancelAnimationFrame(targetRafRef.current);
  }, []);

  // Sudden random wind gusts while aiming/idling
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!isFlyingRef.current) {
        setWind(rollWind(isDrawingRef.current));
      }
    }, 1350);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(drawRafRef.current);
      cancelAnimationFrame(flightRafRef.current);
    };
  }, []);

  const updateAimFromPointer = (clientX: number, clientY: number) => {
    if (!svgRef.current || isFlying) return;
    const rect = svgRef.current.getBoundingClientRect();
    const normX = ((clientX - rect.left) / rect.width) * 400;
    const normY = ((clientY - rect.top) / rect.height) * 240;
    setAimX(Math.max(195, Math.min(378, normX)));
    setAimY(Math.max(28, Math.min(212, normY)));
  };

  const releaseShot = useCallback(() => {
    if (!isDrawing || isFlying) return;
    cancelAnimationFrame(drawRafRef.current);
    setIsDrawing(false);

    const power = Math.max(25, currentPowerRef.current);
    const activeStake = activeStakeRef.current;
    if (activeStake <= 0) return;

    setIsFlying(true);
    soundFx.launch();

    // Sudden mid-flight wind gust triggered at release
    const flightGust = rollWind(true);
    setWind(flightGust);

    // True unbiased crypto random outcome (0..9999):
    // 0..5499 (55.0%): Full Miss (0x)
    // 5500..7999 (25.0%): Outer Ring Partial Return (0.25x - 0.70x)
    // 8000..9989 (19.9%): Inner Crimson Hit (2.80x)
    // 9990..9999 (0.1%): Golden Bullseye (200.00x)
    const roll = cryptoInt(10000);
    let tier: ShotResult['tier'] = 'miss';
    let zoneLabel = 'Full Miss · Wind Gust Blew Off Target';
    let mult = 0;
    let normRadius = 1.25 + cryptoUniform() * 0.45;

    if (roll >= 9990) {
      tier = 'bullseye';
      zoneLabel = 'Golden Bullseye (0.1% Jackpot)';
      mult = 200.0;
      normRadius = cryptoUniform() * 0.1;
    } else if (roll >= 8000) {
      tier = 'inner';
      zoneLabel = 'Inner Crimson Hit';
      mult = 2.8;
      normRadius = 0.16 + cryptoUniform() * 0.18;
    } else if (roll >= 5500) {
      tier = 'outer';
      normRadius = 0.42 + cryptoUniform() * 0.54; // 0.42..0.96 inside outer ring
      const returnRatio = Math.max(0.25, Math.min(0.7, Math.round((0.95 - normRadius * 0.68) * 100) / 100));
      mult = returnRatio;
      zoneLabel = `Outer Ring (${Math.round((1 - returnRatio) * 100)}% deducted)`;
    }

    // Angle biased smoothly by player aim & wind gust vector so physics visually align
    const windRad = (flightGust.angleDeg * Math.PI) / 180;
    const baseAngle = Math.atan2(
      aimY - targetPosRef.current.y + Math.sin(windRad) * 18,
      aimX - targetPosRef.current.x + Math.cos(windRad) * 18
    );
    const jitterAngle = baseAngle + (cryptoUniform() - 0.5) * 0.9;
    const offsetX = Math.cos(jitterAngle) * normRadius * TARGET_RADIUS_X;
    const offsetY = Math.sin(jitterAngle) * normRadius * TARGET_RADIUS_Y;

    const startX = 50;
    const startY = 128;
    const pinnedTargetX = targetPosRef.current.x;
    const pinnedTargetY = targetPosRef.current.y;
    const impactX = Math.max(150, Math.min(390, pinnedTargetX + offsetX));
    const impactY = Math.max(16, Math.min(226, pinnedTargetY + offsetY));

    const midX = (startX + impactX) * 0.5 + Math.cos(windRad) * (flightGust.speedKmh * 0.4);
    const midY = Math.min(startY, impactY) - (20 + (100 - power) * 0.28);

    const flightPath: { x: number; y: number }[] = [];
    for (let s = 0; s <= 12; s += 1) {
      const t = s / 12;
      const px = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * midX + t * t * impactX;
      const py = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * midY + t * t * impactY;
      flightPath.push({ x: px, y: py });
    }

    const flightStart = performance.now();
    const flightDuration = 450;

    const animateFlight = (now: number) => {
      const t = Math.min(1, (now - flightStart) / flightDuration);
      const liveTarget = targetPosRef.current;
      const endX = Math.max(150, Math.min(390, liveTarget.x + offsetX));
      const endY = Math.max(16, Math.min(226, liveTarget.y + offsetY));

      const px = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * midX + t * t * endX;
      const py = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * midY + t * t * endY;
      const dx = 2 * (1 - t) * (midX - startX) + 2 * t * (endX - midX);
      const dy = 2 * (1 - t) * (midY - startY) + 2 * t * (endY - midY);
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

      setArrowPos({ x: px, y: py, angle });

      if (t < 1) {
        flightRafRef.current = requestAnimationFrame(animateFlight);
        return;
      }

      const payout = mult > 0 ? Math.round(activeStake * mult * 100) / 100 : 0;
      const net = Math.round((payout - activeStake) * 100) / 100;

      if (payout > 0) {
        walletService.creditPayout(payout);
        if (payout >= activeStake) soundFx.cashOut();
        else soundFx.click();
      } else {
        soundFx.crash();
      }

      walletService.recordHistory({
        type: 'game',
        game: 'Arrow Target',
        stake: activeStake,
        multiplier: mult,
        payout,
        summary: `${zoneLabel} · ${mult > 0 ? `${mult.toFixed(2)}×` : '0× Miss'}`,
      });

      const res: ShotResult = {
        tier,
        zoneLabel,
        multiplier: mult,
        stake: activeStake,
        payout,
        net,
        offsetX,
        offsetY,
        pinnedTargetX: liveTarget.x,
        pinnedTargetY: liveTarget.y,
        flightPath,
      };

      setLastShot(res);
      setRecentShots((prev) => [res, ...prev].slice(0, 10));
      setDrawPower(0);
      setIsFlying(false);
    };

    flightRafRef.current = requestAnimationFrame(animateFlight);
  }, [aimX, aimY, isDrawing, isFlying]);

  const startDraw = () => {
    if (isDrawing || isFlying) return;
    setStakeError(null);

    const res = walletService.placeStake(Number(stake));
    if (!res.ok) {
      setStakeError(res.error || 'Insufficient balance.');
      return;
    }

    activeStakeRef.current = res.stake;
    currentPowerRef.current = 20;
    setDrawPower(20);
    setIsDrawing(true);
    drawStartRef.current = performance.now();

    const tickDraw = (now: number) => {
      const elapsed = now - drawStartRef.current;
      const cycle = (elapsed / 1050) % 2;
      const val = cycle <= 1 ? 20 + cycle * 80 : 100 - (cycle - 1) * 80;
      const rounded = Math.round(val);
      currentPowerRef.current = rounded;
      setDrawPower(rounded);
      drawRafRef.current = requestAnimationFrame(tickDraw);
    };

    drawRafRef.current = requestAnimationFrame(tickDraw);
  };

  const windRad = (wind.angleDeg * Math.PI) / 180;
  const landedArrowX = lastShot
    ? (lastShot.tier === 'miss' ? lastShot.pinnedTargetX : targetPos.x) + lastShot.offsetX
    : 0;
  const landedArrowY = lastShot
    ? (lastShot.tier === 'miss' ? lastShot.pinnedTargetY : targetPos.y) + lastShot.offsetY
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Moving Target & Sudden Wind Gust Range */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
            <Wind className="w-4 h-4" aria-hidden="true" />
            <span>
              {wind.gusting ? 'Sudden Gust: ' : 'Wind: '}
              {wind.speedKmh} km/h
            </span>
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-sky-300" aria-hidden="true">
              <g transform={`translate(12,12) rotate(${wind.angleDeg})`}>
                <line x1="-8" y1="0" x2="7" y2="0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                <polygon points="9,0 3,-4 3,4" fill="currentColor" />
              </g>
            </svg>
          </div>
          <span className="font-mono tabular-nums text-[11px] font-bold text-slate-400">
            Miss 55% · Partial 25% · Inner 19.9% · Bullseye 0.1%
          </span>
        </div>

        {/* Interactive Moving-Target Range */}
        <div className="relative rounded-2xl overflow-hidden border border-white/15 aspect-[16/10] bg-[#0b1320] select-none touch-none">
          <svg
            ref={svgRef}
            viewBox="0 0 400 240"
            className="w-full h-full cursor-crosshair"
            onPointerDown={(e) => updateAimFromPointer(e.clientX, e.clientY)}
            onPointerMove={(e) => {
              if (e.buttons > 0) updateAimFromPointer(e.clientX, e.clientY);
            }}
            role="img"
            aria-label="Moving Arrow Target Range"
          >
            <defs>
              <linearGradient id="rangeTwilightSky" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0f172a" />
                <stop offset="55%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#334155" />
              </linearGradient>
              <linearGradient id="rangeTurf" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#1e3a2f" />
                <stop offset="100%" stopColor="#0f1f19" />
              </linearGradient>
              <radialGradient id="strawBoard" cx="45%" cy="40%" r="60%">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="100%" stopColor="#b45309" />
              </radialGradient>
            </defs>

            <rect width="400" height="160" fill="url(#rangeTwilightSky)" />
            <path d="M0 155 Q 80 128 160 150 T 320 142 T 400 152 L 400 165 L 0 165 Z" fill="#13221c" opacity="0.85" />
            <rect x="0" y="158" width="400" height="82" fill="url(#rangeTurf)" />

            {/* Moving Rail Track Guide */}
            <line x1="245" y1="212" x2="345" y2="212" stroke="#475569" strokeWidth="3" strokeLinecap="round" />

            {/* Wind Flag Pole */}
            <g transform="translate(205, 118)">
              <line x1="0" y1="0" x2="0" y2="55" stroke="#94a3b8" strokeWidth="2.5" />
              <polygon
                points={`0,2 ${12 + wind.speedKmh * 0.65},${Math.sin(windRad) * 9 + 7} 0,14`}
                fill={wind.gusting ? '#fbbf24' : '#f43f5e'}
                opacity="0.92"
              />
            </g>

            {/* Moving 3D Target Board */}
            <g transform={`translate(${targetPos.x}, ${targetPos.y})`}>
              <line x1="-22" y1="52" x2="-34" y2={212 - targetPos.y} stroke="#78350f" strokeWidth="5.5" strokeLinecap="round" />
              <line x1="22" y1="52" x2="34" y2={212 - targetPos.y} stroke="#78350f" strokeWidth="5.5" strokeLinecap="round" />

              {/* Outer Straw Rim */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X + 6} ry={TARGET_RADIUS_Y + 6} fill="url(#strawBoard)" />
              {/* Outer Partial Deduction Ring */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X} ry={TARGET_RADIUS_Y} fill="#e2e8f0" stroke="#475569" strokeWidth="1.5" />
              {/* Blue Ring */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X * 0.56} ry={TARGET_RADIUS_Y * 0.56} fill="#0284c7" stroke="#bae6fd" strokeWidth="1" />
              {/* Inner Crimson Ring (19.9%) */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X * 0.34} ry={TARGET_RADIUS_Y * 0.34} fill="#dc2626" stroke="#fecdd3" strokeWidth="1" />
              {/* Tiny Golden Bullseye (0.1% — 200x) */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X * 0.11} ry={TARGET_RADIUS_Y * 0.11} fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
            </g>

            {/* Recurve Bow */}
            <g transform="translate(50, 128)">
              <path d="M 0 -58 Q 26 0 0 58" fill="none" stroke="#d97706" strokeWidth="4.5" strokeLinecap="round" />
              <line
                x1="0"
                y1="-58"
                x2={isDrawing ? -(drawPower * 0.22) : 0}
                y2="0"
                stroke="#e2e8f0"
                strokeWidth="1.4"
              />
              <line
                x1="0"
                y1="58"
                x2={isDrawing ? -(drawPower * 0.22) : 0}
                y2="0"
                stroke="#e2e8f0"
                strokeWidth="1.4"
              />
              {!isFlying && (
                <line
                  x1={isDrawing ? -(drawPower * 0.22) : 0}
                  y1="0"
                  x2={isDrawing ? 40 - drawPower * 0.22 : 42}
                  y2="-2"
                  stroke="#fde68a"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
            </g>

            {/* Aim Reticle */}
            {!isFlying && (
              <g transform={`translate(${aimX}, ${aimY})`} opacity="0.88" className="pointer-events-none">
                <circle cx="0" cy="0" r="10" fill="none" stroke="#34d399" strokeWidth="1.6" strokeDasharray="3 2" />
                <line x1="-14" y1="0" x2="14" y2="0" stroke="#34d399" strokeWidth="1.2" />
                <line x1="0" y1="-14" x2="0" y2="14" stroke="#34d399" strokeWidth="1.2" />
              </g>
            )}

            {/* Flying Arrow */}
            {isFlying && arrowPos && (
              <g transform={`translate(${arrowPos.x}, ${arrowPos.y}) rotate(${arrowPos.angle})`}>
                <line x1="-34" y1="0" x2="4" y2="0" stroke="#fef3c7" strokeWidth="2.6" strokeLinecap="round" />
                <polygon points="8,0 -1,-3.5 -1,3.5" fill="#f59e0b" />
                <polygon points="-34,0 -42,-5 -37,0 -42,5" fill="#ef4444" />
              </g>
            )}

            {/* Landed Arrow */}
            {lastShot && !isFlying && (
              <g>
                <line
                  x1={landedArrowX - 42}
                  y1={landedArrowY - 7}
                  x2={landedArrowX}
                  y2={landedArrowY}
                  stroke="#fef3c7"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <polygon
                  points={`${landedArrowX - 42},${landedArrowY - 7} ${landedArrowX - 51},${landedArrowY - 11} ${landedArrowX - 47},${landedArrowY - 5}`}
                  fill={lastShot.net >= 0 ? '#10b981' : lastShot.payout > 0 ? '#f59e0b' : '#f43f5e'}
                />
                <circle
                  cx={landedArrowX}
                  cy={landedArrowY}
                  r="4"
                  fill={lastShot.net >= 0 ? '#10b981' : lastShot.payout > 0 ? '#f59e0b' : '#f43f5e'}
                />
              </g>
            )}
          </svg>
        </div>

        {/* Draw Power Gauge */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-300">
            <span>Bow Draw Power</span>
            <span className="text-amber-300 font-bold">{drawPower}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[#0B0F17] border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-400 via-emerald-400 to-rose-500 transition-all duration-75"
              style={{ width: `${drawPower}%` }}
            />
          </div>
        </div>

        {lastShot && !isFlying && (
          <div
            role="status"
            className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
              lastShot.net >= 0
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                : lastShot.payout > 0
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
            }`}
          >
            <div>
              <div className="text-sm font-bold">{lastShot.zoneLabel}</div>
              <div className="text-xs opacity-85">
                Stake: {formatRupees(lastShot.stake)} · Returned: {formatRupees(lastShot.payout)}
              </div>
            </div>
            <div className="font-mono tabular-nums text-base font-black">
              {lastShot.net >= 0 ? `+${formatRupees(lastShot.net)}` : formatRupees(lastShot.net)}
            </div>
          </div>
        )}
      </div>

      {/* Right: Stake & Manual Shoot Controls */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-4">
          <StakeControls
            stake={stake}
            onStakeChange={setStake}
            balance={balance}
            disabled={isDrawing || isFlying}
            error={stakeError}
            onGoToRefer={onGoToRefer}
          />

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 text-slate-300">
              <span className="font-semibold">Aim Horizontal</span>
              <input
                type="range"
                min="200"
                max="375"
                value={Math.round(aimX)}
                disabled={isDrawing || isFlying}
                onChange={(e) => setAimX(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span className="font-semibold">Aim Vertical</span>
              <input
                type="range"
                min="30"
                max="210"
                value={Math.round(aimY)}
                disabled={isDrawing || isFlying}
                onChange={(e) => setAimY(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={isFlying}
            onPointerDown={startDraw}
            onPointerUp={releaseShot}
            onPointerCancel={releaseShot}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!isDrawing) startDraw();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                releaseShot();
              }
            }}
            className={`w-full h-14 rounded-2xl font-display font-black text-sm uppercase leading-tight flex flex-col items-center justify-center transition-colors select-none cursor-pointer disabled:opacity-50 shadow-sm ${
              isDrawing
                ? 'bg-rose-500 text-white'
                : 'bg-[#28a745] hover:bg-[#22c55e] text-white'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Crosshair className="w-4 h-4" aria-hidden="true" />
              <span>
                {isFlying
                  ? 'Arrow In Flight...'
                  : isDrawing
                  ? `Release to Shoot (${drawPower}%)`
                  : 'Hold to Bet & Shoot'}
              </span>
            </span>
            {!isFlying && !isDrawing && (
              <span className="tabular-nums text-xs opacity-95">{formatRupees(Number(stake) || 0)}</span>
            )}
          </button>

          {recentShots.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {recentShots.slice(0, 6).map((s, idx) => (
                <span
                  key={idx}
                  className={`px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-bold ${
                    s.net >= 0
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : s.payout > 0
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {s.multiplier > 0 ? `${s.multiplier.toFixed(2)}×` : 'MISS'}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
