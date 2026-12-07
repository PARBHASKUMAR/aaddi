/**
 * Portable Application Configuration
 */

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

export const appConfig = {
  appName: String(env.VITE_APP_NAME || 'CashFree Arena').trim() || 'CashFree Arena',
  paymentMode: String(env.VITE_PAYMENT_MODE || 'demo').trim().toLowerCase() === 'api' ? 'api' : 'demo',
  apiBaseUrl: String(env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, ''),
  initialBalance: 1000,
  referralRewardAmount: 1000,
  dailyLoginRewards: [20, 30, 45, 60, 75, 85, 100],
  colorRoundDurationSec: 30,
  colorLockWindowSec: 5,
  crashBoardingDurationSec: 12,
  maxHistoryItems: 80,
  storageKey: 'cashfree_arena_v5',
};

export default appConfig;
