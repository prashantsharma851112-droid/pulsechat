import React, { useState } from 'react';
import { X, Music, Gamepad2, Sparkles, Lock, Paintbrush, Forward, Smile, Phone, Video, Crown, ArrowRight, MapPin, CheckCircle2, SlidersHorizontal, Flame, Radio, Zap } from 'lucide-react';
import PulseVipBadge from './PulseVipBadge';
import { useBackHandler } from '../../utils/backNavigation';

const TOUR_FEATURES = [
  {
    id: 'watch_party',
    title: '🎬 Watch Party Theater & Up-Next Queue',
    badge: 'Everyone',
    badgeColor: '#6366f1',
    location: 'Watch Tab / Chat 2×2 Quick Menu',
    locationArrow: 'Bottom Watch Tab or Chat Header 2×2 Icon',
    description: 'Watch YouTube videos, MP4 links, or Movies from your Phone Gallery together in real-time sync with PiP mode, Up-Next queue & AR Snap reactions.',
    howToUse: 'Open Watch Tab or tap Chat 2×2 icon ➔ Watch Party ➔ Paste/Search YouTube or pick a Gallery video ➔ Tap WhatsApp to invite!'
  },
  {
    id: 'guest_invite',
    title: '🔗 1-Tap Guest Pass Links (WhatsApp Ready)',
    badge: 'Everyone',
    badgeColor: '#10b981',
    location: 'Inside Watch Party & Couple Games Hub',
    locationArrow: 'Room Header ➔ Green WhatsApp Button',
    description: 'Send any Watch Party or Couple Game link on WhatsApp — friends join straight in browser using just a nickname with zero signup needed.',
    howToUse: 'Open Watch Party or Couple Hub ➔ Tap WhatsApp button ➔ Send link to your partner or bestie.'
  },
  {
    id: 'music',
    title: '🎧 Pulse Music & Phone MP3 Player',
    badge: 'Everyone',
    badgeColor: '#22c55e',
    location: 'Top Header Headphones Button',
    locationArrow: 'Home Header ➔ Headphones Icon',
    description: 'Stream Open Audius tracks, Official YouTube full songs, iTunes previews, or your own Phone MP3 files — build playlists & post live Music Notes.',
    howToUse: 'Tap Headphones icon ➔ Search any track or tap 📱 Phone MP3 ➔ Play in background across chats.'
  },
  {
    id: 'couple_games',
    title: '🎮 Couple Hub & Arena Mini-Games',
    badge: 'Everyone',
    badgeColor: '#ec4899',
    location: 'Games Tab',
    locationArrow: 'Bottom Games Tab',
    description: 'Play Couple Island 3D, Maze Quest & Deep Hearts with live voice chat, or compete on leaderboards in Arrow Puzzle, Pulse Runner 3D & Gem Rush Pop.',
    howToUse: 'Open Games Tab ➔ Pick a solo arena game or share a LOVE-XXXX code in Couple Hub!'
  },
  {
    id: 'vibes',
    title: '⚡ 24-Hour Pulse Vibes (Stories) + Video Save',
    badge: 'Everyone',
    badgeColor: '#a855f7',
    location: 'Chats Top Row (+ Post Vibe)',
    locationArrow: 'Chats Top Circle Bar',
    description: 'Share 24h photo/video stories with filters, stickers, draggable text & legal/Phone MP3 songs — and export complete video stories with audio.',
    howToUse: 'Tap + Post Vibe above Chats ➔ Pick media, add filter & music ➔ Share for 24 hours.'
  },
  {
    id: 'calls',
    title: '📞 HD Voice, Video & Group Calls',
    badge: 'Everyone',
    badgeColor: '#10b981',
    location: 'Chat Top Header',
    locationArrow: 'Top Right ➔ Phone / Video Icon',
    description: 'End-to-End Encrypted 1-on-1 audio and video calls plus live Group Voice/Video rooms with lock-screen media controls.',
    howToUse: 'Open any friend or group chat ➔ Tap Phone or Video icon to ring instantly.'
  },
  {
    id: 'privacy_lock',
    title: '🛡️ PIN App Lock, Chat Lock & E2EE Sync',
    badge: 'Everyone',
    badgeColor: '#38bdf8',
    location: 'Settings ➔ Privacy & Security',
    locationArrow: 'Profile ➔ Settings ➔ Privacy & Security',
    description: 'Protect PulseChat or individual chats with a 4-digit PIN, hide read receipts/online status, purge old chats, or transfer E2EE keys via QR.',
    howToUse: 'Open Settings ➔ Privacy & Security to enable App Lock, Unseen Mode, or Auto-Cleanup.'
  },
  {
    id: 'stealth_dust',
    title: '🔒 Stealth Dust, View-Once & Whiteboard',
    badge: 'Everyone',
    badgeColor: '#ef4444',
    location: "Chat Input '+' Attachment Menu",
    locationArrow: "Bottom Left '+' ➔ Dust / Whiteboard",
    description: 'Send self-destructing Stealth Dust notes (5s dissolve), 1-view photos, or live hand-drawn sketches on a collaborative whiteboard.',
    howToUse: "Tap '+' beside message box ➔ Pick Stealth Dust or Whiteboard."
  },
  {
    id: '3d_text',
    title: '⚡ 3D Animated Text & Custom Reactions',
    badge: 'VIP Pro',
    badgeColor: '#6366f1',
    location: "Chat '+' Menu & Message Long-Press",
    locationArrow: "Bottom '+' ➔ 3D Text",
    description: 'Send glowing 3D animated messages with particle bursts, plus customize your 7 favorite quick emoji reactions.',
    howToUse: "Tap '+' ➔ 3D Text, or long-press any message and tap ⚙️ Sliders."
  },
  {
    id: 'vip_crowns',
    title: '👑 Pulse VIP Aura & Leaderboard Crowns',
    badge: 'VIP Pro',
    badgeColor: '#f59e0b',
    location: 'Profile / Settings ➔ Pulse VIP',
    locationArrow: 'Menu ➔ Pulse VIP Pro',
    description: 'Unlock rainbow neon Vibe Auras, #1 King & Silver leaderboard crowns, 4K animated wallpapers, and unlimited daily music listening.',
    howToUse: 'Open Profile or Settings ➔ Pulse VIP to activate Free Trial or Pro perks.'
  }
];

