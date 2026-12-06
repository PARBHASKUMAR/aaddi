import { appConfig } from '../config/appConfig.js';

/**
 * Unambiguous 32-character alphabet (omits 0, O, 1, I) for crisp readability.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /^CF-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const AUTH_USERS_KEY = `${appConfig.storageKey}_users`;
const AUTH_SESSION_KEY = `${appConfig.storageKey}_session`;
const GLOBAL_REDEEMED_KEY = `${appConfig.storageKey}_redeemed_global`;

/**
 * Mulberry32 deterministic PRNG so all 1,000 codes are identical across devices
 * and sessions without storing a massive static list in the bundle.
 * @param {number} seed
 * @returns {() => number}
 */
function createSeededRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let cachedCodes = null;
let cachedCodeSet = null;

/**
 * Generates and caches exactly 1,000 unique single-use redeem codes (CF-XXXX-XXXX).
 * @returns {string[]}
 */
export function generateDeterministicCodes() {
  if (cachedCodes) return cachedCodes;

  const rng = createSeededRng(0x43464152); // "CFAR"
  const unique = new Set();

  while (unique.size < appConfig.totalRedeemCodes) {
    let partA = '';
    let partB = '';
    for (let i = 0; i < 4; i += 1) {
      partA += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
      partB += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
    }
    unique.add(`CF-${partA}-${partB}`);
  }

  cachedCodes = Array.from(unique);
  cachedCodeSet = unique;
  return cachedCodes;
}

function getCodeSet() {
  if (!cachedCodeSet) {
    generateDeterministicCodes();
  }
  return cachedCodeSet;
}

function roundCredits(value) {
  return Math.max(0, Math.round((Number(value) + Number.EPSILON) * 100) / 100);
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateSaltHex() {
  const bytes = new Uint8Array(16);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  }
  return bytesToHex(bytes);
}

async function hashPassword(password, saltHex) {
  const input = new TextEncoder().encode(`${saltHex}:${password}`);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', input);
    return bytesToHex(new Uint8Array(digest));
  }
  // Fallback deterministic mix only when SubtleCrypto is unavailable in non-secure contexts
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h1 ^= input[i];
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

function readJsonStorage(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function createGuestSession() {
  return {
    mode: 'guest',
    userId: 'guest',
    email: null,
    displayName: 'Guest Player',
  };
}

function readActiveSession() {
  const saved = readJsonStorage(AUTH_SESSION_KEY, null);
  if (
    saved &&
    typeof saved === 'object' &&
    (saved.mode === 'guest' || saved.mode === 'user') &&
    typeof saved.userId === 'string' &&
    saved.userId.length > 0
  ) {
    return {
      mode: saved.mode,
      userId: saved.userId,
      email: typeof saved.email === 'string' ? saved.email : null,
      displayName: typeof saved.displayName === 'string' ? saved.displayName : 'Player',
    };
  }
  return createGuestSession();
}

function getWalletStorageKey(userId) {
  return `${appConfig.storageKey}_${userId || 'guest'}`;
}

function readGlobalRedeemed() {
  const data = readJsonStorage(GLOBAL_REDEEMED_KEY, {});
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

function createInitialColorRounds() {
  const seedNumbers = [4, 9, 2, 7, 5, 1, 8, 0, 3, 6];
  return seedNumbers.map((num, idx) => ({
    roundId: `20261205${String(101 + idx).padStart(3, '0')}`,
    number: num,
    color: num === 0 ? 'violet-red' : num === 5 ? 'violet-green' : num % 2 === 1 ? 'green' : 'red',
    size: num >= 5 ? 'Big' : 'Small',
    timestamp: new Date(Date.now() - (seedNumbers.length - idx) * 30000).toISOString(),
  }));
}

function createInitialCrashHistory() {
  return [2.41, 1.18, 5.75, 1.84, 3.12, 1.03, 8.9, 1.56];
}

function createDefaultWalletData(session) {
  return {
    balance: appConfig.initialBalance,
    redeemedCodes: readGlobalRedeemed(),
    history: [],
    transactions: [],
    soundEnabled: true,
    colorRounds: createInitialColorRounds(),
    crashHistory: createInitialCrashHistory(),
    session: session || createGuestSession(),
  };
}

function readStorageStateForSession(session) {
  const defaults = createDefaultWalletData(session);
  const parsed = readJsonStorage(getWalletStorageKey(session.userId), null);
  const globalRedeemed = readGlobalRedeemed();

  if (!parsed || typeof parsed !== 'object') {
    return defaults;
  }

  return {
    balance:
      typeof parsed.balance === 'number' && Number.isFinite(parsed.balance) && parsed.balance >= 0
        ? roundCredits(parsed.balance)
        : defaults.balance,
    redeemedCodes: {
      ...(parsed.redeemedCodes && typeof parsed.redeemedCodes === 'object' && !Array.isArray(parsed.redeemedCodes)
        ? parsed.redeemedCodes
        : {}),
      ...globalRedeemed,
    },
    history: Array.isArray(parsed.history) ? parsed.history.slice(0, appConfig.maxHistoryItems) : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions.slice(0, 40) : [],
    soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    colorRounds:
      Array.isArray(parsed.colorRounds) && parsed.colorRounds.length > 0
        ? parsed.colorRounds.slice(0, 20)
        : defaults.colorRounds,
    crashHistory:
      Array.isArray(parsed.crashHistory) && parsed.crashHistory.length > 0
        ? parsed.crashHistory.slice(0, 20)
        : defaults.crashHistory,
    session,
  };
}

function writeStorageState(state) {
  writeJsonStorage(getWalletStorageKey(state.session.userId), {
    balance: state.balance,
    redeemedCodes: state.redeemedCodes,
    history: state.history,
    transactions: state.transactions,
    soundEnabled: state.soundEnabled,
    colorRounds: state.colorRounds,
    crashHistory: state.crashHistory,
  });
  writeJsonStorage(GLOBAL_REDEEMED_KEY, state.redeemedCodes);
}

const listeners = new Set();
let currentSession = readActiveSession();
let currentState = readStorageStateForSession(currentSession);

function notifyListeners() {
  const snapshot = getSnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // Isolate listener exceptions
    }
  });
}

