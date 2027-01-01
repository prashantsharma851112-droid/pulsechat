import React, { useState, useContext, useEffect, useCallback, useMemo, useRef, useDeferredValue, startTransition } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { ThemeContext } from '../../context/ThemeContext';
import { Search, Settings, User, LogOut, Users, CheckCircle2, Plus, EyeOff, ShieldAlert, Bell, WifiOff, RotateCw, UserPlus, UserCheck, MessageCircle, Clock, Check, CheckCheck, Sparkles, Crown, Zap, MoreVertical, ArrowRightLeft, Trash2, Compass, Edit3, Pin, Music, Disc, Play, Pause, Headphones, ArrowLeft, Archive, ArchiveRestore, BellOff, Lock, Info, Camera, ChevronDown, X, Heart } from 'lucide-react';
import FriendsTab from './FriendsTab';
import { useBackHandler, primeBackHistory } from '../../utils/backNavigation';
import PulseVipBadge from '../common/PulseVipBadge';
import PulseVibesBar from '../vibes/PulseVibesBar';
import VibeAuraRing, { resolveUserAura, getProAuraRingClass } from '../common/VibeAuraRing';
import { Gamepad2, Tv, LifeBuoy } from 'lucide-react';
import { useAppMusic } from '../../context/AppMusicContext';
import { playSound } from '../../utils/audio';

import { lazyWithRetry, scheduleIdlePreload } from '../../utils/lazyRetry';

// Core Sidebar Modals imported directly for 100% offline availability
import ReferEarnModal from './ReferEarnModal';
import SparksWalletModal from './SparksWalletModal';

// Code-Splitting: Lazy load remaining heavy modals with automatic retry & reload resilience
const PulseZoneModal = lazyWithRetry(() => import('../zone/PulseZoneModal'));
const CreateGroupModal = lazyWithRetry(() => import('./CreateGroupModal'));
const SettingsModal = lazyWithRetry(() => import('../profile/SettingsModal'));
const AdminDashboardModal = lazyWithRetry(() => import('../admin/AdminDashboardModal'));
const PulseProModal = lazyWithRetry(() => import('./PulseProModal'));
const AppFeatureTourModal = lazyWithRetry(() => import('../common/AppFeatureTourModal'));
const CreateVibeModal = lazyWithRetry(() => import('../vibes/CreateVibeModal'));
const VibeViewerModal = lazyWithRetry(() => import('../vibes/VibeViewerModal'));
const VibeAuraSelectorModal = lazyWithRetry(() => import('./VibeAuraSelectorModal'));
const SpotifyMusicModal = lazyWithRetry(() => import('../common/SpotifyMusicModal'));
const SnapCameraModal = lazyWithRetry(() => import('./SnapCameraModal'));
const WatchPartyModal = lazyWithRetry(() => import('./WatchPartyModal'));
const ActivityNotificationsModal = lazyWithRetry(() => import('./ActivityNotificationsModal'));
const PinLockModal = lazyWithRetry(() => import('../common/PinLockModal'));
const DirectSupportPanel = lazyWithRetry(() => import('../common/DirectSupportPanel'));
const UserProfileModal = lazyWithRetry(() => import('./UserProfileModal'));
const GroupProfileModal = lazyWithRetry(() => import('./GroupProfileModal'));
import { isChatLocked, isChatMuted, getLockedChats, getMutedChats, isChatHidden, getHiddenLockedChats, isChatArchived, setChatArchived, getArchivedChats, setChatMuted, setChatLocked, getSecurityPin } from '../../utils/securityLock';
import { clearChatFromLocalDb, parseChatParticipants } from '../../utils/localDatabase';
import { BACKEND_URL, getPublicAppOrigin } from '../../utils/config';
import { getOrInitDeviceIdentity, decryptMessageIfNeeded } from '../../utils/e2eeCrypto';
import { runWorkerTask } from '../../workers/pulseWorkerBridge';
import { preloadMediaUrls } from '../../utils/mediaCache';
import { requestNotificationPermission, showPushNotification, dismissNotificationBanner, subscribeUserToPush } from '../../utils/notifications';
import {
  getCachedUser,
  getCachedRecentChats,
  setCachedRecentChats,
  getCachedGroups,
  setCachedGroups,
  getCachedAllUsers,
  setCachedAllUsers,
  getCachedFriends,
  setCachedFriends,
  mergeIntoAllUsersCache,
  isDeviceOnline,
  subscribeToNetworkChanges,
  clearUnreadCount,
  clearGroupUnreadCount,
  getDeletedChatIds,
  addDeletedChatId,
  restoreDeletedChatId,
  clearCachedMessages,
  updateRecentChatSnippet,
  updateGroupSnippet,
  getLatestCachedMessageForContact,
  appendCachedMessage,
  updateCachedMessageStatus,
  markAllCachedMessagesRead,
  markAllCachedMessagesDelivered
} from '../../utils/offlineStorage';
import { parseSafeJson } from '../../utils/imageCompressor';
class ModalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ModalErrorBoundary caught error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      const isChunkError =
        this.state.error?.name === 'ChunkLoadError' ||
        /Failed to fetch dynamically imported module/i.test(this.state.error?.message || '') ||
        /error loading dynamically imported module/i.test(this.state.error?.message || '') ||
        /Importing a module script failed/i.test(this.state.error?.message || '');

      return (
        <div className="modal-overlay" style={{ zIndex: 1400 }} onClick={this.props.onReset}>
          <div className="modal-card modal-responsive" style={{ maxWidth: '400px', padding: '20px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: isChunkError ? 'rgba(99, 102, 241, 0.15)' : 'rgba(239, 68, 68, 0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
              <span style={{ fontSize: '1.4rem' }}>{isChunkError ? '🔄' : '⚠️'}</span>
            </div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)' }}>
              {isChunkError ? 'App Update Available' : 'Vibe Feature Error'}
            </h3>
            <p style={{ margin: '0 0 16px 0', color: 'var(--text-muted)', fontSize: '0.84rem', lineHeight: 1.4 }}>
              {isChunkError
                ? 'A new PulseChat update was deployed. Tap below to reload and access all fresh features!'
                : (this.state.error?.message || 'Unable to display story modal.')}
            </p>
            <button
              className="btn-primary"
              onClick={() => {
                if (isChunkError) {
                  window.location.reload();
                } else {
                  this.setState({ hasError: false, error: null });
                  if (typeof this.props.onReset === 'function') this.props.onReset();
                }
              }}
              style={{ padding: '8px 20px', borderRadius: '12px', fontSize: '0.88rem' }}
            >
              {isChunkError ? 'Reload & Update 🔄' : 'Close & Retry'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function formatChatListTime(timeInput) {
  if (!timeInput) return '';
  try {
    const d = new Date(timeInput);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const diffMs = now - d;
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHrs = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHrs / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 60) return `${diffMin}m`;
    if (diffHrs < 24 && d.getDate() === now.getDate()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) {
      return d.toLocaleDateString([], { weekday: 'short' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

// =========================================================================
// ATOMIC ISOLATED TOPBAR 3-DOT MENU ITEMS (React.memo + 0ms GPU Tap Feedback)
// =========================================================================

export const SidebarMenuSparksCard = React.memo(function SidebarMenuSparksCard({
  sparksBalance,
  onClick
}) {
  return (
    <div
      onClick={onClick}
      className="interactive-tap sidebar-menu-btn"
      style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.16), rgba(236, 72, 153, 0.12))',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        borderRadius: '12px',
        padding: '10px 12px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '4px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #f59e0b, #ec4899)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          boxShadow: '0 2px 8px rgba(245, 158, 11, 0.4)'
        }}>
          <Zap size={16} fill="#fff" />
        </div>
        <div>
          <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', fontWeight: 700 }}>Pulse Sparks</div>
          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#f59e0b' }}>
            {sparksBalance ?? 50} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>Sparks</span>
          </div>
        </div>
      </div>
      <span style={{
        fontSize: '0.72rem',
        fontWeight: 700,
        color: '#f59e0b',
        background: 'rgba(245, 158, 11, 0.15)',
        padding: '4px 8px',
        borderRadius: '8px',
        border: '1px solid rgba(245, 158, 11, 0.3)'
      }}>
        Wallet ⚡
      </span>
    </div>
  );
});

export const SidebarMenuVipButton = React.memo(function SidebarMenuVipButton({
  isPro,
  onClick
}) {
  return (
    <button
      onClick={onClick}
      className="dropdown-menu-item interactive-tap sidebar-menu-btn"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '10px 12px',
        borderRadius: '10px',
        border: 'none',
        background: isPro ? 'linear-gradient(90deg, rgba(245, 158, 11, 0.12), transparent)' : 'transparent',
        color: 'var(--text-main)',
        fontSize: '0.88rem',
        fontWeight: 600,
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Crown size={17} color="#f59e0b" />
        <span>{isPro ? 'Pulse VIP (Manage / Upgrade)' : 'Get Pulse VIP'}</span>
      </div>
      {isPro ? (
        <PulseVipBadge size={14} showLabel={false} />
      ) : (
        <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#f59e0b', color: '#000', padding: '1px 6px', borderRadius: '4px' }}>
          VIP
        </span>
      )}
    </button>
  );
});

export const SidebarMenuItem = React.memo(function SidebarMenuItem({
  icon: Icon,
  iconColor,
  label,
  onClick
}) {
  return (
    <button
      onClick={onClick}
      className="dropdown-menu-item interactive-tap sidebar-menu-btn"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 12px',
        borderRadius: '10px',
        border: 'none',
        background: 'transparent',
        color: 'var(--text-main)',
        fontSize: '0.88rem',
        fontWeight: 600,
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%'
      }}
    >
      <Icon size={17} color={iconColor} />
      <span>{label}</span>
    </button>
  );
});

// =========================================================================
// ATOMIC ISOLATED CONVERSATION ROW (React.memo + Mobile Touch Slop Optimization)
// =========================================================================

export const ConversationItemRow = React.memo(function ConversationItemRow({
  chat,
  isSelected,
  isActive,
  isPinned,
  isLocked,
  isMuted,
  friendAura,
  silentMode,
  isOnline,
  isContactOnline,
  isContactTyping,
  hasUnviewedStory,
  onClick,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onContextMenu,
  onAvatarClick
}) {
  const isFromMe = Boolean(chat.lastMessageFromMe);
  const status = (chat.lastMessageStatus === 'sent' && isContactOnline) ? 'delivered' : (chat.lastMessageStatus || 'sent');

  let statusIcon = null;
  if (isFromMe && chat.lastMessage) {
    if (status === 'read' || status === 'seen') {
      statusIcon = (
        <CheckCheck
          size={14}
          style={{
            color: '#38bdf8',
            flexShrink: 0
          }}
        />
      );
    } else if (status === 'delivered') {
      statusIcon = (
        <CheckCheck
          size={14}
          style={{
            color: 'var(--text-muted, #94a3b8)',
            flexShrink: 0
          }}
        />
      );
    } else {
      statusIcon = (
        <Check
          size={14}
          style={{
            color: 'var(--text-muted, #94a3b8)',
            flexShrink: 0
          }}
        />
      );
    }
  }

  let textSnippet = `@${chat.username}`;
  if (chat.lastMessage) {
    textSnippet = typeof chat.lastMessage === 'string' ? chat.lastMessage : (chat.lastMessage.content || `@${chat.username}`);
  }

  return (
    <div
      onClick={(e) => onClick?.(chat, e)}
      onTouchStart={(e) => onTouchStart?.(chat, e)}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
      onMouseDown={(e) => onMouseDown?.(chat, e)}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onContextMenu={(e) => onContextMenu?.(chat, e)}
      className={`chat-item-row ${isSelected ? 'selected' : (isActive ? 'active' : '')}`}
      style={{
        padding: '0.85rem 0.75rem',
        gap: '0.85rem',
        background: isSelected ? 'rgba(99, 102, 241, 0.16)' : undefined,
        boxShadow: isSelected ? 'inset 3px 0 0 var(--accent)' : undefined,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        touchAction: 'pan-y',
        transition: 'background 0.15s ease'
      }}
    >
      <VibeAuraRing aura={friendAura} size={48} isGroup={chat.isGroup} hasCrown={Boolean(chat.hasKingCrown || chat.hasSilverCrown || chat.hasStreakCrown)}>
        <div
          className={!chat.isGroup ? getProAuraRingClass(friendAura, chat.isPro) : ''}
          style={{ position: 'relative', flexShrink: 0 }}
        >
          {chat.hasKingCrown ? (
            <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
          ) : chat.hasSilverCrown ? (
            <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
          ) : chat.hasStreakCrown ? (
            <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
          ) : null}
          <div
            onClick={(e) => onAvatarClick?.(chat, e)}
            title={hasUnviewedStory ? "Tap to view Story" : "Click to view full screen DP"}
            style={hasUnviewedStory ? {
              padding: '2.5px',
              borderRadius: '50%',
              background: 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
              boxShadow: '0 0 12px rgba(220, 39, 67, 0.45)',
              display: 'inline-flex',
              cursor: 'pointer'
            } : { display: 'inline-flex' }}
          >
            <div style={hasUnviewedStory ? {
              padding: '1.5px',
              borderRadius: '50%',
              background: 'var(--bg-sidebar, #0b1120)',
              display: 'inline-flex'
            } : { display: 'inline-flex' }}>
              <img
                src={chat.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(chat.username || chat.displayName || 'User')}`}
                alt="Avatar"
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(chat.username || chat.displayName || 'User')}`;
                }}
                style={{
                  width: hasUnviewedStory ? '44px' : '48px',
                  height: hasUnviewedStory ? '44px' : '48px',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  objectFit: 'cover',
                  border: hasUnviewedStory
                    ? 'none'
                    : chat.hasKingCrown
                    ? '2.5px solid #fbbf24'
                    : chat.hasSilverCrown
                    ? '2.5px solid #cbd5e1'
                    : chat.hasStreakCrown
                    ? '2.5px solid #f97316'
                    : 'none'
                }}
              />
            </div>
          </div>
          {!silentMode && isOnline && <div className="online-indicator-dot" style={{ width: '12px', height: '12px' }} />}
          {isSelected && (
            <div
              style={{
                position: 'absolute',
                bottom: '-2px',
                right: '-2px',
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: 'var(--accent)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                zIndex: 15
              }}
            >
              <Check size={12} strokeWidth={3.2} />
            </div>
          )}
        </div>
      </VibeAuraRing>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h4 style={{ fontSize: '1.02rem', fontWeight: chat.unreadCount > 0 ? 700 : 600, margin: 0, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span>{(typeof chat.nickname === 'string' && chat.nickname.trim()) ? chat.nickname : (chat.displayName || chat.username || 'User')}</span>
            {isPinned && (
              <span title="Pinned Chat" style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center' }}>
                📌
              </span>
            )}
            {chat.isPro && (
              <PulseVipBadge size={14} showLabel={false} />
            )}
            {chat.streakCount > 0 && (
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '1px 6px',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.16)',
                  color: '#ff7a29',
                  border: '1px solid rgba(249, 115, 22, 0.5)',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '2px',
                  flexShrink: 0
                }}
                title={`🔥 ${chat.streakCount}-day Pulse Streak!`}
              >
                🔥 {chat.streakCount}
              </span>
            )}
            {isLocked && (
              <span title="Locked Chat" style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center' }}>
                🔒
              </span>
            )}
            {isMuted && (
              <span title="Notifications Muted" style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', opacity: 0.7 }}>
                🔕
              </span>
            )}
          </h4>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {(chat.lastMessageTimestamp || chat.lastMessageTime) && (
              <span style={{
                fontSize: '0.72rem',
                color: chat.unreadCount > 0 ? '#38bdf8' : 'var(--text-muted)',
                fontWeight: chat.unreadCount > 0 ? 600 : 400,
                flexShrink: 0
              }}>
                {formatChatListTime(chat.lastMessageTimestamp || chat.lastMessageTime)}
              </span>
            )}
            {chat.unreadCount > 0 && (
              <span className="unread-badge">
                {chat.unreadCount}
              </span>
            )}
          </div>
        </div>
        <p style={{
          fontSize: '0.84rem',
          color: chat.unreadCount > 0 ? 'var(--text-color)' : 'var(--text-muted)',
          fontWeight: chat.unreadCount > 0 ? 500 : 400,
          margin: '2px 0 0 0',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          display: 'flex',
          alignItems: 'center',
          gap: '4px'
        }}>
          {isContactTyping ? (
            <span style={{ color: '#22c55e', fontWeight: 600 }}>✍️ typing...</span>
          ) : (
            <>
              {statusIcon}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {textSnippet}
              </span>
            </>
          )}
        </p>
      </div>
    </div>
  );
});

