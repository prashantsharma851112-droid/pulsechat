// push notification utils
import { BACKEND_URL } from './config';
import { isChatMuted } from './securityLock';

// convert base64 to uint8array for vapid key
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// request notification permission
export async function requestNotificationPermission(forcePrompt = false, token = null) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;

  // if already granted
  if (Notification.permission === 'granted') {
    localStorage.setItem('pulsechat_notif_granted', 'true');
    if (token) {
      subscribeUserToPush(token).catch(() => {});
    }
    return true;
  }

  // if denied
  if (Notification.permission === 'denied') {
    return false;
  }

  // if dismissed before
  if (!forcePrompt && localStorage.getItem('pulsechat_notif_dismissed') === 'true') {
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      localStorage.setItem('pulsechat_notif_granted', 'true');
      localStorage.removeItem('pulsechat_notif_dismissed');
      if (token) {
        subscribeUserToPush(token).catch(() => {});
      }
      return true;
    } else if (permission === 'denied') {
      localStorage.setItem('pulsechat_notif_dismissed', 'true');
    }
    return permission === 'granted';
  } catch (err) {
    console.warn('Notification permission request error:', err);
    return false;
  }
}

let cachedVapidKey = null;
let isSubscribing = false;

// subscribe user to web push
export async function subscribeUserToPush(token = null) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') return false;
  if (isSubscribing) return false;

  const authToken = token || localStorage.getItem('pulsechat_token');
  if (!authToken) return false;

  isSubscribing = true;
  try {
    let reg = null;
    try {
      reg = await navigator.serviceWorker.getRegistration();
    } catch (e) {}
    if (!reg) {
      reg = await navigator.serviceWorker.ready;
    }
    if (!reg || !reg.pushManager) return false;

    // fetch vapid public key if not already cached
    let publicKey = cachedVapidKey || localStorage.getItem('pulsechat_vapid_key');
    if (!publicKey) {
      const res = await fetch(`${BACKEND_URL}/api/users/vapid-public-key`);
      if (!res.ok) return false;
      const data = await res.json();
      publicKey = data?.publicKey;
      if (publicKey) {
        cachedVapidKey = publicKey;
        localStorage.setItem('pulsechat_vapid_key', publicKey);
      }
    }
    if (!publicKey) return false;

    // check existing subscription
    let subscription = await reg.pushManager.getSubscription();
    const storedKey = localStorage.getItem('pulsechat_vapid_key');

    if (subscription && storedKey !== publicKey) {
      try {
        await subscription.unsubscribe();
        subscription = null;
      } catch (e) {}
    }

    if (!subscription) {
      const convertedKey = urlBase64ToUint8Array(publicKey);
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey
      });
      localStorage.setItem('pulsechat_vapid_key', publicKey);
    }

    // register push sub with backend
    if (subscription && authToken) {
      const subJson = subscription.toJSON();
      const p256dh = subJson.keys?.p256dh || (subscription.getKey ? btoa(String.fromCharCode.apply(null, new Uint8Array(subscription.getKey('p256dh')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : null);
      const auth = subJson.keys?.auth || (subscription.getKey ? btoa(String.fromCharCode.apply(null, new Uint8Array(subscription.getKey('auth')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : null);

      if (subJson.endpoint && p256dh && auth) {
        await fetch(`${BACKEND_URL}/api/users/push-subscription`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({
            endpoint: subJson.endpoint,
            keys: { p256dh, auth }
          })
        });
        return true;
      }
    }
  } catch (err) {
    console.warn('Push subscription setup failed:', err.message);
  } finally {
    isSubscribing = false;
  }
  return false;
}

// dismiss notification banner
export function dismissNotificationBanner() {
  if (typeof window !== 'undefined') {
    localStorage.setItem('pulsechat_notif_dismissed', 'true');
  }
}

// persist auth session + backend URL to IndexedDB so sw.js can mark chats read when app is closed
export async function saveSwAuthContext(token = null, backendUrl = BACKEND_URL) {
  if (typeof window === 'undefined' || !window.indexedDB) return;
  try {
    await new Promise((resolve) => {
      const req = window.indexedDB.open('pulsechat_sw_meta', 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('auth')) {
          db.createObjectStore('auth', { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => {
        try {
          const db = e.target.result;
          const tx = db.transaction('auth', 'readwrite');
          const store = tx.objectStore('auth');
          if (token) {
            store.put({ id: 'session', token, backendUrl, updatedAt: Date.now() });
          } else {
            store.delete('session');
          }
          tx.oncomplete = () => {
            try { db.close(); } catch (_) {}
            resolve();
          };
          tx.onerror = () => {
            try { db.close(); } catch (_) {}
            resolve();
          };
        } catch (_) {
          resolve();
        }
      };
      req.onerror = () => resolve();
    });
  } catch (_) {}
}

// resolve notification icon URL (convert DiceBear SVG to PNG for Android/Chrome compatibility)
export function resolveNotificationIcon(rawIcon) {
  if (!rawIcon || typeof rawIcon !== 'string') return '/icon-192.png';
  let url = rawIcon.trim();
  if (!url) return '/icon-192.png';
  if (url.startsWith('/') && !url.startsWith('//') && BACKEND_URL && !url.startsWith('/icon-')) {
    url = `${BACKEND_URL.replace(/\/+$/, '')}${url}`;
  }
  if (/^https:\/\/api\.dicebear\.com\/[^/]+\/[^/]+\/svg(\?|$)/i.test(url)) {
    url = url.replace(/\/svg(\?|$)/i, '/png$1');
  }
  return url;
}

// show browser push notification
export async function showPushNotification(title, body, icon = '/icon-192.png', tag = 'pulsechat-msg', data = {}) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (localStorage.getItem('pulsechat_notifications_enabled') === 'false') return;
  if (Notification.permission !== 'granted') return;
  if (data?.chatId && isChatMuted(data.chatId)) return;

  const resolvedIcon = resolveNotificationIcon(icon);
  const notifPayloadData = {
    url: window.location.origin,
    ...data
  };

  try {
    if ('serviceWorker' in navigator) {
      let reg = null;
      try {
        reg = await navigator.serviceWorker.getRegistration();
      } catch (e) {}
      if (!reg) {
        reg = await navigator.serviceWorker.ready;
      }

      if (reg && typeof reg.showNotification === 'function') {
        const notifOpts = {
          body,
          icon: resolvedIcon,
          tag: tag || 'pulsechat-notification',
          renotify: true,
          vibrate: [200, 100, 200],
          data: notifPayloadData
        };
        if (notifPayloadData.chatId && !String(tag || '').startsWith('pc-call-')) {
          notifOpts.actions = [
            { action: 'mark_read', title: '✓ Mark Read' },
            { action: 'reply', type: 'text', title: '↩ Reply', placeholder: 'Type a reply...' }
          ];
        }
        await reg.showNotification(title, notifOpts);
        return;
      }
    }

    const notif = new Notification(title, {
      body,
      icon: resolvedIcon,
      tag: tag || 'pulsechat-notification',
      data: notifPayloadData
    });

    notif.onclick = (e) => {
      e.preventDefault();
      window.focus();
      if (data && (data.chatId || data.senderId)) {
        window.dispatchEvent(new CustomEvent('pulsechat_open_chat', { detail: data }));
      }
      notif.close();
    };
  } catch (err) {
    console.warn('showPushNotification failed:', err);
  }
}
