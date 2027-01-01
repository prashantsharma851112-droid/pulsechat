const mongoose = require('mongoose');

// NOTE: we keep a custom string "id" field (e.g. "user_1234567890") instead of
// relying on Mongo's own _id. This is deliberate - the rest of the app
// (routes, sockets, and every frontend component) already references
// user.id / message.id as plain strings, so keeping that shape means we
// don't have to rewrite that logic, only how it's stored.
const userSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true },
  displayName: { type: String, required: true, index: true },
  avatar: { type: String, default: '' },
  gender: { type: String, enum: ['male', 'female', ''], default: '' },
  status: { type: String, default: 'Hey there! I am using PulseChat.' },
  isEmailVerified: { type: Boolean, default: false },
  otpCode: { type: String, default: null },
  otpExpires: { type: Date, default: null },
  pushSubscriptions: [{
    endpoint: { type: String, required: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true }
    }
  }],
  blockedUsers: [{ type: String }],
  friends: [{ type: String }],
  hideReadReceipts: { type: Boolean, default: false },
  ghostChats: [{ type: String }],
  hideOnlineStatus: { type: Boolean, default: false },
  autoCleanupEnabled: { type: Boolean, default: true },
  autoCleanupDays: { type: Number, default: 7 },
  isPro: { type: Boolean, default: false },
  proExpiresAt: { type: Date, default: null },
  proTier: { type: String, default: 'none' }, // 'none' | 'monthly' | 'yearly'
  customBadge: { type: String, default: '' },
  pulseSparks: { type: Number, default: 50 }, // 50 Free Sparks on signup
  claimedFreeSparks: { type: Object, default: {} }, // { [planId]: ISO string timestamp of last 24h claim }
  hasUsed3DTrial: { type: Boolean, default: false }, // Tracks if 1st free 3D text trial was used
  hasUsedVipTrial: { type: Boolean, default: false }, // Tracks if 7-Day VIP Free Trial was claimed
  isAdmin: { type: Boolean, default: false }, // Stealth Master Admin status
  gamingStreakCount: { type: Number, default: 0 },
  lastGamingTaskDate: { type: String, default: '' },
  hasKingCrown: { type: Boolean, default: false },
  kingCrownExpiresAt: { type: Date, default: null },
  hasSilverCrown: { type: Boolean, default: false },
  hasStreakCrown: { type: Boolean, default: false },
  streakCrownExpiresAt: { type: Date, default: null },
  claimedDailyFirstReward: { type: String, default: '' },
  dailyFileBytesUsed: { type: Number, default: 0 },
  dailyFileBytesResetDate: { type: String, default: '' },
  // Pulse Vibe Radar & Battery/Mood Aura (Option 3)
  vibeAura: { type: Object, default: null }, // { mood: String, emoji: String, auraColor: String, auraType: String, batteryLevel: Number, isLowBattery: Boolean, inGame: String, updatedAt: String }
  hasNeonFlameAura: { type: Boolean, default: false }, // Unlocked via 3-Day Chat/Vibe Streak!
  vibeStreakCount: { type: Number, default: 0 },
  lastVibeDate: { type: String, default: '' },
  // Instagram-style Profile/App Music Note
  musicNote: { type: Object, default: null }, // { songTitle: String, artistName: String, audioUrl: String, artworkUrl: String, duration: Number, noteText: String, updatedAt: String }
  // Refer & Earn (200 Sparks for Referrer, 50 Sparks for New User)
  referralCode: { type: String, default: null, index: true },
  pendingReferralCode: { type: String, default: null },
  referredBy: { type: String, default: null },
  hasClaimedReferral: { type: Boolean, default: false },
  referralCount: { type: Number, default: 0 },
  referralEarnings: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

userSchema.index({ username: 1, displayName: 1 });

module.exports = mongoose.model('User', userSchema);

