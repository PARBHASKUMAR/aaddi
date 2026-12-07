import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  Smartphone,
  Sparkles,
  User,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { appConfig } from '../config/appConfig.js';
import { walletService } from '../services/walletService.js';
import { soundFx } from '../utils/soundFx';

interface LoginScreenProps {
  onEntered: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onEntered }) => {
  const [contactTab, setContactTab] = useState<'phone' | 'email'>('phone');
  const [isRegister, setIsRegister] = useState(false);
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberProfile, setRememberProfile] = useState(true);
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError(null);

    if (password.length > 0 && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setIsBusy(true);
    const res = await walletService.enterLocalProfile({
      contactType: contactTab,
      contactValue: contactTab === 'phone' ? phoneInput : emailInput,
      displayName: nickname,
      isRegister,
    });

    if (res.ok) {
      soundFx.redeem();
      onEntered();
      return;
    }

    soundFx.mine();
    setError(res.message || 'Please check your input.');
    setIsBusy(false);
  };

  const handleGuest = () => {
    soundFx.click();
    walletService.enterAsGuest();
    onEntered();
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-[#0F172A] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-br from-[#F25C54] to-[#FF7B6B] text-white px-6 pt-6 pb-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-white" aria-hidden="true" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight">{appConfig.appName}</span>
            </div>
            <span className="text-xs font-semibold text-white/90">EN</span>
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold">
              {isRegister ? 'Create Account' : 'Log in'}
            </h1>
            <p className="text-xs text-white/90 leading-relaxed">
              Sign in with your phone number or email, or continue as Guest.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setContactTab('phone');
              setError(null);
            }}
            className={`h-13 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              contactTab === 'phone'
                ? 'border-[#F25C54] text-[#F25C54]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Phone Number</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setContactTab('email');
              setError(null);
            }}
            className={`h-13 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              contactTab === 'email'
                ? 'border-[#F25C54] text-[#F25C54]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>Email</span>
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div className="space-y-1.5">
                <label htmlFor="entry-nickname" className="block text-xs font-semibold text-slate-700">
                  Nickname (Optional)
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="entry-nickname"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Choose a player nickname"
                    maxLength={24}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
                  />
                </div>
              </div>
            )}

            {contactTab === 'phone' ? (
              <div className="space-y-1.5">
                <label htmlFor="entry-phone" className="block text-xs font-semibold text-slate-700">
                  Phone number
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Country dial code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="h-11 px-3 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm font-medium text-slate-700 focus:outline-none focus:border-[#F25C54]"
                  >
                    <option value="+91">+91</option>
                    <option value="+1">+1</option>
                    <option value="+44">+44</option>
                  </select>
                  <input
                    id="entry-phone"
                    type="tel"
                    inputMode="numeric"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter 10-digit number"
                    className="flex-1 h-11 px-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="entry-email" className="block text-xs font-semibold text-slate-700">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="entry-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="player@example.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="entry-password" className="block text-xs font-semibold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="entry-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="w-11 h-11 absolute right-0 top-0 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberProfile}
                  onChange={(e) => setRememberProfile(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#F25C54]"
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setShowForgotNote((v) => !v);
                }}
                className="text-[#F25C54] hover:underline font-medium cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            {showForgotNote && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                Sign in with your phone number or email, or continue as Guest to enter right away.
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs font-medium text-rose-700"
              >
                <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                disabled={isBusy}
                className="w-full h-12 rounded-full bg-[#F25C54] hover:bg-[#e14b43] text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {isBusy ? 'Entering...' : isRegister ? 'Register' : 'Log in'}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setIsRegister((v) => !v);
                  setError(null);
                }}
                className="w-full h-11 rounded-full bg-white border border-[#F25C54] text-[#F25C54] hover:bg-rose-50 font-semibold text-sm transition-colors cursor-pointer"
              >
                {isRegister ? 'Back to Log in' : 'Register'}
              </button>
            </div>
          </form>

          <div className="pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={handleGuest}
              className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>Continue as Guest</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
