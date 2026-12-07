import React, { useState } from 'react';
import { GameId } from '../types/arena';
import aviatorPoster from '../assets/images/poster_sky_aviator_1796644369259.jpg';
import chickenPoster from '../assets/images/poster_chicken_road_1796644369565.jpg';
import vortexPoster from '../assets/images/poster_vortex_wheel_1796644371205.jpg';
import colorPoster from '../assets/images/poster_color_prediction_1796644369699.jpg';
import minesPoster from '../assets/images/poster_mines_gems_1796644370526.jpg';
import arrowPoster from '../assets/images/poster_arrow_target_1796644370866.jpg';
import templePoster from '../assets/images/poster_temple_spin_1796646944322.jpg';

interface GameArtworkProps {
  id: GameId;
  title: string;
}

const POSTER_MAP: Partial<Record<GameId, string>> = {
  aviator: aviatorPoster,
  chicken: chickenPoster,
  vortex: vortexPoster,
  color: colorPoster,
  mines: minesPoster,
  arrow: arrowPoster,
  temple: templePoster,
};

export const GameArtwork: React.FC<GameArtworkProps> = ({ id, title }) => {
  const [imgError, setImgError] = useState(false);
  const src = POSTER_MAP[id];

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    );
  }

  // Studio-lit 3D Metallic Obsidian & Gold Dice Cover (7th game slot) or resilient fallback
  return (
    <svg viewBox="0 0 300 400" className="w-full h-full object-cover" aria-hidden="true">
      <defs>
        <radialGradient id="diceStageBg" cx="50%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#0f766e" stopOpacity="0.55" />
          <stop offset="52%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#05080f" />
        </radialGradient>
        <linearGradient id="diceFaceTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id="diceFaceGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <filter id="diceShadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.7" />
        </filter>
      </defs>

      <rect width="300" height="400" fill="url(#diceStageBg)" />
      <ellipse cx="150" cy="276" rx="108" ry="24" fill="#000000" opacity="0.55" />

      {/* Back Dark Metallic Die */}
      <g transform="translate(108, 178) rotate(-14)" filter="url(#diceShadow)">
        <rect x="-46" y="-46" width="92" height="92" rx="18" fill="url(#diceFaceTop)" stroke="#64748b" strokeWidth="2.5" />
        <circle cx="-22" cy="-22" r="7" fill="#34d399" />
        <circle cx="22" cy="-22" r="7" fill="#34d399" />
        <circle cx="0" cy="0" r="7" fill="#34d399" />
        <circle cx="-22" cy="22" r="7" fill="#34d399" />
        <circle cx="22" cy="22" r="7" fill="#34d399" />
      </g>

      {/* Foreground Brushed Gold-Trimmed Die */}
      <g transform="translate(184, 218) rotate(12)" filter="url(#diceShadow)">
        <rect x="-48" y="-48" width="96" height="96" rx="18" fill="url(#diceFaceGold)" stroke="#fef08a" strokeWidth="2.5" />
        <circle cx="-22" cy="-22" r="7.5" fill="#0f172a" />
        <circle cx="22" cy="-22" r="7.5" fill="#0f172a" />
        <circle cx="-22" cy="0" r="7.5" fill="#0f172a" />
        <circle cx="22" cy="0" r="7.5" fill="#0f172a" />
        <circle cx="-22" cy="22" r="7.5" fill="#0f172a" />
        <circle cx="22" cy="22" r="7.5" fill="#0f172a" />
      </g>
    </svg>
  );
};
