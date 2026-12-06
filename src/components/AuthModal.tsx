import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Lock, Mail, User, UserCheck, X, XCircle } from 'lucide-react';
import { walletService } from '../services/walletService.js';
import { PlayerSession } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  session: PlayerSession;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, session }) => {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);

    const res =
      mode === 'register'
        ? await walletService.registerAccount({ email, password, displayName })
        : await walletService.loginAccount({ email, password });

    if (res.ok) {
      soundFx.redeem();
      setEmail('');
      setPassword('');
      setDisplayName('');
      setFeedback({ ok: true, message: res.message });
      window.setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 650);
      return;
    }

    soundFx.mine();
    setFeedback({ ok: false, message: res.message });
    setIsSubmitting(false);
  };

  const handleGuestLogin = () => {
    soundFx.click();
    walletService.loginAsGuest();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-[#121826] border border-white/15 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h2 id="auth-modal-title" className="font-display text-lg font-bold text-slate-100">
              Player Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Player Account"
            className="w-10 h-10 rounded-xl bg-[#0B0F17] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[85vh] overflow-y-auto">
          {/* Active Session Summary */}
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400">Current Session</div>
              <div className="text-sm font-semibold text-slate-100 truncate">
                {session.mode === 'user' ? session.email : 'Guest Player'}
              </div>
            </div>
            <span
              className={`text-xs font-medium shrink-0 ${
                session.mode === 'user' ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {session.mode === 'user' ? 'Registered' : 'Guest'}
            </span>
          </div>

          {/* Mode Toggle: Create Account vs Sign In */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setMode('register');
                setFeedback(null);
              }}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setMode('login');
                setFeedback(null);
              }}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300">
                  Player Name (Optional)
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Aarav"
                    maxLength={32}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0B0F17] border border-white/15 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
                Gmail Address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  autoComplete="email"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0B0F17] border border-white/15 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                Password {mode === 'register' && <span className="text-slate-500">(min 6 characters)</span>}
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#0B0F17] border border-white/15 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="w-10 h-11 absolute right-0 top-0 flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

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

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting
                ? 'Please wait...'
                : mode === 'register'
                ? 'Create Account (₹1,000 Starting Balance)'
                : 'Sign In with Gmail'}
            </button>
          </form>

          {/* Guest Login Option */}
          <div className="pt-4 border-t border-white/10 space-y-2.5">
            <button
              type="button"
              onClick={handleGuestLogin}
              className="w-full h-11 rounded-xl bg-[#0B0F17] border border-white/15 hover:border-emerald-500/40 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>{session.mode === 'guest' ? 'Continue as Guest Player' : 'Switch to Guest Login'}</span>
            </button>
            <p className="text-[11px] text-slate-500 text-center">
              Accounts and balances persist locally in your browser with salted SHA-256 password protection.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
