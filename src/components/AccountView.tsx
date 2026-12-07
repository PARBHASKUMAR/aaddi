import React, { useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Edit3,
  Gift,
  History,
  LogOut,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { walletService } from '../services/walletService.js';
import { NavTab, PlayerProfile, formatRupees, getXpForNextLevel } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface AccountViewProps {
  profile: PlayerProfile;
  balance: number;
  level: number;
  xp: number;
  soundEnabled: boolean;
  onNavigateTab: (tab: NavTab) => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  profile,
  balance,
  level,
  xp,
  soundEnabled,
  onNavigateTab,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [copiedUid, setCopiedUid] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const nextXp = getXpForNextLevel(level);
  const xpPct = Math.min(100, Math.round((xp / nextXp) * 100));

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const res = walletService.updateDisplayName(nameDraft);
    if (res.ok) {
      soundFx.click();
      setEditingName(false);
      setStatusMsg('Profile nickname updated.');
    }
  };

  const handleCopyUid = async () => {
    soundFx.click();
    try {
      await navigator.clipboard?.writeText(profile.uid);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 1500);
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <section className="rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-xs">
        <div className="bg-gradient-to-br from-[#F25C54] to-[#FF7B6B] text-white px-6 pt-6 pb-14">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-white/20 border-2 border-white/60 flex items-center justify-center shrink-0 overflow-hidden">
              <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden="true">
                <circle cx="32" cy="24" r="11" fill="#ffffff" />
                <path d="M14 54 C14 41, 50 41, 50 54 Z" fill="#ffffff" opacity="0.9" />
              </svg>
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              {editingName ? (
                <form onSubmit={handleSaveName} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={24}
                    aria-label="Edit player nickname"
                    className="h-9 px-3 rounded-lg bg-white text-slate-900 text-sm font-semibold w-44 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-xl font-bold truncate">{profile.displayName}</h1>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      setNameDraft(profile.displayName);
                      setEditingName(true);
                    }}
                    aria-label="Edit nickname"
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-white/90">
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/30 font-mono text-[11px] cursor-pointer"
                >
                  <span>UID: {profile.uid}</span>
                  {copiedUid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
                <span>{profile.mode === 'guest' ? 'Guest' : profile.contactValue || 'Player'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Balance + Level Card */}
        <div className="-mt-8 mx-4 sm:mx-6 mb-6 rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500 font-medium">Total Balance</div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-slate-900">
                {formatRupees(balance)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onNavigateTab('promotion');
              }}
              className="h-10 px-4 rounded-full bg-[#F25C54] hover:bg-[#e14b43] text-white text-xs font-semibold cursor-pointer"
            >
              Daily &amp; Tasks
            </button>
          </div>

          <div className="rounded-xl bg-[#F6F7FB] border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
                <span>Level {level}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                {xp} / {nextXp} XP
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full bg-[#F25C54] rounded-full transition-all" style={{ width: `${xpPct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onNavigateTab('activity');
              }}
              className="p-3 rounded-xl bg-[#F6F7FB] hover:bg-slate-100 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <History className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">History</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onNavigateTab('refer');
              }}
              className="p-3 rounded-xl bg-[#F6F7FB] hover:bg-slate-100 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Gift className="w-4 h-4 text-[#F25C54] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">Refer</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onNavigateTab('promotion');
              }}
              className="p-3 rounded-xl bg-[#F6F7FB] hover:bg-slate-100 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Award className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">Promotion</div>
              </div>
            </button>
          </div>
        </div>
      </section>

      {statusMsg && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          {statusMsg}
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
            ) : (
              <VolumeX className="w-5 h-5 text-slate-400" aria-hidden="true" />
            )}
            <div>
              <div className="text-sm font-semibold text-slate-900">Game Sound Effects</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            onClick={() => {
              const next = !soundEnabled;
              walletService.setSoundEnabled(next);
              if (next) {
                soundFx.setEnabled(true);
                soundFx.click();
              } else {
                soundFx.stopAll();
              }
            }}
            className={`h-9 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              soundEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {soundEnabled ? 'Enabled' : 'Muted'}
          </button>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LogOut className="w-5 h-5 text-rose-600" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Switch Profile / Sign Out</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.stopAll();
              walletService.signOut();
            }}
            className="h-9 px-4 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </section>
    </div>
  );
};
