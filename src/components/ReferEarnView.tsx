import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Gift, KeyRound, Share2, Sparkles, Tag, XCircle } from 'lucide-react';
import { appConfig } from '../config/appConfig.js';
import { walletService } from '../services/walletService.js';
import { PlayerProfile, ReferralRecord, formatRupees } from '../types/arena';
import { soundFx } from '../utils/soundFx';

interface ReferEarnViewProps {
  profile: PlayerProfile;
  balance: number;
  referrals: ReferralRecord[];
}

export const ReferEarnView: React.FC<ReferEarnViewProps> = ({ profile, balance, referrals }) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const [oneTimeCodeInput, setOneTimeCodeInput] = useState('');
  const [inviteeContact, setInviteeContact] = useState('');
  const [refFeedback, setRefFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const [promoCode, setPromoCode] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://cashfree-arena.example/?ref=${profile.referralCode}`;
    return `${window.location.origin}/?ref=${profile.referralCode}`;
  }, [profile.referralCode]);

  const totalEarned = referrals.reduce((sum, r) => sum + r.rewardAmount, 0);

  const copyText = async (text: string, onDone: () => void) => {
    soundFx.click();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      onDone();
    } catch {
      onDone();
    }
  };

  const handleShare = async () => {
    soundFx.click();
    setShareNote(null);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: appConfig.appName,
          text: `Join ${appConfig.appName} with my code ${profile.referralCode}.`,
          url: shareUrl,
        });
        setShareNote('Share sheet opened.');
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await copyText(shareUrl, () => {
      setCopiedLink(true);
      setShareNote('Referral link copied.');
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const handleVerifyReferral = (e: React.FormEvent) => {
    e.preventDefault();
    const res = walletService.redeemOneTimeReferralCode({
      code: oneTimeCodeInput,
      inviteeContact,
    });
    if (res.ok) {
      soundFx.redeem();
      setOneTimeCodeInput('');
      setInviteeContact('');
    } else {
      soundFx.mine();
    }
    setRefFeedback({ ok: res.ok, message: res.message });
  };

  const handleClaimPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = walletService.claimPromoCode(promoCode);
    if (res.ok) {
      soundFx.redeem();
      setPromoCode('');
    } else {
      soundFx.mine();
    }
    setPromoFeedback({ ok: res.ok, message: res.message });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-[#F25C54] to-[#FB7185] text-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-white/95">
              <Gift className="w-4 h-4" aria-hidden="true" />
              <span>Refer &amp; Earn</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black">
              Earn {formatRupees(appConfig.referralRewardAmount)} with One-Time Code
            </h1>
            <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
              Enter your active one-time code from Promotion and joined contact. Used codes delete automatically.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm px-4 py-3 text-center">
              <div className="text-[11px] text-white/85">Verified Referrals</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold">{referrals.length}</div>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm px-4 py-3 text-center">
              <div className="text-[11px] text-white/85">Total Earned</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold">+{formatRupees(totalEarned)}</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold text-slate-900">Your Personal Invite Link</h2>
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-500">
                Balance: {formatRupees(balance)}
              </span>
            </div>

            <div className="rounded-xl bg-[#F6F7FB] border border-slate-200 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Share ID</div>
                <div className="font-mono text-lg font-bold text-slate-900 tracking-wide">{profile.referralCode}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyText(profile.referralCode, () => {
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1800);
                  })
                }
                className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#F25C54] text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="referral-share-url" className="block text-xs font-semibold text-slate-700">
                Invite Link
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="referral-share-url"
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 h-11 px-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 font-mono text-xs text-slate-700 focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(shareUrl, () => {
                        setCopiedLink(true);
                        setShareNote('Invite link copied.');
                        window.setTimeout(() => setCopiedLink(false), 1800);
                      })
                    }
                    className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="h-11 px-4 rounded-xl bg-[#F25C54] hover:bg-[#e14b43] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
              {shareNote && <p className="text-xs text-emerald-700 font-medium">{shareNote}</p>}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#F25C54] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-base font-extrabold text-slate-900">
                Redeem One-Time Referral Code (+{formatRupees(appConfig.referralRewardAmount)})
              </h2>
            </div>

            <form onSubmit={handleVerifyReferral} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="onetime-ref-code" className="block text-xs font-semibold text-slate-700">
                  One-Time Referral Code (From Promotion)
                </label>
                <input
                  id="onetime-ref-code"
                  type="text"
                  value={oneTimeCodeInput}
                  onChange={(e) => setOneTimeCodeInput(e.target.value.toUpperCase())}
                  placeholder="JOIN-XXXXXX"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 font-mono text-sm text-slate-900 uppercase placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="invitee-contact" className="block text-xs font-semibold text-slate-700">
                  Joined Friend&apos;s Email or Phone
                </label>
                <input
                  id="invitee-contact"
                  type="text"
                  value={inviteeContact}
                  onChange={(e) => setInviteeContact(e.target.value)}
                  placeholder="friend@example.com or 9876543210"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
                />
              </div>

              {refFeedback && (
                <div
                  role="status"
                  className={`rounded-xl border p-3 flex items-start gap-2 text-xs font-medium ${
                    refFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {refFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{refFeedback.message}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#F25C54] hover:bg-[#e14b43] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Verify &amp; Claim +{formatRupees(appConfig.referralRewardAmount)}</span>
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <h2 className="font-display text-base font-extrabold text-slate-900">Referral Rewards History</h2>

            {referrals.length === 0 ? (
              <div className="rounded-xl bg-[#F6F7FB] border border-slate-200 p-5 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-700">No verified referrals yet</p>
              </div>
            ) : (
              <ul className="space-y-2.5 max-h-64 overflow-y-auto">
                {referrals.map((ref) => (
                  <li
                    key={ref.id}
                    className="rounded-xl bg-[#F6F7FB] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{ref.inviteeContact}</div>
                      <div className="text-[11px] text-slate-500">
                        Verified · {new Date(ref.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                      +{formatRupees(ref.rewardAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#F25C54]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">Redeem Code</h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">See Promotion for list</span>
            </div>

            <form onSubmit={handleClaimPromo} className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="Enter promo code"
                aria-label="Promo code"
                className="flex-1 h-10 px-3 rounded-xl bg-[#F6F7FB] border border-slate-200 font-mono text-xs text-slate-900 uppercase placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:border-[#F25C54] focus:bg-white"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Apply
              </button>
            </form>

            {promoFeedback && (
              <p
                role="status"
                className={`text-xs font-medium ${promoFeedback.ok ? 'text-emerald-700' : 'text-rose-600'}`}
              >
                {promoFeedback.message}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
