/**
 * Portable Application Configuration
 * Reads Vite environment variables with safe offline-first defaults so the app
 * runs out of the box on any static host without secrets or API keys.
 */

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

export const appConfig = {
  appName: String(env.VITE_APP_NAME || 'CashFree Arena').trim() || 'CashFree Arena',
  adminPin: String(env.VITE_ADMIN_PIN || '1234').trim() || '1234',
  paymentMode: (String(env.VITE_PAYMENT_MODE || 'demo').trim().toLowerCase() === 'api' ? 'api' : 'demo'),
  apiBaseUrl: String(env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, ''),
  initialBalance: 1000,
  redeemAmount: 10000,
  totalRedeemCodes: 1000,
  colorRoundDurationSec: 30,
  colorLockWindowSec: 5,
  crashCycleDurationSec: 30,
  crashBoardingDurationSec: 8,
  maxHistoryItems: 60,
  storageKey: 'cashfree_arena_state_v3',
  currencySymbol: '₹',
  currencyLabel: 'Demo Credits (₹)',
  disclaimerText: 'Demo Credits in ₹ (Virtual Points — No Real-Money Value)',
};

export default appConfig;
