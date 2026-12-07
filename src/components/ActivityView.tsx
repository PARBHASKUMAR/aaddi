import React, { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { HistoryRecord, formatRupees } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface ActivityViewProps {
  history: HistoryRecord[];
  onPlayGames: () => void;
}

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Activity' },
  { id: 'game', label: 'Games' },
  { id: 'referral', label: 'Refer & Earn' },
  { id: 'promo', label: 'Promotions' },
] as const;

export const ActivityView: React.FC<ActivityViewProps> = ({ history, onPlayGames }) => {
  const [filter, setFilter] = useState<'all' | 'game' | 'referral' | 'promo'>('all');

  const stats = useMemo(() => {
    const rounds = history.filter((h) => h.type === 'game');
    const netAmount = history.reduce((sum, h) => sum + h.net, 0);
    const bestMult = rounds.reduce((max, h) => (h.multiplier > max ? h.multiplier : max), 0);
    return {
      roundsCount: rounds.length,
      netAmount,
      bestMult,
    };
  }, [history]);

  const filtered = useMemo(() => {
    if (filter === 'all') return history;
    return history.filter((item) => item.type === filter);
  }, [history, filter]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="text-xs text-slate-500">Game Rounds Played</div>
          <div className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
            {stats.roundsCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="text-xs text-slate-500">Net Session</div>
          <div
            className={`font-mono tabular-nums text-2xl font-extrabold mt-1 ${
              stats.netAmount >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {stats.netAmount >= 0 ? `+${formatRupees(stats.netAmount)}` : formatRupees(stats.netAmount)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="text-xs text-slate-500">Top Win Multiplier</div>
          <div className="font-mono tabular-nums text-2xl font-extrabold text-[#F25C54] mt-1">
            {stats.bestMult > 0 ? `${stats.bestMult.toFixed(2)}×` : '—'}
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
            <h1 className="font-display text-lg font-bold text-slate-900">Activity Ledger</h1>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundFx.click();
                  setFilter(opt.id);
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === opt.id
                    ? 'bg-[#F25C54] text-white'
                    : 'bg-[#F6F7FB] border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#F6F7FB] border border-slate-200 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">No activity recorded yet</p>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onPlayGames();
              }}
              className="h-10 px-4 rounded-xl bg-[#F25C54] hover:bg-[#e14b43] text-white text-xs font-semibold cursor-pointer"
            >
              Browse Games
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Time</th>
                  <th className="py-2.5 pr-4 font-semibold">Event / Game</th>
                  <th className="py-2.5 pr-4 font-semibold">Details</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Stake</th>
                  <th className="py-2.5 font-semibold text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-800 whitespace-nowrap">{item.game}</td>
                    <td className="py-3 pr-4 text-slate-600 min-w-[200px]">{item.summary}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {item.stake > 0 ? formatRupees(item.stake) : '—'}
                    </td>
                    <td
                      className={`py-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                        item.net >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {item.net >= 0 ? `+${formatRupees(item.net)}` : formatRupees(item.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
