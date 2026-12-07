import React, { useState } from 'react';
import { Award, Flame, Gift } from 'lucide-react';
import { GameId, formatRupees, getXpForNextLevel } from '../types/arena';
import { soundFx } from '../utils/soundFx';
import { GameArtwork } from './GameArtwork';

interface LobbyViewProps {
  balance: number;
  level: number;
  xp: number;
  dailyClaimedToday: boolean;
  mysterySpins: number;
  onSelectGame: (gameId: GameId) => void;
  onOpenRefer: () => void;
  onOpenPromotion: () => void;
}

interface GameCatalogItem {
  id: GameId;
  title: string;
  category: 'live' | 'arcade' | 'high-risk';
}

const GAME_CATALOG: GameCatalogItem[] = [
  { id: 'aviator', title: 'AVIATOR', category: 'live' },
  { id: 'chicken', title: 'CHICKEN ROAD', category: 'arcade' },
  { id: 'vortex', title: 'VORTEX', category: 'arcade' },
  { id: 'temple', title: 'TEMPLE 1000×', category: 'arcade' },
  { id: 'color', title: 'COLOR WIN', category: 'live' },
  { id: 'mines', title: 'MINES 5×5', category: 'arcade' },
  { id: 'arrow', title: 'ARROW TARGET', category: 'high-risk' },
  { id: 'dice', title: 'DICE ROLL', category: 'arcade' },
];

const CATEGORIES = [
  { id: 'all', label: 'All 8' },
  { id: 'live', label: 'Live' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'high-risk', label: 'High Risk' },
] as const;

export const LobbyView: React.FC<LobbyViewProps> = ({
  balance,
  level,
  xp,
  dailyClaimedToday,
  mysterySpins,
  onSelectGame,
  onOpenRefer,
  onOpenPromotion,
}) => {
  const [filter, setFilter] = useState<'all' | 'live' | 'arcade' | 'high-risk'>('all');
  const nextXp = getXpForNextLevel(level);
  const xpPct = Math.min(100, Math.round((xp / nextXp) * 100));

  const visibleGames =
    filter === 'all' ? GAME_CATALOG : GAME_CATALOG.filter((g) => g.category === filter);

  return (
    <div className="space-y-6">
      {/* Hero Banner with Balance, Level Progress & Daily Check-in */}
      <section className="rounded-3xl bg-gradient-to-br from-[#F25C54] via-[#F25C54] to-[#FB7185] text-white p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-3 max-w-xl">
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-white/95">
              <span>Level {level}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {xp.toLocaleString('en-IN')} / {nextXp.toLocaleString('en-IN')} XP
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight leading-tight">
              Balance {formatRupees(balance)}
            </h1>

            <div className="max-w-sm">
              <div className="h-2 rounded-full bg-black/20 overflow-hidden">
                <div className="h-full bg-white rounded-full transition-all" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenPromotion();
              }}
              className="h-11 px-4 rounded-xl bg-white text-[#D93830] hover:bg-rose-50 font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Award className="w-4 h-4" aria-hidden="true" />
              <span>
                {!dailyClaimedToday
                  ? 'Daily Bonus'
                  : mysterySpins > 0
                  ? `Mystery Spin (${mysterySpins})`
                  : 'Promotion'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenRefer();
              }}
              className="h-11 px-4 rounded-xl bg-black/20 hover:bg-black/30 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Gift className="w-4 h-4" aria-hidden="true" />
              <span>Refer {formatRupees(1000)}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Category Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
            Platform Recommendation
          </h2>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                soundFx.click();
                setFilter(cat.id);
              }}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === cat.id
                  ? 'bg-[#F25C54] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Screenshot-1 Style Clean 3:4 Poster Cards (No Details Below Cards) */}
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
        {visibleGames.map((game) => (
          <button
            key={game.id}
            type="button"
            onClick={() => {
              soundFx.click();
              onSelectGame(game.id);
            }}
            aria-label={`Play ${game.title}`}
            className="group relative aspect-[3/4] w-full rounded-2xl overflow-hidden bg-slate-950 shadow-sm hover:shadow-lg transition-all active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C54]"
          >
            <GameArtwork id={game.id} title={game.title} />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />
            <span className="absolute inset-x-2 bottom-2.5 text-center font-display text-xs sm:text-sm font-black tracking-wide text-white drop-shadow-md truncate">
              {game.title}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
