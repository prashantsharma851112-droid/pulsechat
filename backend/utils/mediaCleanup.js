const Message = require('../models/Message');
const PendingMedia = require('../models/PendingMedia');
const { deleteFromCloudinary, extractPublicIdFromUrl, isValidCloudinaryPublicId } = require('./cloudinary');
const { extractR2KeyFromUrl, deleteFromR2 } = require('./r2Storage');

/**
 * Purges transit CDN copies (Cloudinary / R2) and PendingMedia records
 * for URLs that are no longer referenced by any remaining queued Message document.
 */
async function purgeOrphanedMediaFromDocs(docs = []) {
  try {
    if (!Array.isArray(docs) || docs.length === 0) return;
    const urlsToCheck = new Set();
    for (const doc of docs) {
      if (!doc) continue;
      if (doc.mediaUrl) urlsToCheck.add(doc.mediaUrl);
      if (doc.audioUrl) urlsToCheck.add(doc.audioUrl);
      if (Array.isArray(doc.mediaUrls)) {
        doc.mediaUrls.forEach((u) => {
          if (u) urlsToCheck.add(u);
        });
      }
    }

    await Promise.all(Array.from(urlsToCheck).map(async (url) => {
      if (typeof url !== 'string' || (!url.startsWith('http://') && !url.startsWith('https://'))) return;
      const remainingRefs = await Message.countDocuments({
        $or: [{ mediaUrl: url }, { audioUrl: url }, { mediaUrls: url }]
      });
      if (remainingRefs === 0) {
        const pubId = extractPublicIdFromUrl(url);
        const destroyPromise = (pubId && isValidCloudinaryPublicId(pubId))
          ? deleteFromCloudinary(pubId, url.includes('/raw/upload/') ? 'raw' : (url.includes('/video/upload/') ? 'video' : 'image')).catch(() => {})
          : Promise.resolve();
        const r2Key = extractR2KeyFromUrl(url);
        const r2Promise = r2Key ? deleteFromR2(r2Key).catch(() => {}) : Promise.resolve();
        await Promise.all([destroyPromise, r2Promise, PendingMedia.deleteMany({ url }).catch(() => {})]);
      }
    }));
  } catch (_) {}
}

module.exports = { purgeOrphanedMediaFromDocs };
