import React from 'react';

const VIP_BADGE_SVG = `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fff8db"/><stop offset="25%" stop-color="#f59e0b"/><stop offset="55%" stop-color="#d97706"/><stop offset="85%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#ffd700"/></linearGradient><radialGradient id="c" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff"/><stop offset="35%" stop-color="#ffd23f"/><stop offset="70%" stop-color="#f43f5e"/><stop offset="100%" stop-color="#7c3aed"/></radialGradient><linearGradient id="o" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="30%" stop-color="#818cf8"/><stop offset="70%" stop-color="#f43f5e"/><stop offset="100%" stop-color="#fbbf24"/></linearGradient></defs><path d="M14 1L17.5 7.5L24.5 7.5L20.5 13.5L24.5 19.5L17.5 19.5L14 26L10.5 19.5L3.5 19.5L7.5 13.5L3.5 7.5L10.5 7.5Z" fill="url(#o)"/><path d="M14 2.8L16.8 8.4L22.8 8.4L19.2 13.5L22.8 18.6L16.8 18.6L14 24.2L11.2 18.6L5.2 18.6L8.8 13.5L5.2 8.4L11.2 8.4Z" fill="#0c0a1a" stroke="url(#g)" stroke-width="1.2"/><polygon points="14,5 18,13.5 14,22 10,13.5" fill="url(#c)" opacity="0.85"/><path d="M14.8 6.5L10.2 13.2H14.1L12.5 20.5L17.8 12.8H13.6L14.8 6.5Z" fill="#ffffff"/><circle cx="11.5" cy="8.5" r="1.2" fill="#ffffff" opacity="0.9"/><circle cx="18" cy="18" r="0.8" fill="#fbbf24" opacity="0.8"/></svg>`;
const VIP_BADGE_URI = `data:image/svg+xml;utf8,${encodeURIComponent(VIP_BADGE_SVG)}`;

/**
 * PulseVipBadge - Luxury bespoke emblem for PulseChat VIP members.
 * Uses a single cached SVG data URI bitmap across all rows for zero SVG shader/DOM bloat.
 */
export default React.memo(function PulseVipBadge({ size = 18, showLabel = true, className = '' }) {
  return (
    <span
      className={`pulse-vip-emblem ${className}`}
      title="Pulse VIP Resonance — Verified Member"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        verticalAlign: 'middle',
        userSelect: 'none',
        lineHeight: 1
      }}
    >
      <img
        src={VIP_BADGE_URI}
        alt=""
        width={size}
        height={size}
        decoding="async"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          flexShrink: 0,
          display: 'block'
        }}
      />

      {showLabel && (
        <span
          className="pulse-vip-pill-text"
          style={{
            fontSize: '0.66rem',
            fontWeight: 900,
            letterSpacing: '0.06em',
            padding: '2px 7px',
            borderRadius: '999px',
            background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.2), rgba(236, 72, 153, 0.15))',
            border: '1px solid rgba(251, 191, 36, 0.45)',
            boxShadow: '0 0 10px rgba(245, 158, 11, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
            color: '#fbbf24',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            textTransform: 'uppercase'
          }}
        >
          <span
            style={{
              background: 'linear-gradient(90deg, #ffffff 0%, #fde047 40%, #fb923c 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              textShadow: '0 0 8px rgba(251, 191, 36, 0.5)'
            }}
          >
            VIP
          </span>
        </span>
      )}
    </span>
  );
});
