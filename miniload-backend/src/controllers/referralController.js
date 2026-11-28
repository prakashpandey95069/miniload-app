import {
  REFERRER_REWARD_INR,
  REFEREE_REWARD_INR,
  ensureUserReferralCode,
  findUserByReferralCode,
  applyReferralCreditsAtomic,
  getReferralsByReferrer,
  getReferralReceivedByUser,
  getTotalReferralDiscountUsed,
} from '../models/referralModel.js';
import { findUserById } from '../models/userModel.js';
import { dispatchNotification } from '../services/notificationService.js';

const REFERRAL_CODE_REGEX = /^[A-Z0-9]{4,16}$/;

export const normalizeReferralCode = (rawCode) => {
  if (typeof rawCode !== 'string') return '';
  return rawCode.trim().toUpperCase();
};

export const redeemReferralForUser = async ({
  refereeId,
  refereeName,
  rawCode,
  io = null,
}) => {
  const code = normalizeReferralCode(rawCode);
  if (!REFERRAL_CODE_REGEX.test(code)) {
    return {
      ok: false,
      status: 400,
      message: 'Enter a valid referral code (4–16 letters or numbers).',
    };
  }

  const referrer = await findUserByReferralCode(code);
  if (!referrer) {
    return {
      ok: false,
      status: 404,
      message: 'Referral code not found. Double-check the code with your friend.',
    };
  }

  if (Number(referrer.id) === Number(refereeId)) {
    return {
      ok: false,
      status: 400,
      message: 'You cannot apply your own referral code.',
    };
  }

  const applied = await applyReferralCreditsAtomic({
    referrerId: referrer.id,
    refereeId,
    referralCode: referrer.referral_code,
    referrerReward: REFERRER_REWARD_INR,
    refereeReward: REFEREE_REWARD_INR,
  });

  if (!applied) {
    return {
      ok: false,
      status: 409,
      message: 'A referral code has already been redeemed on your account.',
    };
  }

  const referrerTargetUrl =
    referrer.role === 'driver'
      ? '/dashboard/driver'
      : '/dashboard/user?tab=profile';

  void dispatchNotification({
    io,
    userId: referrer.id,
    bookingId: null,
    eventType: 'payment_verified',
    title: `₹${REFERRER_REWARD_INR} referral credit earned!`,
    body: `${refereeName || 'Your friend'} redeemed your code ${referrer.referral_code}. ₹${REFERRER_REWARD_INR} has been added toward your next cargo booking.`,
    targetUrl: referrerTargetUrl,
  });

  return {
    ok: true,
    status: 200,
    referrerName: referrer.name,
    referralCode: referrer.referral_code,
    refereeReward: REFEREE_REWARD_INR,
    availableCredits: applied.refereeCredits,
  };
};

export const getMyReferralDashboard = async (req, res) => {
  try {
    const userId = req.user.id;
    const summary = await ensureUserReferralCode(userId);
    if (!summary) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const [referrals, referredBy, totalUsedCredits] = await Promise.all([
      getReferralsByReferrer(userId),
      getReferralReceivedByUser(userId),
      getTotalReferralDiscountUsed(userId),
    ]);

    const earnedFromInvites = referrals.reduce(
      (acc, r) => acc + (Number(r.referrer_reward) || 0),
      0
    );
    const earnedFromWelcome = referredBy ? Number(referredBy.referee_reward) || 0 : 0;

    return res.status(200).json({
      referralCode: summary.referral_code,
      availableCredits: summary.referral_credits,
      totalEarnedCredits: earnedFromInvites + earnedFromWelcome,
      totalUsedCredits,
      totalReferrals: referrals.length,
      referrerRewardAmount: REFERRER_REWARD_INR,
      refereeRewardAmount: REFEREE_REWARD_INR,
      referredBy: referredBy
        ? {
            referrerName: referredBy.referrer_name,
            referralCode: referredBy.referral_code,
            rewardAmount: Number(referredBy.referee_reward) || REFEREE_REWARD_INR,
            redeemedAt: referredBy.created_at,
          }
        : null,
      referrals: referrals.map((r) => ({
        id: r.id,
        refereeName: r.referee_name,
        refereeRole: r.referee_role,
        rewardAmount: Number(r.referrer_reward) || REFERRER_REWARD_INR,
        status: r.status || 'credited',
        createdAt: r.created_at,
      })),
    });
  } catch (error) {
    console.error('Get Referral Dashboard Error:', error);
    return res.status(500).json({
      message: 'Server error loading referral rewards.',
    });
  }
};

export const applyReferralCodeController = async (req, res) => {
  const { referralCode } = req.body || {};

  try {
    const user = await findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const result = await redeemReferralForUser({
      refereeId: user.id,
      refereeName: user.name,
      rawCode: referralCode,
      io: req.app.get('io'),
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({
      message: `Code applied! ₹${result.refereeReward} credit added to your account.`,
      referrerName: result.referrerName,
      referralCode: result.referralCode,
      rewardAmount: result.refereeReward,
      availableCredits: result.availableCredits,
    });
  } catch (error) {
    console.error('Apply Referral Code Error:', error);
    return res.status(500).json({
      message: 'Server error applying referral code.',
    });
  }
};
