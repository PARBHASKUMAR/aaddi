import { appConfig } from '../config/appConfig.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\d{10}$/;

const PROMO_CATALOG = {
  VAULT100: 100,
  VAULT250: 250,
  VAULT500: 500,
  VAULT1000: 1000,
  VAULT2500: 2500,
  VAULT5000: 5000,
  VAULT10000: 10000,
};

const VAULT_PASSCODE_DIGEST = '5fb1be0f92732baf9c2c9b8620d755cb61a4aaa165f464624c67c4aa649f0542';
let vaultUnlockedSession = false;

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const MYSTERY_WHEEL_PRIZES = [
  { id: 'r50', label: '₹50', type: 'cash', amount: 50, color: '#ef4444' },
  { id: 'r75', label: '₹75', type: 'cash', amount: 75, color: '#f97316' },
  { id: 'r100', label: '₹100', type: 'cash', amount: 100, color: '#10b981' },
  { id: 'xp75', label: '+75 XP', type: 'xp', amount: 75, color: '#6366f1' },
  { id: 'r150', label: '₹150', type: 'cash', amount: 150, color: '#ec4899' },
  { id: 'r200', label: '₹200', type: 'cash', amount: 200, color: '#f59e0b' },
];

function roundAmount(value) {
  return Math.max(0, Math.round((Number(value) + Number.EPSILON) * 100) / 100);
}

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

function getXpNeededForLevel(level) {
  const safeLevel = Math.max(1, Math.floor(level));
  return safeLevel * safeLevel * 120;
}

function getLevelUpBonus(newLevel) {
  return Math.min(95, 20 + newLevel * 5);
}

function cryptoRandomInt(maxExclusive) {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const range = 0x100000000;
    const limit = range - (range % maxExclusive);
    const buf = new Uint32Array(1);
    let val = 0;
    do {
      globalThis.crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return 0;
}

function createCryptoCode(prefix, length) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < length; i += 1) {
    out += alphabet[cryptoRandomInt(alphabet.length)];
  }
  return out;
}

function createUid() {
  return String(1000000 + cryptoRandomInt(9000000));
}

function createInitialColorRounds() {
  const seedNumbers = [4, 9, 2, 7, 5, 1, 8, 0, 3, 6];
  return seedNumbers.map((num, idx) => ({
    roundId: `20261206${String(101 + idx).padStart(3, '0')}`,
    number: num,
    color: num === 0 ? 'violet-red' : num === 5 ? 'violet-green' : num % 2 === 1 ? 'green' : 'red',
    size: num >= 5 ? 'Big' : 'Small',
    timestamp: new Date(Date.now() - (seedNumbers.length - idx) * 30000).toISOString(),
  }));
}

function createInitialCrashHistory() {
  return [1.84, 3.63, 1.13, 6.02, 1.47, 7.41, 2.35, 1.08];
}

function createDefaultState() {
  return {
    balance: appConfig.initialBalance,
    level: 1,
    xp: 0,
    totalXp: 0,
    loginStreak: 0,
    lastDailyClaimDate: null,
    mysterySpins: 0,
    promoJoinReferralCode: createCryptoCode('JOIN-', 6),
    usedOneTimeRefCodes: [],
    history: [],
    referrals: [],
    claimedPromos: {},
    claimedMissions: {},
    soundEnabled: true,
    colorRounds: createInitialColorRounds(),
    crashHistory: createInitialCrashHistory(),
    profile: null,
  };
}

