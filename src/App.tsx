import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Gift,
  History,
  Home,
  Sparkles,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { appConfig } from './config/appConfig.js';
import { walletService } from './services/walletService.js';
import { GameId, NavTab, WalletState, formatRupees } from './types/arena';
import { soundFx } from './utils/soundFx';
import { LoginScreen } from './components/LoginScreen';
import { LobbyView } from './components/LobbyView';
import { ReferEarnView } from './components/ReferEarnView';
import { PromotionView } from './components/PromotionView';
import { ActivityView } from './components/ActivityView';
import { AccountView } from './components/AccountView';
import { ColorPredictionGame } from './components/games/ColorPredictionGame';
import { MinesGame } from './components/games/MinesGame';
import { CrashGame } from './components/games/CrashGame';
import { DiceGame } from './components/games/DiceGame';
import { VortexGame } from './components/games/VortexGame';
import { ChickenRoadGame } from './components/games/ChickenRoadGame';
import { ArrowTargetGame } from './components/games/ArrowTargetGame';
import { TempleSpinGame } from './components/games/TempleSpinGame';

const GAME_TITLES: Record<GameId, { title: string; subtitle: string }> = {
  aviator: { title: 'Sky Aviator', subtitle: '12s Bet Loop · Up to 500×' },
  chicken: { title: 'Chicken Road', subtitle: '3D Camera Highway · 4 Tiers' },
  vortex: { title: 'Vortex Wheel', subtitle: '3D Concentric Rings · Cash Out, Snail & Skull' },
  temple: { title: 'Temple Guardian 1000×', subtitle: '3×3 Gemstone Reels · Up to 1000× Bonus Orb' },
  color: { title: 'Color Prediction', subtitle: '30s Fast Draw · Green, Violet, Red & 0–9' },
  mines: { title: 'Mines 5×5', subtitle: '3D Vault Gems · Custom 1–24 Mines' },
  dice: { title: 'Dice Over/Under', subtitle: 'Threshold Slider 5–95 · Instant Roll' },
  arrow: { title: 'Arrow Target', subtitle: 'Moving Target · 0.1% Bullseye (200×)' },
};

