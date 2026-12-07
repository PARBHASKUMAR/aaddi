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
  angleDeg: number; // 0 = right, 90 = down, 180 = left, 270 = up
}

interface ShotResult {
  zoneLabel: string;
  multiplier: number;
  stake: number;
  payout: number;
  net: number;
  impactX: number;
  impactY: number;
  flightPath: { x: number; y: number }[];
}

const TARGET_CENTER_X = 290;
const TARGET_CENTER_Y = 120;
const TARGET_RADIUS_X = 56;
const TARGET_RADIUS_Y = 76;

function rollWind(): WindState {
  const speedKmh = 6 + cryptoInt(19); // 6 to 24 km/h
  const angleDeg = cryptoInt(360);
  return { speedKmh, angleDeg };
}

export const ArrowTargetGame: React.FC<ArrowTargetGameProps> = ({ balance, onGoToRefer }) => {
  const [stake, setStake] = useState<string>('100');
  const [stakeError, setStakeError] = useState<string | null>(null);

  const [wind, setWind] = useState<WindState>(() => rollWind());
  const [aimX, setAimX] = useState<number>(TARGET_CENTER_X);
  const [aimY, setAimY] = useState<number>(TARGET_CENTER_Y);
  const [drawPower, setDrawPower] = useState<number>(0); // 0..100
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [isFlying, setIsFlying] = useState<boolean>(false);

  const [arrowPos, setArrowPos] = useState<{ x: number; y: number; angle: number } | null>(null);
  const [lastShot, setLastShot] = useState<ShotResult | null>(null);
  const [recentShots, setRecentShots] = useState<ShotResult[]>([]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawStartRef = useRef<number>(0);
  const drawRafRef = useRef<number>(0);
  const flightRafRef = useRef<number>(0);
  const activeStakeRef = useRef<number>(0);
  const currentPowerRef = useRef<number>(0);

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
    setAimX(Math.max(190, Math.min(375, normX)));
    setAimY(Math.max(30, Math.min(210, normY)));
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

    // Physics calculation:
    // 1. Gravity drop increases when power < 88%
    const idealPower = 86;
    const powerDelta = (idealPower - power) * 0.42;
    // 2. Wind pushes arrow proportional to windSpeed & wind direction
    const windRad = (wind.angleDeg * Math.PI) / 180;
    const windDriftX = Math.cos(windRad) * (wind.speedKmh * 1.15);
    const windDriftY = Math.sin(windRad) * (wind.speedKmh * 1.15);
    // 3. Natural bow tremor + aerodynamic center repulsion (makes dead bullseye rare)
    const rawDx = aimX + windDriftX - TARGET_CENTER_X;
    const rawDy = aimY + powerDelta + windDriftY - TARGET_CENTER_Y;
    const rawDistNorm = Math.hypot(rawDx / TARGET_RADIUS_X, rawDy / TARGET_RADIUS_Y);

    let turbX = (cryptoUniform() - 0.5) * 18;
    let turbY = (cryptoUniform() - 0.5) * 22;
    // Subtle magnetic air-turbulence repulsion near bullseye center
    if (rawDistNorm < 0.22) {
      const pushAngle = cryptoUniform() * Math.PI * 2;
      const pushMag = 7 + cryptoUniform() * 11;
      turbX += Math.cos(pushAngle) * pushMag;
      turbY += Math.sin(pushAngle) * pushMag;
    }

    const impactX = Math.max(165, Math.min(388, aimX + windDriftX + turbX));
    const impactY = Math.max(18, Math.min(222, aimY + powerDelta + windDriftY + turbY));

    const startX = 52;
    const startY = 128;
    const midX = (startX + impactX) * 0.5;
    const midY = Math.min(startY, impactY) - (22 + (100 - power) * 0.25);

    const flightPath: { x: number; y: number }[] = [];
    for (let s = 0; s <= 12; s += 1) {
      const t = s / 12;
      const px = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * midX + t * t * impactX;
      const py = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * midY + t * t * impactY;
      flightPath.push({ x: px, y: py });
    }

    const flightStart = performance.now();
    const flightDuration = 460;

    const animateFlight = (now: number) => {
      const t = Math.min(1, (now - flightStart) / flightDuration);
      const px = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * midX + t * t * impactX;
      const py = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * midY + t * t * impactY;
      const dx = 2 * (1 - t) * (midX - startX) + 2 * t * (impactX - midX);
      const dy = 2 * (1 - t) * (midY - startY) + 2 * t * (impactY - midY);
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

      setArrowPos({ x: px, y: py, angle });

      if (t < 1) {
        flightRafRef.current = requestAnimationFrame(animateFlight);
        return;
      }

      // Compute normalized elliptical distance from bullseye center
      const distNorm = Math.hypot((impactX - TARGET_CENTER_X) / TARGET_RADIUS_X, (impactY - TARGET_CENTER_Y) / TARGET_RADIUS_Y);

      let zoneLabel = 'Off Target Miss';
      let mult = 0;

      if (distNorm <= 0.14) {
        zoneLabel = 'Bullseye Center';
        mult = 15.0;
      } else if (distNorm <= 0.34) {
        zoneLabel = 'Inner Crimson Ring';
        mult = 2.4;
      } else if (distNorm <= 0.62) {
        zoneLabel = 'Middle Blue Ring';
        mult = 1.15;
      } else if (distNorm <= 1.0) {
        // Partial deduction based on distance out from center
        const returnRatio = Math.max(0.2, Math.round((1 - (distNorm - 0.55) * 1.45) * 100) / 100);
        zoneLabel = `Outer Hit (${Math.round((1 - returnRatio) * 100)}% deducted)`;
        mult = returnRatio;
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
        summary: `${zoneLabel} · ${mult > 0 ? `${mult.toFixed(2)}×` : 'Missed'}`,
      });

      const res: ShotResult = {
        zoneLabel,
        multiplier: mult,
        stake: activeStake,
        payout,
        net,
        impactX,
        impactY,
        flightPath,
      };

      setLastShot(res);
      setRecentShots((prev) => [res, ...prev].slice(0, 10));
      setWind(rollWind());
      setDrawPower(0);
      setIsFlying(false);
    };

    flightRafRef.current = requestAnimationFrame(animateFlight);
  }, [aimX, aimY, isDrawing, isFlying, wind.angleDeg, wind.speedKmh]);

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
      // Oscillate power smoothly between 20% and 100% while held
      const cycle = ((elapsed / 1200) % 2);
      const val = cycle <= 1 ? 20 + cycle * 80 : 100 - (cycle - 1) * 80;
      const rounded = Math.round(val);
      currentPowerRef.current = rounded;
      setDrawPower(rounded);
      drawRafRef.current = requestAnimationFrame(tickDraw);
    };

    drawRafRef.current = requestAnimationFrame(tickDraw);
  };

  const windRad = (wind.angleDeg * Math.PI) / 180;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Realistic Twilight Archery Range & Interactive Aim Canvas */}
      <div className="lg:col-span-7 bg-[#121826] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
            <Wind className="w-4 h-4" aria-hidden="true" />
            <span>Wind: {wind.speedKmh} km/h</span>
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-sky-300" aria-hidden="true">
              <g transform={`translate(12,12) rotate(${wind.angleDeg})`}>
                <line x1="-8" y1="0" x2="7" y2="0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                <polygon points="9,0 3,-4 3,4" fill="currentColor" />
              </g>
            </svg>
          </div>
          <span className="text-xs text-slate-400">Click/Drag target to aim · Hold button to draw &amp; release</span>
        </div>

        {/* Interactive Physics Range */}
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
            aria-label="Interactive Physics Archery Range"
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

            {/* Twilight Backdrop + Distant Trees + Turf */}
            <rect width="400" height="160" fill="url(#rangeTwilightSky)" />
            <path d="M0 155 Q 80 128 160 150 T 320 142 T 400 152 L 400 165 L 0 165 Z" fill="#13221c" opacity="0.85" />
            <rect x="0" y="158" width="400" height="82" fill="url(#rangeTurf)" />

            {/* Wind Flag Pole */}
            <g transform="translate(215, 118)">
              <line x1="0" y1="0" x2="0" y2="55" stroke="#94a3b8" strokeWidth="2.5" />
              <polygon
                points={`0,2 ${14 + wind.speedKmh * 0.7},${Math.sin(windRad) * 8 + 6} 0,13`}
                fill="#f43f5e"
                opacity="0.9"
              />
            </g>

            {/* 3D Wooden Target Stand & Concentric Target */}
            <g transform={`translate(${TARGET_CENTER_X}, ${TARGET_CENTER_Y})`}>
              <line x1="-24" y1="54" x2="-42" y2="96" stroke="#78350f" strokeWidth="6" strokeLinecap="round" />
              <line x1="24" y1="54" x2="42" y2="96" stroke="#78350f" strokeWidth="6" strokeLinecap="round" />
              <ellipse cx="0" cy="86" rx="58" ry="11" fill="#000000" opacity="0.45" />

              {/* Outer Straw Rim */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X + 6} ry={TARGET_RADIUS_Y + 6} fill="url(#strawBoard)" />
              {/* Outer White/Slate Ring (Partial Deduction Zone) */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X} ry={TARGET_RADIUS_Y} fill="#e2e8f0" stroke="#475569" strokeWidth="1.5" />
              {/* Middle Blue Ring */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X * 0.62} ry={TARGET_RADIUS_Y * 0.62} fill="#0284c7" stroke="#bae6fd" strokeWidth="1" />
              {/* Inner Crimson Ring */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X * 0.34} ry={TARGET_RADIUS_Y * 0.34} fill="#dc2626" stroke="#fecdd3" strokeWidth="1" />
              {/* Golden Bullseye */}
              <ellipse cx="0" cy="0" rx={TARGET_RADIUS_X * 0.14} ry={TARGET_RADIUS_Y * 0.14} fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
            </g>

            {/* Recurve Bow on Left */}
            <g transform="translate(52, 128)">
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
                <polyline
                  points={lastShot.flightPath.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke="#94a3b8"
                  strokeOpacity="0.22"
                  strokeWidth="1.4"
                  strokeDasharray="3 4"
                />
                <line
                  x1={lastShot.impactX - 42}
                  y1={lastShot.impactY - 7}
                  x2={lastShot.impactX}
                  y2={lastShot.impactY}
                  stroke="#fef3c7"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <polygon
                  points={`${lastShot.impactX - 42},${lastShot.impactY - 7} ${lastShot.impactX - 51},${lastShot.impactY - 11} ${lastShot.impactX - 47},${lastShot.impactY - 5}`}
                  fill={lastShot.payout >= lastShot.stake ? '#10b981' : '#f43f5e'}
                />
                <circle
                  cx={lastShot.impactX}
                  cy={lastShot.impactY}
                  r="4"
                  fill={lastShot.payout >= lastShot.stake ? '#10b981' : '#f43f5e'}
                />
              </g>
            )}
          </svg>
        </div>

        {/* Draw Power Gauge */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-300">
            <span>Bow Draw Power</span>
            <span className="text-amber-300 font-bold">{drawPower}% (Optimal ~86%)</span>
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

      {/* Right: Stake & Manual Aim/Shoot Controls */}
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
                max="370"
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
                min="35"
                max="205"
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
            className={`w-full h-14 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors select-none cursor-pointer disabled:opacity-50 ${
              isDrawing
                ? 'bg-rose-500 text-white'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            }`}
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
            <span>
              {isFlying
                ? 'Arrow In Flight...'
                : isDrawing
                ? `Release to Shoot (${drawPower}%)`
                : 'Hold to Draw & Release'}
            </span>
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
