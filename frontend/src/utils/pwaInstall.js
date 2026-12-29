// Unified PWA Install & iOS Viewport Helper (Android/Desktop Chrome native prompt + iOS Add to Home Screen)

let deferredInstallPrompt = null;
const INSTALL_DISMISSED_KEY = 'pulsechat_pwa_banner_dismissed_until';

function notifyInstallListeners() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pulsechat_pwa_install_changed'));
  }
}

export function getPwaInstallEnvironment() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isStandalone: false,
      isCapacitor: false,
      isIOS: false,
      isIOSSafari: false,
      isIOSChrome: false,
      isIOSInApp: false,
      isAndroid: false,
      canNativePrompt: false,
      isInstallableBrowser: false
    };
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  const isCapacitor = Boolean(
    window.Capacitor?.isNativePlatform?.() ||
    window.location.protocol === 'capacitor:'
  );
  const isStandalone = Boolean(
    isCapacitor ||
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );

  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isIOSInApp = isIOS && /Instagram|FBAN|FBAV|WhatsApp|Snapchat|Line|MicroMessenger/i.test(ua);
  const isIOSChrome = isIOS && /CriOS/i.test(ua);
  const isIOSSafari = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA/i.test(ua) && !isIOSInApp;
  const isAndroid = /Android/i.test(ua);

  return {
    isStandalone,
    isCapacitor,
    isIOS,
    isIOSSafari,
    isIOSChrome,
    isIOSInApp,
    isAndroid,
    canNativePrompt: Boolean(deferredInstallPrompt),
    isInstallableBrowser: !isStandalone && (Boolean(deferredInstallPrompt) || isIOS || isAndroid)
  };
}

export function isInstallBannerDismissed() {
  try {
    const until = Number(localStorage.getItem(INSTALL_DISMISSED_KEY) || 0);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

export function dismissInstallBanner(days = 7) {
  try {
    localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now() + days * 24 * 60 * 60 * 1000));
    notifyInstallListeners();
  } catch {}
}

export async function triggerNativePwaInstall() {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  try {
    deferredInstallPrompt.prompt();
    const choiceResult = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    notifyInstallListeners();
    return choiceResult || { outcome: 'dismissed' };
  } catch {
    return { outcome: 'error' };
  }
}

export async function openInstallAppFlow() {
  const env = getPwaInstallEnvironment();
  if (env.isStandalone) return;
  if (env.canNativePrompt) {
    const choice = await triggerNativePwaInstall();
    if (choice?.outcome === 'accepted') return;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pulsechat_open_install_guide'));
  }
}

export function initPwaInstallListener() {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyInstallListeners();
  });
}

/**
 * Keeps CSS --app-height synced with window.visualViewport on iOS Safari & Chrome
 * so the keyboard never pushes headers offscreen or clips chat inputs.
 */
export function initVisualViewportSync() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  let rafId = null;
  const updateHeight = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      const vv = window.visualViewport;
      const height = vv ? Math.round(vv.height) : window.innerHeight;
      if (height > 200) {
        document.documentElement.style.setProperty('--app-height', `${height}px`);
      }
    });
  };

  updateHeight();

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateHeight, { passive: true });
    window.visualViewport.addEventListener('scroll', updateHeight, { passive: true });
  }
  window.addEventListener('resize', updateHeight, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(updateHeight, 150), { passive: true });

  // Prevent iOS Safari from staying scrolled horizontally/vertically after dismissing keyboard
  document.addEventListener('focusout', () => {
    if (/iPad|iPhone|iPod/i.test(navigator.userAgent || '')) {
      setTimeout(() => {
        window.scrollTo(0, 0);
        updateHeight();
      }, 60);
    }
  }, { passive: true });
}