function readStorageState() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultState();
    }
    const raw = window.localStorage.getItem(appConfig.storageKey);
    if (!raw) return createDefaultState();

    const parsed = JSON.parse(raw);
    const defaults = createDefaultState();

    const profile =
      parsed.profile && typeof parsed.profile === 'object' && typeof parsed.profile.uid === 'string'
        ? {
            uid: parsed.profile.uid,
            mode: parsed.profile.mode === 'local' ? 'local' : 'guest',
            displayName: String(parsed.profile.displayName || 'Guest Player'),
            contactType:
              parsed.profile.contactType === 'phone' || parsed.profile.contactType === 'email'
                ? parsed.profile.contactType
                : null,
            contactValue: typeof parsed.profile.contactValue === 'string' ? parsed.profile.contactValue : null,
            referralCode: String(parsed.profile.referralCode || createCryptoCode('CFA-', 6)),
            joinedAt: String(parsed.profile.joinedAt || new Date().toISOString()),
          }
        : null;

    const usedCodes = Array.isArray(parsed.usedOneTimeRefCodes)
      ? parsed.usedOneTimeRefCodes.map((c) => String(c).toUpperCase())
      : [];

    const hasOwnPromoField = Object.prototype.hasOwnProperty.call(parsed, 'promoJoinReferralCode');
    const promoJoinReferralCode = hasOwnPromoField
      ? typeof parsed.promoJoinReferralCode === 'string'
        ? parsed.promoJoinReferralCode.toUpperCase()
        : null
      : usedCodes.length === 0
      ? createCryptoCode('JOIN-', 6)
      : null;

    return {
      balance:
        typeof parsed.balance === 'number' && Number.isFinite(parsed.balance) && parsed.balance >= 0
          ? roundAmount(parsed.balance)
          : defaults.balance,
      level: typeof parsed.level === 'number' && parsed.level >= 1 ? Math.floor(parsed.level) : 1,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? Math.floor(parsed.xp) : 0,
      totalXp: typeof parsed.totalXp === 'number' && parsed.totalXp >= 0 ? Math.floor(parsed.totalXp) : 0,
      loginStreak:
        typeof parsed.loginStreak === 'number' && parsed.loginStreak >= 0 && parsed.loginStreak <= 7
          ? Math.floor(parsed.loginStreak)
          : 0,
      lastDailyClaimDate: typeof parsed.lastDailyClaimDate === 'string' ? parsed.lastDailyClaimDate : null,
      mysterySpins: typeof parsed.mysterySpins === 'number' && parsed.mysterySpins >= 0 ? Math.floor(parsed.mysterySpins) : 0,
      promoJoinReferralCode,
      usedOneTimeRefCodes: usedCodes,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, appConfig.maxHistoryItems) : [],
      referrals: Array.isArray(parsed.referrals) ? parsed.referrals.slice(0, 50) : [],
      claimedPromos:
        parsed.claimedPromos && typeof parsed.claimedPromos === 'object' && !Array.isArray(parsed.claimedPromos)
          ? parsed.claimedPromos
          : {},
      claimedMissions:
        parsed.claimedMissions && typeof parsed.claimedMissions === 'object' && !Array.isArray(parsed.claimedMissions)
          ? parsed.claimedMissions
          : {},
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      colorRounds:
        Array.isArray(parsed.colorRounds) && parsed.colorRounds.length > 0
          ? parsed.colorRounds.slice(0, 20)
          : defaults.colorRounds,
      crashHistory:
        Array.isArray(parsed.crashHistory) && parsed.crashHistory.length > 0
          ? parsed.crashHistory.slice(0, 20)
          : defaults.crashHistory,
      profile,
    };
  } catch {
    return createDefaultState();
  }
}

function writeStorageState(state) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(appConfig.storageKey, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

const listeners = new Set();
let currentState = readStorageState();

function notifyListeners() {
  const snapshot = getSnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // Isolate listener errors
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
    usedOneTimeRefCodes: [...currentState.usedOneTimeRefCodes],
    history: [...currentState.history],
    referrals: [...currentState.referrals],
    claimedPromos: { ...currentState.claimedPromos },
    claimedMissions: { ...currentState.claimedMissions },
    colorRounds: [...currentState.colorRounds],
    crashHistory: [...currentState.crashHistory],
    profile: currentState.profile ? { ...currentState.profile } : null,
  };
}

function applyXpProgression(prevState, xpGain, nowIso) {
  if (!xpGain || xpGain <= 0) return prevState;
  let nextLevel = prevState.level;
  let nextXp = prevState.xp + xpGain;
  const nextTotalXp = prevState.totalXp + xpGain;
  let bonusAdded = 0;
  const levelLogs = [];

  while (nextXp >= getXpNeededForLevel(nextLevel)) {
    nextXp -= getXpNeededForLevel(nextLevel);
    nextLevel += 1;
    const reward = getLevelUpBonus(nextLevel);
    bonusAdded += reward;
    levelLogs.push({
      id: `${Date.now()}-lvl-${nextLevel}`,
      type: 'promo',
      game: 'Level Up',
      stake: 0,
      multiplier: 1,
      payout: reward,
      net: reward,
      summary: `Reached Level ${nextLevel} · +₹${reward}`,
      timestamp: nowIso,
    });
  }

  return {
    ...prevState,
    level: nextLevel,
    xp: nextXp,
    totalXp: nextTotalXp,
    balance: roundAmount(prevState.balance + bonusAdded),
    history: [...levelLogs, ...prevState.history].slice(0, appConfig.maxHistoryItems),
  };
}