const GroupItemRow = React.memo(function GroupItemRow({
  group,
  isPinned,
  isSelected,
  isActive,
  onClick,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onContextMenu
}) {
  return (
    <div
      onClick={(e) => onClick?.(group, e)}
      onTouchStart={(e) => onTouchStart?.(group, e)}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
      onMouseDown={(e) => onMouseDown?.(group, e)}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onContextMenu={(e) => onContextMenu?.(group, e)}
      className={`chat-item-row ${isSelected ? 'selected' : (isActive ? 'active' : '')}`}
      style={{
        padding: '0.85rem 0.75rem',
        gap: '0.85rem',
        background: isSelected ? 'rgba(99, 102, 241, 0.16)' : undefined,
        boxShadow: isSelected ? 'inset 3px 0 0 var(--accent)' : undefined,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        touchAction: 'pan-y'
      }}
    >
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <img
          src={group.avatar}
          alt="Group Avatar"
          loading="lazy"
          decoding="async"
          onError={(e) => {
            e.target.src = `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(group.name || 'Group')}`;
          }}
          style={{ width: '48px', height: '48px', borderRadius: '14px', objectFit: 'cover' }}
        />
        {isSelected && (
          <div
            style={{
              position: 'absolute',
              bottom: '-2px',
              right: '-2px',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: 'var(--accent)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
              zIndex: 5
            }}
          >
            <Check size={12} strokeWidth={3.2} />
          </div>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <h4 style={{ fontSize: '1rem', fontWeight: group.unreadCount > 0 ? 700 : 600, margin: 0, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span>{group.name}</span>
            {isPinned && (
              <span title="Pinned Group" style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center' }}>
                📌
              </span>
            )}
          </h4>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            {(group.lastMessageTimestamp || group.lastMessageTime) && (
              <span style={{ fontSize: '0.72rem', color: group.unreadCount > 0 ? '#38bdf8' : 'var(--text-muted)', fontWeight: group.unreadCount > 0 ? 600 : 400 }}>
                {formatChatListTime(group.lastMessageTimestamp || group.lastMessageTime)}
              </span>
            )}
            {group.unreadCount > 0 && (
              <span className="unread-badge">
                {group.unreadCount}
              </span>
            )}
          </div>
        </div>
        <p style={{ fontSize: '0.85rem', color: group.unreadCount > 0 ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: group.unreadCount > 0 ? 500 : 400, margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {(typeof group.lastMessage === 'string' ? group.lastMessage : group.lastMessage?.content) || group.description || `${group.members?.length || 0} members`}
        </p>
      </div>
    </div>
  );
});

const DiscoverPulseRow = React.memo(function DiscoverPulseRow({
  contact,
  isActive,
  contactAura,
  isOnline,
  isFriend,
  isPending,
  hasUnviewedStory,
  onSelect,
  onAvatarClick,
  onSendSync,
  onCancelSync
}) {
  return (
    <div
      onClick={() => onSelect?.(contact)}
      className={`chat-item-row ${isActive ? 'active' : ''}`}
      style={{ padding: '0.85rem 0.75rem', gap: '0.85rem' }}
    >
      <VibeAuraRing aura={contactAura} size={48} hasCrown={Boolean(contact.hasKingCrown || contact.hasSilverCrown || contact.hasStreakCrown)}>
        <div
          className={getProAuraRingClass(contactAura, contact.isPro)}
          style={{ position: 'relative', flexShrink: 0 }}
        >
          {contact.hasKingCrown ? (
            <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
          ) : contact.hasSilverCrown ? (
            <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
          ) : contact.hasStreakCrown ? (
            <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
          ) : null}
          <div
            onClick={(e) => onAvatarClick?.(e, contact)}
            title={hasUnviewedStory ? "Tap to view Story" : "Click to view full screen DP"}
            style={hasUnviewedStory ? {
              padding: '2.5px',
              borderRadius: '50%',
              background: 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
              boxShadow: '0 0 12px rgba(220, 39, 67, 0.45)',
              display: 'inline-flex',
              cursor: 'pointer'
            } : { display: 'inline-flex' }}
          >
            <div style={hasUnviewedStory ? {
              padding: '1.5px',
              borderRadius: '50%',
              background: 'var(--bg-sidebar, #0b1120)',
              display: 'inline-flex'
            } : { display: 'inline-flex' }}>
              <img
                src={contact.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(contact.username || contact.displayName || 'User')}`}
                alt="Avatar"
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(contact.username || contact.displayName || 'User')}`;
                }}
                style={{
                  width: hasUnviewedStory ? '44px' : '48px',
                  height: hasUnviewedStory ? '44px' : '48px',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  objectFit: 'cover',
                  border: hasUnviewedStory
                    ? 'none'
                    : contact.hasKingCrown
                    ? '2.5px solid #fbbf24'
                    : contact.hasSilverCrown
                    ? '2.5px solid #cbd5e1'
                    : contact.hasStreakCrown
                    ? '2.5px solid #f97316'
                    : 'none'
                }}
              />
            </div>
          </div>
          {isOnline && <div className="online-indicator-dot" style={{ width: '12px', height: '12px' }} />}
        </div>
      </VibeAuraRing>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h4 style={{ fontSize: '1.02rem', fontWeight: 600, margin: 0, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span>{contact.displayName}</span>
            {contact.isPro && (
              <PulseVipBadge size={14} showLabel={false} />
            )}
          </h4>
          {isFriend ? (
            <span className="pulse-sync-btn synced" title="Pulse Frequency Synced">
              <Sparkles size={12} /> Synced
            </span>
          ) : isPending ? (
            <button
              type="button"
              className="pulse-sync-btn pending"
              onClick={(e) => onCancelSync?.(e, contact.id)}
              title="Click to cancel sync request"
              style={{ cursor: 'pointer' }}
            >
              <Clock size={12} /> Beaming...
            </button>
          ) : (
            <button
              type="button"
              className="pulse-sync-btn sync"
              onClick={(e) => onSendSync?.(e, contact.id)}
              title="Sync Pulse Frequency to connect"
            >
              <Sparkles size={12} /> Sync
            </button>
          )}
        </div>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          @{contact.username}
        </p>
      </div>
    </div>
  );
});

export default function Sidebar({ activeChat, setActiveChat, openProfileModal, openSettingsModal, onOpenFullDp }) {
  const { user, logout, token, savedAccounts, switchAccount, addAccount, removeSavedAccount, blockUser } = useContext(AuthContext);
  const { socket, onlineUsers, typingMap, lastNotification, vibeAuras } = useContext(SocketContext);
  const { theme } = useContext(ThemeContext) || {};
  const {
    currentTrack: appMusicTrack,
    isPlaying: isAppMusicPlaying,
    togglePlayPause: toggleAppMusic,
    isPickerOpen: isAppMusicHubOpen,
    openMusicPicker
  } = useAppMusic();
  const currentUid = user?.id || user?._id || getCachedUser()?.id || getCachedUser()?._id;

  const myAura = useMemo(() => {
    return resolveUserAura(user, vibeAuras);
  }, [vibeAuras, user]);

  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [searchResults, setSearchResults] = useState([]);
  const [recentChats, setRecentChats] = useState(() => getCachedRecentChats(currentUid));
  const [groups, setGroups] = useState(() => getCachedGroups(currentUid));
  const [pinnedChatIds, setPinnedChatIds] = useState(() => {
    try {
      const saved = localStorage.getItem(`pulsechat_pinned_chats_${currentUid || 'default'}`);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [showLockPinModal, setShowLockPinModal] = useState(false);
  const [pendingLockedChat, setPendingLockedChat] = useState(null);
  const [lockedChatIdsState, setLockedChatIdsState] = useState(() => getLockedChats());
  const [mutedChatIdsState, setMutedChatIdsState] = useState(() => getMutedChats());
  const [hiddenChatIdsState, setHiddenChatIdsState] = useState(() => getHiddenLockedChats());

  // Multi-Select and Chat Archive (WhatsApp Style) States
  const [selectedChatIds, setSelectedChatIds] = useState([]);
  const [showSelectionMoreMenu, setShowSelectionMoreMenu] = useState(false);
  const [isArchivedView, setIsArchivedView] = useState(false);
  const [archivedChatIdsState, setArchivedChatIdsState] = useState(() => getArchivedChats(currentUid));
  const [selectedUserForInfo, setSelectedUserForInfo] = useState(null);
  const [selectedGroupForInfo, setSelectedGroupForInfo] = useState(null);

  const [allUsers, setAllUsers] = useState(() => getCachedAllUsers(currentUid));
  const [isOnline, setIsOnline] = useState(() => isDeviceOnline());
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'groups' | 'game' | 'synced' | 'support' | 'request'
  const [navTab, setNavTab] = useState('chats');
  const [, startTabTransition] = React.useTransition();
  const [chatsExpanded, setChatsExpanded] = useState(false);
  useEffect(() => {
    setNavTab(activeTab);
    if (activeTab === 'chats') {
      setChatsExpanded(false);
      let r1 = null;
      let r2 = null;
      r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => {
          startTransition(() => setChatsExpanded(true));
        });
      });
      return () => {
        if (r1) cancelAnimationFrame(r1);
        if (r2) cancelAnimationFrame(r2);
      };
    }
  }, [activeTab]);
  const [friendsSubTab, setFriendsSubTab] = useState('friends');
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [incomingRequestsList, setIncomingRequestsList] = useState([]);
  const [activityNotifs, setActivityNotifs] = useState(() => {
    try {
      const raw = currentUid ? localStorage.getItem(`pulsechat_activity_${currentUid}`) : null;
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const lastNotifSeenAtRef = useRef((() => {
    try {
      return currentUid ? Number(localStorage.getItem(`pulsechat_notif_seen_${currentUid}`) || '0') : 0;
    } catch {
      return 0;
    }
  })());
  const [friendIdsSet, setFriendIdsSet] = useState(() => {
    const cached = getCachedFriends(currentUid);
    return new Set(cached.map(f => f.id));
  });
  const [outgoingPendingIds, setOutgoingPendingIds] = useState(new Set());
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showProModal, setShowProModal] = useState(false);
  const [proModalTab, setProModalTab] = useState('pro');
  const [showFeatureTourModal, setShowFeatureTourModal] = useState(false);
  const [showCreateVibe, setShowCreateVibe] = useState(false);
  const [selectedVibeGroup, setSelectedVibeGroup] = useState(null);
  const [allVibeGroups, setAllVibeGroups] = useState([]);
  const [storyStatusMap, setStoryStatusMap] = useState({});

  const handleVibesStatusChange = useCallback((statusMap, groupsList) => {
    setStoryStatusMap(statusMap || {});
    if (Array.isArray(groupsList)) {
      setAllVibeGroups(groupsList);
    }
  }, []);

  const hasUserUnviewedStory = (targetUser) => {
    if (!targetUser || targetUser.isGroup) return false;
    const keys = [
      targetUser.id ? String(targetUser.id) : null,
      targetUser._id ? String(targetUser._id) : null,
      targetUser.username ? String(targetUser.username).toLowerCase() : null
    ].filter(Boolean);
    return keys.some(k => Boolean(storyStatusMap[k]?.hasUnviewedStory));
  };
  const [showPulseZone, setShowPulseZone] = useState(false);
  const [showWatchPartyModal, setShowWatchPartyModal] = useState(false);
  const [watchPartyInitialUrl, setWatchPartyInitialUrl] = useState('');
  const [watchPartyInitialRoom, setWatchPartyInitialRoom] = useState('');
  const [showSparksWallet, setShowSparksWallet] = useState(false);
  const [showVibeSelector, setShowVibeSelector] = useState(false);
  const [showTopMenu, setShowTopMenu] = useState(false);
  const [showSwitchAccountMenu, setShowSwitchAccountMenu] = useState(false);
  const [showSnapCameraModal, setShowSnapCameraModal] = useState(false);
  const [pendingSnapToSend, setPendingSnapToSend] = useState(null);
  const [snapTargetSearch, setSnapTargetSearch] = useState('');
  const [showReferEarnModal, setShowReferEarnModal] = useState(false);
  const [silentMode, setSilentMode] = useState(false);
  const [showPanicModal, setShowPanicModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);

  const selectionMoreMenuRef = useRef(null);
  const snapGalleryInputRef = useRef(null);
  const longPressTimeoutRef = useRef(null);
  const touchStartPosRef = useRef({ x: 0, y: 0 });
  const isLongPressTriggeredRef = useRef(false);
  const isLongPressActiveRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const lastTouchTimeRef = useRef(0);
  const isScrollingRef = useRef(false);
  const scrollEndTimerRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.__pendingCoupleRoomCode) {
      setShowPulseZone(true);
    }
    const handleOpenCoupleRoom = (e) => {
      setShowPulseZone(true);
      if (e.detail?.roomCode) {
        window.__pendingCoupleRoomCode = e.detail.roomCode;
      }
    };
    window.addEventListener('pulsechat_open_couple_room', handleOpenCoupleRoom);
    return () => window.removeEventListener('pulsechat_open_couple_room', handleOpenCoupleRoom);
  }, []);

  useEffect(() => {
    const handleLockUpdated = () => {
      setLockedChatIdsState(getLockedChats());
      setHiddenChatIdsState(getHiddenLockedChats());
    };
    const handleMuteUpdated = () => {
      setMutedChatIdsState(getMutedChats());
    };
    const handleArchivedUpdated = () => {
      setArchivedChatIdsState(getArchivedChats(currentUid));
    };
    window.addEventListener('pulsechat_chat_lock_updated', handleLockUpdated);
    window.addEventListener('pulsechat_chat_mute_updated', handleMuteUpdated);
    window.addEventListener('pulsechat_archived_chats_updated', handleArchivedUpdated);
    return () => {
      window.removeEventListener('pulsechat_chat_lock_updated', handleLockUpdated);
      window.removeEventListener('pulsechat_chat_mute_updated', handleMuteUpdated);
      window.removeEventListener('pulsechat_archived_chats_updated', handleArchivedUpdated);
    };
  }, [currentUid]);

  useEffect(() => {
    if (currentUid) {
      setArchivedChatIdsState(getArchivedChats(currentUid));
    }
  }, [currentUid]);

  // Click outside to close 3-dot selection menu
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (selectionMoreMenuRef.current && !selectionMoreMenuRef.current.contains(e.target)) {
        setShowSelectionMoreMenu(false);
      }
    };
    if (showSelectionMoreMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showSelectionMoreMenu]);

  // Single-step Back button hierarchy: exits selection mode, or exits archived view
  useBackHandler(() => setIsArchivedView(false), isArchivedView);
  useBackHandler(() => {
    setSelectedChatIds([]);
    setShowSelectionMoreMenu(false);
  }, selectedChatIds.length > 0);

  useBackHandler(() => setSelectedUserForInfo(null), Boolean(selectedUserForInfo));
  useBackHandler(() => setSelectedGroupForInfo(null), Boolean(selectedGroupForInfo));

  // Preload remaining lazy modal bundles during idle time for 0ms instantaneous tap open
  useEffect(() => {
    scheduleIdlePreload([
      SettingsModal,
      PulseProModal,
      CreateGroupModal,
      CreateVibeModal,
      VibeViewerModal,
      VibeAuraSelectorModal,
      SpotifyMusicModal,
      SnapCameraModal,
      WatchPartyModal,
      PinLockModal,
      UserProfileModal,
      GroupProfileModal
    ]);
  }, []);

  const togglePinChat = useCallback((e, targetId) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!targetId) return;
    setPinnedChatIds(prev => {
      let next;
      if (prev.includes(targetId)) {
        next = prev.filter(id => id !== targetId);
      } else {
        if (prev.length >= 5) {
          alert('📌 You can pin up to 5 chats/groups at the top!');
          return prev;
        }
        next = [targetId, ...prev];
      }
      try {
        localStorage.setItem(`pulsechat_pinned_chats_${currentUid || 'default'}`, JSON.stringify(next));
      } catch (err) {}
      return next;
    });
  }, [currentUid]);

  const sortedRecentChats = useMemo(() => {
    const hiddenSet = new Set(hiddenChatIdsState);
    const visibleRecent = recentChats.filter(c => {
      if (!c || c.isGroup || String(c.id || '').startsWith('group_')) return false;
      const cid = user?.id ? [user.id, c.id || c._id].sort().join('_') : (c.id || c._id);
      const rawId = c.id || c._id;
      if (hiddenSet.has(cid) || isChatHidden(cid)) return false;
      const isArchived = isChatArchived(currentUid, rawId) || isChatArchived(currentUid, cid);
      if (isArchivedView) {
        return isArchived;
      } else {
        return !isArchived;
      }
    });

    if (!pinnedChatIds.length) return visibleRecent;
    const pinnedSet = new Set(pinnedChatIds);
    const pinned = [];
    const unpinned = [];
    visibleRecent.forEach(c => {
      const cid = c.id || c._id;
      if (pinnedSet.has(cid)) {
        pinned.push(c);
      } else {
        unpinned.push(c);
      }
    });
    pinned.sort((a, b) => pinnedChatIds.indexOf(a.id || a._id) - pinnedChatIds.indexOf(b.id || b._id));
    return [...pinned, ...unpinned];
  }, [recentChats, pinnedChatIds, hiddenChatIdsState, user?.id, isArchivedView, archivedChatIdsState, currentUid]);

  const sortedGroups = useMemo(() => {
    const visibleGroups = groups.filter(g => {
      const gid = g.id || g._id;
      const isArchived = isChatArchived(currentUid, gid);
      if (isArchivedView) {
        return isArchived;
      } else {
        return !isArchived;
      }
    });

    if (!pinnedChatIds.length) return visibleGroups;
    const pinnedSet = new Set(pinnedChatIds);
    const pinned = [];
    const unpinned = [];
    visibleGroups.forEach(g => {
      const gid = g.id || g._id;
      if (pinnedSet.has(gid)) {
        pinned.push(g);
      } else {
        unpinned.push(g);
      }
    });
    pinned.sort((a, b) => pinnedChatIds.indexOf(a.id || a._id) - pinnedChatIds.indexOf(b.id || b._id));
    return [...pinned, ...unpinned];
  }, [groups, pinnedChatIds, isArchivedView, archivedChatIdsState, currentUid]);

  const handleListScroll = useCallback(() => {
    isScrollingRef.current = true;
    if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
    scrollEndTimerRef.current = setTimeout(() => {
      isScrollingRef.current = false;
    }, 150);

    // Atomic Gesture Isolation: Scrolling MUST cancel any pending hold timer immediately!
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  }, []);

  // Touch and Long-Press Handlers for Chat Selection (WhatsApp style)
  const handleChatTouchStart = (chatItem, e) => {
    lastTouchTimeRef.current = Date.now();
    // Atomic Gesture Isolation: Never start long-press if list is currently scrolling
    if (isScrollingRef.current) return;
    if (selectedChatIds.length > 0) return; // In multi-select mode, normal tap toggles selection
    const touch = e.touches ? e.touches[0] : e;
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    isLongPressTriggeredRef.current = false;
    isLongPressActiveRef.current = false;

    if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
    longPressTimeoutRef.current = setTimeout(() => {
      longPressTimeoutRef.current = null;
      if (isScrollingRef.current) return;
      isLongPressActiveRef.current = true;
      isLongPressTriggeredRef.current = true;
      suppressClickUntilRef.current = Date.now() + 2000;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(45); } catch (_) {}
      }
      const cid = chatItem.id || chatItem._id;
      // Ensure it is added into selected list, NEVER removed while holding
      setSelectedChatIds(prev => prev.includes(cid) ? prev : [...prev, cid]);
    }, 440);
  };

  const handleChatTouchMove = (e) => {
    lastTouchTimeRef.current = Date.now();
    // If selection already activated, user is simply resting or shifting their finger while holding
    if (isLongPressActiveRef.current) return;
    if (!longPressTimeoutRef.current) return;
    const touch = e.touches ? e.touches[0] : e;
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    // Atomic Gesture Isolation: Standard mobile touch slop is 8px.
    // Any finger movement > 8px means user is scrolling the list, NOT holding!
    if (dx > 8 || dy > 8) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  };

  const handleChatTouchEnd = () => {
    lastTouchTimeRef.current = Date.now();
    if (isLongPressActiveRef.current) {
      // Finger lifted after holding — shield click from THIS exact release timestamp!
      suppressClickUntilRef.current = Date.now() + 1000;
      isLongPressTriggeredRef.current = true;
      isLongPressActiveRef.current = false;
    }
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  };

  const handleChatTouchCancel = () => {
    lastTouchTimeRef.current = Date.now();
    if (isLongPressActiveRef.current) {
      suppressClickUntilRef.current = Date.now() + 1000;
      isLongPressTriggeredRef.current = true;
      isLongPressActiveRef.current = false;
    }
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  };

  const handleChatMouseDown = (chatItem, e) => {
    // If touched recently, ignore synthesized mouse event
    if (Date.now() - lastTouchTimeRef.current < 800) return;
    if (e.button !== 0) return; // Only left-click
    if (selectedChatIds.length > 0) return;
    touchStartPosRef.current = { x: e.clientX, y: e.clientY };
    isLongPressTriggeredRef.current = false;
    isLongPressActiveRef.current = false;

    if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
    longPressTimeoutRef.current = setTimeout(() => {
      longPressTimeoutRef.current = null;
      isLongPressActiveRef.current = true;
      isLongPressTriggeredRef.current = true;
      suppressClickUntilRef.current = Date.now() + 2000;
      const cid = chatItem.id || chatItem._id;
      setSelectedChatIds(prev => prev.includes(cid) ? prev : [...prev, cid]);
    }, 440);
  };

  const handleChatMouseMove = (e) => {
    if (Date.now() - lastTouchTimeRef.current < 800) return;
    if (isLongPressActiveRef.current) return;
    if (!longPressTimeoutRef.current) return;
    const dx = Math.abs(e.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.clientY - touchStartPosRef.current.y);
    if (dx > 8 || dy > 8) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  };

  const handleChatMouseUp = () => {
    if (Date.now() - lastTouchTimeRef.current < 800) return;
    if (isLongPressActiveRef.current) {
      suppressClickUntilRef.current = Date.now() + 1000;
      isLongPressTriggeredRef.current = true;
      isLongPressActiveRef.current = false;
    }
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  };

  const handleChatItemClick = (chatItem, isGroupChat, e) => {
    if (e) {
      e.stopPropagation();
    }
    // If long press triggered, still active, or within release shield, suppress click
    if (isLongPressTriggeredRef.current || isLongPressActiveRef.current || Date.now() < suppressClickUntilRef.current) {
      isLongPressTriggeredRef.current = false;
      if (e) e.preventDefault();
      return;
    }
    const cid = chatItem.id || chatItem._id;
    if (selectedChatIds.length > 0) {
      setSelectedChatIds(prev => prev.includes(cid) ? prev.filter(id => id !== cid) : [...prev, cid]);
      return;
    }
    if (isGroupChat) {
      handleSelectGroup(chatItem);
    } else {
      handleSelectUser(chatItem);
    }
  };

  const rowCallbacksRef = useRef({});

  const stableRowClick = useCallback((chatItem, e) => {
    rowCallbacksRef.current.handleChatItemClick(chatItem, chatItem.isGroup, e);
  }, []);
  const stableRowTouchStart = useCallback((chatItem, e) => {
    rowCallbacksRef.current.handleChatTouchStart(chatItem, e);
  }, []);
  const stableRowTouchMove = useCallback((e) => {
    rowCallbacksRef.current.handleChatTouchMove(e);
  }, []);
  const stableRowTouchEnd = useCallback(() => {
    rowCallbacksRef.current.handleChatTouchEnd();
  }, []);
  const stableRowTouchCancel = useCallback(() => {
    rowCallbacksRef.current.handleChatTouchCancel();
  }, []);
  const stableRowMouseDown = useCallback((chatItem, e) => {
    rowCallbacksRef.current.handleChatMouseDown(chatItem, e);
  }, []);
  const stableRowMouseMove = useCallback((e) => {
    rowCallbacksRef.current.handleChatMouseMove(e);
  }, []);
  const stableRowMouseUp = useCallback(() => {
    rowCallbacksRef.current.handleChatMouseUp();
  }, []);
  const stableRowContextMenu = useCallback((chatItem, e) => {
    e.preventDefault();
    e.stopPropagation();
    const cid = chatItem.id || chatItem._id;
    setSelectedChatIds(prev => prev.includes(cid) ? prev : [...prev, cid]);
  }, []);
  const stableRowAvatarClick = useCallback((chatItem, e) => {
    if (rowCallbacksRef.current.selectedChatIds.length > 0) {
      e.stopPropagation();
      rowCallbacksRef.current.handleChatItemClick(chatItem, chatItem.isGroup);
      return;
    }
    rowCallbacksRef.current.handleAvatarStoryClick(e, chatItem);
  }, []);

  const stableGroupRowClick = useCallback((groupItem, e) => {
    rowCallbacksRef.current.handleChatItemClick(groupItem, true, e);
  }, []);
  const stableDiscoverClick = useCallback((contact) => {
    rowCallbacksRef.current.handleSelectUser(contact);
  }, []);
  const stableDiscoverAvatarClick = useCallback((e, contact) => {
    rowCallbacksRef.current.handleAvatarStoryClick(e, contact);
  }, []);
  const stableDiscoverSendSync = useCallback((e, id) => {
    rowCallbacksRef.current.handleSendFriendRequest(e, id);
  }, []);
  const stableDiscoverCancelSync = useCallback((e, id) => {
    rowCallbacksRef.current.handleCancelFriendRequest(e, id);
  }, []);

  const pinnedChatIdSet = useMemo(() => new Set(pinnedChatIds), [pinnedChatIds]);
  const selectedChatIdSet = useMemo(() => new Set(selectedChatIds), [selectedChatIds]);

  const onlineUsersLookup = useMemo(() => {
    const exact = new Set();
    const lower = new Set();
    if (Array.isArray(onlineUsers)) {
      for (let i = 0; i < onlineUsers.length; i++) {
        const s = String(onlineUsers[i]);
        exact.add(s);
        lower.add(s.toLowerCase());
      }
    }
    return { exact, lower };
  }, [onlineUsers]);

  // Dedicated Memo for All Archived Conversations (1-on-1 Chats + Groups)
  const unsearchedArchivedConversations = useMemo(() => {
    const archivedSet = new Set(archivedChatIdsState);
    const combined = [];
    const addedIds = new Set();

    recentChats.forEach(c => {
      const rawId = c.id || c._id;
      const compId = c.isGroup ? rawId : (user?.id ? [user.id, rawId].sort().join('_') : rawId);
      if (archivedSet.has(rawId) || archivedSet.has(compId) || isChatArchived(currentUid, rawId) || isChatArchived(currentUid, compId)) {
        if (!addedIds.has(rawId)) {
          addedIds.add(rawId);
          combined.push(c);
        }
      }
    });

    groups.forEach(g => {
      const gid = g.id || g._id;
      if (archivedSet.has(gid) || isChatArchived(currentUid, gid)) {
        if (!addedIds.has(gid)) {
          addedIds.add(gid);
          combined.push(g);
        }
      }
    });

    allUsers.forEach(u => {
      const uid = u.id || u._id;
      const compId = user?.id ? [user.id, uid].sort().join('_') : uid;
      if (archivedSet.has(uid) || archivedSet.has(compId) || isChatArchived(currentUid, uid) || isChatArchived(currentUid, compId)) {
        if (!addedIds.has(uid)) {
          addedIds.add(uid);
          combined.push(u);
        }
      }
    });

    return combined;
  }, [archivedChatIdsState, recentChats, groups, allUsers, currentUid, user?.id]);

  const allArchivedConversations = useMemo(() => {
    if (deferredSearchQuery && deferredSearchQuery.trim()) {
      const q = deferredSearchQuery.trim().toLowerCase();
      return unsearchedArchivedConversations.filter(item => {
        const name = (item.name || item.displayName || item.username || '').toLowerCase();
        return name.includes(q);
      });
    }
    return unsearchedArchivedConversations;
  }, [unsearchedArchivedConversations, deferredSearchQuery]);

  const totalArchivedCount = unsearchedArchivedConversations.length;

  // Selected chat objects resolved from state
  const selectedChatObjects = useMemo(() => {
    if (!selectedChatIds.length) return [];
    const map = new Map();
    recentChats.forEach(c => map.set(c.id || c._id, c));
    groups.forEach(g => map.set(g.id || g._id, g));
    allUsers.forEach(u => {
      if (!map.has(u.id || u._id)) map.set(u.id || u._id, u);
    });
    return selectedChatIds.map(id => {
      let found = map.get(id);
      if (!found) {
        found = recentChats.find(c => (c.id || c._id) === id) ||
                groups.find(g => (g.id || g._id) === id) ||
                allUsers.find(u => (u.id || u._id) === id);
      }
      return found;
    }).filter(Boolean);
  }, [selectedChatIds, recentChats, groups, allUsers]);

  // Selection Action Bar Handlers
  const handlePinSelected = () => {
    if (!selectedChatIds.length) return;
    const allArePinned = selectedChatIds.every(id => pinnedChatIds.includes(id));
    setPinnedChatIds(prev => {
      let next;
      if (allArePinned) {
        next = prev.filter(id => !selectedChatIds.includes(id));
      } else {
        const toAdd = selectedChatIds.filter(id => !prev.includes(id));
        if (prev.length + toAdd.length > 5) {
          alert('📌 You can pin up to 5 chats/groups at the top!');
          return prev;
        }
        next = [...toAdd, ...prev];
      }
      try {
        localStorage.setItem(`pulsechat_pinned_chats_${currentUid || 'default'}`, JSON.stringify(next));
      } catch (err) {}
      return next;
    });
    setSelectedChatIds([]);
  };

  const handleDeleteSelected = () => {
    if (!selectedChatIds.length) return;
    if (!window.confirm(`Delete ${selectedChatIds.length} conversation(s)?`)) return;
    selectedChatIds.forEach(cid => {
      if (currentUid) {
        addDeletedChatId(currentUid, cid);
      }
    });
    setRecentChats(prev => prev.filter(c => !selectedChatIds.includes(c.id) && !selectedChatIds.includes(c._id)));
    if (activeChat && (selectedChatIds.includes(activeChat.id) || selectedChatIds.includes(activeChat._id))) {
      setActiveChat(null);
    }
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    setSelectedChatIds([]);
  };

  const handleMuteSelected = () => {
    if (!selectedChatObjects.length) return;
    const allAreMuted = selectedChatObjects.every(c => {
      const cid = c.isGroup ? (c.id || c._id) : (user?.id ? [user.id, c.id || c._id].sort().join('_') : (c.id || c._id));
      return isChatMuted(cid);
    });
    selectedChatObjects.forEach(c => {
      const cid = c.isGroup ? (c.id || c._id) : (user?.id ? [user.id, c.id || c._id].sort().join('_') : (c.id || c._id));
      setChatMuted(cid, !allAreMuted);
    });
    setMutedChatIdsState(getMutedChats());
    setSelectedChatIds([]);
  };

  const handleArchiveSelected = () => {
    if (!selectedChatIds.length) return;
    const shouldArchive = !isArchivedView;

    selectedChatIds.forEach(id => {
      const chatObj = selectedChatObjects.find(c => (c.id || c._id) === id);
      const isGroup = chatObj ? chatObj.isGroup : false;
      const compositeId = (!isGroup && user?.id) ? [user.id, id].sort().join('_') : id;

      setChatArchived(currentUid, id, shouldArchive);
      setChatArchived(currentUid, compositeId, shouldArchive);
    });

    const updated = getArchivedChats(currentUid);
    setArchivedChatIdsState(updated);
    setSelectedChatIds([]);

    if (isArchivedView && updated.length === 0) {
      setIsArchivedView(false);
    }
  };

  const handleSelectAllChats = () => {
    setShowSelectionMoreMenu(false);
    if (isArchivedView) {
      const ids = allArchivedConversations.map(c => c.id || c._id);
      setSelectedChatIds(ids);
    } else if (activeTab === 'groups') {
      const ids = sortedGroups.map(g => g.id || g._id);
      setSelectedChatIds(ids);
    } else {
      const ids = sortedRecentChats.map(c => c.id || c._id);
      setSelectedChatIds(ids);
    }
  };

  const handleLockSelectedChats = () => {
    setShowSelectionMoreMenu(false);
    const pin = getSecurityPin();
    if (!pin) {
      setShowLockPinModal(true);
      return;
    }
    selectedChatObjects.forEach(c => {
      const cid = c.isGroup ? (c.id || c._id) : (user?.id ? [user.id, c.id || c._id].sort().join('_') : (c.id || c._id));
      setChatLocked(cid, true);
    });
    setLockedChatIdsState(getLockedChats());
    setSelectedChatIds([]);
  };

  const handleClearSelectedChats = async () => {
    setShowSelectionMoreMenu(false);
    if (!selectedChatObjects.length) return;
    const curToken = token || localStorage.getItem('pulsechat_token');

    for (const c of selectedChatObjects) {
      const cId = c.id || c._id;
      const targetIds = new Set();
      if (c.isGroup) {
        if (c.id) targetIds.add(c.id);
        if (c._id) targetIds.add(c._id);
      } else if (user?.id) {
        if (cId) targetIds.add([user.id, cId].sort().join('_'));
        if (c.username) targetIds.add([user.id, c.username].sort().join('_'));
        if (c.id) targetIds.add(c.id);
        if (c._id) targetIds.add(c._id);
      }

      for (const targetChatId of targetIds) {
        // 1. Wipe local memory/localStorage & IndexedDB
        clearCachedMessages(targetChatId);
        await clearChatFromLocalDb(targetChatId);

        // 2. Clear server database
        if (curToken) {
          fetch(`${BACKEND_URL}/api/messages/clear/${encodeURIComponent(targetChatId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${curToken}` }
          }).catch(() => {});
        }

        // 3. Emit socket event
        if (socket) {
          socket.emit('clear_chat', { chatId: targetChatId });
        }

        // 4. Update recent snippet & notify listeners
        if (user?.id) {
          updateRecentChatSnippet(user.id, targetChatId, null, c);
        }
        window.dispatchEvent(new CustomEvent('pulsechat_chat_cleared', { detail: { chatId: targetChatId } }));
      }
    }

    setRecentChats(prev => prev.map(c => {
      const isSelected = selectedChatIds.includes(c.id) || selectedChatIds.includes(c._id);
      if (isSelected) {
        return { ...c, lastMessage: '', lastMessageTimestamp: null, lastMessageTime: null, unreadCount: 0 };
      }
      return c;
    }));

    window.dispatchEvent(new CustomEvent('pulsechat_messages_cleared'));
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    setSelectedChatIds([]);
  };

  const handleBlockSelectedUsers = async () => {
    setShowSelectionMoreMenu(false);
    const targets = selectedChatObjects.filter(c => !c.isGroup);
    if (!targets.length) {
      alert('Block user is only available for individual contacts, not groups.');
      return;
    }
    if (!window.confirm(`Block ${targets.length} user(s)? They won't be able to send you messages.`)) return;
    for (const t of targets) {
      const uid = t.id || t._id;
      if (uid && blockUser) {
        await blockUser(uid);
      }
    }
    setSelectedChatIds([]);
  };

  const handleViewUserInfo = () => {
    setShowSelectionMoreMenu(false);
    if (selectedChatObjects.length !== 1) {
      alert('Please select exactly 1 chat to view info.');
      return;
    }
    const item = selectedChatObjects[0];
    if (item.isGroup) {
      setSelectedGroupForInfo(item);
    } else {
      setSelectedUserForInfo(item);
    }
    setSelectedChatIds([]);
  };

  useEffect(() => {
    const handleOpenReferral = () => setShowReferEarnModal(true);
    window.addEventListener('pulsechat_open_referral', handleOpenReferral);
    return () => window.removeEventListener('pulsechat_open_referral', handleOpenReferral);
  }, []);

  useEffect(() => {
    const handleOpenWallet = () => setShowSparksWallet(true);
    window.addEventListener('pulsechat_open_sparks_wallet', handleOpenWallet);
    return () => window.removeEventListener('pulsechat_open_sparks_wallet', handleOpenWallet);
  }, []);

  // Listen to open story requests from chat cards (makes shared story cards accessible and playable!)
  useEffect(() => {
    const handleOpenStoryFromChat = (e) => {
      const payload = e.detail;
      if (!payload) return;
      const group = {
        userId: payload.authorId || 'author',
        username: payload.authorName || 'User',
        displayName: payload.authorName || 'User',
        avatar: payload.authorAvatar || '',
        vibes: [{
          id: payload.storyId || payload.vibeId || ('vibe_' + Date.now()),
          userId: payload.authorId || 'author',
          username: payload.authorName || 'User',
          displayName: payload.authorName || 'User',
          avatar: payload.authorAvatar || '',
          mediaUrl: payload.mediaUrl || null,
          caption: payload.caption || '',
          bgGradient: payload.bgGradient || 'linear-gradient(135deg, #6366f1, #a855f7)',
          animatedBg: payload.animatedBg || 'none',
          soundtrack: payload.soundtrack || 'lofi',
          songTitle: payload.songTitle || '',
          artistName: payload.artistName || '',
          albumArt: payload.albumArt || '',
          audioUrl: payload.audioUrl || '',
          textStyle3D: payload.textStyle3D || 'none',
          textBgStyle: payload.textBgStyle || 'none',
          stickersData: payload.stickersData || [],
          createdAt: payload.createdAt || new Date().toISOString()
        }]
      };
      setSelectedVibeGroup(group);
    };
    window.addEventListener('pulsechat_open_story', handleOpenStoryFromChat);
    return () => window.removeEventListener('pulsechat_open_story', handleOpenStoryFromChat);
  }, []);

  // Hardware/Swipe Back button closes popup modals, views, or search bar safely
  useBackHandler(() => setSelectedVibeGroup(null), Boolean(selectedVibeGroup));
  useBackHandler(() => setShowCreateVibe(false), showCreateVibe);
  useBackHandler(() => setShowCreateGroupModal(false), showCreateGroupModal);
  useBackHandler(() => setShowPulseZone(false), showPulseZone);
  useBackHandler(() => setShowSparksWallet(false), showSparksWallet);
  useBackHandler(() => setShowProModal(false), showProModal);
  useBackHandler(() => setShowVibeSelector(false), showVibeSelector);
  useBackHandler(() => setShowFeatureTourModal(false), showFeatureTourModal);
  useBackHandler(() => setShowReferEarnModal(false), showReferEarnModal);
  useBackHandler(() => setShowTopMenu(false), showTopMenu);
  useBackHandler(() => setShowSwitchAccountMenu(false), showSwitchAccountMenu);
  useBackHandler(() => setShowNotificationsModal(false), showNotificationsModal);
  useBackHandler(() => setShowSnapCameraModal(false), showSnapCameraModal);
  useBackHandler(() => setPendingSnapToSend(null), Boolean(pendingSnapToSend));
  useBackHandler(() => setShowPanicModal(false), showPanicModal);
  useBackHandler(() => setShowAdminModal(false), showAdminModal);
  useBackHandler(() => setSearchQuery(''), Boolean(searchQuery));
  const topMenuRef = useRef(null);
  const switchAccountMenuRef = useRef(null);
  const dpTapTimerRef = useRef(null);
  const dpLastTapRef = useRef(0);
  const nameTapTimerRef = useRef(null);
  const nameLastTapRef = useRef(0);

  useEffect(() => {
    return () => {
      if (dpTapTimerRef.current) clearTimeout(dpTapTimerRef.current);
      if (nameTapTimerRef.current) clearTimeout(nameTapTimerRef.current);
    };
  }, []);

  const handleQuickDoubleTapSwitch = useCallback(() => {
    const switchable = (savedAccounts || []).filter(a => a && a.token);
    if (switchable.length > 1) {
      const currentIdx = switchable.findIndex(
        a => a.id === user?.id || a.username === user?.username
      );
      const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % switchable.length : 0;
      const candidate = switchable[nextIdx];
      const fallback = switchable.find(a => a.id !== user?.id && a.username !== user?.username);
      const target = (candidate && candidate.id !== user?.id && candidate.username !== user?.username)
        ? candidate
        : fallback;
      if (target) {
        switchAccount(target.id);
        setShowSwitchAccountMenu(false);
        setShowTopMenu(false);
        return;
      }
    }
    setShowSwitchAccountMenu(true);
    setShowTopMenu(false);
  }, [savedAccounts, user?.id, user?.username, switchAccount]);

  const handleOwnDpTap = useCallback((e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - dpLastTapRef.current < 260) {
      dpLastTapRef.current = 0;
      if (dpTapTimerRef.current) {
        clearTimeout(dpTapTimerRef.current);
        dpTapTimerRef.current = null;
      }
      handleQuickDoubleTapSwitch();
      return;
    }
    dpLastTapRef.current = now;
    if (dpTapTimerRef.current) clearTimeout(dpTapTimerRef.current);
    dpTapTimerRef.current = setTimeout(() => {
      dpTapTimerRef.current = null;
      dpLastTapRef.current = 0;
      onOpenFullDp && onOpenFullDp(user?.avatar, user?.displayName || user?.username, user?.username);
    }, 250);
  }, [handleQuickDoubleTapSwitch, onOpenFullDp, user?.avatar, user?.displayName, user?.username]);

  const handleNameChipTap = useCallback((e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - nameLastTapRef.current < 260) {
      nameLastTapRef.current = 0;
      if (nameTapTimerRef.current) {
        clearTimeout(nameTapTimerRef.current);
        nameTapTimerRef.current = null;
      }
      handleQuickDoubleTapSwitch();
      return;
    }
    nameLastTapRef.current = now;
    if (nameTapTimerRef.current) clearTimeout(nameTapTimerRef.current);
    nameTapTimerRef.current = setTimeout(() => {
      nameTapTimerRef.current = null;
      nameLastTapRef.current = 0;
      setShowSwitchAccountMenu(prev => !prev);
      setShowTopMenu(false);
    }, 250);
  }, [handleQuickDoubleTapSwitch]);
  const activeChatRef = React.useRef(activeChat);
  const lastRevalidateRef = useRef(0);
  useEffect(() => {
    activeChatRef.current = activeChat;
  }, [activeChat]);

  const groupsRef = useRef(groups);
  useEffect(() => { groupsRef.current = groups; }, [groups]);
  const allUsersRef = useRef(allUsers);
  useEffect(() => { allUsersRef.current = allUsers; }, [allUsers]);
  const processedMsgIdsRef = useRef(new Map());
  const myIdentityRef = useRef(null);

  useEffect(() => {
    if (user?.id) {
      getOrInitDeviceIdentity(user.id).then(ident => {
        myIdentityRef.current = ident;
      }).catch(() => {});
    }
  }, [user?.id]);

  // Listen to cross-component tab switch requests (e.g. clicking on sync notification toast)
  useEffect(() => {
    const handleOpenTab = (e) => {
      if (e.detail?.tab) {
        if (e.detail.tab === 'request' || (e.detail.tab === 'friends' && e.detail.subTab === 'requests')) {
          setShowNotificationsModal(true);
          return;
        }
        if (e.detail.tab === 'friends') {
          setActiveTab('synced');
        } else {
          setActiveTab(e.detail.tab);
        }
        if (e.detail.subTab) {
          setFriendsSubTab(e.detail.subTab);
        }
      }
    };
    window.addEventListener('pulsechat_open_tab', handleOpenTab);
    return () => window.removeEventListener('pulsechat_open_tab', handleOpenTab);
  }, []);

  // Open Watch Party directly from PWA Shortcut (?openWatch=1), Invite (?watchRoom=...), or Web Share Target (?shareUrl=...) when no chat is active
  useEffect(() => {
    const consumePendingWatch = (url = '', roomCode = '') => {
      if (window.__pulsechat_active_chat) return;
      if (url) setWatchPartyInitialUrl(url);
      if (roomCode) setWatchPartyInitialRoom(roomCode);
      setShowWatchPartyModal(true);
    };

    if (window.__pendingWatchRoomCode) {
      const pendingRoom = window.__pendingWatchRoomCode;
      window.__pendingWatchRoomCode = '';
      consumePendingWatch('', pendingRoom);
    } else if (window.__pendingWatchPartyUrl) {
      const pendingUrl = window.__pendingWatchPartyUrl;
      window.__pendingWatchPartyUrl = '';
      consumePendingWatch(pendingUrl, '');
    } else if (window.__pendingWatchPartyShortcut) {
      window.__pendingWatchPartyShortcut = false;
      consumePendingWatch('', '');
    }

    const handleOpenWatch = (e) => {
      if (window.__pulsechat_active_chat) return;
      const incomingUrl = e.detail?.url || '';
      const incomingRoom = e.detail?.roomId || '';
      window.__pendingWatchRoomCode = '';
      window.__pendingWatchPartyUrl = '';
      window.__pendingWatchPartyShortcut = false;
      consumePendingWatch(incomingUrl, incomingRoom);
    };
    window.addEventListener('pulsechat_open_watch_party', handleOpenWatch);
    return () => window.removeEventListener('pulsechat_open_watch_party', handleOpenWatch);
  }, []);

  useEffect(() => {
    const handleNavHome = () => {
      setActiveChat(null);
      setActiveTab('chats');
      setShowCreateVibe(false);
    };
    window.addEventListener('pulsechat_navigate_home', handleNavHome);
    return () => window.removeEventListener('pulsechat_navigate_home', handleNavHome);
  }, [setActiveChat]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target)) {
        setShowTopMenu(false);
      }
      if (switchAccountMenuRef.current && !switchAccountMenuRef.current.contains(e.target)) {
        setShowSwitchAccountMenu(false);
      }
    };
    if (showTopMenu || showSwitchAccountMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('touchstart', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [showTopMenu, showSwitchAccountMenu]);

  // Load friendship status and pending friend requests count
  const loadFriendshipInfo = useCallback(async (externalSignal) => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const activeSignal = externalSignal || controller.signal;
    try {
      const [reqRes, friendsRes] = await Promise.allSettled([
        fetch(`${BACKEND_URL}/api/friends/requests?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` }, signal: activeSignal }),
        fetch(`${BACKEND_URL}/api/friends?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` }, signal: activeSignal })
      ]);

      if (reqRes.status === 'fulfilled' && reqRes.value?.ok) {
        const data = await parseSafeJson(reqRes.value);
        if (data?.incoming) {
          setPendingRequestsCount(data.incoming.length);
          setIncomingRequestsList(data.incoming);
        }
        if (data?.outgoing) {
          setOutgoingPendingIds(new Set(data.outgoing.map(r => r.receiverId)));
        }
      }

      if (friendsRes.status === 'fulfilled' && friendsRes.value?.ok) {
        const fData = await parseSafeJson(friendsRes.value);
        if (fData?.friends) {
          setFriendIdsSet(new Set(fData.friends.map(f => f.id)));
          if (user?.id) {
            setCachedFriends(user.id, fData.friends);
          }
        }
      }
    } catch {} finally {
      clearTimeout(timeoutId);
    }
  }, [token, user?.id]);

  // Reload per-account notification state when currentUid switches
  useEffect(() => {
    if (!currentUid) return;
    try {
      const seen = Number(localStorage.getItem(`pulsechat_notif_seen_${currentUid}`) || '0');
      lastNotifSeenAtRef.current = seen;
      const raw = localStorage.getItem(`pulsechat_activity_${currentUid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setActivityNotifs(parsed);
      setUnreadNotifCount(parsed.filter(n => new Date(n.createdAt || 0).getTime() > seen).length);
    } catch {
      setActivityNotifs([]);
      setUnreadNotifCount(0);
    }
  }, [currentUid]);

  const mergeAndSaveActivityNotifs = useCallback((incomingItems, { replaceFetchedKinds = false } = {}) => {
    if (!currentUid) return;
    let clearedAt = 0;
    try {
      clearedAt = Number(localStorage.getItem(`pulsechat_notif_cleared_${currentUid}`) || '0');
    } catch {}
    setActivityNotifs((prev) => {
      const base = replaceFetchedKinds
        ? prev.filter(item => item.kind !== 'story_like' && item.kind !== 'note_like')
        : prev;
      const byId = new Map();
      [...incomingItems, ...base].forEach((item) => {
        if (!item?.id) return;
        const itemTs = new Date(item.createdAt || 0).getTime();
        if (clearedAt && itemTs && itemTs <= clearedAt) return;
        const existing = byId.get(item.id);
        if (!existing || new Date(item.createdAt || 0).getTime() >= new Date(existing.createdAt || 0).getTime()) {
          byId.set(item.id, item);
        }
      });
      const seen = lastNotifSeenAtRef.current || 0;
      const merged = Array.from(byId.values())
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
        .slice(0, 50)
        .map(n => ({ ...n, unread: new Date(n.createdAt || 0).getTime() > seen }));
      try {
        localStorage.setItem(`pulsechat_activity_${currentUid}`, JSON.stringify(merged));
      } catch {}
      setUnreadNotifCount(merged.filter(n => n.unread).length);
      return merged;
    });
  }, [currentUid]);

  const refreshActivityNotifications = useCallback(async () => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    const uid = user?.id || currentUid;
    if (!curToken || !uid) return;
    try {
      const [vibesRes, noteLikesRes] = await Promise.allSettled([
        fetch(`${BACKEND_URL}/api/vibes/user/${encodeURIComponent(uid)}?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` } }),
        fetch(`${BACKEND_URL}/api/users/music-note/${encodeURIComponent(uid)}/likes?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` } })
      ]);

      const fetchedItems = [];

      if (vibesRes.status === 'fulfilled' && vibesRes.value?.ok) {
        const vData = await parseSafeJson(vibesRes.value);
        const myVibes = Array.isArray(vData?.vibes) ? vData.vibes : [];
        myVibes.forEach((v) => {
          (v.likes || []).forEach((l) => {
            if (!l) return;
            if ((l.userId && String(l.userId) === String(uid)) || (l.username && user?.username && l.username === user.username)) return;
            fetchedItems.push({
              id: `story_like_${v.id}_${l.userId || l.username}`,
              kind: 'story_like',
              vibeId: v.id,
              actorName: l.displayName || l.username || 'Pulse User',
              actorUsername: l.username || '',
              actorAvatar: l.avatar || '',
              actorUser: l.userId ? { id: l.userId, displayName: l.displayName || l.username, username: l.username, avatar: l.avatar } : null,
              text: 'liked your story',
              previewText: v.caption || '',
              mediaThumb: v.mediaType === 'image' ? v.mediaUrl : '',
              createdAt: l.likedAt || v.createdAt || new Date().toISOString()
            });
          });
        });
      }

      if (noteLikesRes.status === 'fulfilled' && noteLikesRes.value?.ok) {
        const nData = await parseSafeJson(noteLikesRes.value);
        const likes = Array.isArray(nData?.likes) ? nData.likes : [];
        likes.forEach((l) => {
          if (!l) return;
          if ((l.userId && String(l.userId) === String(uid)) || (l.username && user?.username && l.username === user.username)) return;
          fetchedItems.push({
            id: `note_like_${l.userId || l.username}`,
            kind: 'note_like',
            actorName: l.displayName || l.username || 'Pulse User',
            actorUsername: l.username || '',
            actorAvatar: l.avatar || '',
            actorUser: l.userId ? { id: l.userId, displayName: l.displayName || l.username, username: l.username, avatar: l.avatar } : null,
            text: 'liked your vibe note',
            previewText: user?.musicNote?.noteText || user?.musicNote?.songTitle || '',
            createdAt: l.likedAt || user?.musicNote?.updatedAt || new Date().toISOString()
          });
        });
      }

      mergeAndSaveActivityNotifs(fetchedItems, { replaceFetchedKinds: true });
    } catch {}
  }, [token, user?.id, user?.username, user?.musicNote, currentUid, mergeAndSaveActivityNotifs]);

  const markNotificationsSeen = useCallback(() => {
    const now = Date.now();
    lastNotifSeenAtRef.current = now;
    if (currentUid) {
      try {
        localStorage.setItem(`pulsechat_notif_seen_${currentUid}`, String(now));
      } catch {}
    }
    setUnreadNotifCount(0);
    setActivityNotifs(prev => {
      const updated = prev.map(n => ({ ...n, unread: false }));
      if (currentUid) {
        try {
          localStorage.setItem(`pulsechat_activity_${currentUid}`, JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });
  }, [currentUid]);

  const handleClearNotifications = useCallback(() => {
    const now = Date.now();
    lastNotifSeenAtRef.current = now;
    if (currentUid) {
      try {
        localStorage.setItem(`pulsechat_notif_seen_${currentUid}`, String(now));
        localStorage.setItem(`pulsechat_notif_cleared_${currentUid}`, String(now));
        localStorage.removeItem(`pulsechat_activity_${currentUid}`);
      } catch {}
    }
    setActivityNotifs([]);
    setUnreadNotifCount(0);
  }, [currentUid]);

  useEffect(() => {
    loadFriendshipInfo();
    refreshActivityNotifications();
  }, [loadFriendshipInfo, refreshActivityNotifications]);

  // Real-time zero-millisecond socket sync for friend requests & Instagram-style activity notifications
  useEffect(() => {
    if (!socket) return;

    const handleReqReceived = (data) => {
      // Instant 0ms badge increment
      setPendingRequestsCount(prev => prev + 1);
      loadFriendshipInfo();
    };

    const handleReqAccepted = (data) => {
      if (data?.friend?.id) {
        setFriendIdsSet(prev => new Set([...prev, data.friend.id]));
        setOutgoingPendingIds(prev => {
          const next = new Set(prev);
          next.delete(data.friend.id);
          return next;
        });
        mergeAndSaveActivityNotifs([{
          id: `req_acc_${data.friend.id}`,
          kind: 'request_accepted',
          actorName: data.friend.displayName || data.friend.username || 'Friend',
          actorUsername: data.friend.username || '',
          actorAvatar: data.friend.avatar || '',
          actorUser: data.friend,
          text: 'is now synced with you',
          createdAt: new Date().toISOString()
        }]);
      }
      setPendingRequestsCount(prev => Math.max(0, prev - 1));
      loadFriendshipInfo();
    };

    const handleReqRejected = (data) => {
      if (data?.userId) {
        setOutgoingPendingIds(prev => {
          const next = new Set(prev);
          next.delete(data.userId);
          return next;
        });
      }
      loadFriendshipInfo();
    };

    const handleReqCancelled = () => {
      setPendingRequestsCount(prev => Math.max(0, prev - 1));
      loadFriendshipInfo();
    };

    const handleFriendRemoved = (data) => {
      const removedId = data?.targetId || data?.userId;
      if (removedId) {
        setFriendIdsSet(prev => {
          const next = new Set(prev);
          next.delete(removedId);
          return next;
        });
      }
      loadFriendshipInfo();
    };

    const handleVibeActivity = (data) => {
      const actor = data?.user || {};
      const actorId = actor.userId || actor.id;
      if (actorId && currentUid && String(actorId) === String(currentUid)) return;
      const isReply = data?.type === 'reply';
      mergeAndSaveActivityNotifs([{
        id: isReply ? `story_reply_${data?.vibeId}_${Date.now()}` : `story_like_${data?.vibeId}_${actorId || actor.username}`,
        kind: isReply ? 'story_reply' : 'story_like',
        vibeId: data?.vibeId,
        actorName: actor.displayName || actor.username || 'Pulse User',
        actorUsername: actor.username || '',
        actorAvatar: actor.avatar || '',
        actorUser: actorId ? { id: actorId, displayName: actor.displayName || actor.username, username: actor.username, avatar: actor.avatar } : null,
        text: isReply ? 'replied to your story' : 'liked your story',
        createdAt: new Date().toISOString()
      }]);
    };

    const handleNoteLiked = (data) => {
      if (!data?.isLiked || !data?.likedBy) return;
      const uid = user?.id || currentUid;
      const targetMatches = (data.targetUserId && uid && String(data.targetUserId) === String(uid))
        || (data.targetUsername && user?.username && data.targetUsername === user.username);
      if (!targetMatches) return;
      const lb = data.likedBy;
      if (lb.userId && uid && String(lb.userId) === String(uid)) return;
      mergeAndSaveActivityNotifs([{
        id: `note_like_${lb.userId || lb.username}`,
        kind: 'note_like',
        actorName: lb.displayName || lb.username || 'Pulse User',
        actorUsername: lb.username || '',
        actorAvatar: lb.avatar || '',
        actorUser: lb.userId ? { id: lb.userId, displayName: lb.displayName || lb.username, username: lb.username, avatar: lb.avatar } : null,
        text: 'liked your vibe note',
        previewText: data.musicNote?.noteText || data.musicNote?.songTitle || '',
        createdAt: new Date().toISOString()
      }]);
    };

    socket.on('friend_request_received', handleReqReceived);
    socket.on('friend_request_accepted', handleReqAccepted);
    socket.on('friend_request_rejected', handleReqRejected);
    socket.on('friend_request_cancelled', handleReqCancelled);
    socket.on('friend_removed', handleFriendRemoved);
    socket.on('vibe_activity_notification', handleVibeActivity);
    socket.on('user_music_note_liked', handleNoteLiked);

    return () => {
      socket.off('friend_request_received', handleReqReceived);
      socket.off('friend_request_accepted', handleReqAccepted);
      socket.off('friend_request_rejected', handleReqRejected);
      socket.off('friend_request_cancelled', handleReqCancelled);
      socket.off('friend_removed', handleFriendRemoved);
      socket.off('vibe_activity_notification', handleVibeActivity);
      socket.off('user_music_note_liked', handleNoteLiked);
    };
  }, [socket, loadFriendshipInfo, mergeAndSaveActivityNotifs, currentUid, user?.id, user?.username]);

  const handleSendFriendRequest = async (e, targetUserId) => {
    e.stopPropagation();
    if (!token || !targetUserId) return;
    try {
      setOutgoingPendingIds(prev => new Set([...prev, targetUserId]));
      const res = await fetch(`${BACKEND_URL}/api/friends/request/${targetUserId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data?.status === 'accepted') {
        setFriendIdsSet(prev => new Set([...prev, targetUserId]));
        setOutgoingPendingIds(prev => {
          const next = new Set(prev);
          next.delete(targetUserId);
          return next;
        });
      }
    } catch (err) {
      console.error('Failed to send friend request:', err);
    }
  };

  const handleCancelFriendRequest = async (e, targetUserId) => {
    e.stopPropagation();
    if (!token || !targetUserId) return;
    try {
      setOutgoingPendingIds(prev => {
        const next = new Set(prev);
        next.delete(targetUserId);
        return next;
      });
      await fetch(`${BACKEND_URL}/api/friends/cancel/${targetUserId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      loadFriendshipInfo();
    } catch (err) {
      console.error('Failed to cancel friend request:', err);
    }
  };

  const handleDeleteChat = (e, chatItem) => {
    e.stopPropagation();
    if (!chatItem || !chatItem.id) return;
    if (window.confirm(`Delete conversation with ${chatItem.displayName || chatItem.username || 'this contact'}?`)) {
      if (currentUid) {
        addDeletedChatId(currentUid, chatItem.id);
        if (chatItem._id) addDeletedChatId(currentUid, chatItem._id);
        setRecentChats(prev => prev.filter(c => c.id !== chatItem.id && c._id !== chatItem.id));
        if (activeChat?.id === chatItem.id) {
          setActiveChat(null);
        }
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
    }
  };

  // When user becomes available (after login / token restore), load data from cache immediately
  useEffect(() => {
    const curUid = user?.id || user?._id || getCachedUser()?.id || getCachedUser()?._id;
    if (curUid) {
      const deletedSet = getDeletedChatIds(curUid);
      const cached = getCachedRecentChats(curUid).filter(c => !deletedSet.has(c.id) && (!c._id || !deletedSet.has(c._id)));
      if (cached.length > 0) setRecentChats(cached);
      const cachedGroups = getCachedGroups(curUid);
      if (cachedGroups.length > 0) setGroups(cachedGroups);
      const cachedUsers = getCachedAllUsers(curUid);
      if (cachedUsers.length > 0) setAllUsers(cachedUsers);
    }
  }, [user?.id, user?._id]);

  // Monitor network online/offline state
  useEffect(() => {
    const unsubscribe = subscribeToNetworkChanges((online) => {
      setIsOnline(online);
      if (online) {
        loadRecentChats();
        loadGroups();
        loadAllUsers();
      }
    });
    return unsubscribe;
  }, [user?.id]);

  // Listen for local chat & group updates (e.g. incoming/outgoing messages in ChatWindow or SocketContext)
  useEffect(() => {
    const handleRecentUpdate = () => {
      const curId = user?.id || user?._id;
      if (curId) {
        const deletedSet = getDeletedChatIds(curId);
        const cached = getCachedRecentChats(curId).filter(c =>
          c && !c.isGroup && !String(c.id || '').startsWith('group_') && !deletedSet.has(c.id) && (!c._id || !deletedSet.has(c._id))
        );
        setRecentChats(cached);
      }
    };
    const handleGroupsUpdate = (e) => {
      const curId = user?.id || user?._id;
      if (Array.isArray(e?.detail)) {
        setGroups(e.detail);
      } else if (curId) {
        setGroups(getCachedGroups(curId));
      }
    };
    window.addEventListener('pulsechat_recent_updated', handleRecentUpdate);
    window.addEventListener('pulsechat_groups_updated', handleGroupsUpdate);
    return () => {
      window.removeEventListener('pulsechat_recent_updated', handleRecentUpdate);
      window.removeEventListener('pulsechat_groups_updated', handleGroupsUpdate);
    };
  }, [user?.id, user?._id]);

  // Notification Permission State — respect localStorage dismiss flag
  const [notifPermission, setNotifPermission] = useState(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (localStorage.getItem('pulsechat_notif_dismissed') === 'true') return 'dismissed';
      return Notification.permission;
    }
    return 'granted';
  });

  const handleAvatarStoryClick = async (e, targetUser) => {
    e.stopPropagation();
    const targetId = targetUser.id || targetUser._id || targetUser.username;

    let userVibeGroup = null;
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (curToken && targetId) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/vibes/user/${targetId}`, {
          headers: { Authorization: `Bearer ${curToken}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.vibes && data.vibes.length > 0) {
            userVibeGroup = data;
          }
        }
      } catch (err) {}
    }

    if (userVibeGroup) {
      setSelectedVibeGroup(userVibeGroup);
    } else {
      if (onOpenFullDp) onOpenFullDp(targetUser.avatar, targetUser.displayName || targetUser.name, targetUser.username);
    }
  };

  rowCallbacksRef.current = {
    handleChatItemClick,
    handleChatTouchStart,
    handleChatTouchMove,
    handleChatTouchEnd,
    handleChatTouchCancel,
    handleChatMouseDown,
    handleChatMouseMove,
    handleChatMouseUp,
    handleAvatarStoryClick,
    selectedChatIds
  };

  // Next-Gen Feature States
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Instagram-Style Pull-to-Refresh & Swipe Tabs (Ref-driven for 0 re-renders during drag)
  const pullDistanceRef = useRef(0);
  const pullSpinnerRef = useRef(null);
  const pullIconRef = useRef(null);
  const touchStartRef = useRef({ x: 0, y: 0, time: 0, isTop: false });
  const listContainerRef = useRef(null);

  const applyPullDomStyle = useCallback((dist, pulling, refreshing) => {
    const spinner = pullSpinnerRef.current;
    const icon = pullIconRef.current;
    if (spinner) {
      spinner.style.transition = pulling ? 'none' : 'height 0.24s cubic-bezier(0.16, 1, 0.3, 1)';
      spinner.style.height = refreshing ? '48px' : `${dist}px`;
      spinner.style.opacity = (dist > 8 || refreshing) ? '1' : '0';
      spinner.style.margin = (dist > 8 || refreshing) ? '4px 0' : '0';
    }
    if (icon) {
      icon.style.transform = refreshing
        ? 'none'
        : `scale(${Math.min(1, Math.max(0.4, dist / 40))}) rotate(${dist * 5}deg)`;
    }
  }, []);

  useEffect(() => {
    pullDistanceRef.current = isRefreshing ? 52 : 0;
    applyPullDomStyle(pullDistanceRef.current, false, isRefreshing);
  }, [isRefreshing, applyPullDomStyle]);

  const handleTouchStart = useCallback((e) => {
    if (!e.touches || e.touches.length === 0) return;
    const touch = e.touches[0];
    const isAtTop = listContainerRef.current ? listContainerRef.current.scrollTop <= 2 : true;
    const isBlockedZone = Boolean(
      e.target && e.target.closest && e.target.closest('.no-tab-swipe, input, textarea, [data-no-tab-swipe="true"]')
    );
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      isTop: isAtTop,
      blockedSwipe: isBlockedZone
    };
  }, []);

  const handleTouchMove = useCallback((e) => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    if (!e.touches || e.touches.length === 0) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;

    // Pull-to-Refresh: downward drag when scrolled to top (zero React re-renders)
    if (touchStartRef.current.isTop && deltaY > 0 && Math.abs(deltaY) > Math.abs(deltaX) * 1.2) {
      const pull = Math.min(75, deltaY * 0.42);
      pullDistanceRef.current = pull;
      applyPullDomStyle(pull, true, false);
    }
  }, [applyPullDomStyle]);

  const handleTouchEnd = (e) => {
    if (!e.changedTouches || e.changedTouches.length === 0) return;
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const elapsed = Date.now() - touchStartRef.current.time;

    // Trigger Pull-to-Refresh if pulled past threshold
    if (pullDistanceRef.current >= 45 && !isRefreshing) {
      handleManualRefresh();
    } else if (!isRefreshing) {
      pullDistanceRef.current = 0;
      applyPullDomStyle(0, false, false);
    }

    // Horizontal Swipe for Tabs (strictly isolated from Vibes tray, modals, games & accidental diagonal drags)
    const hasOpenModal = Boolean(
      isArchivedView ||
      selectedChatIds.length > 0 ||
      showCreateVibe ||
      selectedVibeGroup ||
      showPulseZone ||
      showSparksWallet ||
      showProModal ||
      showVibeSelector ||
      showFeatureTourModal ||
      showReferEarnModal ||
      isAppMusicHubOpen ||
      showSnapCameraModal ||
      showWatchPartyModal ||
      showNotificationsModal ||
      showCreateGroupModal ||
      showAdminModal ||
      showPanicModal ||
      pendingSnapToSend
    );
    if (hasOpenModal || touchStartRef.current.blockedSwipe) return;

    const tabOrder = ['chats', 'groups', 'game', 'synced', 'support'];
    if (Math.abs(deltaX) > 64 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5 && elapsed < 750) {
      const idx = tabOrder.indexOf(activeTab);
      if (idx !== -1) {
        if (deltaX < -64 && idx < tabOrder.length - 1) {
          setActiveTab(tabOrder[idx + 1]);
          if (listContainerRef.current && listContainerRef.current.scrollTop > 0) {
            listContainerRef.current.scrollTop = 0;
          }
        } else if (deltaX > 64 && touchStartRef.current.x >= 32 && idx > 0) {
          setActiveTab(tabOrder[idx - 1]);
          if (listContainerRef.current && listContainerRef.current.scrollTop > 0) {
            listContainerRef.current.scrollTop = 0;
          }
        }
      }
    }
  };

  const resolveMergedRecentChats = useCallback((serverData, freshUsersList = []) => {
    if (!Array.isArray(serverData)) return [];
    const localUsers = (Array.isArray(freshUsersList) && freshUsersList.length > 0) ? freshUsersList : (getCachedAllUsers(user?.id) || []);
    const uMap = new Map();
    localUsers.forEach(u => {
      if (u.id) uMap.set(u.id, u);
      if (u._id) uMap.set(u._id, u);
      if (u.username) uMap.set(u.username, u);
    });

    const cachedList = (user?.id ? getCachedRecentChats(user.id) : []) || [];
    const deletedSet = getDeletedChatIds(user?.id);

    const serverMapped = serverData.map(item => {
      const fresh = uMap.get(item.id) || (item.username ? uMap.get(item.username) : null);
      let res = { ...item };
      if (fresh) {
        if (fresh.avatar) res.avatar = fresh.avatar;
        if (fresh.displayName) res.displayName = fresh.displayName;
        if (fresh.isPro !== undefined) res.isPro = Boolean(fresh.isPro);
        if (fresh.proTier) res.proTier = fresh.proTier;
        if (fresh.customBadge !== undefined) res.customBadge = fresh.customBadge;
        if (fresh.hasKingCrown !== undefined) res.hasKingCrown = Boolean(fresh.hasKingCrown);
        if (fresh.hasSilverCrown !== undefined) res.hasSilverCrown = Boolean(fresh.hasSilverCrown);
        if (fresh.hasStreakCrown !== undefined) res.hasStreakCrown = Boolean(fresh.hasStreakCrown);
      }

      const cachedMatch = cachedList.find(c => {
        if (!c) return false;
        if (res.id && (c.id === res.id || c._id === res.id)) return true;
        if (res._id && (c.id === String(res._id) || c._id === String(res._id))) return true;
        if (res.chatId && (c.chatId === res.chatId || c.id === res.chatId || c._id === res.chatId)) return true;
        if (res.username && c.username && String(c.username).toLowerCase() === String(res.username).toLowerCase()) return true;
        if (res.displayName && c.displayName && String(c.displayName).toLowerCase() === String(res.displayName).toLowerCase()) return true;
        return false;
      });

      // WhatsApp Local-First: Inspect device's local message storage for this conversation across all keys
      const localLastMsg = getLatestCachedMessageForContact(user, res);

      if (cachedMatch || localLastMsg) {
        if (cachedMatch) {
          if (res.nickname === undefined && cachedMatch.nickname) {
            res.nickname = cachedMatch.nickname;
          }
          if (res.nicknames === undefined && cachedMatch.nicknames) {
            res.nicknames = cachedMatch.nicknames;
          }
        }

        const cachedTime = new Date(cachedMatch?.lastMessageTimestamp || cachedMatch?.lastMessageTime || 0).getTime();
        const localMsgTime = new Date(localLastMsg?.timestamp || localLastMsg?.createdAt || 0).getTime();
        const serverTime = new Date(res.lastMessageTimestamp || res.lastMessageTime || 0).getTime();
        const bestLocalTime = Math.max(cachedTime, localMsgTime);

        // WhatsApp Pure Post Office Architecture:
        // Server deletes delivered messages, so local device storage is master.
        const preferLocal = (bestLocalTime > 0) && (
          !res.lastMessage ||
          bestLocalTime >= serverTime ||
          (serverTime > 0 && Math.abs(bestLocalTime - serverTime) > 60000 && bestLocalTime > serverTime) ||
          localMsgTime > 0
        );

        if (preferLocal) {
          if (localMsgTime >= cachedTime && localLastMsg) {
            const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
            const isFromMe = myVars.has(String(localLastMsg.senderId));
            let snippet = (localLastMsg.type === 'stealth_dust' || localLastMsg.isDustText)
              ? '⚡ Stealth Dust Text'
              : localLastMsg.type === 'text' ? (localLastMsg.content || '')
              : localLastMsg.type === '3d_text' ? `✨ 3D: ${localLastMsg.content}`
              : localLastMsg.type === 'image' ? '📷 Photo'
              : localLastMsg.type === 'video' ? '🎥 Video'
              : localLastMsg.type === 'voice' || localLastMsg.type === 'audio' ? '🎤 Voice message'
              : localLastMsg.type === 'gift' ? '🎁 Gift'
              : localLastMsg.type === 'poll' ? '📊 Poll'
              : 'File attachment';
            res.lastMessage = snippet;
            res.lastMessageTime = localLastMsg.timestamp || localLastMsg.createdAt;
            res.lastMessageTimestamp = localLastMsg.timestamp || localLastMsg.createdAt;
            res.lastMessageFromMe = isFromMe;
            res.lastMessageStatus = localLastMsg.status || 'sent';
            res.lastMessageType = localLastMsg.type || 'text';
          } else if (cachedMatch?.lastMessage) {
            res.lastMessage = cachedMatch.lastMessage;
            res.lastMessageTime = cachedMatch.lastMessageTime;
            res.lastMessageTimestamp = cachedMatch.lastMessageTimestamp;
            res.lastMessageFromMe = cachedMatch.lastMessageFromMe;
            res.lastMessageStatus = cachedMatch.lastMessageStatus;
            res.lastMessageType = cachedMatch.lastMessageType || res.lastMessageType;
          }
        }
      }

      const isCurrentlyActive = Boolean(
        activeChatRef.current && (
          res.id === activeChatRef.current.id ||
          res._id === activeChatRef.current.id ||
          res.id === activeChatRef.current._id ||
          res._id === activeChatRef.current._id ||
          (res.username && activeChatRef.current.username && String(res.username).toLowerCase() === String(activeChatRef.current.username).toLowerCase())
        )
      );
      if (isCurrentlyActive) {
        res.unreadCount = 0;
      } else {
        res.unreadCount = Math.max(Number(res.unreadCount) || 0, Number(cachedMatch?.unreadCount) || 0);
      }
      return res;
    });

    // Preserve local chats not present in server data yet
    const serverKeys = new Set(serverMapped.flatMap(s => [s.id, s._id, s.username && String(s.username).toLowerCase()].filter(Boolean)));
    const extraLocal = cachedList.filter(c =>
      !serverKeys.has(c.id) &&
      (!c._id || !serverKeys.has(c._id)) &&
      (!c.username || !serverKeys.has(String(c.username).toLowerCase()))
    );

    const combined = [...serverMapped, ...extraLocal];
    const seenKeys = new Set();
    const finalSorted = combined
      .filter(c => {
        if (!c || !c.id || c.id === 'user' || c.id === 'undefined') return false;
        if (deletedSet.has(c.id) || (c._id && deletedSet.has(c._id))) return false;
        const key = c.id || c._id;
        if (seenKeys.has(key)) return false;
        if (c.username && seenKeys.has(c.username)) return false;
        seenKeys.add(key);
        if (c.username) seenKeys.add(c.username);
        return true;
      })
      .sort((a, b) => {
        const tA = new Date(a.lastMessageTimestamp || a.lastMessageTime || 0).getTime();
        const tB = new Date(b.lastMessageTimestamp || b.lastMessageTime || 0).getTime();
        return tB - tA;
      });

    return finalSorted;
  }, [user]);

  const mergeServerGroupsWithCache = useCallback((serverGroups = []) => {
    const curUid = user?.id || user?._id || getCachedUser()?.id || getCachedUser()?._id;
    const cachedList = curUid ? getCachedGroups(curUid) : [];
    const cachedById = new Map();
    (cachedList || []).forEach(g => {
      if (g?.id) cachedById.set(String(g.id), g);
      if (g?._id) cachedById.set(String(g._id), g);
    });

    const merged = (serverGroups || []).map(srv => {
      if (!srv) return srv;
      const gid = String(srv.id || srv._id || '');
      const cached = cachedById.get(gid) || (srv._id ? cachedById.get(String(srv._id)) : null);
      const isViewingNow = Boolean(
        activeChatRef.current?.isGroup &&
        (String(activeChatRef.current.id || '') === gid || String(activeChatRef.current._id || '') === gid)
      );

      const srvUnread = Number(srv.unreadCount) || 0;
      const cachedUnread = Number(cached?.unreadCount) || 0;
      const unreadCount = isViewingNow ? 0 : Math.max(srvUnread, cachedUnread);

      const srvTime = new Date(srv.lastMessageTimestamp || srv.lastMessageTime || 0).getTime();
      const cachedTime = new Date(cached?.lastMessageTimestamp || cached?.lastMessageTime || 0).getTime();
      const useCachedPreview = Boolean(cached?.lastMessage && cachedTime >= srvTime);

      return {
        ...cached,
        ...srv,
        lastMessage: useCachedPreview ? cached.lastMessage : (srv.lastMessage || cached?.lastMessage || ''),
        lastMessageTime: useCachedPreview ? cached.lastMessageTime : (srv.lastMessageTime || cached?.lastMessageTime || null),
        lastMessageTimestamp: useCachedPreview ? cached.lastMessageTimestamp : (srv.lastMessageTimestamp || srv.lastMessageTime || cached?.lastMessageTimestamp || null),
        lastMessageId: useCachedPreview ? cached.lastMessageId : (srv.lastMessageId || cached?.lastMessageId || null),
        unreadCount
      };
    });

    merged.sort((a, b) => {
      const tA = new Date(a.lastMessageTimestamp || a.lastMessageTime || a.createdAt || 0).getTime();
      const tB = new Date(b.lastMessageTimestamp || b.lastMessageTime || b.createdAt || 0).getTime();
      return tB - tA;
    });
    return merged;
  }, [user?.id, user?._id]);

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);

    // Hard safety guarantee: refresh spinner NEVER spins longer than 1.2 seconds!
    const hardSafetyTimer = setTimeout(() => {
      setIsRefreshing(false);
    }, 1200);

    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) {
      clearTimeout(hardSafetyTimer);
      setIsRefreshing(false);
      return;
    }

    const controller = new AbortController();
    const fetchTimeout = setTimeout(() => controller.abort(), 3500);

    try {
      // 1. Fetch fresh users, recent conversations, groups, and friendship info in parallel
      const [usersRes, recentRes, groupsRes] = await Promise.allSettled([
        fetch(`${BACKEND_URL}/api/users?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` }, signal: controller.signal }),
        fetch(`${BACKEND_URL}/api/users/recent?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` }, signal: controller.signal }),
        fetch(`${BACKEND_URL}/api/groups?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${curToken}` }, signal: controller.signal }),
        loadFriendshipInfo(controller.signal)
      ]);

      let freshUsers = [];
      if (usersRes.status === 'fulfilled' && usersRes.value?.ok) {
        freshUsers = await parseSafeJson(usersRes.value);
        if (Array.isArray(freshUsers)) {
          setAllUsers(freshUsers);
          if (user?.id) setCachedAllUsers(user.id, freshUsers);
          try {
            const avatars = freshUsers.map(u => u.avatar).filter(Boolean);
            if (avatars.length > 0) preloadMediaUrls(avatars);
          } catch (_) {}
        }
      }

      if (groupsRes.status === 'fulfilled' && groupsRes.value?.ok) {
        const groupsData = await parseSafeJson(groupsRes.value);
        if (Array.isArray(groupsData)) {
          const mergedGroups = mergeServerGroupsWithCache(groupsData);
          setGroups(mergedGroups);
          if (user?.id) setCachedGroups(user.id, mergedGroups);
        }
      }

      if (recentRes.status === 'fulfilled' && recentRes.value?.ok) {
        const recentData = await parseSafeJson(recentRes.value);
        if (Array.isArray(recentData)) {
          const finalSorted = resolveMergedRecentChats(recentData, freshUsers);
          setRecentChats(finalSorted);
          if (user?.id) setCachedRecentChats(user.id, finalSorted);
        }
      }

      // 2. Re-establish socket connection & setup if needed
      if (socket) {
        if (!socket.connected) socket.connect();
        if (user?.id) socket.emit('setup', user.id);
      }
    } catch (e) {
      console.warn('Manual refresh error:', e);
    } finally {
      clearTimeout(fetchTimeout);
      clearTimeout(hardSafetyTimer);
      setIsRefreshing(false);
    }
  };

  const loadRecentChats = useCallback(() => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;
    fetch(`${BACKEND_URL}/api/users/recent?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${curToken}` }
    })
      .then(res => parseSafeJson(res))
      .then(data => {
        if (Array.isArray(data)) {
          const finalSorted = resolveMergedRecentChats(data);
          if (finalSorted.length > 0 || (user?.id ? getCachedRecentChats(user.id) : []).length === 0) {
            setRecentChats(finalSorted);
            if (user?.id) {
              setCachedRecentChats(user.id, finalSorted);
            }
          }
        }
      })
      .catch(() => {
        // Offline: restore from cache
        if (user?.id) {
          const deletedSet = getDeletedChatIds(user.id);
          const cached = getCachedRecentChats(user.id).filter(c => !deletedSet.has(c.id) && (!c._id || !deletedSet.has(c._id)));
          if (cached.length > 0) setRecentChats(cached);
        }
      });
  }, [token, user, resolveMergedRecentChats]);

  const loadGroups = useCallback(() => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;
    fetch(`${BACKEND_URL}/api/groups?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${curToken}` }
    })
      .then(res => parseSafeJson(res))
      .then(data => {
        if (Array.isArray(data)) {
          const mergedGroups = mergeServerGroupsWithCache(data);
          setGroups(mergedGroups);
          if (user?.id) {
            setCachedGroups(user.id, mergedGroups);
          }
        }
      })
      .catch(() => {
        // Offline: restore from cache
        if (user?.id) {
          const cached = getCachedGroups(user.id);
          if (cached.length > 0) setGroups(cached);
        }
      });
  }, [token, user?.id]);

  const loadAllUsers = useCallback(() => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;
    fetch(`${BACKEND_URL}/api/users?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${curToken}` }
    })
      .then(res => parseSafeJson(res))
      .then(data => {
        if (Array.isArray(data)) {
          setAllUsers(data);
          if (user?.id) {
            setCachedAllUsers(user.id, data);
          }
        }
      })
      .catch(() => {
        // Offline: already loaded from cache in state
      });
  }, [token, user?.id]);

  // Background silent revalidation on window focus and socket reconnect (throttled to 60s)
  useEffect(() => {
    const handleRevalidate = () => {
      const now = Date.now();
      if (now - lastRevalidateRef.current < 60000) {
        return;
      }
      lastRevalidateRef.current = now;
      loadRecentChats();
      loadAllUsers();
      loadFriendshipInfo();
    };

    window.addEventListener('focus', handleRevalidate);
    if (socket) {
      socket.on('connect', handleRevalidate);
    }

    return () => {
      window.removeEventListener('focus', handleRevalidate);
      if (socket) {
        socket.off('connect', handleRevalidate);
      }
    };
  }, [socket, loadRecentChats, loadAllUsers, loadFriendshipInfo]);

  // Auto-sync fresh avatars, VIP/Pro neon status, and badges from allUsers into recentChats
  useEffect(() => {
    if (allUsers.length > 0 && recentChats.length > 0) {
      const uMap = new Map();
      allUsers.forEach(u => {
        if (u.id) uMap.set(u.id, u);
        if (u._id) uMap.set(u._id, u);
        if (u.username) uMap.set(u.username, u);
      });
      let changed = false;
      const synced = recentChats.map(item => {
        const fresh = uMap.get(item.id) || (item.username ? uMap.get(item.username) : null);
        if (!fresh) return item;
        let itemChanged = false;
        let updated = { ...item };
        if (fresh.avatar && fresh.avatar !== item.avatar) {
          updated.avatar = fresh.avatar;
          itemChanged = true;
        }
        if (fresh.isPro !== undefined && Boolean(fresh.isPro) !== Boolean(item.isPro)) {
          updated.isPro = Boolean(fresh.isPro);
          itemChanged = true;
        }
        if (fresh.proTier && fresh.proTier !== item.proTier) {
          updated.proTier = fresh.proTier;
          itemChanged = true;
        }
        if (fresh.customBadge !== undefined && fresh.customBadge !== item.customBadge) {
          updated.customBadge = fresh.customBadge;
          itemChanged = true;
        }
        if (fresh.displayName && fresh.displayName !== item.displayName) {
          updated.displayName = fresh.displayName;
          itemChanged = true;
        }
        if (fresh.hasKingCrown !== undefined && Boolean(fresh.hasKingCrown) !== Boolean(item.hasKingCrown)) {
          updated.hasKingCrown = Boolean(fresh.hasKingCrown);
          itemChanged = true;
        }
        if (fresh.hasSilverCrown !== undefined && Boolean(fresh.hasSilverCrown) !== Boolean(item.hasSilverCrown)) {
          updated.hasSilverCrown = Boolean(fresh.hasSilverCrown);
          itemChanged = true;
        }
        if (fresh.hasStreakCrown !== undefined && Boolean(fresh.hasStreakCrown) !== Boolean(item.hasStreakCrown)) {
          updated.hasStreakCrown = Boolean(fresh.hasStreakCrown);
          itemChanged = true;
        }
        if (itemChanged) changed = true;
        return itemChanged ? updated : item;
      });
      if (changed) {
        setRecentChats(synced);
        if (user?.id) setCachedRecentChats(user.id, synced);
      }
    }
  }, [allUsers]);

  useEffect(() => {
    loadRecentChats();
    loadGroups();
    loadAllUsers();
  }, [loadRecentChats, loadGroups, loadAllUsers]);



  useEffect(() => {
    const curUid = user?.id || user?._id;
    if (activeChat && curUid) {
      const targetChatId = activeChat.id || activeChat._id || activeChat.chatId;
      if (targetChatId) clearUnreadCount(curUid, targetChatId);
      if (activeChat.id && activeChat.id !== targetChatId) clearUnreadCount(curUid, activeChat.id);
      if (activeChat._id && activeChat._id !== targetChatId) clearUnreadCount(curUid, activeChat._id);
      if (activeChat.chatId && activeChat.chatId !== targetChatId) clearUnreadCount(curUid, activeChat.chatId);

      if (activeChat.isGroup || String(targetChatId || '').startsWith('group_')) {
        clearGroupUnreadCount(curUid, targetChatId);
        setGroups(prev => {
          const next = prev.map(g => (
            g && (g.id === activeChat.id || g._id === activeChat.id || g.id === targetChatId || g._id === targetChatId)
          ) ? { ...g, unreadCount: 0 } : g);
          setCachedGroups(curUid, next);
          return next;
        });
      } else {
        setRecentChats(prev => {
          const next = prev.map(u => (
            u.id === activeChat.id ||
            (activeChat._id && (u.id === activeChat._id || u._id === activeChat._id)) ||
            (u._id && activeChat.id && u._id === activeChat.id) ||
            (u.username && activeChat.username && u.username === activeChat.username) ||
            (activeChat.chatId && (
              activeChat.chatId.includes(u.id) ||
              (u._id && activeChat.chatId.includes(String(u._id))) ||
              (activeChat.chatId.includes('::') && activeChat.chatId.split('::').some(p => p === u.id || p === u._id))
            ))
          ) ? { ...u, unreadCount: 0 } : u);
          setCachedRecentChats(curUid, next);
          return next;
        });
      }
    }
  }, [activeChat, user?.id, user?._id]);

  useEffect(() => {
    if (!socket) return;

    // Instant zero-latency chat list reordering on message send or receive (0ms)
    // Consolidates update path with updateRecentChatSnippet as single source of truth
    const handleSidebarNewMessage = async (msg) => {
      if (!msg) return;

      const curUid = user?.id || user?._id;
      const isMyMsg = Boolean(
        user?.id && (
          msg.senderId === user.id ||
          (user._id && msg.senderId === user._id) ||
          (user.username && msg.senderId === user.username)
        )
      );

      // Decrypt message if incoming encrypted message and not yet decrypted
      let effectiveMsg = msg;
      if (!isMyMsg && effectiveMsg.isEncrypted && !effectiveMsg._decrypted) {
        let privKey = myIdentityRef.current?.keyPair?.privateKey;
        if (!privKey && user?.id) {
          try {
            const ident = await getOrInitDeviceIdentity(user.id);
            myIdentityRef.current = ident;
            privKey = ident?.keyPair?.privateKey;
          } catch {}
        }
        if (privKey) {
          try {
            effectiveMsg = await decryptMessageIfNeeded(effectiveMsg, privKey);
          } catch (e) {
            console.warn('Sidebar decrypt error:', e);
          }
        }
      }

      const msgKey = effectiveMsg.id || effectiveMsg.clientTempId || effectiveMsg._id || (effectiveMsg.chatId + '_' + (effectiveMsg.timestamp || ''));
      const isAlreadyProcessed = msgKey ? processedMsgIdsRef.current.get(msgKey) : null;
      if (isAlreadyProcessed === 'decrypted') return;
      if (isAlreadyProcessed === 'raw' && !effectiveMsg._decrypted) return;

      if (msgKey) {
        processedMsgIdsRef.current.set(msgKey, effectiveMsg._decrypted ? 'decrypted' : 'raw');
        if (processedMsgIdsRef.current.size > 200) {
          const keys = Array.from(processedMsgIdsRef.current.keys());
          for (let i = 0; i < 100; i++) {
            processedMsgIdsRef.current.delete(keys[i]);
          }
        }
      }

      const targetId = isMyMsg ? effectiveMsg.receiverId : (effectiveMsg.isGroup ? effectiveMsg.chatId : effectiveMsg.senderId);
      if (!targetId && !effectiveMsg.chatId) return;

      const isGroupMsg = Boolean(effectiveMsg.isGroup || String(effectiveMsg.chatId || '').startsWith('group_'));
      const isDocumentVisible = typeof document === 'undefined' || (document.visibilityState === 'visible' && !document.hidden);
      const isCurrentlyViewing = isDocumentVisible && Boolean(
        activeChatRef.current && (
          isGroupMsg
            ? (activeChatRef.current.isGroup && (activeChatRef.current.id === effectiveMsg.chatId || activeChatRef.current._id === effectiveMsg.chatId || activeChatRef.current.id === targetId))
            : (!activeChatRef.current.isGroup && (
                activeChatRef.current.id === targetId ||
                activeChatRef.current._id === targetId ||
                (targetId && activeChatRef.current.username && String(activeChatRef.current.username).toLowerCase() === String(targetId).toLowerCase()) ||
                (effectiveMsg.senderUsername && activeChatRef.current.username && String(activeChatRef.current.username).toLowerCase() === String(effectiveMsg.senderUsername).toLowerCase()) ||
                (effectiveMsg.senderName && activeChatRef.current.username && String(activeChatRef.current.username).toLowerCase() === String(effectiveMsg.senderName).toLowerCase()) ||
                (effectiveMsg.senderName && activeChatRef.current.displayName && String(activeChatRef.current.displayName).toLowerCase() === String(effectiveMsg.senderName).toLowerCase())
              ))
        )
      );

      if (!isMyMsg && !isCurrentlyViewing) {
        try { playSound('received'); } catch {}
      }

      if (isGroupMsg) {
        const targetGroupId = effectiveMsg.chatId || targetId;
        if (curUid && targetGroupId) {
          const cachedGroupsNow = getCachedGroups(curUid);
          const msgId = effectiveMsg.id || effectiveMsg._id || effectiveMsg.clientTempId;
          const alreadyInGroupCache = cachedGroupsNow.some(g =>
            g && (String(g.id || '') === String(targetGroupId) || String(g._id || '') === String(targetGroupId)) &&
            msgId && (g.lastMessageId === msgId || g.lastMessageClientTempId === msgId)
          );
          if (!alreadyInGroupCache) {
            updateGroupSnippet(curUid, targetGroupId, effectiveMsg, {
              isViewing: isCurrentlyViewing,
              increment: !isCurrentlyViewing && !isMyMsg
            });
          } else {
            setGroups(cachedGroupsNow);
          }
        }
        return;
      }

      // Check if cache has already recorded this 1-on-1 message snippet
      if (curUid && effectiveMsg.chatId) {
        const freshRecent = getCachedRecentChats(curUid);
        const msgId = effectiveMsg.id || effectiveMsg._id || effectiveMsg.clientTempId;
        const alreadyInCache = freshRecent.some(c =>
          msgId && (c.lastMessageId === msgId || c.lastMessageClientTempId === msgId)
        );

        if (!alreadyInCache) {
          updateRecentChatSnippet(curUid, effectiveMsg.chatId, effectiveMsg, null, {
            isViewing: isCurrentlyViewing,
            increment: !isCurrentlyViewing && !isMyMsg
          });
        }

        const deletedSet = getDeletedChatIds(curUid);
        const updatedRecent = getCachedRecentChats(curUid).filter(c =>
          c && !c.isGroup && !String(c.id || '').startsWith('group_') && !deletedSet.has(c.id) && (!c._id || !deletedSet.has(c._id))
        );
        setRecentChats(updatedRecent);
      }
    };

    const handleWindowMessage = (e) => {
      if (e.detail) {
        handleSidebarNewMessage(e.detail);
      }
    };
    // Single source of truth for new messages: decrypted & locally persisted event from SocketContext
    window.addEventListener('pulsechat_new_message', handleWindowMessage);

    // Emoji Reaction update in chat list
    const handleReactionUpdated = (data) => {
      if (!data || !data.emoji) return;
      const { chatId: cId, emoji, userId: reactorId, isAdded } = data;
      const isMe = Boolean(
        user?.id && (reactorId === user.id || (user._id && reactorId === user._id) || (user.username && reactorId === user.username))
      );
      if (isMe || !isAdded) return;

      setRecentChats(prev => {
        let found = false;
        const cParts = parseChatParticipants(cId) || (typeof cId === 'string' && (cId.includes('::') ? cId.split('::') : cId.split('_')));
        const updated = prev.map(c => {
          const isMatch = Boolean(
            c.id === cId ||
            c.id === reactorId ||
            c._id === reactorId ||
            (c.username && c.username === reactorId) ||
            (Array.isArray(cParts) && (
              (c.id && cParts.includes(c.id)) ||
              (c._id && cParts.includes(String(c._id))) ||
              (c.username && cParts.includes(c.username))
            ))
          );
          if (isMatch) {
            found = true;
            return {
              ...c,
              lastMessageStatus: 'read'
            };
          }
          return c;
        });

        if (found) {
          if (user?.id) setCachedRecentChats(user.id, updated);
          return updated;
        }
        return prev;
      });

      if (cId) {
        markAllCachedMessagesRead(cId, user?.id);
      }
    };
    socket.on('reaction_updated', handleReactionUpdated);

    // Instant delivery tick update in chat list
    const handleDeliveryUpdate = ({ messageId, clientTempId, chatId: cId, canonicalChatId, status }) => {
      setRecentChats(prev => {
        let updatedAny = false;
        const next = prev.map(c => {
          const isMatch = Boolean(
            c.id === cId ||
            c._id === cId ||
            c.id === canonicalChatId ||
            c._id === canonicalChatId ||
            (c.username && (c.username === cId || c.username === canonicalChatId)) ||
            (c.chatId && (c.chatId === cId || c.chatId === canonicalChatId)) ||
            (typeof cId === 'string' && (
              (c.id && cId.includes(c.id)) ||
              (c._id && cId.includes(String(c._id))) ||
              (c.username && cId.toLowerCase().includes(c.username.toLowerCase()))
            )) ||
            (typeof canonicalChatId === 'string' && (
              (c.id && canonicalChatId.includes(c.id)) ||
              (c._id && canonicalChatId.includes(String(c._id))) ||
              (c.username && canonicalChatId.toLowerCase().includes(c.username.toLowerCase()))
            ))
          );
          if (isMatch) {
            updatedAny = true;
            return { ...c, lastMessageStatus: (c.lastMessageStatus === 'read' ? 'read' : (status || 'delivered')) };
          }
          return c;
        });
        const curUid = user?.id || user?._id;
        if (updatedAny && curUid) {
          setCachedRecentChats(curUid, next);
          if (user?.id && user?._id && user.id !== user._id) {
            setCachedRecentChats(user._id, next);
          }
        }
        return next;
      });
      if (cId) {
        if (messageId) {
          updateCachedMessageStatus(cId, messageId, { status: 'delivered' });
        }
        if (clientTempId) {
          updateCachedMessageStatus(cId, clientTempId, { status: 'delivered' });
        }
        if (!messageId && !clientTempId) {
          markAllCachedMessagesDelivered(cId, user?.id);
        }
      }
      if (canonicalChatId && canonicalChatId !== cId) {
        if (messageId) {
          updateCachedMessageStatus(canonicalChatId, messageId, { status: 'delivered' });
        }
        if (clientTempId) {
          updateCachedMessageStatus(canonicalChatId, clientTempId, { status: 'delivered' });
        }
        if (!messageId && !clientTempId) {
          markAllCachedMessagesDelivered(canonicalChatId, user?.id);
        }
      }
    };
    socket.on('message_delivered_update', handleDeliveryUpdate);
    socket.on('messages_delivered', ({ messageIds, clientTempIds, chatId: cId, canonicalChatId, status }) => {
      handleDeliveryUpdate({
        messageId: Array.isArray(messageIds) ? messageIds[0] : null,
        clientTempId: Array.isArray(clientTempIds) ? clientTempIds[0] : null,
        chatId: cId,
        canonicalChatId,
        status: status || 'delivered'
      });
    });

    const handleReadUpdate = ({ messageId, chatId: cId, canonicalChatId, status }) => {
      setRecentChats(prev => {
        let updatedAny = false;
        const next = prev.map(c => {
          const isMatch = Boolean(
            c.id === cId ||
            c._id === cId ||
            c.id === canonicalChatId ||
            c._id === canonicalChatId ||
            (c.username && (c.username === cId || c.username === canonicalChatId)) ||
            (c.chatId && (c.chatId === cId || c.chatId === canonicalChatId)) ||
            (typeof cId === 'string' && (
              (c.id && cId.includes(c.id)) ||
              (c._id && cId.includes(String(c._id))) ||
              (c.username && cId.toLowerCase().includes(c.username.toLowerCase()))
            )) ||
            (typeof canonicalChatId === 'string' && (
              (c.id && canonicalChatId.includes(c.id)) ||
              (c._id && canonicalChatId.includes(String(c._id))) ||
              (c.username && canonicalChatId.toLowerCase().includes(c.username.toLowerCase()))
            ))
          );
          if (isMatch) {
            updatedAny = true;
            return { ...c, lastMessageStatus: status || 'read' };
          }
          return c;
        });
        const curUid = user?.id || user?._id;
        if (updatedAny && curUid) {
          setCachedRecentChats(curUid, next);
          if (user?.id && user?._id && user.id !== user._id) {
            setCachedRecentChats(user._id, next);
          }
        }
        return next;
      });
      if (cId) {
        if (messageId) {
          updateCachedMessageStatus(cId, messageId, { status: status || 'read' });
        } else {
          markAllCachedMessagesRead(cId, user?.id);
        }
      }
      if (canonicalChatId && canonicalChatId !== cId) {
        if (messageId) {
          updateCachedMessageStatus(canonicalChatId, messageId, { status: status || 'read' });
        } else {
          markAllCachedMessagesRead(canonicalChatId, user?.id);
        }
      }
    };
    socket.on('message_read_update', handleReadUpdate);

    // Instant local read update (0ms, no network roundtrip needed)
    const handleChatRead = ({ chatId: cId, canonicalChatId, userId }) => {
      const readerStr = String(userId || '');
      const myIdStr = String(user?.id || '');
      const myMongoStr = String(user?._id || '');
      const myUserStr = String(user?.username || '');
      const isMe = !userId || readerStr === myIdStr || readerStr === myMongoStr || readerStr === myUserStr;
      const curUid = user?.id || user?._id || getCachedUser()?.id || getCachedUser()?._id;

      const isMatchingChat = (c) => {
        if (!c) return false;
        const targetIds = [cId, canonicalChatId].filter(Boolean);
        for (const tid of targetIds) {
          if (c.id === tid || c._id === tid || c.chatId === tid) return true;
          if (c.username && c.username === tid) return true;
          const parts = parseChatParticipants(tid) || (String(tid).includes('::') ? String(tid).split('::') : String(tid).split('_'));
          if (parts.length > 0 && (parts.includes(String(c.id)) || (c._id && parts.includes(String(c._id))))) return true;
          if (typeof tid === 'string' && (
            (c.id && tid.includes(c.id)) ||
            (c._id && tid.includes(String(c._id))) ||
            (c.username && tid.toLowerCase().includes(c.username.toLowerCase()))
          )) return true;
        }
        return false;
      };

      if (isMe && curUid) {
        if (cId) clearUnreadCount(curUid, cId);
        if (canonicalChatId && canonicalChatId !== cId) clearUnreadCount(curUid, canonicalChatId);
        setRecentChats(prev => {
          const next = prev.map(c => isMatchingChat(c) ? { ...c, unreadCount: 0 } : c);
          setCachedRecentChats(curUid, next);
          return next;
        });
        if (cId) clearGroupUnreadCount(curUid, cId);
        if (canonicalChatId && canonicalChatId !== cId) clearGroupUnreadCount(curUid, canonicalChatId);
        setGroups(prev => {
          const next = prev.map(g => (g.id === cId || g._id === cId || g.id === canonicalChatId) ? { ...g, unreadCount: 0 } : g);
          setCachedGroups(curUid, next);
          return next;
        });
      } else if (!isMe) {
        // Other user read my messages -> mark lastMessageStatus as read in recentChats AND local message storage
        setRecentChats(prev => {
          const next = prev.map(c => isMatchingChat(c) ? { ...c, lastMessageStatus: 'read' } : c);
          if (curUid) setCachedRecentChats(curUid, next);
          return next;
        });

        if (cId) {
          markAllCachedMessagesRead(cId, curUid);
        }
        if (canonicalChatId && canonicalChatId !== cId) {
          markAllCachedMessagesRead(canonicalChatId, curUid);
        }
      }
    };
    socket.on('chat_read_update', handleChatRead);

    const handleNewUser = (newUser) => {
      if (!newUser) return;
      if (user && (newUser.id === user.id || (user.username && newUser.username === user.username))) return;
      setAllUsers(prev => {
        if (prev.some(u => u.id === newUser.id || (u.username && newUser.username && u.username === newUser.username))) return prev;
        const next = [newUser, ...prev];
        if (user?.id) setCachedAllUsers(user.id, next);
        return next;
      });
    };

    const handleProfileUpdate = (data) => {
      if (!data) return;
      const { userId, userMongoId, username, displayName, avatar, status, isPro, proTier, customBadge, pulseSparks } = data;

      const isMatch = (u) => {
        if (!u) return false;
        if (u.id && (u.id === userId || (userMongoId && u.id === userMongoId))) return true;
        if (u._id && (u._id === userId || (userMongoId && u._id === userMongoId))) return true;
        if (username && u.username === username) return true;
        return false;
      };

      setAllUsers(prev => {
        const next = prev.map(u => isMatch(u) ? {
          ...u,
          ...(displayName !== undefined && displayName !== '' && { displayName }),
          ...(avatar !== undefined && avatar !== '' && { avatar }),
          ...(status !== undefined && { status }),
          ...(isPro !== undefined && { isPro: Boolean(isPro) }),
          ...(proTier !== undefined && { proTier }),
          ...(customBadge !== undefined && { customBadge }),
          ...(pulseSparks !== undefined && { pulseSparks })
        } : u);
        if (user?.id) setCachedAllUsers(user.id, next);
        return next;
      });

      setRecentChats(prev => {
        const next = prev.map(u => isMatch(u) ? {
          ...u,
          ...(displayName !== undefined && displayName !== '' && { displayName }),
          ...(avatar !== undefined && avatar !== '' && { avatar }),
          ...(status !== undefined && { status }),
          ...(isPro !== undefined && { isPro: Boolean(isPro) }),
          ...(proTier !== undefined && { proTier }),
          ...(customBadge !== undefined && { customBadge })
        } : u);
        if (user?.id) setCachedRecentChats(user.id, next);
        return next;
      });

      setSearchResults(prev => prev.map(u => isMatch(u) ? {
        ...u,
        ...(displayName !== undefined && displayName !== '' && { displayName }),
        ...(avatar !== undefined && avatar !== '' && { avatar }),
        ...(status !== undefined && { status }),
        ...(isPro !== undefined && { isPro: Boolean(isPro) }),
        ...(proTier !== undefined && { proTier }),
        ...(customBadge !== undefined && { customBadge })
      } : u));
    };

    socket.on('new_user_registered', handleNewUser);
    socket.on('user_profile_updated', handleProfileUpdate);

    const handleWindowEvent = (e) => {
      if (e.detail?.updates) {
        handleProfileUpdate({ userId: e.detail.targetUserId, ...e.detail.updates });
      }
    };
    window.addEventListener('pulsechat_user_profile_updated', handleWindowEvent);

    // Instant Group Updates Sync
    const handleGroupUpdated = (data) => {
      if (!data) return;
      const targetId = data.groupId || data.id || data._id;
      const updates = data.updates || data;
      setGroups(prev => {
        const next = prev.map(g => {
          if (g.id === targetId || g._id === targetId) {
            return {
              ...g,
              name: updates.name || g.name,
              avatar: updates.avatar || g.avatar,
              description: updates.description !== undefined ? updates.description : g.description
            };
          }
          return g;
        });
        if (user?.id) setCachedGroups(user.id, next);
        return next;
      });

      setRecentChats(prev => {
        const next = prev.map(c => {
          if (c.isGroup && (c.id === targetId || c._id === targetId)) {
            return {
              ...c,
              displayName: updates.name || c.displayName || c.name,
              name: updates.name || c.name,
              avatar: updates.avatar || c.avatar,
              description: updates.description !== undefined ? updates.description : c.description
            };
          }
          return c;
        });
        if (user?.id) setCachedRecentChats(user.id, next);
        return next;
      });
    };

    socket.on('group_updated', handleGroupUpdated);

    const handleWindowGroupEvent = (e) => {
      if (e.detail) {
        handleGroupUpdated(e.detail);
      }
    };
    window.addEventListener('pulsechat_group_updated', handleWindowGroupEvent);

    // Instant In-Chat Nicknames Sync
    const handleNicknameUpdated = (data) => {
      if (!data) return;
      const targetChat = data.chatId;
      const targetUserId = data.targetUserId ? String(data.targetUserId) : '';
      const nickname = (typeof data.nickname === 'string' && data.nickname.trim()) ? data.nickname.trim() : null;
      const nicks = (data.nicknames && typeof data.nicknames === 'object') ? data.nicknames : {};

      setRecentChats(prev => {
        const next = prev.map(c => {
          const cKeys = [c.id ? String(c.id) : null, c._id ? String(c._id) : null, c.username ? String(c.username) : null].filter(Boolean);
          const canonical = (c.id && user?.id) ? [user.id, c.id].sort().join('_') : '';
          const isTargetUser = cKeys.includes(targetUserId) || (targetUserId && targetUserId.includes(c.id));
          const isThisChat = targetChat && (
            targetChat === canonical ||
            targetChat === c.id ||
            data.originalChatId === canonical ||
            data.originalChatId === c.id ||
            targetChat.includes(c.id) ||
            (c.id && targetChat.includes(c.id.replace('user_', '')))
          );

          if (isTargetUser || isThisChat) {
            let resolvedNick = null;
            for (const k of cKeys) {
              if (nicks[k] && typeof nicks[k] === 'string' && nicks[k].trim()) {
                resolvedNick = nicks[k].trim();
                break;
              }
            }
            if (!resolvedNick && isTargetUser && nickname) {
              resolvedNick = nickname;
            }
            return {
              ...c,
              nickname: resolvedNick,
              nicknames: nicks
            };
          }
          return c;
        });
        if (user?.id) setCachedRecentChats(user.id, next);
        return next;
      });
    };

    socket.on('chat_nickname_updated', handleNicknameUpdated);

    const handleWindowNicknameEvent = (e) => {
      if (e.detail) {
        handleNicknameUpdated(e.detail);
      }
    };
    window.addEventListener('pulsechat_nickname_updated', handleWindowNicknameEvent);

    return () => {
      window.removeEventListener('pulsechat_new_message', handleWindowMessage);
      socket.off('reaction_updated', handleReactionUpdated);
      socket.off('message_delivered_update', handleDeliveryUpdate);
      socket.off('messages_delivered');
      socket.off('message_read_update', handleReadUpdate);
      socket.off('chat_read_update', handleChatRead);
      socket.off('new_user_registered', handleNewUser);
      socket.off('user_profile_updated', handleProfileUpdate);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('chat_nickname_updated', handleNicknameUpdated);
      window.removeEventListener('pulsechat_user_profile_updated', handleWindowEvent);
      window.removeEventListener('pulsechat_group_updated', handleWindowGroupEvent);
      window.removeEventListener('pulsechat_nickname_updated', handleWindowNicknameEvent);
    };
  }, [socket, user?.id, user?.username]);

  // Search Users — instant 0ms local in-memory display + 120ms debounced server search with React 18 Time-Slicing
  useEffect(() => {
    const q = deferredSearchQuery.trim().toLowerCase().replace(/^@/, '');
    if (q.length === 0) {
      setSearchResults([]);
      return;
    }

    // 1. Immediately search across all in-memory users & chats + offline cache (0ms instant response)
    const localUsers = getCachedAllUsers(user?.id) || [];
    const localRecent = getCachedRecentChats(user?.id) || [];

    const seenKeys = new Set();
    const candidatePool = [];
    for (const u of [...allUsers, ...recentChats, ...localUsers, ...localRecent]) {
      if (!u) continue;
      const key = u.id || u._id || u.username;
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);

      // Exclude current user from search results
      if (u.id === user?.id || (user?.username && u.username === user.username)) continue;
      candidatePool.push(u);
    }

    const candidateWithNicknames = candidatePool.map(u => {
      // Find private nickname set by current user for this contact
      const recentMatch = recentChats.find(r =>
        (r.id && u.id && r.id === u.id) ||
        (r._id && u._id && r._id === u._id) ||
        (r.username && u.username && r.username === u.username)
      ) || localRecent.find(r =>
        (r.id && u.id && r.id === u.id) ||
        (r._id && u._id && r._id === u._id) ||
        (r.username && u.username && r.username === u.username)
      );

      const privateNickname = (typeof u.nickname === 'string' && u.nickname.trim())
        ? u.nickname.trim()
        : (recentMatch && typeof recentMatch.nickname === 'string' && recentMatch.nickname.trim() ? recentMatch.nickname.trim() : '');

      return privateNickname ? { ...u, nickname: privateNickname } : u;
    });

    let isSubscribed = true;
    let localMatches = [];

    // Multithreaded Web Worker search off the UI thread (0ms Main-Thread Latency)
    runWorkerTask('SEARCH_CONTACTS', { contacts: candidateWithNicknames, query: q })
      .then(matches => {
        if (!isSubscribed) return;
        localMatches = Array.isArray(matches) ? matches : [];
        setSearchResults(localMatches);
      })
      .catch(() => {
        if (!isSubscribed) return;
        localMatches = candidateWithNicknames.filter(u => {
          const nameMatch = (u.displayName || '').toLowerCase().includes(q);
          const usernameMatch = (u.username || '').toLowerCase().includes(q);
          const emailMatch = (u.email || '').toLowerCase().includes(q);
          const nicknameMatch = (u.nickname || '').toLowerCase().includes(q);
          return nameMatch || usernameMatch || emailMatch || nicknameMatch;
        });
        setSearchResults(localMatches);
      });

    // 2. Fast server search with AbortController to fetch any newly created users without race conditions
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${BACKEND_URL}/api/users/search?q=${encodeURIComponent(q)}&t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${curToken}` },
        signal: controller.signal
      })
        .then(async (res) => {
          if (!res.ok || !isSubscribed) return;
          const text = await res.text();
          try {
            const data = JSON.parse(text);
            if (Array.isArray(data)) {
              if (user?.id && data.length > 0) mergeIntoAllUsersCache(user.id, data);
              const serverKeys = new Set(data.map(u => u.id || u.username));
              const merged = [
                ...data.map(u => {
                  const recentMatch = recentChats.find(r =>
                    (r.id && u.id && r.id === u.id) ||
                    (r.username && u.username && r.username === u.username)
                  ) || localRecent.find(r =>
                    (r.id && u.id && r.id === u.id) ||
                    (r.username && u.username && r.username === u.username)
                  );
                  if (recentMatch && recentMatch.nickname) {
                    return { ...u, nickname: recentMatch.nickname };
                  }
                  return u;
                }),
                ...localMatches.filter(u => !serverKeys.has(u.id || u.username))
              ];
              if (isSubscribed) setSearchResults(merged);
            }
          } catch (e) {}
        })
        .catch(() => {});
    }, 120);

    return () => {
      isSubscribed = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [deferredSearchQuery, token, user?.id]);

  const proceedSelectUser = (selectedUser) => {
    const curUid = user?.id || user?._id || getCachedUser()?.id || getCachedUser()?._id;
    const targetUserId = selectedUser?.id || selectedUser?._id;
    if (targetUserId && curUid) {
      const canonicalCid = [String(curUid), String(targetUserId)].sort().join('::');
      const legacyCid = [String(curUid), String(targetUserId)].sort().join('_');
      clearUnreadCount(curUid, targetUserId);
      clearUnreadCount(curUid, canonicalCid);
      clearUnreadCount(curUid, legacyCid);
      if (selectedUser.chatId) clearUnreadCount(curUid, selectedUser.chatId);
      setRecentChats(prev => {
        const next = prev.map(c => (
          c.id === targetUserId ||
          (selectedUser._id && (c.id === selectedUser._id || c._id === selectedUser._id)) ||
          (c._id && targetUserId && c._id === targetUserId) ||
          (c.username && selectedUser.username && c.username === selectedUser.username)
        ) ? { ...c, unreadCount: 0 } : c);
        setCachedRecentChats(curUid, next);
        return next;
      });
    }
    if (socket && curUid && targetUserId) {
      const canonicalCid = [String(curUid), String(targetUserId)].sort().join('::');
      const isCurGhost = (typeof window !== 'undefined' && localStorage.getItem('pulsechat_ghost_global') === 'true') || Boolean(user?.hideReadReceipts);
      socket.emit('mark_chat_read', { chatId: canonicalCid, userId: curUid, isGhost: isCurGhost });
    }
    startTransition(() => {
      setActiveChat(selectedUser);
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSelectUser = (selectedUser) => {
    const cid = selectedUser?.id && user?.id ? [user.id, selectedUser.id].sort().join('_') : selectedUser?.id;
    if (isChatLocked(cid)) {
      setPendingLockedChat({ type: 'user', data: selectedUser });
      setShowLockPinModal(true);
      return;
    }
    proceedSelectUser(selectedUser);
  };

  const proceedSelectGroup = (group) => {
    const curUid = user?.id || user?._id || getCachedUser()?.id || getCachedUser()?._id;
    const targetGid = group?.id || group?._id;
    if (targetGid && curUid) {
      clearUnreadCount(curUid, targetGid);
      clearGroupUnreadCount(curUid, targetGid);
      setGroups(prev => {
        const next = prev.map(g => (g.id === targetGid || g._id === targetGid) ? { ...g, unreadCount: 0 } : g);
        setCachedGroups(curUid, next);
        return next;
      });
      setRecentChats(prev => {
        const next = prev.map(c => c.id === targetGid ? { ...c, unreadCount: 0 } : c);
        setCachedRecentChats(curUid, next);
        return next;
      });
    }
    startTransition(() => {
      setActiveChat({
        ...group,
        isGroup: true,
        displayName: group.name,
        id: group.id
      });
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSelectGroup = (group) => {
    if (isChatLocked(group?.id)) {
      setPendingLockedChat({ type: 'group', data: group });
      setShowLockPinModal(true);
      return;
    }
    proceedSelectGroup(group);
  };

  rowCallbacksRef.current.handleSelectUser = handleSelectUser;
  rowCallbacksRef.current.handleSendFriendRequest = handleSendFriendRequest;
  rowCallbacksRef.current.handleCancelFriendRequest = handleCancelFriendRequest;

  const handlePanicWipe = () => {
    if (socket && user) {
      socket.emit('panic_wipe', { userId: user.id });
      setRecentChats([]);
      setActiveChat(null);
    }
    setShowPanicModal(false);
  };

  // Contacts to show when no search query: all registered users not yet in recent chats
  const contactsNotInRecent = useMemo(() => {
    if (!Array.isArray(allUsers)) return [];
    const hiddenSet = new Set(hiddenChatIdsState);
    const recentIds = new Set();
    const recentUsernames = new Set();
    for (let i = 0; i < recentChats.length; i++) {
      const r = recentChats[i];
      if (!r) continue;
      if (r.id) recentIds.add(String(r.id));
      if (r._id) recentIds.add(String(r._id));
      if (r.username) recentUsernames.add(String(r.username));
    }
    return allUsers.filter(u => {
      if (!u) return false;
      // Exclude logged in user themselves
      if (u.id === user?.id || (user?.username && u.username === user.username)) return false;
      // Exclude if hidden
      const cid = user?.id ? [user.id, u.id || u._id].sort().join('_') : (u.id || u._id);
      if (hiddenSet.has(cid) || isChatHidden(cid)) return false;
      // Exclude if already present in recent chats — O(1) Set lookup
      if (u.id && recentIds.has(String(u.id))) return false;
      if (u._id && recentIds.has(String(u._id))) return false;
      if (u.username && recentUsernames.has(String(u.username))) return false;
      return true;
    });
  }, [allUsers, recentChats, user?.id, user?.username, hiddenChatIdsState]);

  return (
    <div
      className={`sidebar-container ${activeChat ? 'mobile-hidden' : ''}`}
    >
      {/* Pinned Header only for Selection Action Bar or Archived View */}
      {selectedChatIds.length > 0 ? (
        <div
          className="sidebar-header"
          style={{
            padding: 'calc(6px + env(safe-area-inset-top, 0px)) 0.75rem 6px 0.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-sidebar)',
            color: 'var(--text-main)',
            minHeight: '52px'
          }}
        >
          {/* Left: Back button + Selected count */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={() => {
                setSelectedChatIds([]);
                setShowSelectionMoreMenu(false);
              }}
              className="icon-btn-ghost interactive-tap"
              title="Close Selection"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-main)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <ArrowLeft size={22} />
            </button>
            <span style={{ fontSize: '1.18rem', fontWeight: 700, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
              {selectedChatIds.length}
            </span>
          </div>

          {/* Right: Pin, Delete, Mute, Archive, 3-dot */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
            {/* Pin Chat */}
            <button
              onClick={handlePinSelected}
              className="icon-btn-ghost interactive-tap"
              title="Pin / Unpin Chat"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-main)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Pin size={19} />
            </button>

            {/* Delete Chat */}
            <button
              onClick={handleDeleteSelected}
              className="icon-btn-ghost interactive-tap"
              title="Delete Chat"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-main)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Trash2 size={19} />
            </button>

            {/* Mute Chat */}
            <button
              onClick={handleMuteSelected}
              className="icon-btn-ghost interactive-tap"
              title="Mute / Unmute Notifications"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-main)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <BellOff size={19} />
            </button>

            {/* Archive Chat */}
            <button
              onClick={handleArchiveSelected}
              className="icon-btn-ghost interactive-tap"
              title={isArchivedView ? "Unarchive Chat" : "Archive Chat"}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-main)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              {isArchivedView ? <ArchiveRestore size={19} /> : <Archive size={19} />}
            </button>

            {/* 3-Dot More Menu */}
            <div style={{ position: 'relative' }} ref={selectionMoreMenuRef}>
              <button
                onClick={() => setShowSelectionMoreMenu(prev => !prev)}
                className="icon-btn-ghost interactive-tap"
                title="More options"
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-main)',
                  background: showSelectionMoreMenu ? 'var(--hover-bg)' : 'transparent',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                <MoreVertical size={19} />
              </button>

              {showSelectionMoreMenu && (
                <div
                  className="topbar-dropdown-menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    right: 0,
                    width: '180px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
                    zIndex: 1200,
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    animation: 'pulseModalPop 0.16s cubic-bezier(0.16, 1, 0.3, 1)'
                  }}
                >
                  {/* 1. Select all */}
                  <button
                    onClick={handleSelectAllChats}
                    className="dropdown-menu-item interactive-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-main)',
                      fontSize: '0.88rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%'
                    }}
                  >
                    <CheckCheck size={16} color="var(--accent)" />
                    <span>Select all</span>
                  </button>

                  {/* 2. Chat lock */}
                  <button
                    onClick={handleLockSelectedChats}
                    className="dropdown-menu-item interactive-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-main)',
                      fontSize: '0.88rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%'
                    }}
                  >
                    <Lock size={16} color="var(--accent)" />
                    <span>Chat lock</span>
                  </button>

                  {/* 3. Clear chat */}
                  <button
                    onClick={handleClearSelectedChats}
                    className="dropdown-menu-item interactive-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-main)',
                      fontSize: '0.88rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%'
                    }}
                  >
                    <RotateCw size={16} color="var(--accent)" />
                    <span>Clear chat</span>
                  </button>

                  {/* 4. Block user */}
                  <button
                    onClick={handleBlockSelectedUsers}
                    className="dropdown-menu-item interactive-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: '#ef4444',
                      fontSize: '0.88rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%'
                    }}
                  >
                    <ShieldAlert size={16} color="#ef4444" />
                    <span>Block user</span>
                  </button>

                  {/* 5. User info */}
                  <button
                    onClick={handleViewUserInfo}
                    className="dropdown-menu-item interactive-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-main)',
                      fontSize: '0.88rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%'
                    }}
                  >
                    <Info size={16} color="var(--accent)" />
                    <span>User info</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : isArchivedView ? (
        <div
          className="sidebar-header"
          style={{
            padding: 'calc(8px + env(safe-area-inset-top, 0px)) 0.85rem 8px 0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-sidebar)',
            color: 'var(--text-main)',
            minHeight: '52px'
          }}
        >
          <button
            onClick={() => setIsArchivedView(false)}
            className="icon-btn-ghost interactive-tap"
            title="Back to chats"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-main)',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <ArrowLeft size={22} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 700, margin: 0, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
              Archived
            </h3>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              {totalArchivedCount} {totalArchivedCount === 1 ? 'chat' : 'chats'}
            </span>
          </div>
        </div>
      ) : null}

      {/* Unified Instagram-Style Page Scroller: Topbar + Vibes + Tabs + Search + All 5 Tab Views */}
      <div
        ref={listContainerRef}
        onScroll={handleListScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: 0,
          position: 'relative',
          touchAction: 'pan-y',
          WebkitOverflowScrolling: 'touch',
          willChange: 'scroll-position',
          contain: 'layout style'
        }}
      >
        {/* Instagram-Style Pull-to-Refresh Spinner (Ref-Driven) */}
        <div
          ref={pullSpinnerRef}
          style={{
            height: isRefreshing ? '48px' : '0px',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'height 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
            opacity: isRefreshing ? 1 : 0,
            pointerEvents: 'none',
            margin: isRefreshing ? '4px 0' : '0'
          }}
        >
          <div
            ref={pullIconRef}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: 'var(--bg-card)',
              border: '1.5px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
              transform: 'none',
              color: 'var(--accent)'
            }}
          >
            <RotateCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
          </div>
        </div>

      {selectedChatIds.length === 0 && !isArchivedView && (
        /* WhatsApp-Style Top App Header (scrolls with page like Instagram) */
        <div className="sidebar-header" style={{ padding: 'calc(6px + env(safe-area-inset-top, 0px)) 0.75rem 6px 0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', borderBottom: '1px solid var(--border)', background: 'var(--bg-sidebar)', overflow: 'visible', position: 'relative', zIndex: 45 }}>
        {/* Brand & User Chip */}
        <div
          className="user-profile-badge"
          onClick={openProfileModal}
          style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, minWidth: 0, cursor: 'pointer', overflow: 'visible' }}
          title="Click to view & edit your profile"
        >
          <div style={{ position: 'relative', flexShrink: 0, padding: '2px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
            <VibeAuraRing aura={myAura} size={40} hasCrown={Boolean(user?.hasKingCrown || user?.hasSilverCrown || user?.hasStreakCrown)}>
              <div
                className={getProAuraRingClass(myAura, user?.isPro)}
                style={{ position: 'relative', flexShrink: 0 }}
                onClick={handleOwnDpTap}
                title="Tap to view photo • Double-tap to switch account"
              >
              {user?.hasKingCrown ? (
                <div
                  style={{
                    position: 'absolute',
                    top: '-10px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    fontSize: '1.05rem',
                    filter: 'drop-shadow(0 2px 5px rgba(245, 158, 11, 0.95))',
                    zIndex: 10,
                    pointerEvents: 'none'
                  }}
                  title="👑 #1 Gold Leaderboard King"
                >
                  👑
                </div>
              ) : user?.hasSilverCrown ? (
                <div
                  style={{
                    position: 'absolute',
                    top: '-10px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    fontSize: '1.05rem',
                    filter: 'drop-shadow(0 2px 5px rgba(203, 213, 225, 0.95))',
                    zIndex: 10,
                    pointerEvents: 'none'
                  }}
                  title="👑 #2 Silver Leaderboard Champion"
                >
                  👑
                </div>
              ) : user?.hasStreakCrown ? (
                <div
                  style={{
                    position: 'absolute',
                    top: '-10px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    fontSize: '1.05rem',
                    filter: 'drop-shadow(0 2px 5px rgba(239, 68, 68, 0.95))',
                    zIndex: 10,
                    pointerEvents: 'none'
                  }}
                  title="👑 7-Day Gaming Streak Crown"
                >
                  👑
                </div>
              ) : null}
              <img
                src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user?.username || 'Pulse')}`}
                alt="Profile"
                className="user-avatar"
                onError={(e) => {
                  e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user?.username || 'Pulse')}`;
                }}
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: user?.hasKingCrown
                    ? '2.5px solid #fbbf24'
                    : user?.hasSilverCrown
                    ? '2.5px solid #cbd5e1'
                    : user?.hasStreakCrown
                    ? '2.5px solid #f97316'
                    : (user?.isPro ? 'none' : '2px solid var(--accent)'),
                  cursor: 'pointer'
                }}
              />
              {user?.isEmailVerified && (
                <CheckCircle2
                  size={13}
                  color="#10b981"
                  style={{ position: 'absolute', bottom: 0, right: 0, background: '#fff', borderRadius: '50%', zIndex: 4 }}
                />
              )}
            </div>
          </VibeAuraRing>
          {openProfileModal && (
            <button
              type="button"
              data-testid="topbar-dp-edit-btn"
              onClick={(e) => {
                e.stopPropagation();
                openProfileModal();
              }}
              title="Edit Profile"
              aria-label="Edit Profile"
              style={{
                position: 'absolute',
                top: '-2px',
                right: '-4px',
                width: '19px',
                height: '19px',
                padding: 0,
                borderRadius: '50%',
                background: 'var(--accent, #6366f1)',
                color: '#fff',
                border: '2px solid var(--bg-sidebar, #09090b)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                zIndex: 12,
                boxShadow: '0 2px 6px rgba(0,0,0,0.45)'
              }}
            >
              <Edit3 size={10} strokeWidth={2.5} />
            </button>
          )}
        </div>
          <div
            ref={switchAccountMenuRef}
            onClick={(e) => e.stopPropagation()}
            style={{ flex: 1, minWidth: 0, paddingRight: '2px', position: 'relative', cursor: 'pointer' }}
          >
            <div
              onClick={handleNameChipTap}
              title="Tap to switch account • Double-tap for quick switch"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'nowrap' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0, color: 'var(--text-main)', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user?.displayName || user?.username || 'PulseChat'}
                </h3>
                {user?.isPro && (
                  <PulseVipBadge size={15} showLabel={false} />
                )}
                <ChevronDown
                  size={14}
                  style={{
                    color: 'var(--text-muted)',
                    flexShrink: 0,
                    transform: showSwitchAccountMenu ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.16s ease'
                  }}
                />
              </div>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: 0, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span>@{user?.username}</span>
              </p>
            </div>

            {/* Quick Switch Account Dropdown (Opened from Topbar Name) */}
            {showSwitchAccountMenu && (
              <div
                className="topbar-dropdown-menu"
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 10px)',
                  left: '-44px',
                  width: '290px',
                  background: 'var(--bg-sidebar)',
                  border: '1px solid var(--border)',
                  borderRadius: '16px',
                  boxShadow: '0 12px 36px rgba(0,0,0,0.45)',
                  zIndex: 1100,
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  animation: 'pulseModalPop 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
                  cursor: 'default'
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ArrowRightLeft size={15} color="var(--accent)" />
                    <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)' }}>Switch Account</span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {savedAccounts?.length || 1} saved
                  </span>
                </div>

                {/* Account List */}
                <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(savedAccounts && savedAccounts.length > 0 ? savedAccounts : [{
                    id: user?.id,
                    username: user?.username,
                    displayName: user?.displayName || user?.username,
                    avatar: user?.avatar || '',
                    isPro: user?.isPro
                  }]).map(acc => {
                    const isActive = acc.id === user?.id || acc.username === user?.username;
                    return (
                      <div
                        key={acc.id || acc.username}
                        onClick={() => {
                          if (!isActive) {
                            switchAccount(acc.id);
                            setShowSwitchAccountMenu(false);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 10px',
                          borderRadius: '10px',
                          background: isActive ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-card)',
                          border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                          cursor: isActive ? 'default' : 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                          <div style={{ position: 'relative', flexShrink: 0 }}>
                            <img
                              src={acc.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${acc.username}`}
                              alt={acc.displayName}
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                objectFit: 'cover',
                                border: acc.isPro ? '2px solid #f59e0b' : (isActive ? '2px solid var(--accent)' : '1px solid var(--border)')
                              }}
                            />
                            {acc.isPro && (
                              <span style={{ position: 'absolute', bottom: -2, right: -2, fontSize: '0.6rem' }}>👑</span>
                            )}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {acc.displayName || acc.username}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              @{acc.username}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {isActive ? (
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--accent)', background: 'var(--bg-card)', padding: '2px 6px', borderRadius: '6px', border: '1px solid var(--accent)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <Check size={11} /> Active
                            </span>
                          ) : (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  switchAccount(acc.id);
                                  setShowSwitchAccountMenu(false);
                                }}
                                className="btn-primary"
                                style={{ padding: '3px 8px', fontSize: '0.72rem', borderRadius: '6px' }}
                              >
                                Switch
                              </button>
                              {savedAccounts?.length > 1 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeSavedAccount(acc.id);
                                  }}
                                  title="Remove account"
                                  className="icon-btn-ghost"
                                  style={{ padding: '3px', color: 'var(--text-muted)', borderRadius: '6px' }}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ height: '1px', background: 'var(--border)', margin: '2px 0' }} />

                {/* Add Another Account + View Profile */}
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={() => {
                      setShowSwitchAccountMenu(false);
                      addAccount();
                    }}
                    className="dropdown-menu-item"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'var(--bg-card)',
                      color: 'var(--accent)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      flex: 1,
                      justifyContent: 'center'
                    }}
                  >
                    <Plus size={15} />
                    <span>Add Account</span>
                  </button>
                  {openProfileModal && (
                    <button
                      onClick={() => {
                        setShowSwitchAccountMenu(false);
                        openProfileModal();
                      }}
                      className="dropdown-menu-item"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'var(--bg-card)',
                        color: 'var(--text-main)',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        justifyContent: 'center'
                      }}
                      title="View & edit your profile"
                    >
                      <User size={14} />
                      <span>Profile</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Topbar Actions: Heart Notifications + 3-Dot More Menu */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>

          {/* Topbar Instagram-style Heart Notifications Button */}
          {(() => {
            const totalNotifBadge = (pendingRequestsCount || 0) + (unreadNotifCount || 0);
            const isCustomTheme = Boolean(theme && !['midnight_amoled', 'dark', 'light', 'default'].includes(theme));
            return (
              <button
                onClick={() => {
                  setShowNotificationsModal(true);
                  markNotificationsSeen();
                }}
                title="Notifications"
                aria-label="Notifications"
                className="icon-btn-ghost"
                style={{
                  position: 'relative',
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'transparent',
                  border: 'none',
                  color: isCustomTheme ? 'var(--accent)' : 'var(--text-main)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'transform 0.15s ease',
                  cursor: 'pointer',
                  flexShrink: 0,
                  padding: 0
                }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.08)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
              >
                <Heart size={21} strokeWidth={2} />
                {totalNotifBadge > 0 && (
                  <span
                    aria-label={`${totalNotifBadge} unread notifications`}
                    style={{
                      position: 'absolute',
                      top: '5px',
                      right: '4px',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#ff3040',
                      border: '1.5px solid var(--bg-sidebar)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                      zIndex: 5
                    }}
                  />
                )}
              </button>
            );
          })()}

          {/* Topbar Single 3-Dot More Menu */}
          <div style={{ position: 'relative' }} ref={topMenuRef}>
          <button
            onClick={() => setShowTopMenu(prev => !prev)}
            title="Menu & Pulse Sparks"
            className="icon-btn-ghost"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: showTopMenu ? 'var(--hover-bg)' : 'var(--bg-card)',
              color: 'var(--text-main)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--border)',
              transition: 'all 0.2s ease'
            }}
          >
            <MoreVertical size={18} />
          </button>

          {showTopMenu && (
            <div
              className="topbar-dropdown-menu"
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '270px',
                background: 'var(--bg-sidebar)',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                boxShadow: '0 12px 36px rgba(0,0,0,0.45)',
                zIndex: 1100,
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                animation: 'pulseModalPop 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              {/* Sparks Wallet Balance Card */}
              <SidebarMenuSparksCard
                sparksBalance={user?.pulseSparks}
                onClick={() => {
                  setShowSparksWallet(true);
                  setShowTopMenu(false);
                }}
              />

              {/* Pulse VIP / Upgrade Button */}
              <SidebarMenuVipButton
                isPro={Boolean(user?.isPro)}
                onClick={() => {
                  setProModalTab('pro');
                  setShowProModal(true);
                  setShowTopMenu(false);
                }}
              />

              {/* Feature Tour Guide */}
              <SidebarMenuItem
                icon={Compass}
                iconColor="#38bdf8"
                label="Feature Tour Guide"
                onClick={() => {
                  setShowTopMenu(false);
                  setShowFeatureTourModal(true);
                }}
              />

              {/* Refer & Earn (Directly below Feature Tour Guide, heading name only, no description) */}
              <SidebarMenuItem
                icon={Sparkles}
                iconColor="#f59e0b"
                label="Refer & Earn"
                onClick={() => {
                  setShowTopMenu(false);
                  setShowReferEarnModal(true);
                }}
              />

              <div style={{ height: '1px', background: 'var(--border)', margin: '4px 0' }} />

              {/* Settings & Profile */}
              <SidebarMenuItem
                icon={Settings}
                iconColor="var(--text-muted)"
                label="Settings & Profile"
                onClick={() => {
                  setShowTopMenu(false);
                  openSettingsModal && openSettingsModal();
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
    )}

      {/* Pulse Vibes ⚡ 24-Hour Stories Bar (Hidden inside Games & Support tabs) */}
      {!isArchivedView && activeTab !== 'game' && activeTab !== 'support' && (
        <PulseVibesBar
          onOpenCreateVibe={() => setShowCreateVibe(true)}
          onOpenVibeViewer={(group, allGroups) => {
            setSelectedVibeGroup(group);
            if (allGroups) setAllVibeGroups(allGroups);
          }}
          onVibesStatusChange={handleVibesStatusChange}
          onOpenVibeSelector={() => setShowVibeSelector(true)}
          myAura={myAura}
          recentChats={recentChats}
        />
      )}

      {/* Offline Indicator Banner — only shows "Offline mode · Waiting for network" */}
      {!isOnline && (
        <div style={{
          background: '#18181b',
          borderBottom: '1px solid rgba(234, 179, 8, 0.4)',
          color: '#facc15',
          padding: '7px 16px',
          fontSize: '0.8rem',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
          zIndex: 50,
          position: 'relative'
        }}>
          <WifiOff size={14} color="#facc15" style={{ flexShrink: 0 }} />
          <span>Offline mode · Waiting for network</span>
        </div>
      )}

      {/* WhatsApp-Style Search Input (Shown only on Chats & Groups tabs) */}
      {(activeTab === 'chats' || activeTab === 'groups') && (() => {
        const isCustomTheme = Boolean(theme && !['midnight_amoled', 'dark', 'light', 'default'].includes(theme));
        return (
          <div style={{ padding: '0.65rem 1rem', background: 'var(--bg-sidebar)' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={18}
                style={{
                  position: 'absolute',
                  left: '14px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: isCustomTheme ? 'var(--accent)' : 'var(--text-main)',
                  opacity: isCustomTheme ? 0.92 : 0.7,
                  transition: 'color 0.16s ease'
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={isArchivedView ? "Search archived chats..." : "Search or start new chat..."}
                className="form-input input-with-icon"
                style={{
                  borderRadius: '24px',
                  fontSize: '0.92rem',
                  paddingBlock: '0.65rem',
                  borderColor: isCustomTheme ? 'color-mix(in srgb, var(--accent) 42%, var(--border))' : 'var(--border)',
                  background: isCustomTheme ? 'color-mix(in srgb, var(--accent) 8%, var(--bg-card))' : 'var(--bg-card)',
                  color: 'var(--text-main)'
                }}
              />
            </div>
          </div>
        );
      })()}

      {/* WhatsApp-Style Archived Row — positioned right below Search Input */}
      {!isArchivedView && totalArchivedCount > 0 && (activeTab === 'chats' || activeTab === 'groups') && (
        <div
          onClick={() => {
            setSelectedChatIds([]);
            setIsArchivedView(true);
          }}
          className="interactive-tap"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 16px',
            margin: '0.2rem 0.75rem 0.45rem 0.75rem',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Archive size={19} color="var(--accent)" />
            <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-main)' }}>Archived</span>
          </div>
          <span style={{
            fontSize: '0.74rem',
            fontWeight: 700,
            color: 'var(--accent)',
            background: 'rgba(99, 102, 241, 0.15)',
            padding: '2px 8px',
            borderRadius: '10px'
          }}>
            {totalArchivedCount}
          </span>
        </div>
      )}

      {/* Enable Notification Banner — only show if not dismissed & not already granted/denied */}
      {notifPermission === 'default' && (
        <div style={{
          margin: '0.4rem 0.75rem',
          padding: '0.65rem 0.85rem',
          borderRadius: '12px',
          background: 'rgba(99, 102, 241, 0.12)',
          border: '1px solid var(--accent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <Bell size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '0.78rem', color: 'var(--text-main)', lineHeight: 1.25 }}>
              Enable notifications for background messages
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
            <button
              onClick={async () => {
                const granted = await requestNotificationPermission(true, token);
                setNotifPermission(granted ? 'granted' : 'denied');
                if (granted) {
                  showPushNotification('PulseChat Notifications Active! 🔔', 'You will now receive message notifications outside the app.');
                }
              }}
              className="btn-primary"
              style={{ padding: '4px 12px', fontSize: '0.78rem', borderRadius: '8px' }}
            >
              Allow
            </button>
            <button
              onClick={() => {
                dismissNotificationBanner();
                setNotifPermission('dismissed');
              }}
              style={{
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '4px 8px',
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Dismiss — won't ask again"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Active Tab Content Panel inside Unified Scroller */}
      <div style={{ padding: '0.4rem 0.4rem calc(136px + env(safe-area-inset-bottom, 0px)) 0.4rem' }}>

        {/* SEARCH RESULTS — shown when user types in search box (works offline too) */}
        {searchQuery.trim().length > 0 ? (
          <div>
            <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', padding: '0.5rem 0.75rem', letterSpacing: '0.03em' }}>
              SEARCH RESULTS
            </p>
            {searchResults.length > 0 ? (
              searchResults.map(u => {
                const searchAura = !u.isGroup ? resolveUserAura(u, vibeAuras) : null;
                return (
                <div
                  key={u.id}
                  onClick={() => u.isGroup ? handleSelectGroup(u) : handleSelectUser(u)}
                  className={`chat-item-row ${activeChat?.id === u.id ? 'active' : ''}`}
                  style={{ padding: '0.85rem 0.75rem', gap: '0.85rem' }}
                >
                  <VibeAuraRing aura={searchAura} size={48} hasCrown={Boolean(u.hasKingCrown || u.hasSilverCrown || u.hasStreakCrown)} isGroup={u.isGroup}>
                    <div
                      className={!u.isGroup ? getProAuraRingClass(searchAura, u.isPro) : ''}
                      style={{ position: 'relative', flexShrink: 0 }}
                    >
                      {!u.isGroup && u.hasKingCrown ? (
                        <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(245, 158, 11, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
                      ) : !u.isGroup && u.hasSilverCrown ? (
                        <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(203, 213, 225, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
                      ) : !u.isGroup && u.hasStreakCrown ? (
                        <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(239, 68, 68, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
                      ) : null}
                      <img
                        src={u.avatar || (u.isGroup
                          ? `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(u.name || 'Group')}`
                          : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(u.username || u.displayName || 'User')}`)}
                        alt="Avatar"
                        onError={(e) => {
                          e.target.src = u.isGroup
                            ? `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(u.name || 'Group')}`
                            : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(u.username || u.displayName || 'User')}`;
                        }}
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: u.isGroup ? '14px' : '50%',
                          objectFit: 'cover',
                          border: !u.isGroup && u.hasKingCrown
                            ? '2.5px solid #fbbf24'
                            : !u.isGroup && u.hasSilverCrown
                            ? '2.5px solid #cbd5e1'
                            : !u.isGroup && u.hasStreakCrown
                            ? '2.5px solid #f97316'
                            : 'none'
                        }}
                      />
                      {!u.isGroup && !silentMode && onlineUsers.includes(u.id) && <div className="online-indicator-dot" style={{ width: '12px', height: '12px' }} />}
                    </div>
                  </VibeAuraRing>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: 600, margin: 0, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span>
                          {(typeof u.nickname === 'string' && u.nickname.trim()) ? (
                            <>
                              <span>{u.nickname}</span>
                              <span style={{ fontSize: '0.8rem', opacity: 0.7, marginLeft: '6px' }}>({u.displayName || u.name})</span>
                            </>
                          ) : (
                            u.displayName || u.name
                          )}
                        </span>
                        {isChatLocked(u.isGroup ? u.id : (user?.id ? [user.id, u.id].sort().join('_') : u.id)) && (
                          <span title="Locked Chat" style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center' }}>
                            🔒
                          </span>
                        )}
                        {!u.isGroup && u.isPro && (
                          <PulseVipBadge size={14} showLabel={false} />
                        )}
                      </h4>
                      {!u.isGroup && (
                        friendIdsSet.has(u.id) ? (
                          <span className="pulse-sync-btn synced" title="Pulse Frequency Synced">
                            <Sparkles size={12} /> Synced
                          </span>
                        ) : outgoingPendingIds.has(u.id) ? (
                          <button
                            type="button"
                            className="pulse-sync-btn pending"
                            onClick={(e) => handleCancelFriendRequest(e, u.id)}
                            title="Click to cancel sync request"
                            style={{ cursor: 'pointer' }}
                          >
                            <Clock size={12} /> Beaming...
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="pulse-sync-btn sync"
                            onClick={(e) => handleSendFriendRequest(e, u.id)}
                            title="Sync Pulse Frequency to connect"
                          >
                            <Sparkles size={12} /> Sync
                          </button>
                        )
                      )}
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {u.isGroup ? (u.description || `${u.members?.length || 0} members`) : `@${u.username}`}
                    </p>
                  </div>
                </div>
              );
              })
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem 1.5rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                <Search size={36} style={{ opacity: 0.25, marginBottom: '0.5rem' }} />
                <p style={{ margin: 0 }}>No contacts found for "{searchQuery}"</p>
                {!isOnline && <p style={{ fontSize: '0.78rem', marginTop: '0.4rem', color: '#eab308' }}>You are offline — only cached contacts shown</p>}
              </div>
            )}
          </div>

        ) : isArchivedView ? (
          /* DEDICATED ARCHIVED VIEW (Shows ALL Archived Chats & Groups) */
          <div>
            {allArchivedConversations.length > 0 ? (
              allArchivedConversations.map(c => {
                const cid = c.id || c._id;
                const isSelected = selectedChatIds.includes(cid);
                const isPinned = pinnedChatIds.includes(cid);
                const isLocked = isChatLocked(c.isGroup ? cid : (user?.id ? [user.id, cid].sort().join('_') : cid));
                const isMuted = isChatMuted(c.isGroup ? cid : (user?.id ? [user.id, cid].sort().join('_') : cid));

                return (
                  <div
                    key={cid}
                    onClick={(e) => handleChatItemClick(c, c.isGroup, e)}
                    onTouchStart={(e) => handleChatTouchStart(c, e)}
                    onTouchMove={handleChatTouchMove}
                    onTouchEnd={handleChatTouchEnd}
                    onTouchCancel={handleChatTouchCancel}
                    onMouseDown={(e) => handleChatMouseDown(c, e)}
                    onMouseMove={handleChatMouseMove}
                    onMouseUp={handleChatMouseUp}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedChatIds(prev => prev.includes(cid) ? prev : [...prev, cid]);
                    }}
                    className={`chat-item-row ${isSelected ? 'selected' : (activeChat?.id === c.id ? 'active' : '')}`}
                    style={{
                      padding: '0.85rem 0.75rem',
                      gap: '0.85rem',
                      background: isSelected ? 'rgba(99, 102, 241, 0.16)' : undefined,
                      boxShadow: isSelected ? 'inset 3px 0 0 var(--accent)' : undefined,
                      userSelect: 'none',
                      WebkitUserSelect: 'none',
                      WebkitTouchCallout: 'none',
                      touchAction: 'pan-y',
                      transition: 'background 0.15s ease'
                    }}
                  >
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <img
                        src={c.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(c.username || c.name || 'User')}`}
                        alt="Avatar"
                        loading="lazy"
                        decoding="async"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (selectedChatIds.length > 0) {
                            handleChatItemClick(c, c.isGroup, e);
                            return;
                          }
                          if (!c.isGroup) handleAvatarStoryClick(e, c);
                        }}
                        onError={(e) => {
                          e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(c.username || c.name || 'User')}`;
                        }}
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: c.isGroup ? '14px' : '50%',
                          cursor: 'pointer',
                          objectFit: 'cover'
                        }}
                      />
                      {!silentMode && onlineUsers.includes(c.id) && <div className="online-indicator-dot" style={{ width: '12px', height: '12px' }} />}
                      {isSelected && (
                        <div
                          style={{
                            position: 'absolute',
                            bottom: '-2px',
                            right: '-2px',
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            background: 'var(--accent)',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                            zIndex: 15
                          }}
                        >
                          <Check size={12} strokeWidth={3.2} />
                        </div>
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <h4 style={{ fontSize: '1rem', fontWeight: c.unreadCount > 0 ? 700 : 600, margin: 0, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span>{c.name || c.displayName || c.username || 'Chat'}</span>
                          {isPinned && <span title="Pinned Chat" style={{ fontSize: '0.8rem' }}>📌</span>}
                          {isLocked && <span title="Locked Chat" style={{ fontSize: '0.8rem' }}>🔒</span>}
                          {isMuted && <span title="Notifications Muted" style={{ fontSize: '0.8rem', opacity: 0.7 }}>🔕</span>}
                        </h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {(c.lastMessageTimestamp || c.lastMessageTime) && (
                            <span style={{ fontSize: '0.72rem', color: c.unreadCount > 0 ? '#38bdf8' : 'var(--text-muted)', fontWeight: c.unreadCount > 0 ? 600 : 400, flexShrink: 0 }}>
                              {formatChatListTime(c.lastMessageTimestamp || c.lastMessageTime)}
                            </span>
                          )}
                          {c.unreadCount > 0 && (
                            <span className="unread-badge">{c.unreadCount}</span>
                          )}
                        </div>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {(typeof c.lastMessage === 'string' ? c.lastMessage : c.lastMessage?.content) || c.description || (c.isGroup ? `${c.members?.length || 0} members` : `@${c.username}`)}
                      </p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: 'var(--text-muted)' }}>
                <Archive size={48} style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
                <h4 style={{ margin: '0 0 6px 0', fontSize: '1rem', color: 'var(--text-main)' }}>No archived chats</h4>
                <p style={{ margin: 0, fontSize: '0.84rem' }}>Hold any chat in your chat list to select and archive it.</p>
              </div>
            )}
          </div>
        ) : activeTab === 'game' ? (
          /* GAME TAB (Inline Pulse Zone) */
          <React.Suspense fallback={null}>
            <PulseZoneModal
              inlineMode={true}
              onClose={() => setActiveTab('chats')}
            />
          </React.Suspense>

        ) : activeTab === 'synced' ? (
          /* SYNCED FRIENDS TAB */
          <FriendsTab
            key="synced-tab"
            setActiveChat={handleSelectUser}
            onRequestsCountChange={setPendingRequestsCount}
            initialSubTab="friends"
            hideSubNav={true}
            onOpenFullDp={onOpenFullDp}
          />

        ) : activeTab === 'support' ? (
          /* DIRECT SUPPORT & HELPDESK TAB */
          <React.Suspense fallback={<div style={{ padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading Support...</div>}>
            <DirectSupportPanel />
          </React.Suspense>

        ) : activeTab === 'groups' ? (
          /* GROUPS TAB */
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem' }}>
              <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', margin: 0, letterSpacing: '0.03em' }}>GROUPS ({groups.length})</p>
              <button
                onClick={() => setShowCreateGroupModal(true)}
                style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: '0.85rem', cursor: 'pointer', fontWeight: 600 }}
              >
                + New Group
              </button>
            </div>

            {sortedGroups.length > 0 ? (
              sortedGroups.map(g => {
                const gid = g.id || g._id;
                return (
                  <GroupItemRow
                    key={gid}
                    group={g}
                    isPinned={pinnedChatIdSet.has(gid)}
                    isSelected={selectedChatIdSet.has(gid)}
                    isActive={activeChat?.id === g.id}
                    onClick={stableGroupRowClick}
                    onTouchStart={stableRowTouchStart}
                    onTouchMove={stableRowTouchMove}
                    onTouchEnd={stableRowTouchEnd}
                    onTouchCancel={stableRowTouchCancel}
                    onMouseDown={stableRowMouseDown}
                    onMouseMove={stableRowMouseMove}
                    onMouseUp={stableRowMouseUp}
                    onContextMenu={stableRowContextMenu}
                  />
                );
              })
            ) : (
              <div style={{ textAlign: 'center', padding: '3rem 1.5rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                <Users size={48} style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
                <p style={{ margin: 0 }}>No groups yet.</p>
                <button
                  onClick={() => setShowCreateGroupModal(true)}
                  className="btn-primary"
                  style={{ marginTop: '1rem', padding: '0.6rem 1.2rem', fontSize: '0.88rem' }}
                >
                  + Create First Group
                </button>
              </div>
            )}
          </div>

        ) : (
          /* CHATS TAB */
          <div>
            {/* Solo User Viral Launchpad — shown ONLY when 0 conversations & not searching */}
            {recentChats.length === 0 && !searchQuery.trim() && (
              <div style={{
                margin: '0.65rem 0.75rem 0.5rem 0.75rem',
                padding: '0.95rem',
                borderRadius: '18px',
                background: 'linear-gradient(155deg, color-mix(in srgb, var(--accent) 14%, var(--bg-card)), var(--bg-card))',
                border: '1px solid color-mix(in srgb, var(--accent) 28%, var(--border))',
                display: 'flex',
                flexDirection: 'column',
                gap: '9px'
              }}>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    ⚡ Your Private Circle Awaits
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.4 }}>
                    Search <strong style={{ color: 'var(--text-main)' }}>@username</strong> above or launch in 1 tap:
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${getPublicAppOrigin()}/u/${encodeURIComponent(user?.username || 'pulse')}`;
                    const text = `Join my private space on PulseChat — Watch movies together, vibe to music & chat privately! @${user?.username || 'pulse'}: ${shareUrl}`;
                    if (navigator.share) {
                      navigator.share({ title: 'Join me on PulseChat', text, url: shareUrl }).catch(() => {});
                    } else {
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#fff',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>💚 Invite Partner / Bestie on WhatsApp</span>
                  <span>↗</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    const askUrl = `${window.location.origin}/ask/${encodeURIComponent(user?.username || 'pulse')}`;
                    navigator.clipboard?.writeText(askUrl).catch(() => {});
                    const labelEl = e.currentTarget.querySelector('[data-copy-label]');
                    if (labelEl) {
                      const prev = labelEl.textContent;
                      labelEl.textContent = '✓ Copied!';
                      setTimeout(() => { if (labelEl) labelEl.textContent = prev; }, 1800);
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: '1px solid rgba(236, 72, 153, 0.35)',
                    background: 'rgba(236, 72, 153, 0.14)',
                    color: 'var(--text-main)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>🔥 Copy Anonymous /ask Link for IG</span>
                  <span data-copy-label style={{ color: '#f472b6', fontSize: '0.74rem', fontWeight: 800 }}>Copy</span>
                </button>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setActiveTab('game')}
                    style={{
                      flex: 1,
                      padding: '9px 10px',
                      borderRadius: '12px',
                      border: '1px solid var(--border)',
                      background: 'var(--hover-bg)',
                      color: 'var(--text-main)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    🎮 3D Games
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSnapCameraModal(true)}
                    style={{
                      flex: 1,
                      padding: '9px 10px',
                      borderRadius: '12px',
                      border: '1px solid var(--border)',
                      background: 'var(--hover-bg)',
                      color: 'var(--text-main)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    📸 AR Snap
                  </button>
                </div>
              </div>
            )}

            {/* Recent Conversations */}
            {sortedRecentChats.length > 0 && (
              <>
                {(chatsExpanded || sortedRecentChats.length <= 28 ? sortedRecentChats : sortedRecentChats.slice(0, 28)).map(u => {
                  const friendAura = resolveUserAura(u, vibeAuras);
                  const cid = u.id || u._id;
                  const isPinned = pinnedChatIdSet.has(cid);
                  const isSelected = selectedChatIdSet.has(cid);
                  const isActive = activeChat?.id === u.id;
                  const contactChatId = u.isGroup ? u.id : (user?.id ? [user.id, u.id].sort().join('_') : u.id);
                  const isLocked = isChatLocked(contactChatId);
                  const isMuted = isChatMuted(contactChatId);
                  const isOnline = !silentMode && Boolean(u.id && onlineUsersLookup.exact.has(String(u.id)));
                  const isContactOnline = !u.isGroup && (
                    (u.id && onlineUsersLookup.exact.has(String(u.id))) ||
                    (u._id && onlineUsersLookup.exact.has(String(u._id))) ||
                    (u.username && onlineUsersLookup.lower.has(String(u.username).toLowerCase()))
                  );
                  const typingUser = typingMap ? typingMap[contactChatId] : null;
                  const isContactTyping = Boolean(typingUser && typingUser !== user?.username && typingUser !== user?.id);

                  return (
                    <ConversationItemRow
                      key={cid}
                      chat={u}
                      isSelected={isSelected}
                      isActive={isActive}
                      isPinned={isPinned}
                      isLocked={isLocked}
                      isMuted={isMuted}
                      friendAura={friendAura}
                      silentMode={silentMode}
                      isOnline={isOnline}
                      isContactOnline={isContactOnline}
                      isContactTyping={isContactTyping}
                      hasUnviewedStory={hasUserUnviewedStory(u)}
                      onClick={stableRowClick}
                      onTouchStart={stableRowTouchStart}
                      onTouchMove={stableRowTouchMove}
                      onTouchEnd={stableRowTouchEnd}
                      onTouchCancel={stableRowTouchCancel}
                      onMouseDown={stableRowMouseDown}
                      onMouseMove={stableRowMouseMove}
                      onMouseUp={stableRowMouseUp}
                      onContextMenu={stableRowContextMenu}
                      onAvatarClick={stableRowAvatarClick}
                    />
                  );
                })}
              </>
            )}

            {/* Contacts Section — shown when there are cached users to start a new chat */}
            {contactsNotInRecent.length > 0 && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: recentChats.length > 0 ? '0.75rem 0.75rem 0.5rem' : '0.5rem 0.75rem' }}>
                  <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.03em', margin: 0 }}>
                    {recentChats.length > 0 ? 'DISCOVER PULSES' : 'PULSES'}
                  </p>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    ⚡ Sync to connect
                  </span>
                </div>
                {contactsNotInRecent.map(u => {
                  const contactAura = resolveUserAura(u, vibeAuras);
                  const isContactOnline = !silentMode && Boolean(u.id && onlineUsersLookup.exact.has(String(u.id)));
                  return (
                    <DiscoverPulseRow
                      key={u.id}
                      contact={u}
                      isActive={activeChat?.id === u.id}
                      contactAura={contactAura}
                      isOnline={isContactOnline}
                      isFriend={friendIdsSet.has(u.id)}
                      isPending={outgoingPendingIds.has(u.id)}
                      hasUnviewedStory={hasUserUnviewedStory(u)}
                      onSelect={stableDiscoverClick}
                      onAvatarClick={stableDiscoverAvatarClick}
                      onSendSync={stableDiscoverSendSync}
                      onCancelSync={stableDiscoverCancelSync}
                    />
                  );
                })}
              </>
            )}

            {/* Empty state fallback — Launchpad above handles 0-chat UX */}
          </div>
        )}
      </div>
      </div>

      {/* WhatsApp-Style Fixed Bottom 6-Tab Navigation Bar (Chats, Groups, Games, Watch, Synced, Support) */}
      {!isArchivedView && (
      <nav
        className="sidebar-tabs sidebar-bottom-nav"
        aria-label="Primary Navigation"
        style={{
          display: 'flex',
          alignItems: 'stretch',
          borderTop: '1px solid var(--border)',
          borderBottom: 'none',
          background: 'var(--bg-sidebar)',
          padding: '6px 4px calc(7px + env(safe-area-inset-bottom, 0px)) 4px',
          flexShrink: 0,
          zIndex: 40
        }}
      >
        {[
          {
            key: 'chats',
            label: 'Chats',
            Icon: MessageCircle,
            badge: recentChats.reduce((acc, c) => (!c?.isGroup && !String(c?.id || '').startsWith('group_') ? acc + (Number(c?.unreadCount) || 0) : acc), 0),
            badgeClass: 'unread-badge'
          },
          {
            key: 'groups',
            label: 'Groups',
            Icon: Users,
            badge: groups.reduce((acc, g) => acc + (Number(g?.unreadCount) || 0), 0),
            badgeClass: 'unread-badge'
          },
          {
            key: 'game',
            label: 'Games',
            Icon: Gamepad2,
            badge: 0
          },
          {
            key: 'watch',
            label: 'Watch',
            Icon: Tv,
            badge: 0
          },
          {
            key: 'synced',
            label: 'Synced',
            Icon: UserCheck,
            badge: 0
          },
          {
            key: 'support',
            label: 'Support',
            Icon: LifeBuoy,
            badge: 0
          }
        ].map(({ key, label, Icon, badge, badgeClass, badgeColor }) => {
          const isActive = key === 'watch' ? showWatchPartyModal : (!showWatchPartyModal && navTab === key);
          const isCustomTheme = Boolean(theme && !['midnight_amoled', 'dark', 'light', 'default'].includes(theme));
          const themeIconColor = isCustomTheme ? 'var(--accent)' : 'var(--text-main)';
          return (
            <button
              key={key}
              type="button"
              title={key === 'support' ? 'Direct Support & Helpdesk' : label}
              aria-label={key === 'support' ? 'Direct Support & Helpdesk' : label}
              onClick={() => {
                if (key === 'watch') {
                  primeBackHistory('watch_party');
                  setShowWatchPartyModal(true);
                } else {
                  setNavTab(key);
                  startTabTransition(() => setActiveTab(key));
                  if (listContainerRef.current && listContainerRef.current.scrollTop > 0) {
                    listContainerRef.current.scrollTop = 0;
                  }
                }
              }}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '2px 1px',
                background: 'transparent',
                color: themeIconColor,
                border: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px',
                position: 'relative',
                cursor: 'pointer'
              }}
            >
              <span style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '4px 10px',
                borderRadius: '999px',
                background: isActive
                  ? (isCustomTheme
                    ? 'color-mix(in srgb, var(--accent) 22%, transparent)'
                    : 'color-mix(in srgb, var(--text-main) 14%, transparent)')
                  : 'transparent',
                color: themeIconColor,
                opacity: isActive ? 1 : 0.72,
                transition: 'background 0.16s ease, color 0.16s ease, opacity 0.16s ease'
              }}>
                <Icon size={20} strokeWidth={isActive ? 2.4 : 2} />
                {badge > 0 && (
                  <span
                    className={badgeClass || undefined}
                    style={{
                      position: 'absolute',
                      top: '-2px',
                      right: '4px',
                      minWidth: '16px',
                      height: '16px',
                      padding: '0 4px',
                      borderRadius: '999px',
                      background: badgeColor || undefined,
                      color: '#fff',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      lineHeight: 1,
                      border: '1.5px solid var(--bg-sidebar)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                      zIndex: 5
                    }}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              <span style={{
                fontSize: '0.65rem',
                fontWeight: isActive ? 700 : 500,
                lineHeight: 1.1,
                letterSpacing: '0.01em',
                color: isActive ? themeIconColor : 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%'
              }}>
                {label}
              </span>
            </button>
          );
        })}
      </nav>
      )}

      {/* Clean Minimal Floating Camera & Music Buttons (Fixed above Bottom Nav) */}
      {activeTab !== 'support' && (
      <div className="bottom-floating-actions">
        {activeTab === 'groups' && (
          <button
            onClick={() => setShowCreateGroupModal(true)}
            title="Create New Group"
            className="icon-btn-ghost"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.22)',
              cursor: 'pointer'
            }}
          >
            <Users size={21} strokeWidth={2} />
          </button>
        )}

        {/* Clean Minimal Snap Camera Button */}
        <button
          type="button"
          className="bottom-round-cam-btn icon-btn-ghost"
          onClick={() => setShowSnapCameraModal(true)}
          title="Snap Camera & Filters"
          aria-label="Snap Camera"
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: 'var(--bg-card)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: '1px solid var(--border)',
            color: 'var(--text-main)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.22)',
            cursor: 'pointer',
            position: 'relative',
            padding: 0
          }}
        >
          <Camera size={22} strokeWidth={2} />
        </button>

        {/* Clean Minimal Music Button */}
        <button
          type="button"
          className="bottom-round-vibe-btn icon-btn-ghost"
          onClick={() => openMusicPicker('discover')}
          title={appMusicTrack ? `Pulse Music: ${appMusicTrack.songTitle} (${isAppMusicPlaying ? 'Playing' : 'Paused'})` : 'Pulse Music (Search, Playlists & Queue)'}
          aria-label="Pulse Music"
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            background: 'var(--bg-card)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: isAppMusicPlaying ? '1px solid #1db954' : '1px solid var(--border)',
            color: isAppMusicPlaying ? '#1db954' : 'var(--text-main)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.22)',
            cursor: 'pointer',
            position: 'relative',
            padding: 0
          }}
        >
          <Headphones size={22} strokeWidth={2} />

          {appMusicTrack && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                toggleAppMusic();
              }}
              title={isAppMusicPlaying ? 'Pause music' : 'Play music'}
              style={{
                position: 'absolute',
                bottom: '-2px',
                right: '-2px',
                zIndex: 4,
                background: 'var(--bg-sidebar)',
                border: '1px solid var(--border)',
                borderRadius: '50%',
                width: '18px',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: isAppMusicPlaying ? '#1db954' : 'var(--text-main)',
                boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                cursor: 'pointer'
              }}
            >
              {isAppMusicPlaying ? <Pause size={9} fill="currentColor" /> : <Play size={9} fill="currentColor" style={{ marginLeft: '1px' }} />}
            </div>
          )}
        </button>
      </div>
      )}

      <ModalErrorBoundary key="all_sidebar_modals_boundary" onReset={() => {
        setShowCreateGroupModal(false);
        setShowSettingsModal(false);
        setShowProModal(false);
        setShowPulseZone(false);
        setShowSparksWallet(false);
        setShowReferEarnModal(false);
        setShowVibeSelector(false);
        setShowSnapCameraModal(false);
        setPendingSnapToSend(null);
        setShowLockPinModal(false);
      }}>
      <React.Suspense fallback={null}>
      {showCreateGroupModal && (
        <CreateGroupModal
          onClose={() => setShowCreateGroupModal(false)}
          preloadedUsers={allUsers}
          onGroupCreated={(newGroup) => {
            loadGroups();
            handleSelectGroup(newGroup);
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          onClose={() => setShowSettingsModal(false)}
          openProfileModal={openProfileModal}
          openCreateGroupModal={() => setShowCreateGroupModal(true)}
          silentMode={silentMode}
          setSilentMode={setSilentMode}
          openPanicModal={() => setShowPanicModal(true)}
          openAdminModal={() => setShowAdminModal(true)}
        />
      )}

      {showAdminModal && (
        <AdminDashboardModal onClose={() => setShowAdminModal(false)} />
      )}

      {/* Panic Wipe Modal */}
      {showPanicModal && (
        <div className="modal-overlay">
          <div className="modal-card modal-responsive" style={{ maxWidth: '380px', textAlign: 'center' }}>
            <div style={{ padding: '1.5rem' }}>
              <ShieldAlert size={44} color="#ef4444" style={{ marginBottom: '0.75rem' }} />
              <h3 style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: 'var(--text-main)' }}>
                Encrypted Panic Wipe
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
                Are you sure you want to trigger a local Panic Wipe? This will immediately clear all active conversations.
              </p>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setShowPanicModal(false)}>Cancel</button>
                <button className="btn-primary" style={{ flex: 1, background: '#ef4444' }} onClick={handlePanicWipe}>Wipe All</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showProModal && (
        <PulseProModal
          initialTab={proModalTab}
          onClose={() => setShowProModal(false)}
        />
      )}

      {showCreateVibe && (
        <ModalErrorBoundary key="create_vibe_boundary" onReset={() => setShowCreateVibe(false)}>
          <CreateVibeModal
            onClose={() => setShowCreateVibe(false)}
            onCreated={() => {
              setShowCreateVibe(false);
              setActiveChat(null);
              setActiveTab('chats');
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('pulsechat_vibes_updated'));
              }
            }}
          />
        </ModalErrorBoundary>
      )}

      {selectedVibeGroup && (
        <ModalErrorBoundary key="viewer_vibe_boundary" onReset={() => setSelectedVibeGroup(null)}>
          <VibeViewerModal
            vibeGroup={selectedVibeGroup}
            allGroups={allVibeGroups}
            onSwitchVibeGroup={(newGroup) => setSelectedVibeGroup(newGroup)}
            onClose={() => setSelectedVibeGroup(null)}
          />
        </ModalErrorBoundary>
      )}

      {showPulseZone && activeTab !== 'game' && (
        <PulseZoneModal
          onClose={() => setShowPulseZone(false)}
        />
      )}

      {showNotificationsModal && (
        <ModalErrorBoundary key="notifications_boundary" onReset={() => setShowNotificationsModal(false)}>
          <React.Suspense
            fallback={
              <div style={{ position: 'fixed', inset: 0, zIndex: 1350, background: 'rgba(5,7,13,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.9rem', fontWeight: 700 }}>
                Loading notifications...
              </div>
            }
          >
            <ActivityNotificationsModal
              isOpen={true}
              onClose={() => setShowNotificationsModal(false)}
              user={user}
              token={token}
              notifications={activityNotifs}
              incomingRequests={incomingRequestsList}
              onRequestsChanged={() => {
                loadFriendshipInfo();
              }}
              onRefreshNotifications={() => {
                loadFriendshipInfo();
                refreshActivityNotifications();
              }}
              onClearNotifications={handleClearNotifications}
              onOpenChatWithUser={(u) => {
                if (u?.id) handleSelectUser(u);
              }}
              onOpenStory={async () => {
                const uid = user?.id || currentUid;
                const existing = allVibeGroups.find(g => String(g.userId) === String(uid));
                if (existing && (existing.vibes || []).length > 0) {
                  setShowNotificationsModal(false);
                  setSelectedVibeGroup(existing);
                  return;
                }
                const curToken = token || localStorage.getItem('pulsechat_token');
                if (!curToken || !uid) return;
                try {
                  const res = await fetch(`${BACKEND_URL}/api/vibes/user/${encodeURIComponent(uid)}`, {
                    headers: { Authorization: `Bearer ${curToken}` }
                  });
                  const d = await parseSafeJson(res);
                  if (d?.vibes?.length) {
                    setShowNotificationsModal(false);
                    setSelectedVibeGroup({
                      userId: uid,
                      displayName: user?.displayName || user?.username,
                      username: user?.username,
                      avatar: user?.avatar,
                      musicNote: user?.musicNote || null,
                      vibes: d.vibes
                    });
                  }
                } catch {}
              }}
            />
          </React.Suspense>
        </ModalErrorBoundary>
      )}

      {showWatchPartyModal && (
        <ModalErrorBoundary key="watch_party_boundary" onReset={() => setShowWatchPartyModal(false)}>
          <React.Suspense
            fallback={
              <div style={{ position: 'fixed', inset: 0, zIndex: 100020, background: 'rgba(5,7,13,0.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', color: '#fff' }}>
                <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>Opening Watch Party...</div>
              </div>
            }
          >
            <WatchPartyModal
              isOpen={true}
              roomId={watchPartyInitialRoom || undefined}
              initialUrl={watchPartyInitialUrl}
              onClose={() => {
                setShowWatchPartyModal(false);
                setWatchPartyInitialUrl('');
                setWatchPartyInitialRoom('');
              }}
            />
          </React.Suspense>
        </ModalErrorBoundary>
      )}

      {showFeatureTourModal && (
        <AppFeatureTourModal
          onClose={() => setShowFeatureTourModal(false)}
          onOpenPro={() => {
            setShowFeatureTourModal(false);
            setProModalTab('pro');
            setShowProModal(true);
          }}
        />
      )}

      {showSparksWallet && (
        <SparksWalletModal
          onClose={() => setShowSparksWallet(false)}
        />
      )}

      {showReferEarnModal && (
        <ReferEarnModal
          onClose={() => setShowReferEarnModal(false)}
        />
      )}

      {showVibeSelector && (
        <VibeAuraSelectorModal
          onClose={() => setShowVibeSelector(false)}
          currentAura={myAura}
        />
      )}

      <input
        ref={snapGalleryInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onClick={(e) => { e.target.value = null; }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const payload = {
              mediaUrl: reader.result,
              rawFile: file,
              type: 'image',
              fileName: file.name || `PulseSnap_${Date.now()}.jpg`,
              fileSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
              rawSizeBytes: file.size
            };
            if (activeChat?.id) {
              if (typeof window !== 'undefined') window.__pulsechat_pending_snap = payload;
              window.dispatchEvent(new CustomEvent('pulsechat_send_captured_snap', { detail: payload }));
            } else {
              setSnapTargetSearch('');
              setPendingSnapToSend(payload);
            }
          };
          reader.readAsDataURL(file);
        }}
      />

      {showSnapCameraModal && (
        <SnapCameraModal
          isOpen={showSnapCameraModal}
          onClose={() => setShowSnapCameraModal(false)}
          onFallbackGallery={() => snapGalleryInputRef.current?.click()}
          partnerName={activeChat?.displayName || activeChat?.username || ''}
          onSendSnap={(snapPayload) => {
            setShowSnapCameraModal(false);
            if (activeChat?.id) {
              if (typeof window !== 'undefined') window.__pulsechat_pending_snap = snapPayload;
              window.dispatchEvent(new CustomEvent('pulsechat_send_captured_snap', { detail: snapPayload }));
            } else {
              setSnapTargetSearch('');
              setPendingSnapToSend(snapPayload);
            }
          }}
        />
      )}

      {pendingSnapToSend && (
        <div
          className="modal-overlay"
          style={{ zIndex: 100002, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setPendingSnapToSend(null)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '380px',
              background: 'var(--bg-card, #18181b)',
              border: '1px solid var(--border, rgba(255,255,255,0.14))',
              borderRadius: '20px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              maxHeight: '78vh'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-main)' }}>
                Send Snap To...
              </span>
              <button
                type="button"
                onClick={() => setPendingSnapToSend(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>
            <input
              type="text"
              value={snapTargetSearch}
              onChange={(e) => setSnapTargetSearch(e.target.value)}
              placeholder="Search friend or group..."
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '12px',
                border: '1px solid var(--border)',
                background: 'var(--bg-sidebar)',
                color: 'var(--text-main)',
                fontSize: '0.86rem',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {[...(recentChats || []), ...(allUsers || []).filter(u => friendIdsSet.has(u.id) && !(recentChats || []).some(r => r.id === u.id)), ...(groups || [])]
                .filter((c) => {
                  const q = snapTargetSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (c.displayName || c.name || c.username || '').toLowerCase().includes(q);
                })
                .slice(0, 25)
                .map((target) => {
                  const isGrp = Boolean(target.isGroup || target.members);
                  const title = target.displayName || target.name || target.username || 'User';
                  return (
                    <button
                      key={`${isGrp ? 'g_' : 'u_'}${target.id || target._id}`}
                      type="button"
                      onClick={() => {
                        const snap = pendingSnapToSend;
                        setPendingSnapToSend(null);
                        if (typeof window !== 'undefined') window.__pulsechat_pending_snap = snap;
                        if (isGrp) {
                          handleSelectGroup({ ...target, isGroup: true });
                        } else {
                          handleSelectUser(target);
                        }
                        setTimeout(() => {
                          window.dispatchEvent(new CustomEvent('pulsechat_send_captured_snap', { detail: snap }));
                        }, 80);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '8px 10px',
                        borderRadius: '12px',
                        border: '1px solid var(--border)',
                        background: 'rgba(255,255,255,0.03)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <img
                          src={target.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(title)}`}
                          alt={title}
                          style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                        />
                        <span style={{ fontWeight: 600, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {title}
                        </span>
                      </div>
                      <span style={{
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        background: '#facc15',
                        color: '#000',
                        padding: '4px 10px',
                        borderRadius: '14px',
                        flexShrink: 0
                      }}>
                        Send
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {showLockPinModal && (
        <PinLockModal
          isOpen={true}
          mode="verify"
          title="Locked Chat"
          description="Enter your 4-digit PIN to open this chat"
          onSuccess={() => {
            if (pendingLockedChat) {
              if (pendingLockedChat.type === 'user') {
                proceedSelectUser(pendingLockedChat.data);
              } else {
                proceedSelectGroup(pendingLockedChat.data);
              }
              setPendingLockedChat(null);
            }
            setShowLockPinModal(false);
          }}
          onClose={() => {
            setPendingLockedChat(null);
            setShowLockPinModal(false);
          }}
          onCancel={() => {
            setPendingLockedChat(null);
            setShowLockPinModal(false);
          }}
        />
      )}

      {selectedUserForInfo && (
        <UserProfileModal
          targetUser={selectedUserForInfo}
          onClose={() => setSelectedUserForInfo(null)}
        />
      )}

      {selectedGroupForInfo && (
        <GroupProfileModal
          group={selectedGroupForInfo}
          onClose={() => setSelectedGroupForInfo(null)}
        />
      )}
      </React.Suspense>
      </ModalErrorBoundary>
    </div>
  );
}
