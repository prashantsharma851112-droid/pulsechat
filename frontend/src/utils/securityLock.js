// PulseChat Security Lock & Chat Preferences Helper
// Manages App Lock, Chat Lock, PIN authentication, and Chat Notification Mute list
// Uses lightweight in-memory caches synced with localStorage to avoid JSON.parse per row during scroll/render.

const _jsonArrayCache = new Map(); // storageKey -> { raw, array, set }

function _readCachedList(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey) || '';
    const hit = _jsonArrayCache.get(storageKey);
    if (hit && hit.raw === raw) {
      return hit;
    }
    const parsed = raw ? JSON.parse(raw) : [];
    const array = Array.isArray(parsed) ? parsed : [];
    const entry = { raw, array, set: new Set(array) };
    _jsonArrayCache.set(storageKey, entry);
    return entry;
  } catch (e) {
    return { raw: '', array: [], set: new Set() };
  }
}

function _invalidateCachedList(storageKey) {
  _jsonArrayCache.delete(storageKey);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e || !e.key) {
      _jsonArrayCache.clear();
    } else if (
      e.key === 'pulsechat_locked_chats' ||
      e.key === 'pulsechat_hidden_locked_chats' ||
      e.key === 'pulsechat_muted_chats' ||
      e.key.startsWith('pulsechat_archived_chats_')
    ) {
      _jsonArrayCache.delete(e.key);
    }
  });
}

export function getSecurityPin() {
  try {
    return localStorage.getItem('pulsechat_security_pin') || '';
  } catch (e) {
    return '';
  }
}

export function setSecurityPin(pin) {
  try {
    localStorage.setItem('pulsechat_security_pin', String(pin).trim());
    window.dispatchEvent(new CustomEvent('pulsechat_security_pin_changed'));
    return true;
  } catch (e) {
    return false;
  }
}

export function verifySecurityPin(pin) {
  const saved = getSecurityPin();
  if (!saved) return false;
  return String(pin).trim() === saved;
}

// App Lock
export function isAppLockEnabled() {
  try {
    return localStorage.getItem('pulsechat_app_lock_enabled') === 'true' && Boolean(getSecurityPin());
  } catch (e) {
    return false;
  }
}

export function setAppLockEnabled(enabled) {
  try {
    localStorage.setItem('pulsechat_app_lock_enabled', enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('pulsechat_app_lock_changed', { detail: { enabled: !!enabled } }));
  } catch (e) {}
}

// Chat Lock (per-chat)
export function getLockedChats() {
  return _readCachedList('pulsechat_locked_chats').array;
}

export function isChatLocked(chatId) {
  if (!chatId) return false;
  const { set } = _readCachedList('pulsechat_locked_chats');
  if (set.size === 0) return false;
  if (set.has(chatId)) return true;
  if (chatId.includes('_')) {
    return set.has(chatId.split('_').sort().join('_'));
  }
  return false;
}

export function setChatLocked(chatId, locked) {
  if (!chatId) return;
  try {
    const list = getLockedChats();
    const canonical = chatId.includes('_') ? chatId.split('_').sort().join('_') : chatId;
    let nextList;
    if (locked) {
      const set = new Set([...list, chatId, canonical]);
      nextList = Array.from(set);
    } else {
      nextList = list.filter(id => id !== chatId && id !== canonical);
      setChatHidden(chatId, false);
    }
    localStorage.setItem('pulsechat_locked_chats', JSON.stringify(nextList));
    _invalidateCachedList('pulsechat_locked_chats');
    window.dispatchEvent(new CustomEvent('pulsechat_chat_lock_updated', { detail: { chatId, locked: !!locked } }));
  } catch (e) {}
}

// Hidden Locked Chats (Secret Mode: locked chat hidden from recent list, revealed when searched in search bar)
export function getHiddenLockedChats() {
  return _readCachedList('pulsechat_hidden_locked_chats').array;
}

export function isChatHidden(chatId) {
  if (!chatId) return false;
  if (!isChatLocked(chatId)) return false;
  const { set } = _readCachedList('pulsechat_hidden_locked_chats');
  if (set.size === 0) return false;
  if (set.has(chatId)) return true;
  if (chatId.includes('_')) {
    return set.has(chatId.split('_').sort().join('_'));
  }
  return false;
}

