export type GameId = 'color' | 'mines' | 'crash' | 'dice';
export type NavTab = 'arena' | 'wallet' | 'redeem' | 'history';

export interface HistoryRecord {
  id: string;
  type: 'game' | 'redeem' | 'wallet';
  game: string;
  stake: number;
  multiplier: number;
  payout: number;
  net: number;
  summary: string;
  timestamp: string;
}

export interface WalletTransaction {
  id: string;
  kind: 'deposit' | 'withdraw';
  method: string;
  amount: number;
  reference: string;
  status: 'Completed (Demo)' | 'Pending Verification (Demo)' | 'Cancelled';
  note: string;
  timestamp: string;
}

export interface PlayerSession {
  mode: 'guest' | 'user';
  userId: string;
  email: string | null;
  displayName: string;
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
  redeemedCodes: Record<string, string>;
  history: HistoryRecord[];
  transactions: WalletTransaction[];
  soundEnabled: boolean;
  colorRounds: ColorRoundRecord[];
  crashHistory: number[];
  session: PlayerSession;
}

export interface VaultCodeItem {
  index: number;
  code: string;
  amount: number;
  status: 'used' | 'unused';
  redeemedAt: string | null;
}

export function formatCredits(value: number): string {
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
