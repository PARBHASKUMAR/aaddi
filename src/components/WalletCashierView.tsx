import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Ticket,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import { appConfig } from '../config/appConfig.js';
import { walletService } from '../services/walletService.js';
import { PlayerSession, WalletTransaction, formatCredits } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface WalletCashierViewProps {
  balance: number;
  transactions: WalletTransaction[];
  session: PlayerSession;
  onOpenAuth: () => void;
}

const DEPOSIT_PRESETS = [500, 1000, 5000, 10000];
const WITHDRAW_PRESETS = [250, 500, 1000];

export const WalletCashierView: React.FC<WalletCashierViewProps> = ({
  balance,
  transactions,
  session,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [depositMode, setDepositMode] = useState<'voucher' | 'gateway'>('voucher');

  // Voucher deposit state
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);

  // Gateway / UPI deposit request state
  const [depAmount, setDepAmount] = useState('1000');
  const [depMethod, setDepMethod] = useState('UPI');
  const [depRef, setDepRef] = useState('');
  const [depBusy, setDepBusy] = useState(false);

  // Withdraw state
  const [wdAmount, setWdAmount] = useState('500');
  const [wdMethod, setWdMethod] = useState('UPI');
  const [wdDest, setWdDest] = useState('');
  const [wdBusy, setWdBusy] = useState(false);

  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleVoucherDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (voucherBusy) return;
    setVoucherBusy(true);
    setFeedback(null);

    const res = await walletService.redeemCode(voucherCode);
    if (res.ok) {
      soundFx.redeem();
      setVoucherCode('');
    } else {
      soundFx.mine();
    }
    setFeedback({ ok: res.ok, message: res.message });
    window.setTimeout(() => setVoucherBusy(false), 180);
  };

  const handleGatewayDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (depBusy) return;
    setDepBusy(true);
    setFeedback(null);

    const res = await walletService.submitDepositRequest({
      amount: Number(depAmount),
      method: depMethod,
      reference: depRef,
    });
    if (res.ok) {
      soundFx.click();
      setDepRef('');
    } else {
      soundFx.mine();
    }
    setFeedback({ ok: res.ok, message: res.message });
    window.setTimeout(() => setDepBusy(false), 180);
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wdBusy) return;
    setWdBusy(true);
    setFeedback(null);

    const res = await walletService.submitWithdrawRequest({
      amount: Number(wdAmount),
      method: wdMethod,
      destination: wdDest,
    });
    if (res.ok) {
      soundFx.cashOut();
      setWdDest('');
    } else {
      soundFx.mine();
    }
    setFeedback({ ok: res.ok, message: res.message });
    window.setTimeout(() => setWdBusy(false), 180);
  };

  return (
    <div className="space-y-6">
      {/* Top Wallet Balance & Account Strip */}
      <div className="bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Wallet className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Available Virtual Balance</span>
          </div>
          <div className="font-mono tabular-nums text-3xl sm:text-4xl font-extrabold text-emerald-400">
            {formatCredits(balance)}
          </div>
          <div className="text-xs text-slate-400">{appConfig.disclaimerText}</div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 px-3.5 py-2.5 text-xs">
            <div className="text-slate-400">Active Player</div>
            <div className="font-semibold text-slate-100">
              {session.mode === 'user' ? session.email : 'Guest Player'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenAuth();
            }}
            className="h-11 px-4 rounded-xl bg-[#1A2234] hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <User className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>{session.mode === 'guest' ? 'Sign In / Save Account' : 'Switch Account'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Deposit / Withdraw Cashier Form */}
        <div className="lg:col-span-6 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Deposit vs Withdraw Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setTab('deposit');
                setFeedback(null);
              }}
              className={`h-11 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                tab === 'deposit' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
              <span>Deposit</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setTab('withdraw');
                setFeedback(null);
              }}
              className={`h-11 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                tab === 'withdraw' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <ArrowUpFromLine className="w-4 h-4" aria-hidden="true" />
              <span>Withdraw</span>
            </button>
          </div>

          {tab === 'deposit' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setDepositMode('voucher');
                    setFeedback(null);
                  }}
                  className={`h-10 rounded-xl border text-xs font-semibold cursor-pointer ${
                    depositMode === 'voucher'
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#0B0F17] border-white/10 text-slate-300'
                  }`}
                >
                  Instant Voucher (+₹10,000)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setDepositMode('gateway');
                    setFeedback(null);
                  }}
                  className={`h-10 rounded-xl border text-xs font-semibold cursor-pointer ${
                    depositMode === 'gateway'
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#0B0F17] border-white/10 text-slate-300'
                  }`}
                >
                  UPI / Bank Request
                </button>
              </div>

              {depositMode === 'voucher' ? (
                <form onSubmit={handleVoucherDeposit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="cashier-voucher-code" className="block text-xs font-medium text-slate-300">
                      Vault Redeem Code
                    </label>
                    <div className="relative">
                      <Ticket
                        className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="cashier-voucher-code"
                        type="text"
                        value={voucherCode}
                        onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                        placeholder="CF-XXXX-XXXX"
                        maxLength={14}
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0B0F17] border border-white/15 font-mono text-sm uppercase tracking-wider text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={voucherBusy}
                    className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer disabled:opacity-50"
                  >
                    {voucherBusy ? 'Depositing...' : `Deposit ${formatCredits(appConfig.redeemAmount)}`}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleGatewayDeposit} className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="dep-amount" className="block text-xs font-medium text-slate-300">
                      Deposit Amount (₹)
                    </label>
                    <input
                      id="dep-amount"
                      type="number"
                      min={100}
                      max={50000}
                      step={50}
                      value={depAmount}
                      onChange={(e) => setDepAmount(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-white/15 font-mono tabular-nums text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                    <div className="grid grid-cols-4 gap-2">
                      {DEPOSIT_PRESETS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            setDepAmount(String(amt));
                          }}
                          className={`h-9 rounded-lg border font-mono text-xs cursor-pointer ${
                            Number(depAmount) === amt
                              ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                              : 'bg-[#0B0F17] border-white/10 text-slate-300'
                          }`}
                        >
                          ₹{amt.toLocaleString('en-IN')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="dep-method" className="block text-xs font-medium text-slate-300">
                        Payment Method
                      </label>
                      <select
                        id="dep-method"
                        value={depMethod}
                        onChange={(e) => setDepMethod(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                        <option value="IMPS / Bank">IMPS / Bank Transfer</option>
                        <option value="Card (Demo)">Debit / Credit Card</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="dep-ref" className="block text-xs font-medium text-slate-300">
                        UTR / Reference ID
                      </label>
                      <input
                        id="dep-ref"
                        type="text"
                        value={depRef}
                        onChange={(e) => setDepRef(e.target.value)}
                        placeholder="e.g. 432198765432"
                        className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-white/15 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={depBusy}
                    className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer disabled:opacity-50"
                  >
                    {depBusy ? 'Submitting...' : `Submit Deposit Request (${formatCredits(Number(depAmount) || 0)})`}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="wd-amount" className="font-medium text-slate-300">
                    Withdraw Amount (₹)
                  </label>
                  <span className="font-mono tabular-nums text-slate-400">
                    Avail: {formatCredits(balance)}
                  </span>
                </div>
                <input
                  id="wd-amount"
                  type="number"
                  min={100}
                  max={Math.max(100, Math.floor(balance))}
                  step={50}
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-white/15 font-mono tabular-nums text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <div className="grid grid-cols-4 gap-2">
                  {WITHDRAW_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={balance < amt}
                      onClick={() => {
                        soundFx.click();
                        setWdAmount(String(amt));
                      }}
                      className={`h-9 rounded-lg border font-mono text-xs cursor-pointer disabled:opacity-40 ${
                        Number(wdAmount) === amt
                          ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                          : 'bg-[#0B0F17] border-white/10 text-slate-300'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={balance < 100}
                    onClick={() => {
                      soundFx.click();
                      setWdAmount(String(Math.floor(balance)));
                    }}
                    className="h-9 rounded-lg border border-white/10 bg-[#0B0F17] text-emerald-300 font-mono text-xs cursor-pointer disabled:opacity-40"
                  >
                    Max
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="wd-method" className="block text-xs font-medium text-slate-300">
                    Payout Method
                  </label>
                  <select
                    id="wd-method"
                    value={wdMethod}
                    onChange={(e) => setWdMethod(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="UPI">UPI ID</option>
                    <option value="Bank Transfer">Bank Account (IMPS)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="wd-dest" className="block text-xs font-medium text-slate-300">
                    {wdMethod === 'UPI' ? 'Your UPI ID' : 'Account / IFSC'}
                  </label>
                  <input
                    id="wd-dest"
                    type="text"
                    value={wdDest}
                    onChange={(e) => setWdDest(e.target.value)}
                    placeholder={wdMethod === 'UPI' ? 'name@okaxis' : 'A/C · IFSC'}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-white/15 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={wdBusy}
                className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {wdBusy ? 'Processing...' : `Request Withdraw (${formatCredits(Number(wdAmount) || 0)})`}
              </button>
            </form>
          )}

          {feedback && (
            <div
              role="status"
              className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs font-medium ${
                feedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>

        {/* Right: Deposit & Withdraw Transactions Log */}
        <div className="lg:col-span-6 bg-[#121826] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-slate-100">Deposit & Withdraw History</h3>
            <span className="font-mono tabular-nums text-xs text-slate-400">{transactions.length} records</span>
          </div>

          {transactions.length === 0 ? (
            <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-8 text-center space-y-1.5">
              <div className="text-sm font-medium text-slate-300">No wallet transactions yet</div>
              <p className="text-xs text-slate-500">
                Redeem a vault voucher, log a deposit request, or submit a demo withdrawal to see records here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 max-h-[420px] overflow-y-auto">
              {transactions.map((tx) => (
                <li
                  key={tx.id}
                  className="rounded-xl bg-[#0B0F17] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-semibold capitalize ${
                          tx.kind === 'deposit' ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {tx.kind}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">{tx.method}</span>
                    </div>
                    <div className="text-xs font-mono text-slate-400 truncate">{tx.reference}</div>
                    <div className="text-[11px] text-slate-500">
                      {tx.status} · {new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono tabular-nums text-sm font-bold ${
                        tx.kind === 'deposit'
                          ? 'text-emerald-400'
                          : tx.status === 'Cancelled'
                          ? 'text-slate-500 line-through'
                          : 'text-rose-400'
                      }`}
                    >
                      {tx.kind === 'deposit' ? `+${formatCredits(tx.amount)}` : `-${formatCredits(tx.amount)}`}
                    </span>

                    {tx.kind === 'withdraw' && tx.status === 'Pending Verification (Demo)' && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.click();
                          walletService.cancelPendingWithdraw(tx.id);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#121826] border border-white/15 text-[11px] font-medium text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                      >
                        Cancel & Refund
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
