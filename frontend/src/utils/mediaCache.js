/**
 * Ultra-Fast Dual-Layer Local Media & Audio Cache for PulseChat
 * Uses CacheStorage API + IndexedDB Local Storage.
 *
 * 100% Native on Web, PWA, and Mobile (Android / Capacitor WebView).
 *
 * BENEFITS:
 * 1. 0 MB repeat downloads from Cloudinary CDN & Audio servers (protects user data & server bandwidth).
 * 2. 0 ms instant image display on revisit (buttery smooth 120fps chat scroll & instant music start).
 * 3. Works 100% offline: photos, avatars, and songs already played open and play without internet!
 */

import { saveMediaBlobToLocalDb, getMediaBlobFromLocalDb, deleteMediaBlobFromLocalDb } from './localDatabase';

const MEDIA_CACHE_NAME = 'pulsechat-media-v1';
const AUDIO_CACHE_NAME = 'pulsechat-audio-v1';

const inMemoryBlobUrlCache = new Map();
const inMemoryAudioBlobCache = new Map();
const pendingFetches = new Set();

/**
 * Synchronously checks if a media blob URL is already available in memory (0ms).
 */
export function getSyncCachedMediaUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return '';
  if (remoteUrl.startsWith('data:') || remoteUrl.startsWith('blob:') || remoteUrl.startsWith('/')) {
    return remoteUrl;
  }
  return inMemoryBlobUrlCache.get(remoteUrl) || '';
}

/**
 * Retrieves a cached Blob URL for a given remote image/media URL.
 * Checks: Memory Cache -> CacheStorage -> IndexedDB -> Remote Fetch (with auto background caching).
 *
 * @param {string} remoteUrl
 * @returns {Promise<string>} Blob URL or original URL as fallback
 */
export async function getCachedMediaUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return '';

  // Skip data URLs, blob URLs, and local relative paths
  if (remoteUrl.startsWith('data:') || remoteUrl.startsWith('blob:') || remoteUrl.startsWith('/')) {
    return remoteUrl;
  }

  // 1. Check in-memory fast cache (0ms)
  if (inMemoryBlobUrlCache.has(remoteUrl)) {
    return inMemoryBlobUrlCache.get(remoteUrl);
  }

  // 2. Check standard CacheStorage on device
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(MEDIA_CACHE_NAME);
      const match = await cache.match(remoteUrl);
      if (match) {
        const blob = await match.blob();
        if (blob && blob.size > 0) {
          const blobUrl = URL.createObjectURL(blob);
          inMemoryBlobUrlCache.set(remoteUrl, blobUrl);
          return blobUrl;
        }
      }
    } catch (_) {}
  }

  // 3. Check local IndexedDB storage (offline disk backup)
  try {
    const dbBlob = await getMediaBlobFromLocalDb(remoteUrl);
    if (dbBlob && dbBlob.size > 0) {
      const blobUrl = URL.createObjectURL(dbBlob);
      inMemoryBlobUrlCache.set(remoteUrl, blobUrl);
      return blobUrl;
    }
  } catch (_) {}

  // 4. If not yet cached, fetch once in background and save to both CacheStorage & IndexedDB
  if (!pendingFetches.has(remoteUrl)) {
    pendingFetches.add(remoteUrl);
    fetch(remoteUrl, { mode: 'cors' })
      .then(async (response) => {
        if (response && response.ok) {
          try {
            // Save to CacheStorage
            if (typeof window !== 'undefined' && 'caches' in window) {
              const cache = await window.caches.open(MEDIA_CACHE_NAME);
              await cache.put(remoteUrl, response.clone());
            }

            // Save to IndexedDB
            const blob = await response.blob();
            if (blob && blob.size > 0) {
              await saveMediaBlobToLocalDb(remoteUrl, blob);
              const blobUrl = URL.createObjectURL(blob);
              inMemoryBlobUrlCache.set(remoteUrl, blobUrl);

              // Notify listeners that this media is now cached
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('pulsechat_media_cached', {
                  detail: { remoteUrl, blobUrl }
                }));
              }
            }
          } catch (_) {}
        }
      })
      .catch(() => {})
      .finally(() => {
        pendingFetches.delete(remoteUrl);
      });
  }

  // Return remoteUrl while downloading
  return remoteUrl;
}

