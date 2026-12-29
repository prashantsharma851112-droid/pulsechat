import React, { useState, useEffect } from 'react';
import { Download, Share, PlusSquare, X, Smartphone, CheckCircle2, Compass } from 'lucide-react';
import {
  getPwaInstallEnvironment,
  isInstallBannerDismissed,
  dismissInstallBanner,
  openInstallAppFlow,
  triggerNativePwaInstall
} from '../../utils/pwaInstall';
import { useBackHandler } from '../../utils/backNavigation';

export function InstallAppButton({ compact = false, style = {} }) {
  const [env, setEnv] = useState(() => getPwaInstallEnvironment());

  useEffect(() => {
    const sync = () => setEnv(getPwaInstallEnvironment());
    window.addEventListener('pulsechat_pwa_install_changed', sync);
    return () => window.removeEventListener('pulsechat_pwa_install_changed', sync);
  }, []);

  if (env.isStandalone) return null;

  return (
    <button
      type="button"
      onClick={openInstallAppFlow}
      className="interactive-tap"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: compact ? '6px 12px' : '9px 14px',
        borderRadius: '999px',
        border: '1px solid rgba(99, 102, 241, 0.45)',
        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.22), rgba(168, 85, 247, 0.22))',
        color: '#e0e7ff',
        fontSize: compact ? '0.74rem' : '0.8rem',
        fontWeight: 800,
        cursor: 'pointer',
        ...style
      }}
    >
      <Download size={compact ? 13 : 15} color="#818cf8" />
      <span>{env.isIOS ? 'Install on iPhone' : 'Install PulseChat App'}</span>
    </button>
  );
}

export function InstallAppPromptController() {
  const [env, setEnv] = useState(() => getPwaInstallEnvironment());
  const [dismissed, setDismissed] = useState(() => isInstallBannerDismissed());
  const [showGuideModal, setShowGuideModal] = useState(false);

  useBackHandler(() => setShowGuideModal(false), showGuideModal);

  useEffect(() => {
    const sync = () => {
      setEnv(getPwaInstallEnvironment());
      setDismissed(isInstallBannerDismissed());
    };
    const openGuide = () => {
      setEnv(getPwaInstallEnvironment());
      setShowGuideModal(true);
    };
    window.addEventListener('pulsechat_pwa_install_changed', sync);
    window.addEventListener('pulsechat_open_install_guide', openGuide);
    return () => {
      window.removeEventListener('pulsechat_pwa_install_changed', sync);
      window.removeEventListener('pulsechat_open_install_guide', openGuide);
    };
  }, []);

  // Show slim non-intrusive install strip only on iPhone or installable mobile Chrome when not dismissed
  const shouldShowFloatingStrip =
    !env.isStandalone &&
    !dismissed &&
    !showGuideModal &&
    (env.isIOS || (env.isAndroid && env.canNativePrompt));

  return (
    <>
      {shouldShowFloatingStrip && (
        <div
          style={{
            position: 'fixed',
            top: 'max(8px, env(safe-area-inset-top, 8px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 99980,
            maxWidth: '94vw',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1px solid rgba(99, 102, 241, 0.5)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            borderRadius: '999px',
            padding: '5px 8px 5px 10px',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.6)'
          }}
        >
          <img
            src="/apple-touch-icon.png"
            alt="PulseChat"
            style={{ width: '24px', height: '24px', borderRadius: '7px', flexShrink: 0 }}
          />
          <button
            type="button"
            onClick={openInstallAppFlow}
            style={{
              background: 'none',
              border: 'none',
              color: '#f8fafc',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              whiteSpace: 'nowrap'
            }}
          >
            <span>{env.isIOS ? 'Install PulseChat on iPhone' : 'Install PulseChat App'}</span>
            <span style={{
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 800
            }}>
              Get App
            </span>
          </button>
          <button
            type="button"
            aria-label="Dismiss install banner"
            onClick={() => {
              dismissInstallBanner(7);
              setDismissed(true);
            }}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              color: '#94a3b8',
              width: '22px',
              height: '22px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {showGuideModal && (
        <div
          className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.82)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              background: '#0f172a',
              border: '1px solid rgba(99, 102, 241, 0.45)',
              borderRadius: '22px',
              padding: '20px',
              color: '#f8fafc',
              boxShadow: '0 24px 60px rgba(0,0,0,0.75)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img
                  src="/apple-touch-icon.png"
                  alt="PulseChat"
                  style={{ width: '44px', height: '44px', borderRadius: '12px' }}
                />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                    Install PulseChat
                  </h3>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Full-screen App • Home Screen Icon • Push Alerts
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: 'none',
                  color: '#cbd5e1',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={17} />
              </button>
            </div>

            {env.isIOS ? (
              env.isIOSInApp ? (
                <div style={{
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  borderRadius: '14px',
                  padding: '14px',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  color: '#fde68a'
                }}>
                  <div style={{ fontWeight: 800, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Compass size={16} /> Open in Safari First
                  </div>
                  WhatsApp / Instagram in-app browsers block iPhone Home Screen install.
                  <br />
                  Tap the <strong>Safari compass / ⋯ menu</strong> at the corner and choose <strong>"Open in Safari"</strong>, then tap <strong>Share → Add to Home Screen</strong>!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '14px',
                    padding: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: 'rgba(56, 189, 248, 0.16)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <Share size={18} color="#38bdf8" />
                    </div>
                    <div style={{ fontSize: '0.83rem', lineHeight: 1.4 }}>
                      <strong>1. Tap the Share button</strong>
                      <div style={{ color: '#94a3b8', fontSize: '0.76rem' }}>
                        {env.isIOSChrome
                          ? 'Tap the Share icon at the top-right address bar in Chrome (or open this link in Safari).'
                          : 'Look at the bottom Safari toolbar (or top-right on iPad) for the square with up-arrow icon.'}
                      </div>
                    </div>
                  </div>

                  <div style={{
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '14px',
                    padding: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.16)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <PlusSquare size={18} color="#10b981" />
                    </div>
                    <div style={{ fontSize: '0.83rem', lineHeight: 1.4 }}>
                      <strong>2. Tap "Add to Home Screen" → Add</strong>
                      <div style={{ color: '#94a3b8', fontSize: '0.76rem' }}>
                        PulseChat installs right on your iPhone Home Screen and runs full-screen with push notifications!
                      </div>
                    </div>
                  </div>
                </div>
              )
            ) : env.canNativePrompt ? (
              <button
                type="button"
                onClick={async () => {
                  const res = await triggerNativePwaInstall();
                  if (res?.outcome === 'accepted') setShowGuideModal(false);
                }}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <Download size={18} />
                <span>Install Now</span>
              </button>
            ) : (
              <div style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '14px',
                padding: '12px',
                fontSize: '0.82rem',
                lineHeight: 1.5,
                color: '#cbd5e1',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px'
              }}>
                <Smartphone size={18} color="#818cf8" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  Open your browser menu (<strong>⋮</strong> or <strong>Share</strong>) and tap <strong>"Add to Home screen"</strong> / <strong>"Install app"</strong> to download PulseChat cleanly to your device.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              style={{
                width: '100%',
                padding: '9px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.05)',
                color: '#cbd5e1',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <CheckCircle2 size={15} color="#10b981" /> Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
