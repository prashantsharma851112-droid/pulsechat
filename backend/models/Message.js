const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  clientTempId: { type: String, default: null, index: true },
  // chatId is a deterministic string built by the frontend as
  // [userId1, userId2].sort().join('_') - this app only supports 1-on-1
  // chats, so no separate "Room" collection is needed (unlike ChatSpace).
  chatId: { type: String, required: true },
  senderId: { type: String, required: true },
  receiverId: { type: String, default: '' },
  isGroup: { type: Boolean, default: false },
  content: { type: String, default: '' },
  type: { type: String, default: 'text' }, // 'text' | '3d_text' | 'voice' | 'image' | 'video' | 'document' | 'poll' | 'call' | 'gift'
  textStyle: { type: String, default: null },
  audioUrl: { type: String, default: null },
  mediaUrl: { type: String, default: null },
  mediaUrls: { type: [String], default: [] },
  fileName: { type: String, default: null },
  fileSize: { type: String, default: null },
  pollData: { type: Object, default: null },
  giftData: { type: Object, default: null }, // { giftId, giftName, sparkAmount, icon, message, receiverName }
  callData: { type: Object, default: null }, // { isVideo: Boolean, status: String, duration: Number }
  isViewOnce: { type: Boolean, default: false },
  isViewTwice: { type: Boolean, default: false },
  viewLimit: { type: Number, default: 1 },
  viewCounts: { type: Object, default: {} },
  viewedBy: { type: Array, default: [] },
  // Scratch-to-Reveal Dust Image & Fog Snaps
  isDustImage: { type: Boolean, default: false },
  isFogSnap: { type: Boolean, default: false },
  fogSnapDuration: { type: Number, default: 10 }, // timer once revealed
  fogSnapStatus: { type: String, default: 'unrevealed' }, // 'unrevealed' | 'revealed' | 'burned'
  screenshotAlert: { type: Object, default: null }, // { takenBy: String, timestamp: String }
  status: { type: String, default: 'sent' }, // 'sent' | 'delivered' | 'read'
  readBy: { type: [String], default: [] }, // User IDs who have read this message
  deletedFor: { type: [String], default: [] }, // User IDs who deleted this message for themselves
  timestamp: { type: String, default: () => new Date().toISOString() },
  reactions: { type: Object, default: {} },
  originalContent: { type: String, default: null },
  originalType: { type: String, default: null },
  originalAudioUrl: { type: String, default: null },
  originalMediaUrl: { type: String, default: null },
  originalPollData: { type: Object, default: null },
  // WhatsApp-style reply: quoted message data
  replyTo: { type: Object, default: null }, // { id, content, type, senderId, senderName }
  // WhatsApp-style forwarded indicator
  isForwarded: { type: Boolean, default: false },
  // WhatsApp-style edit indicator (15-min edit window)
  isEdited: { type: Boolean, default: false },
  editedAt: { type: Date, default: null },
  // Instagram-style Story reply / reaction / share data
  storyReply: { type: Object, default: null },
  // Instagram-style Vanish Mode (Permanent Auto-evaporate on chat exit)
  isVanish: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, index: true },
  // WhatsApp-Style Post Office Queue: Max 24-hour queue for offline delivery, auto-drops if receiver never connects
  expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
  // Local-First Privacy & E2EE Metadata
  cloudinaryPublicId: { type: String, default: null },
  isEncrypted: { type: Boolean, default: false },
  envelope: { type: Object, default: null }, // { v, senderDeviceId, recipientDeviceId, ephemeralPublicKey, ciphertext, iv, tag }
  deliveryAttempts: { type: Number, default: 0 }
});

// Scoped TTL: Only expire pending messages that were never delivered (status: 'sent').
// Delivered and read messages are NEVER auto-deleted by MongoDB TTL.
messageSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { status: 'sent' } }
);

messageSchema.index({ chatId: 1, isVanish: 1 });

messageSchema.index({ senderId: 1, receiverId: 1 });
messageSchema.index({ chatId: 1, timestamp: -1 });
messageSchema.index({ chatId: 1, timestamp: 1 });
messageSchema.index({ chatId: 1, readBy: 1 });
messageSchema.index({ senderId: 1, timestamp: -1 });
messageSchema.index({ receiverId: 1, timestamp: -1 });
messageSchema.index({ receiverId: 1, status: 1, senderId: 1 });
messageSchema.index({ receiverId: 1, status: 1, readBy: 1 });

module.exports = mongoose.model('Message', messageSchema);

