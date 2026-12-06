import React, { useCallback, useEffect, useState } from 'react';
import {
  Bomb,
  Dices,
  Gamepad2,
  History,
  Lock,
  Palette,
  Rocket,
  Ticket,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { appConfig } from './config/appConfig.js';
import { walletService } from './services/walletService.js';
import { GameId, NavTab, WalletState, formatCredits } from './types/arena';
import { soundFx } from './utils/soundFx';
import { ColorPredictionGame } from './components/games/ColorPredictionGame';
import { MinesGame } from './components/games/MinesGame';
import { CrashGame } from './components/games/CrashGame';
import { DiceGame } from './components/games/DiceGame';
import { WalletCashierView } from './components/WalletCashierView';
import { RedeemView } from './components/RedeemView';
import { HistoryView } from './components/HistoryView';
import { CodeVaultModal } from './components/CodeVaultModal';
import { AuthModal } from './components/AuthModal';

const GAMES: { id: GameId; label: string; summary: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'color', label: 'Color Prediction', summary: '30s Round · Colors & 0–9', icon: Palette },
  { id: 'mines', label: 'Mines', summary: '5×5 Grid · 1–24 Mines', icon: Bomb },
  { id: 'crash', label: 'Crash', summary: '30s Sync Loop · Auto Cash-Out', icon: Rocket },
  { id: 'dice', label: 'Dice Over/Under', summary: 'Target Slider · 5–95', icon: Dices },
];