async function callBackendApi(endpoint, payload) {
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
    throw new Error(errBody.message || `API error (${response.status})`);
  }
  return response.json();
}

export const walletService = {
  getConfig() {
    return appConfig;
  },

  getPromoCodeList() {
    return Object.entries(PROMO_CATALOG).map(([code, amount]) => ({
      code,
      amount,
      claimed: Boolean(currentState.claimedPromos[code]),
    }));
  },

  isVaultUnlocked() {
    return vaultUnlockedSession;
  },

  async verifyVaultPasscode(rawPasscode) {
    const clean = String(rawPasscode || '').trim();
    if (!clean) {
      return { ok: false, message: 'Enter vault passcode.' };
    }
    try {
      const hex = await sha256Hex(clean);
      if (hex === VAULT_PASSCODE_DIGEST) {
        vaultUnlockedSession = true;
        notifyListeners();
        return { ok: true, message: 'Wallet vault unlocked.' };
      }
    } catch {
      return { ok: false, message: 'Unable to verify passcode in this browser.' };
    }
    return { ok: false, message: 'Incorrect vault passcode.' };
  },

  lockVault() {
    vaultUnlockedSession = false;
    notifyListeners();
  },

  getMysteryWheelPrizes() {
    return MYSTERY_WHEEL_PRIZES;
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

  enterAsGuest() {
    const profile = {
      uid: createUid(),
      mode: 'guest',
      displayName: 'Guest Player',
      contactType: null,
      contactValue: null,
      referralCode: currentState.profile?.referralCode || createCryptoCode('CFA-', 6),
      joinedAt: new Date().toISOString(),
    };

    commitState((prev) => ({
      ...prev,
      promoJoinReferralCode:
        prev.promoJoinReferralCode !== null
          ? prev.promoJoinReferralCode
          : prev.usedOneTimeRefCodes.length === 0
          ? createCryptoCode('JOIN-', 6)
          : null,
      profile,
    }));

    return { ok: true, profile };
  },

  async enterLocalProfile({ contactType, contactValue, displayName, isRegister }) {
    const cleanType = contactType === 'email' ? 'email' : 'phone';
    const rawContact = String(contactValue || '').trim();

    if (cleanType === 'phone') {
      const digits = rawContact.replace(/\D/g, '');
      if (!PHONE_PATTERN.test(digits)) {
        return { ok: false, message: 'Enter a valid 10-digit phone number.' };
      }
    } else if (!EMAIL_PATTERN.test(rawContact.toLowerCase())) {
      return { ok: false, message: 'Enter a valid email address.' };
    }

    if (appConfig.paymentMode === 'api' && appConfig.apiBaseUrl) {
      try {
        const res = await callBackendApi(isRegister ? '/auth/register' : '/auth/login', {
          contactType: cleanType,
          contactValue: rawContact,
          displayName,
        });
        if (res && res.profile) {
          commitState((prev) => ({ ...prev, profile: res.profile }));
          return res;
        }
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'Sign-in failed.' };
      }
    }

    const formattedContact =
      cleanType === 'phone' ? `+91 ${rawContact.replace(/\D/g, '')}` : rawContact.toLowerCase();
    const defaultNick =
      cleanType === 'email'
        ? formattedContact.split('@')[0]
        : `Player_${rawContact.replace(/\D/g, '').slice(-4)}`;

    const profile = {
      uid: currentState.profile?.uid || createUid(),
      mode: 'local',
      displayName: String(displayName || '').trim() || defaultNick,
      contactType: cleanType,
      contactValue: formattedContact,
      referralCode: currentState.profile?.referralCode || createCryptoCode('CFA-', 6),
      joinedAt: new Date().toISOString(),
    };

    commitState((prev) => ({
      ...prev,
      promoJoinReferralCode:
        isRegister && prev.usedOneTimeRefCodes.length === 0
          ? prev.promoJoinReferralCode || createCryptoCode('JOIN-', 6)
          : prev.promoJoinReferralCode,
      profile,
    }));

    return { ok: true, profile };
  },

  updateDisplayName(nextName) {
    const clean = String(nextName || '').trim().slice(0, 28);
    if (!clean || !currentState.profile) return { ok: false, message: 'Enter a valid nickname.' };
    commitState((prev) => ({
      ...prev,
      profile: prev.profile ? { ...prev.profile, displayName: clean } : null,
    }));
    return { ok: true };
  },

  signOut() {
    vaultUnlockedSession = false;
    return commitState((prev) => ({
      ...prev,
      profile: null,
    }));
  },

  placeStake(amount) {
    const stake = roundAmount(amount);
    if (!Number.isFinite(stake) || stake <= 0) {
      return { ok: false, balance: currentState.balance, stake: 0, error: 'Enter a valid stake above ₹0.' };
    }
    if (stake > currentState.balance) {
      return {
        ok: false,
        balance: currentState.balance,
        stake: 0,
        error: 'Insufficient balance. Lower your stake or check Promotion / Refer & Earn.',
      };
    }

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundAmount(prev.balance - stake),
    }));

    return { ok: true, balance: updated.balance, stake };
  },

  creditPayout(payout) {
    const cleanPayout = roundAmount(payout);
    if (!Number.isFinite(cleanPayout) || cleanPayout <= 0) {
      return currentState.balance;
    }
    const updated = commitState((prev) => ({
      ...prev,
      balance: roundAmount(prev.balance + cleanPayout),
    }));
    return updated.balance;
  },

  recordHistory(entry) {
    const nowIso = new Date().toISOString();
    const stakeVal = roundAmount(entry.stake || 0);
    const payoutVal = roundAmount(entry.payout || 0);
    const record = {
      id: `${Date.now()}-${cryptoRandomInt(99999)}`,
      type: entry.type || 'game',
      game: entry.game,
      stake: stakeVal,
      multiplier: Number(entry.multiplier || 0),
      payout: payoutVal,
      net: Math.round(((payoutVal - stakeVal) + Number.EPSILON) * 100) / 100,
      summary: String(entry.summary || ''),
      timestamp: nowIso,
    };

    return commitState((prev) => {
      const withRecord = {
        ...prev,
        history: [record, ...prev.history].slice(0, appConfig.maxHistoryItems),
      };
      if (record.type === 'game') {
        const xpGain = 15 + Math.min(35, Math.floor(stakeVal / 50));
        return applyXpProgression(withRecord, xpGain, nowIso);
      }
      return withRecord;
    });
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

  getDailyLoginStatus() {
    const todayKey = getLocalDateKey();
    const yesterdayKey = getYesterdayDateKey();
    const claimedToday = currentState.lastDailyClaimDate === todayKey;

    let nextDay = 1;
    if (claimedToday) {
      nextDay = Math.max(1, currentState.loginStreak || 1);
    } else if (currentState.lastDailyClaimDate === yesterdayKey && currentState.loginStreak < 7) {
      nextDay = currentState.loginStreak + 1;
    } else {
      nextDay = 1;
    }

    return {
      claimedToday,
      currentStreak: currentState.loginStreak,
      nextDay,
      rewards: appConfig.dailyLoginRewards,
      mysterySpins: currentState.mysterySpins,
    };
  },

  claimDailyLogin() {
    const status = this.getDailyLoginStatus();
    if (status.claimedToday) {
      return { ok: false, message: 'Today’s login bonus is already claimed. Come back tomorrow!' };
    }

    const dayIndex = status.nextDay - 1;
    const reward = appConfig.dailyLoginRewards[dayIndex] || 20;
    const isDay7 = status.nextDay === 7;
    const todayKey = getLocalDateKey();
    const nowIso = new Date().toISOString();

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundAmount(prev.balance + reward),
      loginStreak: status.nextDay,
      lastDailyClaimDate: todayKey,
      mysterySpins: prev.mysterySpins + (isDay7 ? 1 : 0),
      history: [
        {
          id: `${Date.now()}-daily`,
          type: 'promo',
          game: 'Daily Login',
          stake: 0,
          multiplier: 1,
          payout: reward,
          net: reward,
          summary: isDay7
            ? `Day 7 Streak · +₹${reward} & +1 Mystery Spin`
            : `Day ${status.nextDay} Login Bonus · +₹${reward}`,
          timestamp: nowIso,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return {
      ok: true,
      day: status.nextDay,
      reward,
      unlockedSpin: isDay7,
      balance: updated.balance,
      message: isDay7
        ? `Day 7 claimed! +₹${reward} and 1 Mystery Spin unlocked!`
        : `Day ${status.nextDay} claimed! +₹${reward} added to your balance.`,
    };
  },

  spinMysteryWheel() {
    if (currentState.mysterySpins < 1) {
      return { ok: false, message: 'No Mystery Spins available. Reach Day 7 Daily Login to unlock one!' };
    }

    const prizeIdx = cryptoRandomInt(MYSTERY_WHEEL_PRIZES.length);
    const prize = MYSTERY_WHEEL_PRIZES[prizeIdx];
    const nowIso = new Date().toISOString();

    const updated = commitState((prev) => {
      const base = {
        ...prev,
        mysterySpins: Math.max(0, prev.mysterySpins - 1),
      };

      if (prize.type === 'xp') {
        const withLog = {
          ...base,
          history: [
            {
              id: `${Date.now()}-mspin`,
              type: 'promo',
              game: 'Mystery Spin',
              stake: 0,
              multiplier: 1,
              payout: 0,
              net: 0,
              summary: `Day-7 Mystery Spin · +${prize.amount} XP`,
              timestamp: nowIso,
            },
            ...base.history,
          ].slice(0, appConfig.maxHistoryItems),
        };
        return applyXpProgression(withLog, prize.amount, nowIso);
      }

      return {
        ...base,
        balance: roundAmount(base.balance + prize.amount),
        history: [
          {
            id: `${Date.now()}-mspin`,
            type: 'promo',
            game: 'Mystery Spin',
            stake: 0,
            multiplier: 1,
            payout: prize.amount,
            net: prize.amount,
            summary: `Day-7 Mystery Spin · Won ${prize.label}`,
            timestamp: nowIso,
          },
          ...base.history,
        ].slice(0, appConfig.maxHistoryItems),
      };
    });

    return {
      ok: true,
      prizeIdx,
      prize,
      balance: updated.balance,
      mysterySpins: updated.mysterySpins,
      message: `Mystery Spin landed on ${prize.label}!`,
    };
  },

  redeemOneTimeReferralCode({ code, inviteeContact }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanInvitee = String(inviteeContact || '').trim();

    if (!cleanCode) {
      return { ok: false, message: 'Enter the one-time referral code from Promotion.' };
    }

    const ownReferralCode = String(currentState.profile?.referralCode || '').trim().toUpperCase();
    if (ownReferralCode && cleanCode === ownReferralCode) {
      return { ok: false, message: 'You cannot redeem your own referral code.' };
    }

    if (currentState.usedOneTimeRefCodes.includes(cleanCode)) {
      return { ok: false, message: 'This referral code was already used and deleted.' };
    }

    if (!currentState.promoJoinReferralCode || cleanCode !== currentState.promoJoinReferralCode) {
      return { ok: false, message: 'Invalid referral code. Check your active code in Promotion.' };
    }

    if (!cleanInvitee || cleanInvitee.length < 4) {
      return { ok: false, message: 'Enter your joined friend’s email or 10-digit phone number.' };
    }

    const ownContact = String(currentState.profile?.contactValue || '').trim();
    const ownContactDigits = ownContact.replace(/\D/g, '').slice(-10);
    const inviteeDigits = cleanInvitee.replace(/\D/g, '').slice(-10);
    const inviteeLower = cleanInvitee.toLowerCase();
    const ownUid = String(currentState.profile?.uid || '').trim().toLowerCase();
    const ownDisplayName = String(currentState.profile?.displayName || '').trim().toLowerCase();

    const matchesOwnPhone = ownContactDigits.length === 10 && inviteeDigits === ownContactDigits;
    const matchesOwnEmail = Boolean(ownContact) && inviteeLower === ownContact.toLowerCase();
    const matchesOwnUid = Boolean(ownUid) && inviteeLower === ownUid;
    const matchesOwnName =
      Boolean(ownDisplayName) && ownDisplayName !== 'guest player' && inviteeLower === ownDisplayName;

    if (matchesOwnPhone || matchesOwnEmail || matchesOwnUid || matchesOwnName) {
      return { ok: false, message: 'You cannot redeem a referral using your own phone number, email, or account.' };
    }

    const reward = appConfig.referralRewardAmount;
    const nowIso = new Date().toISOString();
    const referralEntry = {
      id: `ref-${Date.now()}`,
      inviteeContact: `${cleanInvitee} (${cleanCode})`,
      status: 'verified',
      rewardAmount: reward,
      timestamp: nowIso,
    };

    const updated = commitState((prev) => ({
      ...prev,
      balance: roundAmount(prev.balance + reward),
      promoJoinReferralCode: null,
      usedOneTimeRefCodes: [...prev.usedOneTimeRefCodes, cleanCode],
      referrals: [referralEntry, ...prev.referrals].slice(0, 50),
      history: [
        {
          id: `${Date.now()}-ref`,
          type: 'referral',
          game: 'Refer & Earn',
          stake: 0,
          multiplier: 1,
          payout: reward,
          net: reward,
          summary: `One-time referral (${cleanCode}) · +₹${reward.toLocaleString('en-IN')}`,
          timestamp: nowIso,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return {
      ok: true,
      balance: updated.balance,
      referral: referralEntry,
      message: `Code ${cleanCode} redeemed! +₹${reward.toLocaleString('en-IN')} added and code deleted.`,
    };
  },

  claimPromoCode(rawCode) {
    if (!vaultUnlockedSession) {
      return { ok: false, message: 'Unlock the Redeem Wallet in Account first.' };
    }
    const normalized = String(rawCode || '').trim().toUpperCase();
    if (!normalized) {
      return { ok: false, message: 'Enter a redeem code.' };
    }
    const ownReferralCode = String(currentState.profile?.referralCode || '').trim().toUpperCase();
    if (ownReferralCode && normalized === ownReferralCode) {
      return { ok: false, message: 'Your own referral code cannot be redeemed on your own account.' };
    }
    const reward = PROMO_CATALOG[normalized];
    if (!reward) {
      return { ok: false, message: 'Redeem code not recognized.' };
    }
    if (currentState.claimedPromos[normalized]) {
      return { ok: false, message: 'This redeem code has already been claimed.' };
    }

    const nowIso = new Date().toISOString();
    const updated = commitState((prev) => ({
      ...prev,
      balance: roundAmount(prev.balance + reward),
      claimedPromos: { ...prev.claimedPromos, [normalized]: nowIso },
      history: [
        {
          id: `${Date.now()}-promo`,
          type: 'promo',
          game: 'Promo Bonus',
          stake: 0,
          multiplier: 1,
          payout: reward,
          net: reward,
          summary: `Claimed promo ${normalized} · +₹${reward}`,
          timestamp: nowIso,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));

    return {
      ok: true,
      balance: updated.balance,
      message: `Added ₹${reward.toLocaleString('en-IN')} from ${normalized}.`,
    };
  },

  claimMissionReward(missionId, rewardAmount, label) {
    if (currentState.claimedMissions[missionId]) {
      return { ok: false, message: 'Task reward already claimed.' };
    }
    const safeReward = Math.min(99, Math.max(1, Math.floor(rewardAmount)));
    const nowIso = new Date().toISOString();
    const updated = commitState((prev) => ({
      ...prev,
      balance: roundAmount(prev.balance + safeReward),
      claimedMissions: { ...prev.claimedMissions, [missionId]: nowIso },
      history: [
        {
          id: `${Date.now()}-mission`,
          type: 'promo',
          game: 'Promotion Task',
          stake: 0,
          multiplier: 1,
          payout: safeReward,
          net: safeReward,
          summary: `${label} · +₹${safeReward}`,
          timestamp: nowIso,
        },
        ...prev.history,
      ].slice(0, appConfig.maxHistoryItems),
    }));
    return {
      ok: true,
      balance: updated.balance,
      message: `Task claimed! +₹${safeReward.toLocaleString('en-IN')} added.`,
    };
  },
};

export default walletService;
