import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Link2,
  Loader2,
  Share2,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import {
  fetchMyReferrals,
  applyReferralCode,
} from '../services/referralService';

const formatShortDate = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
};

const getInitials = (name) => {
  if (!name) return 'ML';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
};

export default function ReferralRewardsCard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [copiedType, setCopiedType] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [applying, setApplying] = useState(false);
  const [applySuccess, setApplySuccess] = useState('');
  const [applyError, setApplyError] = useState('');

  const loadReferrals = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await fetchMyReferrals();
      setData(result);
    } catch (err) {
      setLoadError(err.message || 'Could not load referral details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReferrals();
  }, [loadReferrals]);

  const inviteUrl = data?.referralCode
    ? `${window.location.origin}/register?ref=${encodeURIComponent(data.referralCode)}`
    : '';

  const copyText = async (text, label) => {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const input = document.createElement('input');
        input.value = text;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedType(label);
      setTimeout(() => {
        setCopiedType((prev) => (prev === label ? '' : prev));
      }, 2400);
    } catch {
      setCopiedType(label);
      setTimeout(() => setCopiedType(''), 2400);
    }
  };

  const handleShare = async () => {
    if (!data?.referralCode) return;
    const shareText = `Book mini-trucks and local cargo moves on MiniLoad! Use my code ${data.referralCode} to get ₹${data.refereeRewardAmount || 75} off your first move: ${inviteUrl}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'MiniLoad Referral Invite',
          text: shareText,
          url: inviteUrl,
        });
        return;
      } catch {
        // User dismissed share sheet or share unavailable; fall back to copy
      }
    }
    copyText(inviteUrl, 'link');
  };

  const handleApplyCode = async (e) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) {
      setApplyError('Enter a referral code from a friend.');
      return;
    }

    setApplying(true);
    setApplyError('');
    setApplySuccess('');

    try {
      const res = await applyReferralCode(cleaned);
      setApplySuccess(res.message || 'Referral credit added to your account!');
      setCodeInput('');
      await loadReferrals();
    } catch (err) {
      setApplyError(err.message || 'Could not apply referral code.');
    } finally {
      setApplying(false);
    }
  };

  if (loading && !data) {
    return (
      <section
        id="referral-rewards"
        className="bg-white rounded-2xl border border-black/10 p-6 animate-pulse space-y-4"
      >
        <div className="h-5 bg-surface-alt rounded w-48" />
        <div className="h-20 bg-surface-alt rounded-xl w-full" />
        <div className="grid grid-cols-3 gap-3">
          <div className="h-16 bg-surface-alt rounded-xl" />
          <div className="h-16 bg-surface-alt rounded-xl" />
          <div className="h-16 bg-surface-alt rounded-xl" />
        </div>
      </section>
    );
  }

  if (loadError && !data) {
    return (
      <section
        id="referral-rewards"
        className="bg-white rounded-2xl border border-black/10 p-6 text-center space-y-3"
      >
        <p className="text-sm font-semibold text-danger">{loadError}</p>
        <button
          type="button"
          onClick={loadReferrals}
          className="text-xs font-display font-bold px-4 py-2 rounded-xl bg-brand-yellow text-brand-black"
        >
          Retry
        </button>
      </section>
    );
  }

  const referralCode = data?.referralCode || '';
  const availableCredits = Number(data?.availableCredits) || 0;
  const totalEarnedCredits = Number(data?.totalEarnedCredits) || 0;
  const totalUsedCredits = Number(data?.totalUsedCredits) || 0;
  const totalReferrals = Number(data?.totalReferrals) || 0;
  const referrerReward = Number(data?.referrerRewardAmount) || 100;
  const refereeReward = Number(data?.refereeRewardAmount) || 75;
  const referrals = Array.isArray(data?.referrals) ? data.referrals : [];
  const referredBy = data?.referredBy || null;

  return (
    <section
      id="referral-rewards"
      aria-label="Refer a Friend and Referral Rewards"
      className="bg-white rounded-2xl border border-black/10 overflow-hidden"
    >
      {/* Top Invite Banner */}
      <div className="bg-brand-black text-white p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="min-w-0 max-w-lg">
            <div className="inline-flex items-center gap-2 text-brand-yellow font-display font-bold text-xs uppercase tracking-wider">
              <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
              Refer &amp; Earn Cargo Credits
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-white mt-1.5 leading-snug">
              Share your code, earn{' '}
              <span className="text-brand-yellow tabular-nums">₹{referrerReward}</span>{' '}
              per friend
            </h2>
            <p className="text-xs sm:text-sm text-white/75 mt-1.5 leading-relaxed">
              Your friend receives{' '}
              <span className="font-semibold text-white tabular-nums">₹{refereeReward}</span>{' '}
              instant credit on signup, and you earn{' '}
              <span className="font-semibold text-white tabular-nums">₹{referrerReward}</span>{' '}
              toward your next mini-truck booking.
            </p>
          </div>

          {/* Unique Code + Copy/Share Actions */}
          <div className="bg-white/8 border border-white/15 rounded-2xl p-3.5 sm:p-4 shrink-0 md:min-w-[270px]">
            <p className="text-[11px] uppercase tracking-wider text-white/60 font-semibold">
              Your unique referral code
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-mono font-extrabold text-xl sm:text-2xl tracking-widest text-brand-yellow select-all">
                {referralCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(referralCode, 'code')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-yellow hover:brightness-95 text-brand-black font-display font-bold text-xs transition whitespace-nowrap"
              >
                {copiedType === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(inviteUrl, 'link')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition whitespace-nowrap"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-brand-yellow" aria-hidden="true" />
                    Link copied
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy invite link
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share referral invite"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                Share
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Rewards Metric Row */}
      <div className="grid grid-cols-3 divide-x divide-black/8 border-b border-black/8 bg-surface/60">
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Wallet className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
            <span className="truncate">Available Credit</span>
          </div>
          <p className="font-display font-extrabold text-xl sm:text-2xl text-brand-black mt-1 tabular-nums">
            ₹{availableCredits}
          </p>
          <p className="text-[11px] text-muted mt-0.5 tabular-nums">
            {totalUsedCredits > 0
              ? `₹${totalUsedCredits} redeemed so far`
              : 'Ready for next booking'}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Users className="w-3.5 h-3.5 text-brand-black shrink-0" aria-hidden="true" />
            <span className="truncate">Friends Joined</span>
          </div>
          <p className="font-display font-extrabold text-xl sm:text-2xl text-brand-black mt-1 tabular-nums">
            {totalReferrals}
          </p>
          <p className="text-[11px] text-muted mt-0.5 tabular-nums">
            ₹{referrerReward} per referral
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Gift className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            <span className="truncate">Total Earned</span>
          </div>
          <p className="font-display font-extrabold text-xl sm:text-2xl text-brand-black mt-1 tabular-nums">
            ₹{totalEarnedCredits}
          </p>
          <p className="text-[11px] text-muted mt-0.5">
            Lifetime rewards
          </p>
        </div>
      </div>

      {/* Redeem a Friend's Code */}
      <div className="px-5 sm:px-6 py-4 border-b border-black/8 bg-white">
        {referredBy ? (
          <div className="flex items-center gap-2.5 text-xs text-success font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Welcome bonus unlocked via{' '}
              <strong className="font-mono text-brand-black">{referredBy.referralCode}</strong>{' '}
              (from {referredBy.referrerName}) ·{' '}
              <strong className="tabular-nums">+₹{referredBy.rewardAmount}</strong> credited
            </span>
          </div>
        ) : (
          <form
            onSubmit={handleApplyCode}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-brand-black flex items-center gap-1.5">
                <Ticket className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                Have a friend&apos;s referral code?
              </p>
              <p className="text-xs text-muted mt-0.5">
                Redeem it once to get ₹{refereeReward} instant cargo credit.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase());
                  setApplyError('');
                }}
                placeholder="e.g. ML7K4P9X"
                maxLength={16}
                aria-label="Enter friend referral code"
                className="w-36 sm:w-40 bg-surface-alt border border-black/10 rounded-xl px-3 py-2 text-xs font-mono font-bold tracking-wider text-brand-black uppercase outline-none focus:ring-2 focus:ring-brand-yellow"
              />
              <button
                type="submit"
                disabled={applying || !codeInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 bg-brand-black hover:opacity-90 disabled:opacity-45 text-white font-display font-bold text-xs px-4 py-2 rounded-xl transition whitespace-nowrap"
              >
                {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Apply'}
              </button>
            </div>
          </form>
        )}

        {applySuccess && (
          <p className="text-xs font-semibold text-success mt-2 flex items-center gap-1">
            <Check className="w-3.5 h-3.5 shrink-0" /> {applySuccess}
          </p>
        )}
        {applyError && (
          <p className="text-xs font-medium text-danger mt-2">{applyError}</p>
        )}
      </div>

      {/* Referral Activity History */}
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display font-bold text-sm text-brand-black">
            Referral Rewards History
          </h3>
          <span className="text-xs text-muted tabular-nums">
            {totalReferrals} {totalReferrals === 1 ? 'invite' : 'invites'}
          </span>
        </div>

        {referrals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/12 bg-surface/70 px-4 py-6 text-center">
            <p className="font-display font-bold text-sm text-brand-black">
              No referrals yet
            </p>
            <p className="text-xs text-muted mt-1 max-w-sm mx-auto leading-relaxed">
              Share your code <span className="font-mono font-bold text-brand-black">{referralCode}</span> with friends or local business owners. Every signup earns you ₹{referrerReward} automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/6 border border-black/8 rounded-xl overflow-hidden">
            {referrals.map((ref) => (
              <div
                key={ref.id}
                className="px-4 py-3 bg-white flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-surface-alt text-brand-black font-display font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(ref.refereeName)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm text-brand-black truncate">
                      {ref.refereeName}
                    </p>
                    <p className="text-xs text-muted tabular-nums">
                      Joined {formatShortDate(ref.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-display font-extrabold text-sm text-success tabular-nums">
                    +₹{ref.rewardAmount}
                  </p>
                  <p className="text-[11px] text-muted capitalize">
                    {ref.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