export default function App() {
  const [wallet, setWallet] = useState<WalletState>(() => walletService.getState() as WalletState);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);

  useEffect(() => {
    soundFx.setEnabled(wallet.soundEnabled);
    const unsub = walletService.subscribe((next: WalletState) => {
      setWallet(next);
      soundFx.setEnabled(next.soundEnabled);
    });
    return unsub;
  }, [wallet.soundEnabled]);

  useEffect(() => {
    const handleVisibilityOrExit = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        soundFx.stopAll();
      }
    };
    const handleImmediateStop = () => {
      soundFx.stopAll();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrExit);
    window.addEventListener('pagehide', handleImmediateStop);
    window.addEventListener('blur', handleImmediateStop);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrExit);
      window.removeEventListener('pagehide', handleImmediateStop);
      window.removeEventListener('blur', handleImmediateStop);
      soundFx.stopAll();
    };
  }, []);

  const switchTab = useCallback((nextTab: NavTab) => {
    soundFx.stopAll();
    setActiveTab(nextTab);
    if (nextTab !== 'home') {
      setActiveGame(null);
    }
  }, []);

  const openGame = useCallback((gameId: GameId) => {
    soundFx.stopAll();
    setActiveTab('home');
    setActiveGame(gameId);
  }, []);

  const backToLobby = useCallback(() => {
    soundFx.stopAll();
    setActiveTab('home');
    setActiveGame(null);
  }, []);

  const handleToggleSound = () => {
    const next = !wallet.soundEnabled;
    walletService.setSoundEnabled(next);
    if (next) {
      soundFx.setEnabled(true);
      soundFx.click();
    } else {
      soundFx.stopAll();
    }
  };

  if (!wallet.profile) {
    return (
      <LoginScreen
        onEntered={() => {
          setActiveTab('home');
          setActiveGame(null);
        }}
      />
    );
  }

  const profile = wallet.profile;
  const dailyStatus = walletService.getDailyLoginStatus();

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] text-[#0F172A] pb-20 md:pb-0">
      {/* Light Coral Top Header */}
      <header className="sticky top-0 z-30 h-15 sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={backToLobby}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F25C54] to-[#FB7185] flex items-center justify-center text-white shadow-xs">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              {appConfig.appName}
            </span>
          </button>

          {/* Desktop Navigation */}
          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'activity', label: 'Activity' },
                { id: 'refer', label: 'Refer & Earn' },
                { id: 'promotion', label: 'Promotion' },
                { id: 'account', label: 'Account' },
              ] as const
            ).map((item) => {
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (item.id === 'home' ? backToLobby() : switchTab(item.id))}
                  className={`py-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#F25C54] text-[#F25C54]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Level, Balance, Sound, Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => switchTab('promotion')}
              aria-label={`Level ${wallet.level}, open Promotions`}
              className="h-9 px-2.5 rounded-xl bg-amber-50 border border-amber-200 hover:border-amber-300 flex items-center gap-1 text-xs font-extrabold text-amber-700 cursor-pointer shrink-0"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              <span className="font-mono tabular-nums whitespace-nowrap">Lv.{wallet.level}</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('refer')}
              aria-label="Wallet balance, open Refer and Earn"
              className="h-9 px-3 rounded-full bg-[#F6F7FB] border border-slate-200 hover:border-[#F25C54]/60 flex items-center gap-1.5 cursor-pointer"
            >
              <span className="font-mono tabular-nums text-xs sm:text-sm font-extrabold text-slate-900 whitespace-nowrap">
                {formatRupees(wallet.balance)}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={wallet.soundEnabled}
              aria-label={wallet.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="w-9 h-9 rounded-xl bg-[#F6F7FB] border border-slate-200 hover:border-slate-300 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              {wallet.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTab('account')}
              aria-label="Open player account"
              className="hidden sm:flex h-9 px-3 rounded-xl bg-[#F6F7FB] border border-slate-200 hover:border-[#F25C54]/60 items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-[#F25C54]" aria-hidden="true" />
              <span className="max-w-[96px] truncate">{profile.displayName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {/* HOME: Lobby or Active Dark-Stage Game */}
        <div className={activeTab === 'home' ? 'block space-y-5' : 'hidden'}>
          {activeGame === null ? (
            <LobbyView
              balance={wallet.balance}
              level={wallet.level}
              xp={wallet.xp}
              dailyClaimedToday={dailyStatus.claimedToday}
              mysterySpins={wallet.mysterySpins}
              onSelectGame={openGame}
              onOpenRefer={() => switchTab('refer')}
              onOpenPromotion={() => switchTab('promotion')}
            />
          ) : (
            <div className="rounded-3xl bg-[#0B0F17] text-slate-100 border border-slate-800 p-4 sm:p-6 shadow-xl space-y-5">
              {/* Game Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={backToLobby}
                    className="h-10 px-3.5 rounded-xl bg-[#121826] hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back to Lobby</span>
                  </button>
                  <div>
                    <h1 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                      {GAME_TITLES[activeGame].title}
                    </h1>
                    <p className="text-xs text-slate-400">{GAME_TITLES[activeGame].subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="hidden sm:block text-right font-mono tabular-nums">
                    <div className="text-[11px] text-slate-400">Player Rank</div>
                    <div className="text-xs font-bold text-amber-300">Lv.{wallet.level}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-[11px] text-slate-400">Balance</div>
                    <div className="text-sm sm:text-base font-bold text-emerald-400">
                      {formatRupees(wallet.balance)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Keep 30s Synchronized Live Games Mounted Silently When Inactive */}
              <div className={activeGame === 'color' ? 'block' : 'hidden'}>
                <ColorPredictionGame
                  balance={wallet.balance}
                  recentRounds={wallet.colorRounds}
                  isActive={activeTab === 'home' && activeGame === 'color'}
                  onGoToRefer={() => switchTab('refer')}
                />
              </div>

              <div className={activeGame === 'aviator' ? 'block' : 'hidden'}>
                <CrashGame
                  balance={wallet.balance}
                  crashHistory={wallet.crashHistory}
                  isActive={activeTab === 'home' && activeGame === 'aviator'}
                  onGoToRefer={() => switchTab('refer')}
                />
              </div>

              {activeGame === 'mines' && (
                <MinesGame balance={wallet.balance} onGoToRefer={() => switchTab('refer')} />
              )}

              {activeGame === 'vortex' && (
                <VortexGame balance={wallet.balance} onGoToRefer={() => switchTab('refer')} />
              )}

              {activeGame === 'chicken' && (
                <ChickenRoadGame balance={wallet.balance} onGoToRefer={() => switchTab('refer')} />
              )}

              {activeGame === 'dice' && (
                <DiceGame balance={wallet.balance} onGoToRefer={() => switchTab('refer')} />
              )}

              {activeGame === 'arrow' && (
                <ArrowTargetGame balance={wallet.balance} onGoToRefer={() => switchTab('refer')} />
              )}

              {activeGame === 'temple' && (
                <TempleSpinGame balance={wallet.balance} onGoToRefer={() => switchTab('refer')} />
              )}
            </div>
          )}

          {/* Keep 30s live loops synced in background while viewing Lobby */}
          {activeGame === null && (
            <div className="hidden" aria-hidden="true">
              <ColorPredictionGame
                balance={wallet.balance}
                recentRounds={wallet.colorRounds}
                isActive={false}
                onGoToRefer={() => switchTab('refer')}
              />
              <CrashGame
                balance={wallet.balance}
                crashHistory={wallet.crashHistory}
                isActive={false}
                onGoToRefer={() => switchTab('refer')}
              />
            </div>
          )}
        </div>

        {/* ACTIVITY */}
        {activeTab === 'activity' && (
          <ActivityView history={wallet.history} onPlayGames={backToLobby} />
        )}

        {/* REFER & EARN */}
        {activeTab === 'refer' && (
          <ReferEarnView profile={profile} balance={wallet.balance} referrals={wallet.referrals} />
        )}

        {/* PROMOTION */}
        {activeTab === 'promotion' && (
          <PromotionView
            level={wallet.level}
            xp={wallet.xp}
            mysterySpins={wallet.mysterySpins}
            promoJoinReferralCode={wallet.promoJoinReferralCode}
            history={wallet.history}
            referrals={wallet.referrals}
            claimedMissions={wallet.claimedMissions}
            onNavigateHome={backToLobby}
            onNavigateRefer={() => switchTab('refer')}
          />
        )}

        {/* ACCOUNT */}
        {activeTab === 'account' && (
          <AccountView
            profile={profile}
            balance={wallet.balance}
            level={wallet.level}
            xp={wallet.xp}
            soundEnabled={wallet.soundEnabled}
            onNavigateTab={switchTab}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-700">{appConfig.appName}</span>
          <span>8 Playable Games · Daily Rewards & Level Progression</span>
        </div>
      </footer>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-15 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center px-1"
      >
        <button
          type="button"
          onClick={backToLobby}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'home' ? 'text-[#F25C54]' : 'text-slate-500'
          }`}
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('activity')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'activity' ? 'text-[#F25C54]' : 'text-slate-500'
          }`}
        >
          <History className="w-4 h-4" aria-hidden="true" />
          <span>Activity</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('refer')}
          className="h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer relative"
        >
          <span
            className={`w-10 h-10 -mt-3 rounded-full flex items-center justify-center shadow-md border-2 border-white ${
              activeTab === 'refer'
                ? 'bg-[#D93830] text-white'
                : 'bg-gradient-to-br from-[#F25C54] to-[#FB7185] text-white'
            }`}
          >
            <Gift className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className={activeTab === 'refer' ? 'text-[#F25C54]' : 'text-slate-700'}>Refer</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('promotion')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'promotion' ? 'text-[#F25C54]' : 'text-slate-500'
          }`}
        >
          <Award className="w-4 h-4" aria-hidden="true" />
          <span>Promotion</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('account')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'account' ? 'text-[#F25C54]' : 'text-slate-500'
          }`}
        >
          <User className="w-4 h-4" aria-hidden="true" />
          <span>Account</span>
        </button>
      </nav>
    </div>
  );
}