function commitState(updater) {
  const next = typeof updater === 'function' ? updater(currentState) : updater;
  currentState = next;
  writeStorageState(currentState);
  notifyListeners();
  return getSnapshot();
}

function getSnapshot() {
  return {
    ...currentState,
    redeemedCodes: { ...currentState.redeemedCodes },
    history: [...currentState.history],
    transactions: [...currentState.transactions],
    colorRounds: [...currentState.colorRounds],
    crashHistory: [...currentState.crashHistory],
    session: { ...currentState.session },
  };
}

/**
 * Optional HTTP adapter scaffold for future backend migration when
 * VITE_PAYMENT_MODE="api" and VITE_API_BASE_URL is configured.
 */
async function callBackendAdapter(endpoint, payload) {
  if (appConfig.paymentMode !== 'api' || !appConfig.apiBaseUrl) {
    return null;
  }
  const response = await fetch(`${appConfig.apiBaseUrl}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.message || `API request failed (${response.status})`);
  }
  return response.json();
}

export const walletService = {
  getConfig() {
    return appConfig;
  },

  getState() {
    return getSnapshot();
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  setSoundEnabled(enabled) {
    return commitState((prev) => ({
      ...prev,
      soundEnabled: Boolean(enabled),
    }));
  },

  /**
   * Registers a new player account with Gmail + salted SHA-256 password hash.
   */
  async registerAccount({ email, password, displayName }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const cleanName = String(displayName || '').trim() || cleanEmail.split('@')[0] || 'Player';

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      return { ok: false, message: 'Enter a valid Gmail address (e.g. name@gmail.com).' };
    }
    if (cleanPassword.length < 6) {
      return { ok: false, message: 'Password must be at least 6 characters.' };
    }

    const users = readJsonStorage(AUTH_USERS_KEY, []);
    const list = Array.isArray(users) ? users : [];
    if (list.some((u) => u.email === cleanEmail)) {
      return { ok: false, message: 'This Gmail is already registered. Please sign in instead.' };
    }

    const salt = generateSaltHex();
    const passwordHash = await hashPassword(cleanPassword, salt);
    const userId = `user_${Date.now()}_${salt.slice(0, 6)}`;

    const newUser = {
      id: userId,
      email: cleanEmail,
      displayName: cleanName,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    writeJsonStorage(AUTH_USERS_KEY, [...list, newUser]);

    const nextSession = {
      mode: 'user',
      userId,
      email: cleanEmail,
      displayName: cleanName,
    };
    currentSession = nextSession;
    writeJsonStorage(AUTH_SESSION_KEY, nextSession);
    currentState = readStorageStateForSession(nextSession);
    writeStorageState(currentState);
    notifyListeners();

    return {
      ok: true,
      session: nextSession,
      message: `Account created for ${cleanEmail} with ₹${appConfig.initialBalance.toLocaleString('en-IN')} starting balance.`,
    };
  },

  /**
   * Signs in an existing player using Gmail + password verification.
   */
  async loginAccount({ email, password }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      return { ok: false, message: 'Enter a valid Gmail address.' };
    }
    if (!cleanPassword) {
      return { ok: false, message: 'Enter your password.' };
    }

    const users = readJsonStorage(AUTH_USERS_KEY, []);
    const list = Array.isArray(users) ? users : [];
    const found = list.find((u) => u.email === cleanEmail);
    if (!found) {
      return { ok: false, message: 'No account found with this Gmail. Create a new account first.' };
    }

    const attemptHash = await hashPassword(cleanPassword, found.salt);
    if (attemptHash !== found.passwordHash) {
      return { ok: false, message: 'Incorrect password. Please try again.' };
    }

    const nextSession = {
      mode: 'user',
      userId: found.id,
      email: found.email,
      displayName: found.displayName || found.email.split('@')[0],
    };
    currentSession = nextSession;
    writeJsonStorage(AUTH_SESSION_KEY, nextSession);
    currentState = readStorageStateForSession(nextSession);
    notifyListeners();

    return {
      ok: true,
      session: nextSession,
      message: `Welcome back, ${nextSession.displayName}.`,
    };
  },

  /**
   * Switches to the Guest Player profile immediately.
   */
  loginAsGuest() {
    const guestSession = createGuestSession();
    currentSession = guestSession;
    writeJsonStorage(AUTH_SESSION_KEY, guestSession);
    currentState = readStorageStateForSession(guestSession);
    notifyListeners();
    return { ok: true, session: guestSession, message: 'Signed in as Guest Player.' };
  },

  /**
   * Validates and deducts a Demo Credits stake before starting a round.
   */
  placeStake(amount) {
    const stake = roundCredits(amount);
    if (!Number.isFinite(stake) || stake <= 0) {
      return { ok: false, balance: currentState.balance, stake: 0, error: 'Enter a valid stake above 0.' };
    }
    if (stake > currentState.balance) {
      return {
        ok: false,
        balance: currentState.balance,
        stake: 0,
        error: 'Insufficient balance. Redeem a code from Deposit / Redeem.',
      };
    }

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundCredits(prev.balance - stake),
    }));

    return { ok: true, balance: updated.balance, stake };
  },

  /**
   * Credits a winning payout back to the wallet.
   */
  creditPayout(payout) {
    const cleanPayout = roundCredits(payout);
    if (!Number.isFinite(cleanPayout) || cleanPayout <= 0) {
      return currentState.balance;
    }
    const updated = commitState((prev) => ({
      ...prev,
      balance: roundCredits(prev.balance + cleanPayout),
    }));
    return updated.balance;
  },

  recordHistory(entry) {
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: entry.type || 'game',
      game: entry.game,
      stake: roundCredits(entry.stake || 0),
      multiplier: Number(entry.multiplier || 0),
      payout: roundCredits(entry.payout || 0),
      net: Math.round(((Number(entry.payout || 0) - Number(entry.stake || 0)) + Number.EPSILON) * 100) / 100,
      summary: String(entry.summary || ''),
      timestamp: new Date().toISOString(),
    };

    return commitState((prev) => ({
      ...prev,
      history: [record, ...prev.history].slice(0, appConfig.maxHistoryItems),
    }));
  },

  pushColorRound(roundResult) {
    return commitState((prev) => ({
      ...prev,
      colorRounds: [roundResult, ...prev.colorRounds].slice(0, 20),
    }));
  },

  pushCrashMultiplier(multiplier) {
    const clean = Math.round(Number(multiplier) * 100) / 100;
    return commitState((prev) => ({
      ...prev,
      crashHistory: [clean, ...prev.crashHistory].slice(0, 20),
    }));
  },

  /**
   * Submits a Deposit request (logged in Wallet Transactions; uses backend API when configured).
   */
  async submitDepositRequest({ amount, method, reference }) {
    const cleanAmount = roundCredits(amount);
    const cleanMethod = String(method || 'UPI').trim();
    const cleanRef = String(reference || '').trim();

    if (!Number.isFinite(cleanAmount) || cleanAmount < 100) {
      return { ok: false, message: 'Minimum deposit request is ₹100.' };
    }
    if (!cleanRef || cleanRef.length < 4) {
      return { ok: false, message: 'Enter a valid UTR / Transaction Reference (min 4 characters).' };
    }

    if (appConfig.paymentMode === 'api' && appConfig.apiBaseUrl) {
      try {
        const res = await callBackendAdapter('/wallet/deposit', {
          amount: cleanAmount,
          method: cleanMethod,
          reference: cleanRef,
          userId: currentState.session.userId,
        });
        if (res && typeof res.balance === 'number') {
          commitState((prev) => ({
            ...prev,
            balance: roundCredits(res.balance),
          }));
          return res;
        }
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Backend deposit request failed.',
        };
      }
    }

    const tx = {
      id: `dep-${Date.now()}`,
      kind: 'deposit',
      method: cleanMethod,
      amount: cleanAmount,
      reference: cleanRef,
      status: 'Pending Verification (Demo)',
      note: 'Demo mode: use a Vault Redeem Code for instant +₹10,000 top-up.',
      timestamp: new Date().toISOString(),
    };

    commitState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions].slice(0, 40),
      history: [
        {
          id: `${Date.now()}-dep`,
          type: 'wallet',
          game: 'Deposit Request',
          stake: 0,
          multiplier: 1,
          payout: 0,
          net: 0,
          summary: `${cleanMethod} · ₹${cleanAmount.toLocaleString('en-IN')} (${cleanRef}) · Pending Verification`,
          timestamp: tx.timestamp,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return {
      ok: true,
      transaction: tx,
      message: `Deposit request for ₹${cleanAmount.toLocaleString('en-IN')} logged (${cleanMethod}). In Demo mode, instant balance additions come from Redeem Codes.`,
    };
  },

  /**
   * Submits a Withdraw request, deducting virtual ₹ from balance and logging the request.
   */
  async submitWithdrawRequest({ amount, method, destination }) {
    const cleanAmount = roundCredits(amount);
    const cleanMethod = String(method || 'UPI').trim();
    const cleanDest = String(destination || '').trim();

    if (!Number.isFinite(cleanAmount) || cleanAmount < 100) {
      return { ok: false, message: 'Minimum withdrawal is ₹100.' };
    }
    if (cleanAmount > currentState.balance) {
      return { ok: false, message: 'Withdrawal amount exceeds your available virtual balance.' };
    }
    if (!cleanDest || cleanDest.length < 4) {
      return { ok: false, message: 'Enter a valid UPI ID or Bank Account detail.' };
    }

    if (appConfig.paymentMode === 'api' && appConfig.apiBaseUrl) {
      try {
        const res = await callBackendAdapter('/wallet/withdraw', {
          amount: cleanAmount,
          method: cleanMethod,
          destination: cleanDest,
          userId: currentState.session.userId,
        });
        if (res && typeof res.balance === 'number') {
          commitState((prev) => ({
            ...prev,
            balance: roundCredits(res.balance),
          }));
          return res;
        }
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Backend withdrawal failed.',
        };
      }
    }

    const tx = {
      id: `wd-${Date.now()}`,
      kind: 'withdraw',
      method: cleanMethod,
      amount: cleanAmount,
      reference: cleanDest,
      status: 'Pending Verification (Demo)',
      note: 'Virtual Demo withdrawal request — no real money transferred.',
      timestamp: new Date().toISOString(),
    };

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundCredits(prev.balance - cleanAmount),
      transactions: [tx, ...prev.transactions].slice(0, 40),
      history: [
        {
          id: `${Date.now()}-wd`,
          type: 'wallet',
          game: 'Withdraw Request',
          stake: cleanAmount,
          multiplier: 0,
          payout: 0,
          net: -cleanAmount,
          summary: `${cleanMethod} to ${cleanDest} · -₹${cleanAmount.toLocaleString('en-IN')} (Demo)`,
          timestamp: tx.timestamp,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return {
      ok: true,
      balance: updated.balance,
      transaction: tx,
      message: `Withdrawal request for ₹${cleanAmount.toLocaleString('en-IN')} submitted to ${cleanDest}.`,
    };
  },

  /**
   * Cancels a pending demo withdrawal and refunds the virtual ₹ back to wallet balance.
   */
  cancelPendingWithdraw(txId) {
    const target = currentState.transactions.find(
      (t) => t.id === txId && t.kind === 'withdraw' && t.status === 'Pending Verification (Demo)'
    );
    if (!target) {
      return { ok: false, message: 'Pending withdrawal not found.' };
    }

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundCredits(prev.balance + target.amount),
      transactions: prev.transactions.map((t) =>
        t.id === txId ? { ...t, status: 'Cancelled', note: 'Cancelled and refunded to virtual balance.' } : t
      ),
      history: [
        {
          id: `${Date.now()}-wd-cancel`,
          type: 'wallet',
          game: 'Withdraw Cancelled',
          stake: 0,
          multiplier: 1,
          payout: target.amount,
          net: target.amount,
          summary: `Refunded ₹${target.amount.toLocaleString('en-IN')} (${target.reference})`,
          timestamp: new Date().toISOString(),
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return { ok: true, balance: updated.balance };
  },

  /**
   * Normalizes and redeems one of the 1,000 deterministic single-use codes.
   */
  async redeemCode(rawCode) {
    const normalized = String(rawCode || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');

    if (!normalized) {
      return { ok: false, balance: currentState.balance, message: 'Please enter a redeem code.' };
    }

    if (!CODE_PATTERN.test(normalized)) {
      return {
        ok: false,
        balance: currentState.balance,
        message: 'Invalid format. Codes follow CF-XXXX-XXXX.',
      };
    }

    if (appConfig.paymentMode === 'api' && appConfig.apiBaseUrl) {
      try {
        const apiResult = await callBackendAdapter('/wallet/redeem', {
          code: normalized,
          userId: currentState.session.userId,
        });
        if (apiResult && typeof apiResult.balance === 'number') {
          commitState((prev) => ({
            ...prev,
            balance: roundCredits(apiResult.balance),
            redeemedCodes: {
              ...prev.redeemedCodes,
              [normalized]: new Date().toISOString(),
            },
          }));
          return apiResult;
        }
      } catch (err) {
        return {
          ok: false,
          balance: currentState.balance,
          message: err instanceof Error ? err.message : 'Backend redeem failed.',
        };
      }
    }

    const validSet = getCodeSet();
    if (!validSet.has(normalized)) {
      return {
        ok: false,
        balance: currentState.balance,
        message: 'Code not recognized. Check the Owner Code Vault for valid codes.',
      };
    }

    const globalRedeemed = readGlobalRedeemed();
    if (globalRedeemed[normalized] || currentState.redeemedCodes[normalized]) {
      return {
        ok: false,
        balance: currentState.balance,
        message: 'This code has already been redeemed.',
      };
    }

    const nowIso = new Date().toISOString();
    const reward = appConfig.redeemAmount;

    const depositTx = {
      id: `dep-code-${Date.now()}`,
      kind: 'deposit',
      method: 'Vault Redeem Code',
      amount: reward,
      reference: normalized,
      status: 'Completed (Demo)',
      note: 'Instant virtual voucher deposit',
      timestamp: nowIso,
    };

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundCredits(prev.balance + reward),
      redeemedCodes: {
        ...prev.redeemedCodes,
        [normalized]: nowIso,
      },
      transactions: [depositTx, ...prev.transactions].slice(0, 40),
      history: [
        {
          id: `${Date.now()}-redeem`,
          type: 'redeem',
          game: 'Redeem Code',
          stake: 0,
          multiplier: 1,
          payout: reward,
          net: reward,
          summary: `Redeemed ${normalized}`,
          timestamp: nowIso,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return {
      ok: true,
      code: normalized,
      amount: reward,
      balance: updated.balance,
      message: `Added ₹${reward.toLocaleString('en-IN')} Demo Credits to your wallet.`,
    };
  },

  verifyAdminPin(pinInput) {
    return String(pinInput || '').trim() === appConfig.adminPin;
  },

  getVaultCodes() {
    const codes = generateDeterministicCodes();
    const redeemed = { ...readGlobalRedeemed(), ...currentState.redeemedCodes };
    return codes.map((code, index) => ({
      index: index + 1,
      code,
      amount: appConfig.redeemAmount,
      status: redeemed[code] ? 'used' : 'unused',
      redeemedAt: redeemed[code] || null,
    }));
  },

  exportVaultCsv() {
    const rows = ['Index,Code,Amount_INR_Demo,Status,Redeemed_At'];
    this.getVaultCodes().forEach((item) => {
      rows.push(
        `${item.index},${item.code},${item.amount},${item.status},${item.redeemedAt ? item.redeemedAt : ''}`
      );
    });
    return rows.join('\n');
  },

  exportVaultTxt() {
    const header = [
      `${appConfig.appName} — Redeem Code Vault Export`,
      `Total Codes: ${appConfig.totalRedeemCodes} | Value Per Code: ₹${appConfig.redeemAmount.toLocaleString('en-IN')} (Demo Credits)`,
      `Generated: ${new Date().toISOString()}`,
      '------------------------------------------------------------',
    ];
    const lines = this.getVaultCodes().map(
      (item) =>
        `${String(item.index).padStart(4, '0')} | ${item.code} | ₹${item.amount.toLocaleString('en-IN')} | ${item.status.toUpperCase()}${
          item.redeemedAt ? ` (${item.redeemedAt})` : ''
        }`
    );
    return [...header, ...lines].join('\n');
  },
};

export default walletService;
