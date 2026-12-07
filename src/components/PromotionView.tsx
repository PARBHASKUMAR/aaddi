import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, CalendarCheck, Check, CheckCircle2, Copy, Gift, KeyRound, RotateCw, Sparkles, Tag, Trophy } from 'lucide-react';
import { walletService } from '../services/walletService.js';
import { HistoryRecord, ReferralRecord, formatRupees, getXpForNextLevel } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface PromotionViewProps {
  level: number;
  xp: number;
  mysterySpins: number;
  promoJoinReferralCode: string | null;
  history: HistoryRecord[];
  referrals: ReferralRecord[];
  claimedMissions: Record<string, string>;
  onNavigateHome: () => void;
  onNavigateRefer: () => void;
}

interface MissionItem {
  id: string;
  title: string;
  description: string;
  rewardAmount: number;
  current: number;
  target: number;
  actionLabel: string;
  onAction: () => void;
}

function buildWedgePath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export const PromotionView: React.FC<PromotionViewProps> = ({
  level,
  xp,
  mysterySpins,
  promoJoinReferralCode,
  history,
  referrals,
  claimedMissions,
  onNavigateHome,
  onNavigateRefer,
}) => {
  const [notice, setNotice] = useState<string | null>(null);
  const [wheelRotation, setWheelRotation] = useState<number>(0);
  const [isSpinningWheel, setIsSpinningWheel] = useState<boolean>(false);
  const [copiedJoinCode, setCopiedJoinCode] = useState<boolean>(false);
  const [copiedPromoCode, setCopiedPromoCode] = useState<string | null>(null);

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

  const dailyStatus = walletService.getDailyLoginStatus();
  const prizes = walletService.getMysteryWheelPrizes();
  const promoList = walletService.getPromoCodeList();
  const nextXp = getXpForNextLevel(level);
  const xpPct = Math.min(100, Math.round((xp / nextXp) * 100));
  const nextLevelBonus = Math.min(95, 20 + (level + 1) * 5);

  const gameRounds = useMemo(() => history.filter((h) => h.type === 'game'), [history]);
  const distinctGamesCount = useMemo(() => new Set(gameRounds.map((h) => h.game)).size, [gameRounds]);

  const missions: MissionItem[] = [
    {
      id: 'mission-first-round',
      title: 'Arena Warmup',
      description: 'Play 1 round in any mini-game.',
      rewardAmount: 25,
      current: Math.min(1, gameRounds.length),
      target: 1,
      actionLabel: 'Play a Game',
      onAction: onNavigateHome,
    },
    {
      id: 'mission-5-rounds',
      title: 'Five-Round Streak',
      description: 'Complete 5 game rounds.',
      rewardAmount: 50,
      current: Math.min(5, gameRounds.length),
      target: 5,
      actionLabel: 'Play Rounds',
      onAction: onNavigateHome,
    },
    {
      id: 'mission-3-games',
      title: 'Multi-Game Explorer',
      description: 'Try 3 different mini-games.',
      rewardAmount: 60,
      current: Math.min(3, distinctGamesCount),
      target: 3,
      actionLabel: 'Explore Games',
      onAction: onNavigateHome,
    },
    {
      id: 'mission-1-referral',
      title: 'Invite Milestone',
      description: 'Redeem your one-time referral code.',
      rewardAmount: 90,
      current: Math.min(1, referrals.length),
      target: 1,
      actionLabel: 'Refer & Earn',
      onAction: onNavigateRefer,
    },
  ];

  const spinDurationMs = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 120;
    }
    return 1500;
  }, []);

  const handleClaimDaily = () => {
    const res = walletService.claimDailyLogin();
    if (res.ok) {
      soundFx.redeem();
    } else {
      soundFx.mine();
    }
    setNotice(res.message);
  };

  const handleMysterySpin = () => {
    if (isSpinningWheel || mysterySpins < 1) return;
    const res = walletService.spinMysteryWheel();
    if (!res.ok || typeof res.prizeIdx !== 'number') {
      soundFx.mine();
      setNotice(res.message);
      return;
    }

    setIsSpinningWheel(true);
    soundFx.launch();

    const sliceAngle = 360 / prizes.length;
    const targetCenterAngle = 360 - (res.prizeIdx * sliceAngle + sliceAngle / 2);
    setWheelRotation((prev) => Math.ceil(prev / 360) * 360 + 3 * 360 + targetCenterAngle);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (mountedRef.current) {
        soundFx.redeem();
        setNotice(res.message);
        setIsSpinningWheel(false);
      }
    }, spinDurationMs);
  };

  const handleClaimTask = (mission: MissionItem) => {
    const res = walletService.claimMissionReward(mission.id, mission.rewardAmount, mission.title);
    if (res.ok) {
      soundFx.redeem();
    } else {
      soundFx.mine();
    }
    setNotice(res.message);
  };

  const handleCopyOneTimeCode = async () => {
    if (!promoJoinReferralCode) return;
    soundFx.click();
    try {
      await navigator.clipboard?.writeText(promoJoinReferralCode);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedJoinCode(true);
    window.setTimeout(() => setCopiedJoinCode(false), 1800);
  };

  const handleRedeemCatalogCode = (code: string) => {
    const res = walletService.claimPromoCode(code);
    if (res.ok) {
      soundFx.redeem();
    } else {
      soundFx.mine();
    }
    setNotice(res.message);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2 text-xs font-semibold text-emerald-800"
        >
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Player Level & XP Card */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F25C54]">
            <Trophy className="w-4 h-4" aria-hidden="true" />
            <span>Player Level Progress</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="font-display text-2xl font-black text-slate-900">Level {level}</h1>
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-500">
              {xp.toLocaleString('en-IN')} / {nextXp.toLocaleString('en-IN')} XP
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-[#F25C54] rounded-full transition-all" style={{ width: `${xpPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#F6F7FB] border border-slate-200 px-4 py-3 shrink-0 text-right">
          <div className="text-[11px] text-slate-500">Next Level Bonus</div>
          <div className="font-mono tabular-nums text-lg font-extrabold text-emerald-600">
            +{formatRupees(nextLevelBonus)}
          </div>
        </div>
      </section>

      {/* New Player One-Time Referral Code (Deleted Automatically After 1 Use) */}
      {promoJoinReferralCode && (
        <section className="rounded-2xl bg-gradient-to-r from-[#121826] to-[#1e293b] text-white border border-slate-700 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>One-Time New Player Referral Code</span>
            </div>
            <div className="font-mono text-2xl font-black tracking-wider text-white">
              {promoJoinReferralCode}
            </div>
            <p className="text-xs text-slate-300">
              Use once in Refer &amp; Earn for +{formatRupees(1000)}. Automatically deleted after first claim.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyOneTimeCode}
              className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedJoinCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedJoinCode ? 'Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onNavigateRefer();
              }}
              className="h-10 px-4 rounded-xl bg-[#F25C54] hover:bg-[#e14b43] text-white text-xs font-bold cursor-pointer"
            >
              Redeem Now
            </button>
          </div>
        </section>
      )}

      {/* 7-Day Daily Login Streak (₹20 to ₹100 + Day-7 Mystery Spin) + Mystery Spin Wheel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F25C54]">
                <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                <span>7-Day Daily Login</span>
              </div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 mt-0.5">
                Daily Streak Bonus ({formatRupees(20)} → {formatRupees(100)} + Mystery Spin)
              </h2>
            </div>
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-600">
              Streak: {dailyStatus.currentStreak} / 7 Days
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {dailyStatus.rewards.map((amount, idx) => {
              const dayNum = idx + 1;
              const isClaimed = dayNum <= dailyStatus.currentStreak && (dailyStatus.claimedToday || dailyStatus.currentStreak < 7);
              const isNextTarget = !dailyStatus.claimedToday && dayNum === dailyStatus.nextDay;
              const isDay7 = dayNum === 7;

              return (
                <div
                  key={dayNum}
                  className={`rounded-2xl border p-3 flex flex-col justify-between gap-1.5 ${
                    isDay7 ? 'sm:col-span-2' : ''
                  } ${
                    isNextTarget
                      ? 'bg-rose-50 border-[#F25C54] ring-1 ring-[#F25C54]'
                      : isClaimed
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-[#F6F7FB] border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className={isNextTarget ? 'text-[#D93830]' : 'text-slate-500'}>Day {dayNum}</span>
                    {isClaimed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />}
                  </div>
                  <div className="font-mono tabular-nums text-base font-extrabold text-slate-900">
                    {formatRupees(amount)}
                    {isDay7 && <span className="text-xs font-semibold text-[#F25C54]"> + 1 Mystery Spin</span>}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={dailyStatus.claimedToday}
            onClick={handleClaimDaily}
            className="w-full h-12 rounded-xl bg-[#F25C54] hover:bg-[#e14b43] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
          >
            <Gift className="w-4 h-4" aria-hidden="true" />
            <span>
              {dailyStatus.claimedToday
                ? `Day ${dailyStatus.currentStreak} Claimed Today`
                : `Claim Day ${dailyStatus.nextDay} (${formatRupees(
                    dailyStatus.rewards[dailyStatus.nextDay - 1]
                  )}${dailyStatus.nextDay === 7 ? ' + Mystery Spin' : ''})`}
            </span>
          </button>
        </section>

        {/* Right: Day-7 Mystery Spin Wheel */}
        <section className="lg:col-span-5 bg-[#121826] text-slate-100 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-amber-400">Day-7 Bonus</div>
              <h2 className="font-display text-lg font-extrabold text-white">Mystery Spin</h2>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded-lg bg-[#0B0F17] border border-white/10 text-amber-300">
              Spins: {mysterySpins}
            </span>
          </div>

          <div className="flex items-center justify-center py-1">
            <div className="w-56 h-56 relative">
              <svg viewBox="0 0 240 240" className="w-full h-full" role="img" aria-label="Mystery Spin Wheel">
                <g
                  style={{
                    transform: `rotate(${wheelRotation}deg)`,
                    transformOrigin: '120px 120px',
                    transition: `transform ${spinDurationMs}ms cubic-bezier(0.12, 0.85, 0.2, 1)`,
                  }}
                >
                  {prizes.map((p, idx) => {
                    const slice = 360 / prizes.length;
                    const start = idx * slice;
                    const end = start + slice;
                    const midRad = (((start + slice / 2) - 90) * Math.PI) / 180;
                    const lx = 120 + 72 * Math.cos(midRad);
                    const ly = 120 + 72 * Math.sin(midRad);
                    return (
                      <g key={p.id}>
                        <path
                          d={buildWedgePath(120, 120, 108, start, end)}
                          fill={p.color}
                          stroke="#0B0F17"
                          strokeWidth="2.5"
                        />
                        <text
                          x={lx}
                          y={ly + 4}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="12"
                          fontWeight="800"
                          fontFamily="DM Sans, sans-serif"
                          transform={`rotate(${start + slice / 2}, ${lx}, ${ly})`}
                        >
                          {p.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
                <circle cx="120" cy="120" r="24" fill="#0B0F17" stroke="#f8fafc" strokeWidth="2.5" />
                <text
                  x="120"
                  y="124"
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize="10"
                  fontWeight="800"
                  fontFamily="DM Sans, sans-serif"
                >
                  SPIN
                </text>
                <polygon points="120,16 111,0 129,0" fill="#ffffff" stroke="#0B0F17" strokeWidth="1.5" />
              </svg>
            </div>
          </div>

          <button
            type="button"
            disabled={isSpinningWheel || mysterySpins < 1}
            onClick={handleMysterySpin}
            className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:bg-slate-800 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
          >
            <RotateCw className={`w-4 h-4 ${isSpinningWheel ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>
              {isSpinningWheel
                ? 'Spinning...'
                : mysterySpins > 0
                ? `Use Mystery Spin (${mysterySpins} left)`
                : 'Unlock on Day 7 Login'}
            </span>
          </button>
        </section>
      </div>

      {/* Sub-₹100 Promo Redeem Code List */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
          <h2 className="font-display text-lg font-extrabold text-slate-900">Redeem Code List</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {promoList.map((item) => (
            <div
              key={item.code}
              className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 shadow-xs"
            >
              <div>
                <div className="font-mono text-xs font-extrabold text-slate-900">{item.code}</div>
                <div className="font-mono tabular-nums text-sm font-black text-[#D93830] mt-0.5">
                  +{formatRupees(item.amount)}
                </div>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={item.claimed}
                  onClick={() => handleRedeemCatalogCode(item.code)}
                  className="flex-1 h-8 rounded-lg bg-[#F25C54] hover:bg-[#e14b43] disabled:bg-slate-100 disabled:text-slate-400 text-white text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  {item.claimed ? 'Claimed' : 'Claim'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    soundFx.click();
                    try {
                      await navigator.clipboard?.writeText(item.code);
                    } catch {
                      // Ignore
                    }
                    setCopiedPromoCode(item.code);
                    window.setTimeout(() => setCopiedPromoCode(null), 1400);
                  }}
                  aria-label={`Copy ${item.code}`}
                  className="w-8 h-8 rounded-lg bg-[#F6F7FB] border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
                >
                  {copiedPromoCode === item.code ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sub-₹100 Tasks */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
          <h2 className="font-display text-lg font-extrabold text-slate-900">Tasks</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {missions.map((mission) => {
            const isClaimed = Boolean(claimedMissions[mission.id]);
            const isUnlocked = mission.current >= mission.target;
            const pct = Math.min(100, Math.round((mission.current / mission.target) * 100));

            return (
              <article
                key={mission.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">{mission.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{mission.description}</p>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-extrabold text-[#D93830] whitespace-nowrap shrink-0">
                      +{formatRupees(mission.rewardAmount)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
                      <span>Progress</span>
                      <span>
                        {mission.current} / {mission.target}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isClaimed || isUnlocked ? 'bg-emerald-500' : 'bg-[#F25C54]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {isClaimed ? (
                  <div className="h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Claimed</span>
                  </div>
                ) : isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => handleClaimTask(mission)}
                    className="h-10 rounded-xl bg-[#F25C54] hover:bg-[#e14b43] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Gift className="w-4 h-4" aria-hidden="true" />
                    <span>Claim +{formatRupees(mission.rewardAmount)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      mission.onAction();
                    }}
                    className="h-10 rounded-xl bg-[#F6F7FB] hover:bg-slate-200/70 border border-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {mission.actionLabel}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