export function setChatHidden(chatId, hidden) {
  if (!chatId) return;
  try {
    const list = getHiddenLockedChats();
    const canonical = chatId.includes('_') ? chatId.split('_').sort().join('_') : chatId;
    let nextList;
    if (hidden) {
      const set = new Set([...list, chatId, canonical]);
      nextList = Array.from(set);
    } else {
      nextList = list.filter(id => id !== chatId && id !== canonical);
    }
    localStorage.setItem('pulsechat_hidden_locked_chats', JSON.stringify(nextList));
    _invalidateCachedList('pulsechat_hidden_locked_chats');
    window.dispatchEvent(new CustomEvent('pulsechat_chat_lock_updated', { detail: { chatId, hidden: !!hidden } }));
  } catch (e) {}
}

// Chat Notifications Mute
export function getMutedChats() {
  return _readCachedList('pulsechat_muted_chats').array;
}

export function isChatMuted(chatId) {
  if (!chatId) return false;
  const { set } = _readCachedList('pulsechat_muted_chats');
  if (set.size === 0) return false;
  if (set.has(chatId)) return true;
  if (chatId.includes('_')) {
    return set.has(chatId.split('_').sort().join('_'));
  }
  return false;
}

export function setChatMuted(chatId, muted) {
  if (!chatId) return;
  try {
    const list = getMutedChats();
    const canonical = chatId.includes('_') ? chatId.split('_').sort().join('_') : chatId;
    let nextList;
    if (muted) {
      const set = new Set([...list, chatId, canonical]);
      nextList = Array.from(set);
    } else {
      nextList = list.filter(id => id !== chatId && id !== canonical);
    }
    localStorage.setItem('pulsechat_muted_chats', JSON.stringify(nextList));
    _invalidateCachedList('pulsechat_muted_chats');
    window.dispatchEvent(new CustomEvent('pulsechat_muted_chats_updated', { detail: { chatId, muted: !!muted } }));
  } catch (e) {}
}

// Chat Archive (WhatsApp Style)
const _archivedParsedCache = new Map(); // storageKey -> { raw, array, set }

export function getArchivedChats(userId) {
  const storageKey = `pulsechat_archived_chats_${userId || 'default'}`;
  try {
    const raw = localStorage.getItem(storageKey) || '';
    const hit = _archivedParsedCache.get(storageKey);
    if (hit && hit.raw === raw) return hit.array;
    if (!raw) {
      const empty = { raw: '', array: [], set: new Set() };
      _archivedParsedCache.set(storageKey, empty);
      return empty.array;
    }
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];

    // Deduplicate: Map each ID to its canonical conversation partner / target
    const uniqueChats = new Set();
    list.forEach(id => {
      if (!id || typeof id !== 'string') return;
      if (id.includes('_') && userId) {
        const parts = id.split('_');
        if (parts.length === 2 && parts.includes(userId)) {
          const partnerId = parts[0] === userId ? parts[1] : parts[0];
          uniqueChats.add(partnerId);
          return;
        }
      }
      uniqueChats.add(id);
    });
    const array = Array.from(uniqueChats);
    _archivedParsedCache.set(storageKey, { raw, array, set: uniqueChats });
    return array;
  } catch (e) {
    return [];
  }
}

export function isChatArchived(userId, chatId) {
  if (!chatId) return false;
  const storageKey = `pulsechat_archived_chats_${userId || 'default'}`;
  getArchivedChats(userId);
  const entry = _archivedParsedCache.get(storageKey);
  if (!entry || entry.set.size === 0) return false;
  let target = chatId;
  if (chatId.includes('_') && userId) {
    const parts = chatId.split('_');
    if (parts.length === 2 && parts.includes(userId)) {
      target = parts[0] === userId ? parts[1] : parts[0];
    }
  }
  const composite = (!chatId.includes('_') && userId) ? [userId, chatId].sort().join('_') : null;
  return entry.set.has(target) || entry.set.has(chatId) || (composite ? entry.set.has(composite) : false);
}

export function setChatArchived(userId, chatId, archived) {
  if (!chatId) return;
  try {
    let target = chatId;
    if (chatId.includes('_') && userId) {
      const parts = chatId.split('_');
      if (parts.length === 2 && parts.includes(userId)) {
        target = parts[0] === userId ? parts[1] : parts[0];
      }
    }
    const current = getArchivedChats(userId);
    let nextList;
    if (archived) {
      const set = new Set(current);
      set.add(target);
      nextList = Array.from(set);
    } else {
      const composite = (userId && !target.includes('_')) ? [userId, target].sort().join('_') : null;
      const idsToRemove = new Set([chatId, target]);
      if (composite) idsToRemove.add(composite);
      if (chatId.includes('_')) {
        chatId.split('_').forEach(id => idsToRemove.add(id));
      }
      nextList = current.filter(id => !idsToRemove.has(id));
    }
    const storageKey = `pulsechat_archived_chats_${userId || 'default'}`;
    localStorage.setItem(storageKey, JSON.stringify(nextList));
    _archivedParsedCache.delete(storageKey);
    window.dispatchEvent(new CustomEvent('pulsechat_archived_chats_updated', { detail: { chatId, target, archived: !!archived } }));
  } catch (e) {}
}