export default function App() {
  const [wallet, setWallet] = useState<WalletState>(() => walletService.getState() as WalletState);
  const [activeTab, setActiveTab] = useState<NavTab>('arena');
  const [activeGame, setActiveGame] = useState<GameId>('color');
  const [vaultOpen, setVaultOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    soundFx.setEnabled(wallet.soundEnabled);
    const unsub = walletService.subscribe((next: WalletState) => {
      setWallet(next);
      soundFx.setEnabled(next.soundEnabled);
    });
    return unsub;
  }, [wallet.soundEnabled]);

  // Immediately stop all audio when switching browser tabs, minimizing, or leaving the page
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
  }, []);

  const switchGame = useCallback((nextGame: GameId) => {
    soundFx.stopAll();
    setActiveGame(nextGame);
  }, []);

  const openVault = useCallback(() => {
    soundFx.stopAll();
    setVaultOpen(true);
  }, []);

  const openAuth = useCallback(() => {
    soundFx.stopAll();
    setAuthOpen(true);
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

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F17] text-[#F8FAFC] pb-16 md:pb-0">
      {/* Top Navigation Bar (Clean 3-Zone Contract) */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#0B0F17]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#arena"
            onClick={(e) => {
              e.preventDefault();
              switchTab('arena');
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            {appConfig.appName}
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => switchTab('arena')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'arena'
                  ? 'text-emerald-400 border-b-2 border-emerald-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Arena
            </button>
            <button
              type="button"
              onClick={() => switchTab('wallet')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'wallet'
                  ? 'text-emerald-400 border-b-2 border-emerald-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Deposit & Withdraw
            </button>
            <button
              type="button"
              onClick={() => switchTab('redeem')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'redeem'
                  ? 'text-emerald-400 border-b-2 border-emerald-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Redeem
            </button>
            <button
              type="button"
              onClick={() => switchTab('history')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'text-emerald-400 border-b-2 border-emerald-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              History
            </button>
            <button
              type="button"
              onClick={openVault}
              className="py-1 text-slate-300 hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Code Vault
            </button>
          </nav>

          {/* Zone 3: Demo Balance Readout in ₹ */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right leading-tight">
              <div className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-400 whitespace-nowrap">
                {formatCredits(wallet.balance)} <span className="text-slate-300 font-medium text-xs">Demo</span>
              </div>
              <div className="hidden lg:block text-[11px] text-slate-400 whitespace-nowrap">
                {appConfig.disclaimerText}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        {/* Workspace Utility Toolbar */}
        <section
          aria-label="Arena Utilities"
          className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10"
        >
          <div className="text-xs text-slate-400">
            <span className="lg:hidden font-medium text-slate-300">{appConfig.disclaimerText} · </span>
            <span>
              Player:{' '}
              <strong className="text-slate-200 font-medium">
                {wallet.session.mode === 'user' ? wallet.session.email : 'Guest'}
              </strong>
            </span>
            <span aria-hidden="true"> · </span>
            <span>1,000 Voucher Codes Active</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAuth}
              className="h-10 px-3.5 rounded-xl bg-[#121826] border border-white/10 hover:border-emerald-500/40 text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>
                {wallet.session.mode === 'user' ? wallet.session.displayName : 'Sign In / Guest'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={wallet.soundEnabled}
              className="h-10 px-3.5 rounded-xl bg-[#121826] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {wallet.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span>{wallet.soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={openVault}
              className="h-10 px-3.5 rounded-xl bg-[#121826] border border-white/10 hover:border-amber-400/40 text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Owner Vault</span>
            </button>
          </div>
        </section>

        {/* Arena View */}
        {activeTab === 'arena' && (
          <div className="space-y-6">
            {/* 4-Game Selector */}
            <div
              role="tablist"
              aria-label="Select mini-game"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3"
            >
              {GAMES.map((game) => {
                const Icon = game.icon;
                const selected = activeGame === game.id;
                return (
                  <button
                    key={game.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => switchGame(game.id)}
                    className={`min-h-[60px] p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#121826] border-emerald-500/70 shadow-sm'
                        : 'bg-[#121826]/60 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        selected ? 'bg-emerald-500 text-slate-950' : 'bg-[#0B0F17] text-slate-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-100 truncate">{game.label}</div>
                      <div className="text-xs text-slate-400 truncate">{game.summary}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className={activeGame === 'color' ? 'block' : 'hidden'}>
              <ColorPredictionGame
                balance={wallet.balance}
                recentRounds={wallet.colorRounds}
                isActive={activeTab === 'arena' && activeGame === 'color'}
                onGoToRedeem={() => switchTab('redeem')}
              />
            </div>

            {activeGame === 'mines' && (
              <MinesGame balance={wallet.balance} onGoToRedeem={() => switchTab('redeem')} />
            )}

            <div className={activeGame === 'crash' ? 'block' : 'hidden'}>
              <CrashGame
                balance={wallet.balance}
                crashHistory={wallet.crashHistory}
                isActive={activeTab === 'arena' && activeGame === 'crash'}
                onGoToRedeem={() => switchTab('redeem')}
              />
            </div>

            {activeGame === 'dice' && (
              <DiceGame balance={wallet.balance} onGoToRedeem={() => switchTab('redeem')} />
            )}
          </div>
        )}

        {/* Deposit & Withdraw View */}
        {activeTab === 'wallet' && (
          <WalletCashierView
            balance={wallet.balance}
            transactions={wallet.transactions}
            session={wallet.session}
            onOpenAuth={openAuth}
          />
        )}

        {/* Redeem View */}
        {activeTab === 'redeem' && (
          <RedeemView
            balance={wallet.balance}
            redeemedCodes={wallet.redeemedCodes}
            onOpenVault={openVault}
          />
        )}

        {/* History View */}
        {activeTab === 'history' && <HistoryView history={wallet.history} />}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 py-6 px-4 sm:px-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="font-medium text-slate-300">{appConfig.disclaimerText}</div>
          <div className="flex flex-wrap items-center gap-2 text-slate-500">
            <span>{appConfig.appName}</span>
            <span aria-hidden="true">·</span>
            <span>Portable React + Vite Architecture</span>
            <span aria-hidden="true">·</span>
            <span>Zero Real-Money Wagering</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0B0F17]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5"
      >
        <button
          type="button"
          onClick={() => switchTab('arena')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeTab === 'arena' ? 'text-emerald-400' : 'text-slate-400'
          }`}
        >
          <Gamepad2 className="w-4 h-4" aria-hidden="true" />
          <span>Arena</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('wallet')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeTab === 'wallet' ? 'text-emerald-400' : 'text-slate-400'
          }`}
        >
          <Wallet className="w-4 h-4" aria-hidden="true" />
          <span>Wallet</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('redeem')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeTab === 'redeem' ? 'text-emerald-400' : 'text-slate-400'
          }`}
        >
          <Ticket className="w-4 h-4" aria-hidden="true" />
          <span>Redeem</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('history')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeTab === 'history' ? 'text-emerald-400' : 'text-slate-400'
          }`}
        >
          <History className="w-4 h-4" aria-hidden="true" />
          <span>History</span>
        </button>

        <button
          type="button"
          onClick={openVault}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-400 cursor-pointer"
        >
          <Lock className="w-4 h-4" aria-hidden="true" />
          <span>Vault</span>
        </button>
      </nav>

      {/* Modals */}
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} session={wallet.session} />

      <CodeVaultModal
        open={vaultOpen}
        onClose={() => {
          soundFx.stopAll();
          setVaultOpen(false);
        }}
        redeemedCodes={wallet.redeemedCodes}
      />
    </div>
  );
}