/**
 * Preload and cache a batch of avatar/media URLs in the background.
 */
export function preloadMediaUrls(urls = []) {
  if (!Array.isArray(urls)) return;
  urls.forEach((url) => {
    if (url && typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
      getCachedMediaUrl(url).catch(() => {});
    }
  });
}

// ==========================================
// Spotify-Style Audio Disk Cache (CacheStorage + IndexedDB)
// 1. First play streams and caches audio to disk in background.
// 2. All subsequent plays load 100% offline from phone disk with 0 bytes internet!
// ==========================================

/**
 * Synchronously checks if an audio blob URL is already in fast memory cache.
 */
export function getSyncCachedAudioUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return '';
  if (remoteUrl.startsWith('data:') || remoteUrl.startsWith('blob:') || remoteUrl.startsWith('/')) {
    return remoteUrl;
  }
  return inMemoryAudioBlobCache.get(remoteUrl) || '';
}

/**
 * Returns a local cached Blob URL for an audio track or voice note.
 * If already cached on phone disk, returns it immediately (0ms, 0 byte network).
 * If not cached, starts background caching and returns the streaming URL.
 */
export async function getOrCacheAudioBlobUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return '';
  if (remoteUrl.startsWith('data:') || remoteUrl.startsWith('blob:') || remoteUrl.startsWith('/')) {
    return remoteUrl;
  }

  // 1. Fast in-memory check (0ms)
  if (inMemoryAudioBlobCache.has(remoteUrl)) {
    return inMemoryAudioBlobCache.get(remoteUrl);
  }

  // 2. Check device disk cache (CacheStorage API)
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(AUDIO_CACHE_NAME);
      const match = await cache.match(remoteUrl);
      if (match) {
        const blob = await match.blob();
        if (blob && blob.size > 0) {
          const blobUrl = URL.createObjectURL(blob);
          inMemoryAudioBlobCache.set(remoteUrl, blobUrl);
          return blobUrl;
        }
      }
    } catch (_) {}
  }

  // 3. Check IndexedDB storage (offline disk backup)
  try {
    const dbBlob = await getMediaBlobFromLocalDb(remoteUrl);
    if (dbBlob && dbBlob.size > 0) {
      const blobUrl = URL.createObjectURL(dbBlob);
      inMemoryAudioBlobCache.set(remoteUrl, blobUrl);
      return blobUrl;
    }
  } catch (_) {}

  // 4. Not in disk cache: Stream remote URL now & cache in background for future plays
  if (!pendingFetches.has(remoteUrl)) {
    pendingFetches.add(remoteUrl);
    fetch(remoteUrl, { mode: 'cors' })
      .then(async (response) => {
        if (response && response.ok) {
          try {
            // Save to CacheStorage
            if (typeof window !== 'undefined' && 'caches' in window) {
              const cache = await window.caches.open(AUDIO_CACHE_NAME);
              await cache.put(remoteUrl, response.clone());
            }

            // Save to IndexedDB
            const blob = await response.blob();
            if (blob && blob.size > 0) {
              await saveMediaBlobToLocalDb(remoteUrl, blob);
              const blobUrl = URL.createObjectURL(blob);
              inMemoryAudioBlobCache.set(remoteUrl, blobUrl);

              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('pulsechat_audio_cached', {
                  detail: { remoteUrl, blobUrl }
                }));
              }
            }
          } catch (_) {}
        }
      })
      .catch(() => {})
      .finally(() => {
        pendingFetches.delete(remoteUrl);
      });
  }

  return remoteUrl;
}

/**
 * Background preloads audio files into local disk cache (Spotify offline download style).
 */
export function preloadAudioUrls(urls = []) {
  if (!Array.isArray(urls)) return;
  urls.forEach((url) => {
    if (url && typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
      getOrCacheAudioBlobUrl(url).catch(() => {});
    }
  });
}

/**
 * Saves a plaintext media Blob (or Data/Blob URL) directly into device IndexedDB + RAM cache
 * keyed by its remote URL so sender & receiver retain photos/videos/files locally on device
 * even after the temporary pending copy expires on the server/CDN.
 */