const BIOMETRIC_ENABLED_KEY = 'pulsechat_biometric_enabled';
const BIOMETRIC_CRED_ID_KEY = 'pulsechat_biometric_cred_id';
const BIOMETRIC_USER_ID_KEY = 'pulsechat_biometric_user_id';

function base64UrlEncode(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const base64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isBiometricSupported() {
  try {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    if (window.isSecureContext === false) return false;
    return (
      typeof window.PublicKeyCredential !== 'undefined' &&
      typeof navigator.credentials?.create === 'function' &&
      typeof navigator.credentials?.get === 'function'
    );
  } catch {
    return false;
  }
}

export function getBiometricCredentialId() {
  try {
    return localStorage.getItem(BIOMETRIC_CRED_ID_KEY) || '';
  } catch {
    return '';
  }
}

export function isBiometricEnabled() {
  try {
    return (
      isBiometricSupported() &&
      localStorage.getItem(BIOMETRIC_ENABLED_KEY) === 'true' &&
      Boolean(getBiometricCredentialId())
    );
  } catch {
    return false;
  }
}

export function disableBiometricUnlock() {
  try {
    localStorage.setItem(BIOMETRIC_ENABLED_KEY, 'false');
    localStorage.removeItem(BIOMETRIC_CRED_ID_KEY);
    window.dispatchEvent(new CustomEvent('pulsechat_biometric_changed', { detail: { enabled: false } }));
  } catch {}
}

export async function registerBiometricCredential(userLabel = 'PulseChat User') {
  if (!isBiometricSupported()) {
    return { ok: false, error: 'NOT_SUPPORTED', message: 'Biometric unlock is not supported on this device or connection.' };
  }
  try {
    let userHandleB64 = '';
    try {
      userHandleB64 = localStorage.getItem(BIOMETRIC_USER_ID_KEY) || '';
    } catch {}
    let userHandleBytes;
    if (userHandleB64) {
      userHandleBytes = base64UrlDecode(userHandleB64);
    } else {
      userHandleBytes = new Uint8Array(16);
      window.crypto.getRandomValues(userHandleBytes);
      try {
        localStorage.setItem(BIOMETRIC_USER_ID_KEY, base64UrlEncode(userHandleBytes));
      } catch {}
    }

    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    const label = String(userLabel || 'PulseChat User').slice(0, 64);

    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'PulseChat' },
        user: {
          id: userHandleBytes,
          name: label,
          displayName: label
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 60000,
        attestation: 'none'
      }
    });

    if (!credential || !credential.rawId) {
      return { ok: false, error: 'EMPTY_CREDENTIAL', message: 'Could not register biometric credential.' };
    }

    const credId = base64UrlEncode(credential.rawId);
    localStorage.setItem(BIOMETRIC_CRED_ID_KEY, credId);
    localStorage.setItem(BIOMETRIC_ENABLED_KEY, 'true');
    window.dispatchEvent(new CustomEvent('pulsechat_biometric_changed', { detail: { enabled: true } }));
    return { ok: true, credentialId: credId };
  } catch (err) {
    const errName = err?.name || 'BIOMETRIC_ERROR';
    let message = 'Biometric setup failed. Ensure screen lock / fingerprint is set on this device.';
    if (errName === 'NotAllowedError' || errName === 'AbortError') {
      message = 'Biometric prompt was cancelled or timed out.';
    } else if (errName === 'NotSupportedError' || errName === 'SecurityError') {
      message = 'Device biometric authenticator unavailable in this browser/WebView.';
    }
    return { ok: false, error: errName, message };
  }
}

export async function verifyBiometricCredential() {
  if (!isBiometricEnabled()) {
    return { ok: false, error: 'NOT_ENABLED' };
  }
  try {
    const credId = getBiometricCredentialId();
    const rawId = base64UrlDecode(credId);
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: rawId,
            type: 'public-key',
            transports: ['internal', 'hybrid']
          }
        ],
        userVerification: 'required',
        timeout: 60000
      }
    });

    if (!assertion || !assertion.rawId) {
      return { ok: false, error: 'VERIFICATION_FAILED' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.name || 'BIOMETRIC_FAILED' };
  }
}
