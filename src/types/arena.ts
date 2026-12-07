export type GameId = 'color' | 'mines' | 'aviator' | 'vortex' | 'chicken' | 'dice' | 'arrow' | 'temple';
export type NavTab = 'home' | 'activity' | 'refer' | 'promotion' | 'account';

export interface HistoryRecord {
  id: string;
  type: 'game' | 'referral' | 'promo';
  game: string;
  stake: number;
  multiplier: number;
  payout: number;
  net: number;
  summary: string;
  timestamp: string;
}

export interface ReferralRecord {
  id: string;
  inviteeContact: string;
  status: 'verified';
  rewardAmount: number;
  timestamp: string;
}

export interface PlayerProfile {
  uid: string;
  mode: 'guest' | 'local';
  displayName: string;
  contactType: 'phone' | 'email' | null;
  contactValue: string | null;
  referralCode: string;
  joinedAt: string;
}

export interface ColorRoundRecord {
  roundId: string;
  number: number;
  color: 'green' | 'red' | 'violet-red' | 'violet-green';
  size: 'Big' | 'Small';
  timestamp: string;
}

export interface WalletState {
  balance: number;
  level: number;
  xp: number;
  totalXp: number;
  loginStreak: number;
  lastDailyClaimDate: string | null;
  mysterySpins: number;
  promoJoinReferralCode: string | null;
  usedOneTimeRefCodes: string[];
  history: HistoryRecord[];
  referrals: ReferralRecord[];
  claimedPromos: Record<string, string>;
  claimedMissions: Record<string, string>;
  soundEnabled: boolean;
  colorRounds: ColorRoundRecord[];
  crashHistory: number[];
  profile: PlayerProfile | null;
}

export function getXpForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return safeLevel * safeLevel * 120;
}

export function formatRupees(value: number): string {
  const num = Number(value || 0);
  const abs = Math.abs(num);
  const formatted = Number.isInteger(abs)
    ? abs.toLocaleString('en-IN')
    : abs.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return num < 0 ? `-₹${formatted}` : `₹${formatted}`;
}