export async function cacheMediaBlobLocally(url, blobOrUrl, { encrypted = false } = {}) {
  if (!url || typeof url !== 'string' || !blobOrUrl) return '';
  try {
    let blob = null;
    if (blobOrUrl instanceof Blob) {
      blob = blobOrUrl;
    } else if (typeof blobOrUrl === 'string') {
      const res = await fetch(blobOrUrl);
      if (res.ok) blob = await res.blob();
    }
    if (!blob || blob.size === 0) return '';

    const blobUrl = URL.createObjectURL(blob);
    inMemoryBlobUrlCache.set(url, blobUrl);
    await saveMediaBlobToLocalDb(url, blob);
    if (encrypted) {
      const encKey = `enc_${url}`;
      inMemoryBlobUrlCache.set(encKey, blobUrl);
      await saveMediaBlobToLocalDb(encKey, blob);
    }
    return blobUrl;
  } catch (_) {
    return '';
  }
}

/**
 * Evicts cached media from RAM, CacheStorage, and IndexedDB (e.g. when Dust / View Once burns).
 */
export async function evictCachedMediaUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return;
  const keys = [remoteUrl, `enc_${remoteUrl}`];
  keys.forEach((k) => {
    const existing = inMemoryBlobUrlCache.get(k);
    if (existing && existing.startsWith('blob:')) {
      try { URL.revokeObjectURL(existing); } catch (_) {}
    }
    inMemoryBlobUrlCache.delete(k);
    deleteMediaBlobFromLocalDb(k).catch(() => {});
  });
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(MEDIA_CACHE_NAME);
      await cache.delete(remoteUrl);
    } catch (_) {}
  }
}

/**
 * Downloads (if needed) and saves a plaintext remote media URL into device IndexedDB + CacheStorage.
 * Returns true if durably saved to IndexedDB.
 */
async function downloadAndPersistMediaUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string') return false;
  if (remoteUrl.startsWith('blob:') || (remoteUrl.startsWith('data:') && !remoteUrl.startsWith('data:application/octet-stream'))) {
    return true;
  }
  try {
    const existing = await getMediaBlobFromLocalDb(remoteUrl);
    if (existing && existing.size > 0) {
      if (!inMemoryBlobUrlCache.has(remoteUrl)) {
        inMemoryBlobUrlCache.set(remoteUrl, URL.createObjectURL(existing));
      }
      return true;
    }
    const response = await fetch(remoteUrl, { mode: 'cors' });
    if (!response || !response.ok) return false;
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const cache = await window.caches.open(MEDIA_CACHE_NAME);
        await cache.put(remoteUrl, response.clone());
      } catch (_) {}
    }
    const blob = await response.blob();
    if (blob && blob.size > 0) {
      const saved = await saveMediaBlobToLocalDb(remoteUrl, blob);
      const blobUrl = URL.createObjectURL(blob);
      inMemoryBlobUrlCache.set(remoteUrl, blobUrl);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pulsechat_media_cached', {
          detail: { remoteUrl, blobUrl }
        }));
      }
      return saved;
    }
  } catch (_) {}
  return false;
}

/**
 * Pre-downloads and saves all media attachments of an incoming message to the user's phone (IndexedDB).
 * Returns true once the local device stores the decrypted media safely.
 */
