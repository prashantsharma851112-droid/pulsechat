import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Lock, X, MessageSquareText, Paperclip, PhoneCall, ShieldCheck } from 'lucide-react';
import { useBackHandler } from '../../utils/backNavigation';

/**
 * WhatsApp-style End-to-End Encrypted chat notice banner & interactive "Your chat is private" sheet.
 * Placed at the top of every conversation's message stream.
 */
const ChatE2eeNotice = React.memo(function ChatE2eeNotice({
  isGroup = false,
  isSelfChat = false,
  partnerName = ''
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [showTechDetails, setShowTechDetails] = useState(false);

  useBackHandler(() => {
    setShowDetails(false);
    setShowTechDetails(false);
  }, showDetails);

  useEffect(() => {
    if (!showDetails) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowDetails(false);
        setShowTechDetails(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDetails]);

  const bannerText = isSelfChat
    ? 'Messages to yourself are end-to-end encrypted. No one else, not even PulseChat, can read, listen to, or share them.'
    : (isGroup
      ? 'Messages and calls in this group are end-to-end encrypted. No one outside of this group, not even PulseChat, can read, listen to, or share them.'
      : 'Messages and calls are end-to-end encrypted. No one outside of this chat, not even PulseChat, can read, listen to, or share them.');

  const detailSubtitle = isSelfChat
    ? 'End-to-end encryption keeps the personal messages that you send to yourself private. No one else, not even PulseChat, can read, listen to, or share them. This includes your:'
    : (isGroup
      ? `End-to-end encryption keeps messages, media, and calls in ${partnerName || 'this group'} private between group members, with local device storage and auto-expiring delivery queues. This includes your:`
      : `End-to-end encryption keeps your personal messages and calls with ${partnerName || 'this contact'} private. No one else, not even PulseChat, can read, listen to, or share them. This includes your:`);

  return (
    <>
      {/* Top-of-chat WhatsApp-style E2EE Notice Banner */}
      <div style={{ display: 'flex', justifyContent: 'center', margin: '4px auto 10px auto', width: '100%', padding: '0 8px', boxSizing: 'border-box' }}>
        <button
          type="button"
          onClick={() => {
            setShowTechDetails(false);
            setShowDetails(true);
          }}
          style={{
            background: 'rgba(17, 27, 33, 0.84)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            border: '1px solid rgba(245, 196, 81, 0.16)',
            borderRadius: '12px',
            padding: '9px 14px',
            maxWidth: '390px',
            width: 'fit-content',
            color: '#f5c451',
            fontSize: '0.76rem',
            lineHeight: 1.45,
            textAlign: 'center',
            cursor: 'pointer',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.28)',
            transition: 'transform 0.14s ease, background 0.14s ease'
          }}
        >
          <Lock
            size={12}
            style={{
              display: 'inline',
              verticalAlign: '-1.5px',
              marginRight: '5px',
              color: '#f5c451'
            }}
          />
          <span>{bannerText} </span>
          <span style={{ fontWeight: 700, textDecoration: 'none', color: '#ffd86b' }}>
            Learn more
          </span>
        </button>
      </div>

      {/* Bottom Sheet / Modal Detail View (WhatsApp "Your chat is private") */}
      {showDetails && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => {
            setShowDetails(false);
            setShowTechDetails(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.68)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            padding: '0'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              background: '#111b21',
              borderTopLeftRadius: '26px',
              borderTopRightRadius: '26px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderBottom: 'none',
              padding: '12px 24px calc(24px + env(safe-area-inset-bottom, 0px)) 24px',
              color: '#e9edef',
              boxShadow: '0 -12px 40px rgba(0, 0, 0, 0.75)',
              position: 'relative',
              animation: 'pulseModalPop 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              maxHeight: '88vh',
              overflowY: 'auto'
            }}
          >
            {/* Top Drag Handle */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
              <div style={{ width: '38px', height: '4px', borderRadius: '2px', background: 'rgba(255, 255, 255, 0.24)' }} />
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                setShowDetails(false);
                setShowTechDetails(false);
              }}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: '18px',
                left: '18px',
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#aebac1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            {/* Green Vault + White Padlock Illustration (Matching Screenshot) */}
            <div style={{ display: 'flex', justifyContent: 'center', margin: '18px 0 14px 0' }}>
              <svg width="96" height="74" viewBox="0 0 96 74" fill="none" xmlns="http://www.w3.org/2000/svg">
                {/* Green Vault Body */}
                <rect x="8" y="8" width="66" height="56" rx="10" fill="#25D366" />
                <rect x="13" y="13" width="56" height="46" rx="6" fill="#1FA855" />
                {/* Vault Hinges */}
                <rect x="4" y="16" width="6" height="10" rx="2" fill="#128C7E" />
                <rect x="4" y="46" width="6" height="10" rx="2" fill="#128C7E" />
                {/* Vault Feet */}
                <rect x="15" y="64" width="10" height="5" rx="2" fill="#128C7E" />
                <rect x="57" y="64" width="10" height="5" rx="2" fill="#128C7E" />
                {/* Vault Dial */}
                <circle cx="38" cy="36" r="14" fill="#25D366" stroke="#0B141A" strokeWidth="2.5" />
                <circle cx="38" cy="36" r="6" fill="#0B141A" />
                <path d="M38 22V26M38 46V50M24 36H28M48 36H52" stroke="#0B141A" strokeWidth="2.2" strokeLinecap="round" />
                {/* White Padlock Overlapping Right */}
                <path
                  d="M60 32V25C60 18.925 64.925 14 71 14C77.075 14 82 18.925 82 25V32"
                  stroke="#F7F8FA"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <rect x="55" y="31" width="32" height="28" rx="7" fill="#F7F8FA" stroke="#0B141A" strokeWidth="2" />
                <circle cx="71" cy="43" r="3.5" fill="#0B141A" />
                <path d="M71 45V51" stroke="#0B141A" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </div>

            {/* Title */}
            <h2 style={{
              margin: '0 0 10px 0',
              textAlign: 'center',
              fontSize: '1.32rem',
              fontWeight: 700,
              color: '#ffffff',
              letterSpacing: '-0.01em'
            }}>
              Your chat is private
            </h2>

            {/* Description */}
            <p style={{
              margin: '0 0 20px 0',
              textAlign: 'center',
              fontSize: '0.88rem',
              lineHeight: 1.5,
              color: '#9aa5b1'
            }}>
              {detailSubtitle}
            </p>

            {/* Encrypted Items List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '22px', padding: '0 4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: '#d1d7db', fontSize: '0.9rem' }}>
                <MessageSquareText size={19} color="#8696a0" style={{ flexShrink: 0 }} />
                <span>Text and voice messages</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: '#d1d7db', fontSize: '0.9rem' }}>
                <Paperclip size={19} color="#8696a0" style={{ flexShrink: 0 }} />
                <span>Photos, videos and documents</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: '#d1d7db', fontSize: '0.9rem' }}>
                <PhoneCall size={19} color="#8696a0" style={{ flexShrink: 0 }} />
                <span>Voice and video calls</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: '#d1d7db', fontSize: '0.9rem' }}>
                <ShieldCheck size={19} color="#25D366" style={{ flexShrink: 0 }} />
                <span>Stored only on your phone (zero permanent server storage)</span>
              </div>
            </div>

            {/* Technical Details (Expanded when clicking Learn more) */}
            {showTechDetails && (
              <div style={{
                marginBottom: '18px',
                padding: '12px 14px',
                borderRadius: '14px',
                background: 'rgba(37, 211, 102, 0.08)',
                border: '1px solid rgba(37, 211, 102, 0.28)',
                fontSize: '0.8rem',
                lineHeight: 1.5,
                color: '#cbd5e1'
              }}>
                <strong style={{ color: '#25D366', display: 'block', marginBottom: '4px' }}>
                  PulseChat Privacy Architecture
                </strong>
                • Messages and attachments (photos, videos, files, voice) are encrypted on your device using{' '}
                <strong>ECDH P-256 + HKDF + AES-256-GCM</strong>.<br />
                • Delivered messages and media stay inside your phone&apos;s local IndexedDB storage and are purged from the delivery queue automatically (or after queue TTL expiry).
              </div>
            )}

            {/* Green Primary Pill Button */}
            <button
              type="button"
              onClick={() => {
                if (!showTechDetails) {
                  setShowTechDetails(true);
                } else {
                  setShowDetails(false);
                  setShowTechDetails(false);
                }
              }}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '24px',
                border: 'none',
                background: '#25D366',
                color: '#0b141a',
                fontSize: '0.94rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 16px rgba(37, 211, 102, 0.3)',
                transition: 'transform 0.12s ease'
              }}
            >
              {showTechDetails ? 'Got it' : 'Learn more'}
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
});

export default ChatE2eeNotice;
