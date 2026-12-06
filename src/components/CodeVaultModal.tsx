import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Lock, Search, Unlock, X } from 'lucide-react';
import { appConfig } from '../config/appConfig.js';
import { walletService } from '../services/walletService.js';
import { VaultCodeItem, formatCredits } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface CodeVaultModalProps {
  open: boolean;
  onClose: () => void;
  redeemedCodes: Record<string, string>;
}

const PAGE_SIZE = 50;

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const CodeVaultModal: React.FC<CodeVaultModalProps> = ({ open, onClose, redeemedCodes }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unused' | 'used'>('all');
  const [page, setPage] = useState(1);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const allCodes: VaultCodeItem[] = useMemo(() => {
    if (!open || !unlocked) return [];
    // Re-evaluate whenever redeemedCodes changes
    void redeemedCodes;
    return walletService.getVaultCodes() as VaultCodeItem[];
  }, [open, unlocked, redeemedCodes]);

  const usedCount = useMemo(() => Object.keys(redeemedCodes).length, [redeemedCodes]);
  const unusedCount = appConfig.totalRedeemCodes - usedCount;

  const filteredCodes = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return allCodes.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return item.code.includes(q) || String(item.index).includes(q);
    });
  }, [allCodes, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCodes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredCodes.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (!open) return null;

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (walletService.verifyAdminPin(pinInput)) {
      soundFx.redeem();
      setUnlocked(true);
      setPinError(null);
      setPinInput('');
    } else {
      soundFx.mine();
      setPinError('Incorrect PIN. Check VITE_ADMIN_PIN (default 1234).');
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      soundFx.click();
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1500);
    } catch {
      // Fallback copy if clipboard permission blocked
      const input = document.createElement('input');
      input.value = code;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1500);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-3xl max-h-[90vh] bg-[#121826] border border-white/15 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            {unlocked ? (
              <Unlock className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4 text-amber-400" aria-hidden="true" />
            )}
            <h2 id="vault-modal-title" className="font-display text-lg font-bold text-slate-100">
              Code Vault (Owner View)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {unlocked && (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setUnlocked(false);
                }}
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-white/10 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Lock Vault
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Code Vault"
              className="w-10 h-10 rounded-xl bg-[#0B0F17] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!unlocked ? (
          <div className="p-6 sm:p-8 max-w-md mx-auto w-full space-y-5 my-4">
            <div className="space-y-1.5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto mb-3">
                <Lock className="w-5 h-5 text-amber-400" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-bold text-slate-100">Enter Owner PIN</h3>
              <p className="text-xs text-slate-400">
                Inspect all {appConfig.totalRedeemCodes.toLocaleString()} deterministic codes ({formatCredits(appConfig.redeemAmount)} each) or export CSV/TXT lists. Default demo PIN: <span className="font-mono text-slate-200">1234</span>.
              </p>
            </div>

            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label htmlFor="vault-pin-input" className="sr-only">
                  Owner PIN
                </label>
                <input
                  id="vault-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter PIN (default 1234)"
                  className="w-full h-12 px-4 rounded-xl bg-[#0B0F17] border border-white/15 text-center font-mono text-lg tracking-widest text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25"
                />
              </div>

              {pinError && (
                <p role="alert" className="text-xs text-rose-400 text-center font-medium">
                  {pinError}
                </p>
              )}

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                Unlock Code Vault
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Summary & Export Bar */}
            <div className="px-5 sm:px-6 py-4 bg-[#0B0F17] border-b border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono tabular-nums text-slate-200 font-semibold">
                    {appConfig.totalRedeemCodes.toLocaleString()} Total
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                    {unusedCount.toLocaleString()} Unused
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {usedCount.toLocaleString()} Used
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      downloadTextFile('cashfree-arena-1000-codes.csv', walletService.exportVaultCsv(), 'text/csv;charset=utf-8');
                    }}
                    className="h-9 px-3 rounded-lg bg-[#121826] border border-white/15 hover:border-emerald-500/50 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Download CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      downloadTextFile('cashfree-arena-1000-codes.txt', walletService.exportVaultTxt(), 'text/plain;charset=utf-8');
                    }}
                    className="h-9 px-3 rounded-lg bg-[#121826] border border-white/15 hover:border-emerald-500/50 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>Download TXT</span>
                  </button>
                </div>
              </div>

              {/* Search & Filter */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search code (e.g. CF-7X9A) or #index..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#121826] border border-white/10 text-xs text-slate-100 font-mono placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 bg-[#121826] border border-white/10 rounded-xl shrink-0">
                  {(['all', 'unused', 'used'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStatusFilter(st);
                        setPage(1);
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                        statusFilter === st ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scrollable Codes List */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-3 divide-y divide-white/5">
              {pageItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No codes match your current search or filter.
                </div>
              ) : (
                pageItems.map((item) => {
                  const isCopied = copiedCode === item.code;
                  return (
                    <div
                      key={item.code}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-slate-500 w-10 shrink-0">
                          #{String(item.index).padStart(4, '0')}
                        </span>
                        <span className="font-mono font-semibold text-slate-100 tracking-wide truncate">
                          {item.code}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            item.status === 'unused' ? 'text-emerald-400' : 'text-slate-500 line-through'
                          }`}
                        >
                          {item.status === 'unused' ? 'Unused' : 'Used'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline font-mono tabular-nums text-slate-400">
                          {formatCredits(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.code)}
                          className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-white/10 hover:border-emerald-500/50 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                              <span className="text-emerald-300">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Footer */}
            <div className="px-5 sm:px-6 py-3 bg-[#0B0F17] border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono tabular-nums">
                Showing {filteredCodes.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredCodes.length)} of {filteredCodes.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-9 px-3 rounded-lg bg-[#121826] border border-white/10 text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="font-mono tabular-nums text-slate-300">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-9 px-3 rounded-lg bg-[#121826] border border-white/10 text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