export async function cacheIncomingMessageMedia(msg) {
  if (!msg || msg.type === 'deleted') return false;
  const targets = [];

  if (msg.mediaUrl && typeof msg.mediaUrl === 'string') {
    targets.push({
      url: msg.mediaUrl,
      isEncryptedBlob: Boolean(msg.mediaKey && msg.mediaIv),
      mime: msg.type === 'video' ? 'video/mp4' : (msg.type === 'document' ? 'application/octet-stream' : 'image/jpeg')
    });
  }
  const mediaItemsByUrl = new Map();
  if (Array.isArray(msg.mediaItems)) {
    msg.mediaItems.forEach((item) => {
      if (item?.url && item.mediaKey && item.mediaIv) {
        mediaItemsByUrl.set(item.url, item);
      }
    });
  }
  if (Array.isArray(msg.mediaUrls)) {
    msg.mediaUrls.forEach((u) => {
      if (u && typeof u === 'string' && u !== msg.mediaUrl) {
        const itemEnc = mediaItemsByUrl.get(u);
        targets.push({
          url: u,
          isEncryptedBlob: Boolean(itemEnc || (msg.mediaKey && msg.mediaIv)),
          mediaKey: itemEnc?.mediaKey || msg.mediaKey,
          mediaIv: itemEnc?.mediaIv || msg.mediaIv,
          mime: 'image/jpeg'
        });
      }
    });
  }
  if (msg.audioUrl && typeof msg.audioUrl === 'string') {
    targets.push({
      url: msg.audioUrl,
      isEncryptedBlob: Boolean(msg.mediaKey && msg.mediaIv),
      mediaKey: msg.mediaKey,
      mediaIv: msg.mediaIv,
      mime: 'audio/webm'
    });
  }

  if (targets.length === 0) return true;

  let allOk = true;
  for (const t of targets) {
    if (t.isEncryptedBlob) {
      const targetKey = t.mediaKey || msg.mediaKey;
      const targetIv = t.mediaIv || msg.mediaIv;
      const res = await getOrCacheDecryptedMediaUrl(t.url, targetKey, targetIv, t.mime, { requirePersisted: true });
      if (!res || (!res.startsWith('blob:') && !res.startsWith('data:image/') && !res.startsWith('data:video/') && !res.startsWith('data:audio/'))) {
        allOk = false;
      }
    } else {
      const ok = await downloadAndPersistMediaUrl(t.url);
      if (!ok) allOk = false;
    }
  }
  return allOk;
}

/**
 * Retrieves or decrypts a cached Blob URL for an E2EE encrypted media attachment.
 * Decrypts with AES-256-GCM using mediaKey & mediaIv from the E2EE envelope,
 * and persists the decrypted Blob in device IndexedDB so it stays on the user's phone offline & after server TTL cleanup.
 */
export async function getOrCacheDecryptedMediaUrl(remoteUrl, mediaKey, mediaIv, mimeType = 'image/jpeg') {
  if (!remoteUrl || typeof remoteUrl !== 'string') return '';
  const isPlainDataUri = remoteUrl.startsWith('data:') && !remoteUrl.startsWith('data:application/octet-stream');
  if (isPlainDataUri || remoteUrl.startsWith('blob:')) {
    return remoteUrl;
  }
  if (!mediaKey || !mediaIv) {
    return getCachedMediaUrl(remoteUrl);
  }

  const cacheKey = `enc_${remoteUrl}`;
  if (inMemoryBlobUrlCache.has(cacheKey)) {
    return inMemoryBlobUrlCache.get(cacheKey);
  }

  // Check IndexedDB disk cache on device first (persists across refreshes & offline)
  try {
    const dbBlob = await getMediaBlobFromLocalDb(cacheKey) || await getMediaBlobFromLocalDb(remoteUrl);
    if (dbBlob && dbBlob.size > 0) {
      const blobUrl = URL.createObjectURL(dbBlob);
      inMemoryBlobUrlCache.set(cacheKey, blobUrl);
      inMemoryBlobUrlCache.set(remoteUrl, blobUrl);
      return blobUrl;
    }
  } catch (_) {}

  try {
    const res = await fetch(remoteUrl);
    if (!res.ok) return remoteUrl;
    const ciphertext = await res.arrayBuffer();
    const { decryptAttachmentFile } = await import('./e2eeCrypto');
    const decryptedBuffer = await decryptAttachmentFile(ciphertext, mediaKey, mediaIv);
    const blob = new Blob([decryptedBuffer], { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    inMemoryBlobUrlCache.set(cacheKey, blobUrl);
    inMemoryBlobUrlCache.set(remoteUrl, blobUrl);
    // Persist decrypted media locally in IndexedDB on user's phone
    await saveMediaBlobToLocalDb(cacheKey, blob);
    return blobUrl;
  } catch (err) {
    console.warn('Decryption of attachment failed:', err);
    return remoteUrl;
  }
}
