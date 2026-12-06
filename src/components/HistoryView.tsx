import React, { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { HistoryRecord, formatCredits } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface HistoryViewProps {
  history: HistoryRecord[];
}

const FILTER_OPTIONS = ['All', 'Color Prediction', 'Mines', 'Crash', 'Dice Over/Under', 'Redeem Code', 'Wallet'] as const;

export const HistoryView: React.FC<HistoryViewProps> = ({ history }) => {
  const [filter, setFilter] = useState<(typeof FILTER_OPTIONS)[number]>('All');

  const filtered = useMemo(() => {
    if (filter === 'All') return history;
    if (filter === 'Wallet') return history.filter((item) => item.type === 'wallet');
    return history.filter((item) => item.game === filter);
  }, [history, filter]);

  return (
    <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-slate-100">Recent Activity & Ledger</h2>
          <p className="text-xs text-slate-400">
            Stored locally in your browser · Showing {filtered.length} of {history.length} recent entries
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                soundFx.click();
                setFilter(opt);
              }}
              className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === opt
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-[#0B0F17] border border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-10 text-center space-y-2">
          <History className="w-7 h-7 text-slate-600 mx-auto" aria-hidden="true" />
          <div className="text-sm font-medium text-slate-300">No entries recorded yet</div>
          <p className="text-xs text-slate-500">
            Play any mini-game or redeem a voucher code to populate your persistent ledger.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400">
                <th className="py-3 pr-4 font-medium">Activity</th>
                <th className="py-3 pr-4 font-medium">Details</th>
                <th className="py-3 pr-4 font-medium text-right">Stake</th>
                <th className="py-3 pr-4 font-medium text-right">Payout</th>
                <th className="py-3 font-medium text-right">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 pr-4 whitespace-nowrap">
                    <div className="font-semibold text-slate-200">{item.game}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </div>
                  </td>
                  <td className="py-3.5 pr-4 text-slate-300 max-w-xs">{item.summary}</td>
                  <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {item.stake > 0 ? formatCredits(item.stake) : '—'}
                  </td>
                  <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                    {item.payout > 0 ? formatCredits(item.payout) : '0'}
                  </td>
                  <td
                    className={`py-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      item.net > 0 ? 'text-emerald-400' : item.net < 0 ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {item.net > 0 ? `+${formatCredits(item.net)}` : formatCredits(item.net)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