export default function AppFeatureTourModal({ onClose, onOpenPro }) {
  useBackHandler(onClose, true);
  const [filter, setFilter] = useState('all'); // 'all' | 'chat' | 'vip'

  const filtered = TOUR_FEATURES.filter(f => {
    if (filter === 'all') return true;
    if (filter === 'chat') return f.badge === 'Everyone';
    if (filter === 'vip') return f.badge === 'VIP Pro';
    return true;
  });

  return (
    <div className="modal-overlay" style={{ zIndex: 99999 }} onClick={onClose}>
      <div
        className="modal-card modal-responsive"
        style={{
          maxWidth: '540px',
          width: '94vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          borderRadius: '24px',
          overflow: 'hidden',
          background: 'var(--bg-card)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.85)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '18px 22px',
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.18), rgba(245, 158, 11, 0.15))',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, var(--accent), #f59e0b)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.4)'
            }}>
              <Zap size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>Feature Tour Guide</span>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.2)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
                  Visual Guide
                </span>
              </h3>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Couples &amp; Besties Space — Quick guide to every feature
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="icon-btn-ghost"
            style={{ width: '34px', height: '34px', borderRadius: '50%' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Filter Pills */}
        <div style={{
          padding: '10px 18px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          gap: '8px',
          background: 'rgba(0,0,0,0.15)'
        }}>
          {[
            { id: 'all', label: '✨ All Features' },
            { id: 'chat', label: '💬 Chat Tools' },
            { id: 'vip', label: '👑 VIP / Pro' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '0.78rem',
                fontWeight: 700,
                border: filter === tab.id ? '1px solid var(--accent)' : '1px solid var(--border)',
                background: filter === tab.id ? 'var(--accent)' : 'rgba(255,255,255,0.05)',
                color: filter === tab.id ? '#ffffff' : 'var(--text-muted)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Features Scrollable List */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          {filtered.map((item, index) => (
            <div
              key={item.id}
              style={{
                borderRadius: '16px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.09)',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                transition: 'transform 0.15s ease, border-color 0.15s ease'
              }}
            >
              {/* Card Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {item.title}
                </span>
                <span style={{
                  fontSize: '0.66rem',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: item.badge === 'VIP Pro' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                  color: item.badgeColor,
                  border: `1px solid ${item.badgeColor}40`,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  flexShrink: 0
                }}>
                  {item.badge}
                </span>
              </div>

              {/* Location Tag with Arrow */}
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '8px',
                background: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.28)',
                width: 'fit-content',
                fontSize: '0.74rem',
                fontWeight: 700,
                color: '#818cf8'
              }}>
                <MapPin size={12} color="#818cf8" style={{ flexShrink: 0 }} />
                <span>Where:</span>
                <span style={{ color: '#fff' }}>{item.locationArrow}</span>
                <ArrowRight size={12} color="#818cf8" style={{ flexShrink: 0 }} />
              </div>

              {/* Description */}
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                {item.description}
              </p>

              {/* How to use */}
              <div style={{
                fontSize: '0.74rem',
                color: 'var(--text-main)',
                background: 'rgba(0,0,0,0.22)',
                padding: '6px 10px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <span style={{ color: 'var(--accent)', fontWeight: 700 }}>Quick Guide:</span>
                <span>{item.howToUse}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{
          padding: '14px 20px',
          borderTop: '1px solid var(--border)',
          background: 'rgba(0,0,0,0.25)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px'
        }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onOpenPro) onOpenPro();
            }}
            className="btn-secondary"
            style={{
              padding: '8px 16px',
              borderRadius: '12px',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: '#f59e0b',
              borderColor: 'rgba(245, 158, 11, 0.4)'
            }}
          >
            <Crown size={15} color="#f59e0b" />
            <span>View VIP Benefits</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="btn-primary"
            style={{
              padding: '8px 20px',
              borderRadius: '12px',
              fontSize: '0.84rem',
              fontWeight: 700,
              boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)'
            }}
          >
            Got It! Start Chatting
          </button>
        </div>
      </div>
    </div>
  );
}
