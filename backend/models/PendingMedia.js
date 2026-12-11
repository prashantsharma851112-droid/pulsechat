const mongoose = require('mongoose');

/**
 * Ephemeral transit media tracker.
 * Chat images, videos, documents, and voice notes are cached permanently on the
 * sender's & receiver's own devices (IndexedDB), NOT on the server or database.
 * This collection only holds pending transit references until confirmed cached
 * on the receiver's device or until expiresAt TTL expires.
 */
const pendingMediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, index: true },
    messageId: { type: String, required: true, index: true },
    cloudinaryPublicId: { type: String, default: null },
    r2Key: { type: String, default: null },
    resourceType: { type: String, default: 'raw' }, // 'raw' | 'image' | 'video'
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

module.exports = mongoose.model('PendingMedia', pendingMediaSchema);
