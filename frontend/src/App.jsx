import React, { useContext, useState, useEffect, useRef, useCallback } from 'react';
import { AuthContext } from './context/AuthContext';
import { SocketContext } from './context/SocketContext';
import Sidebar from './components/chat/Sidebar';
import EntranceAnimation from './components/common/EntranceAnimation';
import PandaHero from './components/common/PandaHero';

import { lazyWithRetry, scheduleIdlePreload } from './utils/lazyRetry';

// Code-Splitting: Lazy load heavy views & modals for instant app cold start
const Login = lazyWithRetry(() => import('./components/auth/Login'));
const Register = lazyWithRetry(() => import('./components/auth/Register'));
const ChatWindow = lazyWithRetry(() => import('./components/chat/ChatWindow'));
import FullDpModal from './components/common/FullDpModal';
import Toast from './components/common/Toast';
import GenderQuickPrompt, { isGenderPromptDismissed } from './components/common/GenderQuickPrompt';
import EmojiParticleBurst from './components/common/EmojiParticleBurst';
import GlobalAppMusicPlayer from './components/common/GlobalAppMusicPlayer';
import { InstallAppPromptController } from './components/common/InstallAppBanner';

// Code-Splitting: Lazy load heavy modals with automatic retry & reload resilience
const ProfileModal = lazyWithRetry(() => import('./components/profile/ProfileModal'));
const SettingsModal = lazyWithRetry(() => import('./components/profile/SettingsModal'));
const AdminDashboardModal = lazyWithRetry(() => import('./components/admin/AdminDashboardModal'));
const CallModal = lazyWithRetry(() => import('./components/chat/CallModal'));
const IncomingCallModal = lazyWithRetry(() => import('./components/chat/IncomingCallModal'));
const GroupCallModal = lazyWithRetry(() => import('./components/chat/GroupCallModal'));
const IncomingGroupCallModal = lazyWithRetry(() => import('./components/chat/IncomingGroupCallModal'));
const AppOnboardingModal = lazyWithRetry(() => import('./components/common/AppOnboardingModal'));
import LegalView from './components/common/LegalView';
import LegalModal from './components/common/LegalModal';
const PulseHandleCardModal = lazyWithRetry(() => import('./components/profile/PulseHandleCardModal'));
const AnonymousAskView = lazyWithRetry(() => import('./components/profile/AnonymousAskView'));
const PinLockModal = lazyWithRetry(() => import('./components/common/PinLockModal'));
const ChatRestorePromptModal = lazyWithRetry(() => import('./components/common/ChatRestorePromptModal'));
import { isAppLockEnabled, isChatMuted } from './utils/securityLock';
import { BACKEND_URL } from './utils/config';
import {
  updateUserProfileInStorage,
  clearUnreadCount,
  clearGroupUnreadCount,
  getCachedAllUsers,
  getCachedGroups,
  formatMessagePreview,
  appendCachedMessage,
  updateRecentChatSnippet,
  updateGroupSnippet
} from './utils/offlineStorage';
import { getLocalDatabaseStats, saveMessagesToLocalDb } from './utils/localDatabase';
import { initBackListeners, useBackHandler, primeBackHistory } from './utils/backNavigation';
import { Zap, AlertTriangle } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("PulseChat ErrorBoundary caught error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          height: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          background: 'var(--bg-main, #000000)',
          color: 'var(--text-main, #ffffff)',
          textAlign: 'center'
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1rem'
          }}>
            <AlertTriangle size={32} color="#ef4444" />
          </div>
          <h2 style={{ marginBottom: '0.5rem', fontWeight: 700 }}>PulseChat recovered safely</h2>
          <p style={{ color: 'var(--text-muted, #a1a1aa)', marginBottom: '1rem', maxWidth: '420px', fontSize: '0.9rem' }}>
            We protected your session from a blank screen. Click below to continue messaging.
          </p>
          {this.state.error && (
            <div style={{ background: '#18181b', color: '#f87171', padding: '12px', borderRadius: '10px', fontSize: '0.78rem', maxWidth: '90vw', overflowX: 'auto', textAlign: 'left', marginBottom: '1.5rem', border: '1px solid #7f1d1d' }}>
              <strong>Error Details:</strong> {String(this.state.error?.message || this.state.error)}
              {this.state.error?.stack && (
                <pre style={{ marginTop: '8px', fontSize: '0.72rem', whiteSpace: 'pre-wrap', maxHeight: '160px', overflowY: 'auto', color: '#fda4af' }}>
                  {this.state.error.stack}
                </pre>
              )}
            </div>
          )}
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.href = '/';
            }}
            style={{
              padding: '10px 22px',
              borderRadius: '12px',
              background: 'var(--accent, #4f46e5)',
              color: '#ffffff',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.9rem'
            }}
          >
            Reload Chats
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const { user, token, loading, login, logout, updateUserProfile } = useContext(AuthContext);
  const [guestNickname, setGuestNickname] = useState('');
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [showAuthForInvite, setShowAuthForInvite] = useState(false);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);
  const pendingInviteInfo = (() => {
    if (typeof window === 'undefined') return { code: '', isWatch: false };
    const p = new URLSearchParams(window.location.search);
    const w = (p.get('watchRoom') || '').trim().toUpperCase();
    const c = (p.get('coupleRoom') || p.get('joinGame') || p.get('room') || '').trim().toUpperCase();
    if (w) return { code: w, isWatch: true };
    if (c) return { code: c, isWatch: /^(WATCH|CHAT_)/i.test(c) };
    return { code: '', isWatch: false };
  })();
  const pendingInviteRoom = pendingInviteInfo.code;
  const isWatchInvite = pendingInviteInfo.isWatch;
  const { socket, lastNotification } = useContext(SocketContext);
  const [isRegisterView, setIsRegisterView] = useState(true);
  const [activeChat, setActiveChat] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [showRestorePromptModal, setShowRestorePromptModal] = useState(false);
  const [genderPromptDismissedId, setGenderPromptDismissedId] = useState('');
  const [fullDpData, setFullDpData] = useState(null); // { imageUrl, name, username }

  // App Lock Authentication State
  const [isAppUnlocked, setIsAppUnlocked] = useState(() => !isAppLockEnabled());

  // Idle Preload ChatWindow so opening any chat is instantaneous (0ms)
  useEffect(() => {
    if (user) {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        const id = window.requestIdleCallback(() => {
          import('./components/chat/ChatWindow');
        });
        return () => window.cancelIdleCallback && window.cancelIdleCallback(id);
      } else {
        const timer = setTimeout(() => {
          import('./components/chat/ChatWindow');
        }, 1000);
        return () => clearTimeout(timer);
      }
    }
  }, [user]);

  useEffect(() => {
    const handleAppLockChanged = (e) => {
      if (!e.detail?.enabled) {
        setIsAppUnlocked(true);
      }
    };
    window.addEventListener('pulsechat_app_lock_changed', handleAppLockChanged);
    return () => window.removeEventListener('pulsechat_app_lock_changed', handleAppLockChanged);
  }, []);

  // Capture Referral Code from URL (?ref=CODE or ?referral=CODE)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const refCode = urlParams.get('ref') || urlParams.get('referral');
        if (refCode && refCode.trim()) {
          const cleanRef = refCode.trim().toUpperCase();
          localStorage.setItem('pulsechat_pending_referral', cleanRef);
          // Clean URL without reload so user experience stays clean
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, document.title, cleanUrl);
        }
      } catch (e) {}
    }
  }, []);

  // Compliance & Legal Pages Direct Route Support (/privacy, /terms, /refund, /pricing, /contact, /delete-account)
  const [standaloneLegalTab, setStandaloneLegalTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase().replace(/^\/+|\/+$/g, '');
      if (p === 'delete-account') return 'delete';
      if (['privacy', 'terms', 'refund', 'pricing', 'contact'].includes(p)) {
        return p;
      }
    }
    return null;
  });
  const [legalModalTab, setLegalModalTab] = useState(null);

  // Pulse Handle Card Direct Route (/u/:username, /@:username, /card/:username)
  const [standaloneHandleUser, setStandaloneHandleUser] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      const match = p.match(/^\/(?:u\/|@|card\/)([^/?#]+)/i);
      if (match && match[1]) {
        return decodeURIComponent(match[1]).replace(/^@/, '');
      }
    }
    return null;
  });

  // Anonymous Pulse Direct Route (/ask/:username, /ngl/:username, /u/:username?ask=1)
  const [standaloneAskUser, setStandaloneAskUser] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      const match = p.match(/^\/(?:ask\/|ngl\/)([^/?#]+)/i);
      if (match && match[1]) {
        return decodeURIComponent(match[1]).replace(/^@/, '');
      }
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('ask') === '1' || searchParams.get('mode') === 'ask') {
        const uMatch = p.match(/^\/(?:u\/|@|card\/)([^/?#]+)/i);
        if (uMatch && uMatch[1]) {
          return decodeURIComponent(uMatch[1]).replace(/^@/, '');
        }
      }
    }
    return null;
  });
  const [modalHandleUser, setModalHandleUser] = useState(null);

  useEffect(() => {
    const handleOpenCard = (e) => {
      setModalHandleUser(e.detail?.user || null);
    };
    window.addEventListener('pulsechat_open_handle_card', handleOpenCard);
    return () => window.removeEventListener('pulsechat_open_handle_card', handleOpenCard);
  }, []);

  useEffect(() => {
    const handleOpenLegal = (e) => {
      setLegalModalTab(e.detail?.tab || 'privacy');
    };
    window.addEventListener('pulsechat_open_legal', handleOpenLegal);
    return () => window.removeEventListener('pulsechat_open_legal', handleOpenLegal);
  }, []);

  // Preload ChatWindow & core modals in idle time after login so first chat tap feels instant
  useEffect(() => {
    if (user?.id) {
      scheduleIdlePreload([ChatWindow, ProfileModal, SettingsModal]);
    }
  }, [user?.id]);

  // Auto-trigger feature walkthrough tour for new users (Strictly FIRST TIME ONLY, skip for instant Guest invites)
  useEffect(() => {
    if (user?.id && !user?.isGuest) {
      const isCompleted = localStorage.getItem(`pulsechat_onboarding_${user.id}`) === 'true' ||
                          localStorage.getItem(`pulsechat_feature_tour_completed_${user.id}`) === 'true' ||
                          localStorage.getItem('pulsechat_onboarding_completed') === 'true';
      if (!isCompleted) {
        const timer = setTimeout(() => {
          setShowOnboardingModal(true);
        }, 700);
        return () => clearTimeout(timer);
      }
    }
  }, [user?.id]);

  useEffect(() => {
    const handleOpenOnboarding = () => {
      setShowOnboardingModal(true);
    };
    window.addEventListener('pulsechat_open_onboarding', handleOpenOnboarding);
    return () => window.removeEventListener('pulsechat_open_onboarding', handleOpenOnboarding);
  }, []);

  // WhatsApp-Style Post-Login Chat Restore Prompt (For new device login or fresh app install, skip for Guests)
  useEffect(() => {
    if (user?.id && !user?.isGuest) {
      const isDismissed = localStorage.getItem(`pulse_restore_prompt_dismissed_${user.id}`) === 'true';
      if (!isDismissed) {
        let active = true;
        getLocalDatabaseStats().then(stats => {
          if (!active) return;
          // If 0 messages in local database, prompt to restore from device or Google Drive
          if (stats && stats.count === 0) {
            const timer = setTimeout(() => {
              setShowRestorePromptModal(true);
            }, 650);
            return () => clearTimeout(timer);
          }
        }).catch(() => {});
        return () => { active = false; };
      }
    }
  }, [user?.id]);

  useEffect(() => {
    const handleOpenRestorePrompt = () => {
      setShowRestorePromptModal(true);
    };
    window.addEventListener('pulsechat_open_restore_prompt', handleOpenRestorePrompt);
    return () => window.removeEventListener('pulsechat_open_restore_prompt', handleOpenRestorePrompt);
  }, []);

  // Entrance Animation state
  const [showEntrance, setShowEntrance] = useState(false);
  const userLoggedInRef = useRef(false);

  // WebRTC Call States (1-to-1 & Group)
  const [activeCall, setActiveCall] = useState(null); // { targetUser, isVideo, isCaller, incomingSignal }
  const [incomingCallData, setIncomingCallData] = useState(null);
  const [activeGroupCall, setActiveGroupCall] = useState(null); // { group, isVideo, isCaller }
  const [incomingGroupCallData, setIncomingGroupCallData] = useState(null);
  const [toasts, setToasts] = useState([]);

  const activeChatRef = useRef(activeChat);
  useEffect(() => {
    activeChatRef.current = activeChat;
    if (typeof window !== 'undefined') {
      window.__pulsechat_active_chat = activeChat || null;
      window.__pulsechat_active_chat_id = activeChat?.id || activeChat?._id || activeChat?.chatId || null;
    }
  }, [activeChat]);

  // Real-time DP & Profile sync across activeChat and local caches
  useEffect(() => {
    if (!socket) return;

    const handleProfileUpdate = (data) => {
      if (!data) return;
      const targetUserId = data.userId || data.id;
      updateUserProfileInStorage(targetUserId, data, user?.id);

      // Dispatch window event so all in-page components (AuthContext, Sidebar, FriendsTab) react in 0ms
      window.dispatchEvent(new CustomEvent('pulsechat_user_profile_updated', {
        detail: { targetUserId, updates: data }
      }));

      // If current logged-in user changed profile or upgraded, update their state immediately
      if (user && (user.id === targetUserId || (data.userMongoId && user._id === data.userMongoId) || (data.username && user.username === data.username))) {
        if (typeof updateUserProfile === 'function') {
          updateUserProfile({
            ...user,
            ...(data.displayName !== undefined && data.displayName !== '' && { displayName: data.displayName }),
            ...(data.avatar !== undefined && data.avatar !== '' && { avatar: data.avatar }),
            ...(data.gender !== undefined && { gender: data.gender }),
            ...(data.status !== undefined && { status: data.status }),
            ...(data.isPro !== undefined && { isPro: Boolean(data.isPro) }),
            ...(data.proTier !== undefined && { proTier: data.proTier }),
            ...(data.customBadge !== undefined && { customBadge: data.customBadge }),
            ...(data.pulseSparks !== undefined && { pulseSparks: data.pulseSparks })
          });
        }
      }

      // Instantly update activeChat if it's the user whose profile changed
      setActiveChat(prev => {
        if (!prev) return null;
        const isTarget = prev.id === targetUserId ||
          (data.userMongoId && (prev.id === data.userMongoId || prev._id === data.userMongoId)) ||
          (data.username && prev.username === data.username);

        if (isTarget) {
          return {
            ...prev,
            ...(data.displayName !== undefined && data.displayName !== '' && { displayName: data.displayName }),
            ...(data.avatar !== undefined && data.avatar !== '' && { avatar: data.avatar }),
            ...(data.gender !== undefined && { gender: data.gender }),
            ...(data.status !== undefined && { status: data.status }),
            ...(data.isPro !== undefined && { isPro: Boolean(data.isPro) }),
            ...(data.proTier !== undefined && { proTier: data.proTier }),
            ...(data.customBadge !== undefined && { customBadge: data.customBadge }),
            ...(data.hasNeonFlameAura !== undefined && { hasNeonFlameAura: Boolean(data.hasNeonFlameAura) })
          };
        }
        return prev;
      });
    };

    const handleSparksUpdated = ({ pulseSparks }) => {
      if (pulseSparks !== undefined && user) {
        if (typeof updateUserProfile === 'function') {
          updateUserProfile({ ...user, pulseSparks });
        }
        updateUserProfileInStorage(user.id, { pulseSparks }, user.id);
      }
    };

    const handleTrialUsed = ({ hasUsed3DTrial }) => {
      if (user) {
        if (typeof updateUserProfile === 'function') {
          updateUserProfile({ ...user, hasUsed3DTrial });
        }
        updateUserProfileInStorage(user.id, { hasUsed3DTrial }, user.id);
      }
    };

    const handleNicknameUpdated = (data) => {
      if (!data) return;
      const targetUserId = data.targetUserId ? String(data.targetUserId) : '';
      const nickname = (typeof data.nickname === 'string' && data.nickname.trim()) ? data.nickname.trim() : null;
      const nicks = (data.nicknames && typeof data.nicknames === 'object') ? data.nicknames : {};

      setActiveChat(prev => {
        if (!prev) return null;
        const prevKeys = [prev.id ? String(prev.id) : null, prev._id ? String(prev._id) : null, prev.username ? String(prev.username) : null].filter(Boolean);
        const matchesTarget = prevKeys.includes(targetUserId) || (targetUserId && targetUserId.includes(prev.id));
        if (matchesTarget) {
          let resolvedNick = null;
          for (const k of prevKeys) {
            if (nicks[k] && typeof nicks[k] === 'string' && nicks[k].trim()) {
              resolvedNick = nicks[k].trim();
              break;
            }
          }
          if (!resolvedNick && nickname) {
            resolvedNick = nickname;
          }
          return {
            ...prev,
            nickname: resolvedNick,
            nicknames: nicks
          };
        }
        return prev;
      });
    };

    socket.on('user_profile_updated', handleProfileUpdate);
    socket.on('sparks_updated', handleSparksUpdated);
    socket.on('3d_trial_used', handleTrialUsed);
    socket.on('chat_nickname_updated', handleNicknameUpdated);

    const handleWindowNick = (e) => {
      if (e.detail) handleNicknameUpdated(e.detail);
    };
    window.addEventListener('pulsechat_nickname_updated', handleWindowNick);

    return () => {
      socket.off('user_profile_updated', handleProfileUpdate);
      socket.off('sparks_updated', handleSparksUpdated);
      socket.off('3d_trial_used', handleTrialUsed);
      socket.off('chat_nickname_updated', handleNicknameUpdated);
      window.removeEventListener('pulsechat_nickname_updated', handleWindowNick);
    };
  }, [socket, user]);

  // Responsive Mobile Detection (screen width, user agent, touch points)
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    const isMobileWidth = window.innerWidth <= 1024;
    const isMobileAgent = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    return isMobileWidth || (isMobileAgent && isTouch);
  });

  useEffect(() => {
    const handleResize = () => {
      const isMobileWidth = window.innerWidth <= 1024;
      const isMobileAgent = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
      setIsMobile(isMobileWidth || (isMobileAgent && isTouch));
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Handle Browser Back Button & ESC Key for WhatsApp-style navigation
  const handleCloseChat = useCallback(() => {
    if (activeChatRef.current?.id && user?.id) {
      if (activeChatRef.current.isGroup || String(activeChatRef.current.id).startsWith('group_')) {
        clearGroupUnreadCount(user.id, activeChatRef.current.id);
      } else {
        clearUnreadCount(user.id, activeChatRef.current.id);
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
    }
    if (typeof window !== 'undefined') {
      window.__pulsechat_active_chat = null;
      window.__pulsechat_active_chat_id = null;
    }
    setActiveChat(null);
  }, [user?.id]);

  // Global Capacitor and Browser back event listener for closing active chat
  useEffect(() => {
    initBackListeners();
    const handleClose = () => {
      if (activeChatRef.current) {
        handleCloseChat();
      }
    };
    const handleAppVisibility = () => {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('pulse-app-hidden', Boolean(document.hidden));
      }
    };
    handleAppVisibility();
    document.addEventListener('visibilitychange', handleAppVisibility);
    window.addEventListener('pulsechat_close_active_chat', handleClose);
    return () => {
      document.removeEventListener('visibilitychange', handleAppVisibility);
      window.removeEventListener('pulsechat_close_active_chat', handleClose);
    };
  }, [handleCloseChat]);

  // Modals & Active View Back Button Hooks
  useBackHandler(() => setShowProfile(false), showProfile);
  useBackHandler(() => setShowSettings(false), showSettings);
  useBackHandler(() => setShowAdminModal(false), showAdminModal);
  useBackHandler(() => setFullDpData(null), Boolean(fullDpData));
  useBackHandler(() => setLegalModalTab(null), Boolean(legalModalTab));
  useBackHandler(() => setShowOnboardingModal(false), showOnboardingModal);
  useBackHandler(() => setShowRestorePromptModal(false), showRestorePromptModal);
  useBackHandler(handleCloseChat, Boolean(activeChat));

  const handleSelectActiveChat = (chat) => {
    if (chat?.id && user?.id) {
      if (chat.isGroup || String(chat.id).startsWith('group_')) {
        clearGroupUnreadCount(user.id, chat.id);
      } else {
        clearUnreadCount(user.id, chat.id);
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
    }
    setActiveChat(chat);
    if (chat) {
      primeBackHistory('chat_open');
    }
  };

  const openChatById = useCallback(async (targetChatId, targetSenderId, isGroupTarget) => {
    const authToken = token || localStorage.getItem('pulsechat_token');
    if (!authToken) return;

    try {
      // 1. Group chat navigation
      if (isGroupTarget || (targetChatId && targetChatId.startsWith('group_'))) {
        const res = await fetch(`${BACKEND_URL}/api/groups/${targetChatId}`, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (res.ok) {
          const groupData = await res.json();
          if (groupData && groupData.id) {
            handleSelectActiveChat({
              ...groupData,
              isGroup: true,
              displayName: groupData.name,
              id: groupData.id
            });
            return;
          }
        }
      }

      // 2. Direct 1-on-1 chat navigation
      let partnerId = targetSenderId;
      if (!partnerId && targetChatId) {
        const parts = targetChatId.split('_');
        if (user && parts.length === 2) {
          partnerId = parts.find(p => p !== user.id);
        } else if (parts.length === 1) {
          partnerId = parts[0];
        }
      }

      if (partnerId && partnerId !== user?.id) {
        const res = await fetch(`${BACKEND_URL}/api/users/${partnerId}`, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (res.ok) {
          const userData = await res.json();
          if (userData && userData.id) {
            handleSelectActiveChat(userData);
            return;
          }
        }
      }
    } catch (err) {
      console.warn('Failed to open chat from notification:', err);
    }
  }, [token, user]);

  // Deep-link from notification clicks, PWA shortcuts & Web Share Target (when app opens with ?openChat=... / ?openWatch=1 / ?shareUrl=...)
  useEffect(() => {
    if (!user) return;

    const urlParams = new URLSearchParams(window.location.search);
    const openChat = urlParams.get('openChat');
    const senderId = urlParams.get('senderId');
    const isGroup = urlParams.get('isGroup') === '1' || urlParams.get('isGroup') === 'true';
    const watchRoomParam = urlParams.get('watchRoom');
    const coupleRoom = urlParams.get('coupleRoom') || urlParams.get('joinGame') || urlParams.get('room');
    const openWatch = urlParams.get('openWatch') === '1' || urlParams.get('openWatch') === 'true';
    const tabParam = urlParams.get('tab');
    const rawShareUrl = urlParams.get('shareUrl') || '';
    const rawShareText = urlParams.get('shareText') || '';
    const rawShareTitle = urlParams.get('shareTitle') || '';
    const combinedShare = `${rawShareUrl} ${rawShareText}`.trim();
    const extractedShareUrl = (combinedShare.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i)?.[0] || '').trim();

    if (watchRoomParam || (coupleRoom && /^(WATCH|CHAT_)/i.test(coupleRoom.trim()))) {
      const cleanWatchCode = (watchRoomParam || coupleRoom).trim().toUpperCase();
      window.__pendingWatchRoomCode = cleanWatchCode;
      window.history.replaceState({}, document.title, window.location.pathname);
      primeBackHistory('watch_party_invite');
      window.dispatchEvent(new CustomEvent('pulsechat_open_watch_party', {
        detail: { roomId: cleanWatchCode }
      }));
    } else if (coupleRoom) {
      window.__pendingCoupleRoomCode = coupleRoom.trim().toUpperCase();
      window.history.replaceState({}, document.title, window.location.pathname);
      window.dispatchEvent(new CustomEvent('pulsechat_open_couple_room', {
        detail: { roomCode: coupleRoom.trim().toUpperCase() }
      }));
    } else if (openWatch || extractedShareUrl) {
      window.history.replaceState({}, document.title, window.location.pathname);
      if (extractedShareUrl) {
        window.__pendingWatchPartyUrl = extractedShareUrl;
      } else {
        window.__pendingWatchPartyShortcut = true;
      }
      primeBackHistory('watch_party_share');
      window.dispatchEvent(new CustomEvent('pulsechat_open_watch_party', {
        detail: { url: extractedShareUrl, title: rawShareTitle }
      }));
    } else if (tabParam) {
      window.history.replaceState({}, document.title, window.location.pathname);
      window.dispatchEvent(new CustomEvent('pulsechat_open_tab', { detail: { tab: tabParam } }));
    } else if (openChat || senderId) {
      window.history.replaceState({}, document.title, window.location.pathname);
      openChatById(openChat, senderId, isGroup);
    }
  }, [user, openChatById, socket]);

  // Handle service worker & desktop notification click events
  useEffect(() => {
    if (!user) return;

    const handleServiceWorkerMessage = (event) => {
      if (event.data?.type === 'OPEN_CHAT') {
        const { chatId, senderId, isGroup } = event.data;
        openChatById(chatId, senderId, isGroup);
      } else if (event.data?.type === 'MARK_CHAT_READ') {
        const { chatId, senderId, isGroup } = event.data;
        const targetId = chatId || senderId;
        if (user?.id && targetId) {
          if (isGroup || String(targetId).startsWith('group_')) {
            clearGroupUnreadCount(user.id, targetId);
          } else {
            clearUnreadCount(user.id, targetId);
            if (senderId) clearUnreadCount(user.id, senderId);
            window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
          }
        }
        if (socket?.connected && chatId) {
          socket.emit('mark_chat_read', { chatId });
        }
      } else if (event.data?.type === 'NOTIFICATION_REPLY') {
        const { chatId, senderId, isGroup, replyText, replyToMessageId } = event.data;
        const cleanReply = typeof replyText === 'string' ? replyText.trim() : '';
        if (!cleanReply || !chatId || !user?.id) return;
        try {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ack: true });
          }
        } catch (_) {}

        if (isGroup || String(chatId).startsWith('group_')) {
          clearGroupUnreadCount(user.id, chatId);
        } else {
          clearUnreadCount(user.id, chatId);
          if (senderId) clearUnreadCount(user.id, senderId);
        }
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
        if (socket?.connected) {
          socket.emit('mark_chat_read', { chatId });
        }

        (async () => {
          try {
            let targetReceiverId = isGroup ? '' : (senderId || '');
            if (!isGroup && !targetReceiverId && String(chatId).includes('_')) {
              const parts = String(chatId).split('_');
              const myIds = new Set([user.id, user._id, user.username].filter(Boolean).map(String));
              targetReceiverId = parts.find(p => p && !myIds.has(String(p))) || '';
            }

            let wireContent = cleanReply;
            let isEncrypted = false;
            let envelope = null;

            if (token && (isGroup ? Boolean(chatId) : Boolean(targetReceiverId))) {
              try {
                const {
                  ensureDeviceIdentityRegistered,
                  fetchPeerDevicePublicKey,
                  fetchGroupMemberDeviceKeys,
                  encryptMessageEnvelope
                } = await import('./utils/e2eeCrypto');
                const identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
                let peerDevice = null;
                if (isGroup) {
                  const grp = getCachedGroups(user.id).find(g => String(g?.id || g?._id) === String(chatId));
                  let memberIds = Array.isArray(grp?.members) ? grp.members.map(String).filter(Boolean) : [];
                  if (memberIds.length === 0) {
                    const gRes = await fetch(`${BACKEND_URL}/api/groups/${encodeURIComponent(chatId)}`, {
                      headers: { Authorization: `Bearer ${token}` }
                    }).catch(() => null);
                    if (gRes?.ok) {
                      const gData = await gRes.json().catch(() => null);
                      if (Array.isArray(gData?.members)) memberIds = gData.members.map(String).filter(Boolean);
                    }
                  }
                  if (!memberIds.includes(String(user.id))) memberIds.push(String(user.id));
                  if (memberIds.length > 0) {
                    peerDevice = await fetchGroupMemberDeviceKeys(memberIds, token, BACKEND_URL);
                  }
                } else {
                  peerDevice = await fetchPeerDevicePublicKey(targetReceiverId, token, BACKEND_URL);
                }

                if (peerDevice?.publicKeyJwk && identity) {
                  envelope = await encryptMessageEnvelope(
                    {
                      type: 'text',
                      content: cleanReply,
                      ...(replyToMessageId ? { replyTo: { id: replyToMessageId, type: 'text', senderId: senderId || '' } } : {})
                    },
                    peerDevice,
                    identity.deviceId,
                    peerDevice.deviceId,
                    identity.publicKeyJwk
                  );
                  isEncrypted = true;
                  wireContent = '[Encrypted Message]';
                }
              } catch (_) {}
            }

            const tempId = `notif_reply_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const nowIso = new Date().toISOString();
            const replyToObj = replyToMessageId ? { id: replyToMessageId, type: 'text', senderId: senderId || '' } : null;
            const localMsg = {
              id: tempId,
              clientTempId: tempId,
              chatId,
              senderId: user.id,
              senderName: user.displayName || user.username || 'You',
              senderAvatar: user.avatar || null,
              receiverId: targetReceiverId,
              isGroup: !!isGroup,
              content: cleanReply,
              type: 'text',
              status: 'sent',
              timestamp: nowIso,
              reactions: {},
              replyTo: replyToObj,
              isEncrypted,
              envelope,
              _decrypted: true
            };

            appendCachedMessage(chatId, localMsg);
            saveMessagesToLocalDb(chatId, [localMsg]).catch(() => {});
            if (isGroup) {
              updateGroupSnippet(user.id, chatId, localMsg, { isViewing: false, increment: false });
            } else {
              updateRecentChatSnippet(user.id, chatId, localMsg, null, { isViewing: false, increment: false });
            }
            window.dispatchEvent(new CustomEvent('pulsechat_new_message', { detail: localMsg }));
            window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

            const wirePayload = {
              chatId,
              senderId: user.id,
              receiverId: targetReceiverId,
              isGroup: !!isGroup,
              content: wireContent,
              type: 'text',
              clientTempId: tempId,
              replyTo: replyToObj,
              isEncrypted,
              envelope
            };

            if (socket?.connected) {
              socket.emit('send_message', wirePayload);
            } else if (token) {
              await fetch(`${BACKEND_URL}/api/messages/send`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(wirePayload)
              });
            }
          } catch (err) {
            console.warn('Notification reply send error:', err);
          }
        })();
      }
    };

    const handleCustomEvent = (event) => {
      if (event.detail) {
        if (event.detail.user) {
          handleSelectActiveChat(event.detail.user);
          return;
        }
        if (event.detail.id && (event.detail.displayName || event.detail.username)) {
          handleSelectActiveChat(event.detail);
          return;
        }
        const { chatId, senderId, isGroup } = event.detail;
        openChatById(chatId, senderId, isGroup);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }
    window.addEventListener('pulsechat_open_chat', handleCustomEvent);

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
      window.removeEventListener('pulsechat_open_chat', handleCustomEvent);
    };
  }, [user, token, openChatById, socket]);

  const pendingIceCandidatesRef = useRef([]);

  // Listen for incoming calls & buffer early ICE candidates during ringing
  useEffect(() => {
    if (!socket) return;

    const handleIncomingCall = (data) => {
      pendingIceCandidatesRef.current = [];
      setIncomingCallData(data);
    };

    const handleEarlyCandidate = ({ candidate }) => {
      if (candidate) {
        pendingIceCandidatesRef.current.push(candidate);
      }
    };

    socket.on('incoming_call', handleIncomingCall);
    socket.on('ice_candidate', handleEarlyCandidate);

    return () => {
      socket.off('incoming_call', handleIncomingCall);
      socket.off('ice_candidate', handleEarlyCandidate);
    };
  }, [socket]);

  // Toast notifications for unviewed group/direct messages, friend requests & streak rewards
  useEffect(() => {
    if (!lastNotification) return;
    const isFriendNotif = Boolean(lastNotification.isFriendRequest || lastNotification.isFriendAccepted);
    const isStreakReward = lastNotification.type === 'streak_reward';
    const isVisible = typeof document === 'undefined' || !document.hidden;
    const currentlyOpenId = activeChatRef.current?.id;
    const isCurrentlyGroupOpen = Boolean(activeChatRef.current?.isGroup || String(currentlyOpenId || '').startsWith('group_'));
    const isGroupNotif = Boolean(lastNotification.isGroup || String(lastNotification.chatId || '').startsWith('group_'));

    if (!isFriendNotif && !isStreakReward && isVisible) {
      if (isGroupNotif) {
        if (isCurrentlyGroupOpen && (currentlyOpenId === lastNotification.chatId || activeChatRef.current?._id === lastNotification.chatId)) {
          return;
        }
      } else if (!isCurrentlyGroupOpen && currentlyOpenId && (lastNotification.senderId === currentlyOpenId || activeChatRef.current?._id === lastNotification.senderId)) {
        return;
      }
    }

    const notifChatId = lastNotification.chatId || (user?.id && lastNotification.senderId ? [user.id, lastNotification.senderId].sort().join('_') : null);
    if (notifChatId && isChatMuted(notifChatId)) return;

    const cachedGroup = isGroupNotif && user?.id
      ? getCachedGroups(user.id).find(g => g?.id === lastNotification.chatId || g?._id === lastNotification.chatId)
      : null;

    const toastId = (lastNotification.id || 'n') + '_' + (lastNotification.receivedAt || Date.now());
    const senderTitle = isGroupNotif
      ? (lastNotification.groupName || cachedGroup?.name || 'Group Chat')
      : (lastNotification.title || lastNotification.senderName || lastNotification.senderId || 'New message');

    const previewBody = formatMessagePreview(lastNotification, false, 'New message');
    const toastBody = isGroupNotif && !isFriendNotif
      ? `${lastNotification.senderName || lastNotification.senderUsername || 'Member'}: ${previewBody}`
      : previewBody;

    setToasts(prev => {
      if (prev.some(t => t.id === toastId)) return prev;
      return [...prev.slice(-1), {
        id: toastId,
        title: senderTitle,
        avatar: lastNotification.groupAvatar || cachedGroup?.avatar || lastNotification.senderAvatar || lastNotification.avatar || null,
        senderId: lastNotification.senderId,
        chatId: lastNotification.chatId,
        isGroup: isGroupNotif,
        isFriendRequest: !!lastNotification.isFriendRequest,
        isFriendAccepted: !!lastNotification.isFriendAccepted,
        body: toastBody
      }];
    });
  }, [lastNotification]);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const handleAcceptIncomingCall = () => {
    if (!incomingCallData) return;
    setActiveCall({
      targetUser: {
        id: incomingCallData.from,
        displayName: incomingCallData.callerName,
        avatar: incomingCallData.callerAvatar
      },
      isVideo: incomingCallData.isVideo,
      isCaller: false,
      incomingSignal: incomingCallData.signal,
      initialCandidates: [...pendingIceCandidatesRef.current]
    });
    pendingIceCandidatesRef.current = [];
    setIncomingCallData(null);
  };

  const handleDeclineIncomingCall = () => {
    if (incomingCallData && socket) {
      socket.emit('reject_call', { to: incomingCallData.from });

      const chatId = [user.id, incomingCallData.from].sort().join('_');
      socket.emit('send_message', {
        chatId,
        senderId: incomingCallData.from,
        receiverId: user.id,
        isGroup: false,
        type: 'call',
        content: incomingCallData.isVideo ? 'Video Call' : 'Voice Call',
        callData: {
          isVideo: incomingCallData.isVideo,
          status: 'declined',
          duration: 0
        }
      });
    }
    setIncomingCallData(null);
  };

  // Group Call Socket Listener
  useEffect(() => {
    if (!socket) return;

    const handleIncomingGroupCall = (data) => {
      setIncomingGroupCallData(data);
    };

    socket.on('incoming_group_call', handleIncomingGroupCall);
    return () => socket.off('incoming_group_call', handleIncomingGroupCall);
  }, [socket]);

  const handleAcceptIncomingGroupCall = () => {
    if (incomingGroupCallData) {
      setActiveGroupCall({
        group: {
          id: incomingGroupCallData.groupId,
          name: incomingGroupCallData.groupName,
          displayName: incomingGroupCallData.groupName,
          avatar: incomingGroupCallData.callerAvatar
        },
        isVideo: incomingGroupCallData.isVideo,
        isCaller: false
      });
      setIncomingGroupCallData(null);
    }
  };

  const handleDeclineIncomingGroupCall = () => {
    setIncomingGroupCallData(null);
  };

  if (standaloneLegalTab) {
    return (
      <ErrorBoundary>
        <LegalView
          initialTab={standaloneLegalTab}
          isStandalone={true}
          onClose={() => {
            window.history.pushState(null, '', '/');
            setStandaloneLegalTab(null);
          }}
        />
      </ErrorBoundary>
    );
  }

  if (standaloneHandleUser) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<div style={{ height: '100dvh', background: '#0a0d14' }} />}>
          <PulseHandleCardModal
            targetUser={standaloneHandleUser}
            currentUser={user}
            standalone={true}
            onClose={() => {
              window.history.pushState(null, '', '/');
              setStandaloneHandleUser(null);
            }}
            onOpenChat={(chatUser) => {
              window.history.pushState(null, '', '/');
              setStandaloneHandleUser(null);
              setActiveChat(chatUser);
            }}
          />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  if (standaloneAskUser) {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<div style={{ height: '100dvh', background: '#0a0d14' }} />}>
          <AnonymousAskView targetUsername={standaloneAskUser} />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-main)', color: 'var(--text-main)' }}>
        Loading PulseChat...
      </div>
    );
  }

  if (!user) {
    const handleGuestRoomJoin = async (e) => {
      e.preventDefault();
      if (guestLoading) return;
      setGuestLoading(true);
      setGuestError('');
      try {
        const res = await fetch(`${BACKEND_URL}/api/auth/guest-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nickname: guestNickname.trim() })
        });
        const data = await res.json();
        if (!res.ok || !data?.token || !data?.user) {
          throw new Error(data?.error || 'Could not create guest session');
        }
        login(data);
      } catch (err) {
        setGuestError(err.message || 'Failed to join as guest');
      } finally {
        setGuestLoading(false);
      }
    };

    return (
      <ErrorBoundary>
        <React.Suspense fallback={<div style={{ height: '100dvh', background: '#0a0d14' }} />}>
          {pendingInviteRoom && !showAuthForInvite ? (
            <div style={{
              minHeight: '100dvh',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
              background: 'radial-gradient(circle at top, #1e1b4b 0%, #090d16 65%)',
              boxSizing: 'border-box'
            }}>
              <div style={{
                width: 'min(420px, 100%)',
                background: 'rgba(17, 24, 39, 0.92)',
                border: '1px solid rgba(236, 72, 153, 0.45)',
                borderRadius: '24px',
                padding: '24px 20px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
                backdropFilter: 'blur(16px)',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: '2.2rem', marginBottom: '6px' }}>
                  {isWatchInvite ? '🎬' : '🎮'}
                </div>
                <h2 style={{ fontSize: '1.3rem', fontWeight: 900, color: '#fff', margin: '0 0 6px 0' }}>
                  {isWatchInvite ? 'Join Watch Party Live' : 'Join Private Room'}
                </h2>
                <p style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.75)', margin: '0 0 14px 0', lineHeight: 1.4 }}>
                  Room <strong style={{ color: '#f472b6' }}>{pendingInviteRoom}</strong> · No signup required. Pick a quick nickname and jump right in!
                </p>
                <form onSubmit={handleGuestRoomJoin} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <input
                    type="text"
                    maxLength={24}
                    value={guestNickname}
                    onChange={(e) => setGuestNickname(e.target.value)}
                    placeholder="Your nickname (e.g. Kabir)"
                    autoFocus
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '12px 14px',
                      borderRadius: '14px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(255,255,255,0.08)',
                      color: '#fff',
                      fontSize: '0.92rem',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="submit"
                    disabled={guestLoading}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: '14px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
                      color: '#fff',
                      fontSize: '0.94rem',
                      fontWeight: 900,
                      cursor: guestLoading ? 'wait' : 'pointer',
                      boxShadow: '0 8px 24px rgba(236, 72, 153, 0.35)'
                    }}
                  >
                    {guestLoading ? 'Connecting...' : 'Join as Guest ⚡'}
                  </button>
                </form>
                {guestError && (
                  <div style={{ fontSize: '0.78rem', color: '#fca5a5', marginTop: '10px' }}>{guestError}</div>
                )}
                <button
                  type="button"
                  onClick={() => setShowAuthForInvite(true)}
                  style={{
                    marginTop: '14px',
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(255,255,255,0.68)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  Already have an account? Sign In / Create Account
                </button>
              </div>
            </div>
          ) : (
            <>
              {isRegisterView ? (
                <Register switchToLogin={() => setIsRegisterView(false)} />
              ) : (
                <Login switchToRegister={() => setIsRegisterView(true)} />
              )}
            </>
          )}
          {legalModalTab && (
            <LegalModal
              initialTab={legalModalTab}
              onClose={() => setLegalModalTab(null)}
            />
          )}
          <InstallAppPromptController />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  const handleOpenFullDp = (imageUrl, name, username) => {
    const validUrl = imageUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${username || 'pulse'}`;
    setFullDpData({ imageUrl: validUrl, name, username });
  };

  return (
    <ErrorBoundary>
      <div className={`app-root-container ${isMobile ? 'is-mobile' : 'is-desktop'}`} style={{ display: 'flex', height: 'var(--app-height, 100dvh)', width: '100%', maxWidth: '100vw', overflow: 'hidden', position: 'relative', background: 'var(--bg-main, #000000)' }}>
      {/* Master Post-Login Entrance Animation */}
      {showEntrance && (
        <EntranceAnimation
          user={user}
          onComplete={() => setShowEntrance(false)}
        />
      )}

      {/* Sleek Guest Upgrade Pill (convert guest viewers after enjoying Watch Party / Games) */}
      {user?.isGuest && !guestBannerDismissed && (
        <div style={{
          position: 'fixed',
          top: 'max(8px, env(safe-area-inset-top, 8px))',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9998,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: 'rgba(15, 23, 42, 0.92)',
          border: '1px solid rgba(236, 72, 153, 0.45)',
          borderRadius: '999px',
          padding: '5px 10px 5px 14px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          backdropFilter: 'blur(12px)',
          maxWidth: 'calc(100vw - 24px)'
        }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Guest Pass · Love it?
          </span>
          <button
            type="button"
            onClick={() => {
              setIsRegisterView(true);
              logout();
            }}
            style={{
              background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
              border: 'none',
              color: '#fff',
              fontSize: '0.7rem',
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: '999px',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            Sign Up Free
          </button>
          <button
            type="button"
            onClick={() => setGuestBannerDismissed(true)}
            aria-label="Dismiss guest banner"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'rgba(255,255,255,0.55)',
              fontSize: '0.85rem',
              cursor: 'pointer',
              padding: '0 4px'
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* WHATSAPP-STYLE RESPONSIVE NAVIGATION: Mobile shows ONLY 1 screen at a time, Desktop shows split view */}
      {isMobile ? (
        activeChat ? (
          <React.Suspense fallback={<div style={{ flex: 1, height: '100dvh', background: '#000000' }} />}>
            <ChatWindow
              activeChat={activeChat}
              onBack={handleCloseChat}
              onStartCall={(isVideo, targetMember) => setActiveCall({
                targetUser: targetMember || activeChat,
                isVideo,
                isCaller: true,
                incomingSignal: null
              })}
              onStartGroupCall={(group, isVideo) => setActiveGroupCall({
                group,
                isVideo,
                isCaller: true
              })}
              onOpenFullDp={handleOpenFullDp}
            />
          </React.Suspense>
        ) : (
          <Sidebar
            activeChat={activeChat}
            setActiveChat={handleSelectActiveChat}
            openProfileModal={() => setShowProfile(true)}
            openSettingsModal={() => setShowSettings(true)}
            onOpenFullDp={handleOpenFullDp}
          />
        )
      ) : (
        /* Desktop Split Screen View */
        <>
          <Sidebar
            activeChat={activeChat}
            setActiveChat={handleSelectActiveChat}
            openProfileModal={() => setShowProfile(true)}
            openSettingsModal={() => setShowSettings(true)}
            onOpenFullDp={handleOpenFullDp}
          />

          {activeChat ? (
            <React.Suspense fallback={<div style={{ flex: 1, height: '100dvh', background: '#000000' }} />}>
              <ChatWindow
                activeChat={activeChat}
                onBack={handleCloseChat}
                onStartCall={(isVideo, targetMember) => setActiveCall({
                  targetUser: targetMember || activeChat,
                  isVideo,
                  isCaller: true,
                  incomingSignal: null
                })}
                onStartGroupCall={(group, isVideo) => setActiveGroupCall({
                  group,
                  isVideo,
                  isCaller: true
                })}
                onOpenFullDp={handleOpenFullDp}
              />
            </React.Suspense>
          ) : (
            <div className="empty-chat-placeholder">
              <PandaHero />
            </div>
          )}
        </>
      )}

      <React.Suspense fallback={null}>
        {showProfile && (
          <ProfileModal
            onClose={() => setShowProfile(false)}
            onOpenFullDp={handleOpenFullDp}
          />
        )}
        {showSettings && (
          <SettingsModal
            onClose={() => setShowSettings(false)}
            openProfileModal={() => { setShowSettings(false); setShowProfile(true); }}
            onOpenFullDp={handleOpenFullDp}
            openAdminModal={() => setShowAdminModal(true)}
          />
        )}

        {showAdminModal && (
          <AdminDashboardModal onClose={() => setShowAdminModal(false)} />
        )}

        {/* Full Screen DP Lightbox Modal */}
        {fullDpData && (
          <FullDpModal
            imageUrl={fullDpData.imageUrl}
            name={fullDpData.name}
            username={fullDpData.username}
            onClose={() => setFullDpData(null)}
          />
        )}

        {/* Incoming Call Popup */}
        {incomingCallData && (
          <IncomingCallModal
            callData={incomingCallData}
            onAccept={handleAcceptIncomingCall}
            onDecline={handleDeclineIncomingCall}
          />
        )}

        {/* WebRTC Video/Audio Call Window */}
        {activeCall && (
          <CallModal
            targetUser={activeCall.targetUser}
            isVideo={activeCall.isVideo}
            isCaller={activeCall.isCaller}
            incomingSignal={activeCall.incomingSignal}
            initialCandidates={activeCall.initialCandidates}
            onClose={() => setActiveCall(null)}
          />
        )}

        {/* Real-Time Multi-Party Group Call Window */}
        {activeGroupCall && (
          <GroupCallModal
            group={activeGroupCall.group}
            isVideo={activeGroupCall.isVideo}
            isCaller={activeGroupCall.isCaller}
            onClose={() => setActiveGroupCall(null)}
          />
        )}

        {/* Incoming Group Call Popup */}
        {incomingGroupCallData && (
          <IncomingGroupCallModal
            callData={incomingGroupCallData}
            onAccept={handleAcceptIncomingGroupCall}
            onDecline={handleDeclineIncomingGroupCall}
          />
        )}

        {/* Toast Notifications */}
        <div style={{ position: 'fixed', top: '20px', right: '20px', display: 'flex', flexDirection: 'column', gap: '10px', zIndex: 1000 }}>
          {toasts.map(t => (
            <Toast
              key={t.id}
              title={t.title || "New message"}
              body={t.body}
              avatar={t.avatar}
              onClick={() => {
                if (t.isFriendRequest || t.isFriendAccepted) {
                  window.dispatchEvent(new CustomEvent('pulsechat_open_tab', { detail: { tab: 'friends', subTab: t.isFriendRequest ? 'requests' : 'friends' } }));
                } else {
                  openChatById(t.chatId, t.senderId, t.isGroup);
                }
                dismissToast(t.id);
              }}
              onDismiss={() => dismissToast(t.id)}
            />
          ))}
        </div>

        {/* Interactive App Features Walkthrough Onboarding Modal (First time only) */}
        {showOnboardingModal && (
          <AppOnboardingModal
            userId={user?.id}
            onClose={() => {
              if (user?.id) {
                localStorage.setItem(`pulsechat_onboarding_${user.id}`, 'true');
                localStorage.setItem(`pulsechat_feature_tour_completed_${user.id}`, 'true');
              }
              localStorage.setItem('pulsechat_onboarding_completed', 'true');
              setShowOnboardingModal(false);
            }}
          />
        )}

        {/* WhatsApp-Style Post-Login Chat Restore Modal (New device login / reinstall) */}
        {showRestorePromptModal && (
          <React.Suspense fallback={null}>
            <ChatRestorePromptModal
              user={user}
              onClose={() => {
                if (user?.id) {
                  localStorage.setItem(`pulse_restore_prompt_dismissed_${user.id}`, 'true');
                }
                setShowRestorePromptModal(false);
              }}
              onRestoreComplete={(res) => {
                if (user?.id) {
                  localStorage.setItem(`pulse_restore_prompt_dismissed_${user.id}`, 'true');
                }
                setShowRestorePromptModal(false);
              }}
            />
          </React.Suspense>
        )}

        {/* Global 3D Floating Emoji Particle Burst Engine */}
        <EmojiParticleBurst />

        {/* Global App-Wide Music Player Pill (Auto-pauses when chat music plays) */}
        <GlobalAppMusicPlayer />

        {/* Unified iPhone & Android PWA Install Banner / Guided Prompt */}
        <InstallAppPromptController />

        {/* Quick 1-Tap Male / Female Prompt for existing users missing gender */}
        {user &&
          !user.gender &&
          !String(user.id || '').startsWith('guest_') &&
          !showOnboardingModal &&
          !showRestorePromptModal &&
          (!isAppLockEnabled() || isAppUnlocked) &&
          genderPromptDismissedId !== user.id &&
          !isGenderPromptDismissed(user.id) && (
            <GenderQuickPrompt
              variant="floating"
              onDismiss={() => setGenderPromptDismissedId(user.id)}
              onSaved={() => setGenderPromptDismissedId(user.id)}
            />
          )}

        {/* Compliance & Legal Modal */}
        {legalModalTab && (
          <LegalModal
            initialTab={legalModalTab}
            onClose={() => setLegalModalTab(null)}
          />
        )}

        {/* Pulse Handle Card Modal */}
        {modalHandleUser && (
          <PulseHandleCardModal
            targetUser={modalHandleUser}
            currentUser={user}
            onClose={() => setModalHandleUser(null)}
            onOpenChat={(chatUser) => {
              setModalHandleUser(null);
              setActiveChat(chatUser);
            }}
          />
        )}

        {/* Full-Screen App Lock Screen */}
        {user && isAppLockEnabled() && !isAppUnlocked && (
          <PinLockModal
            isOpen={true}
            mode="verify"
            title="PulseChat Locked"
            description="Enter your 4-digit security PIN to open PulseChat"
            onSuccess={() => setIsAppUnlocked(true)}
            onClose={() => {}}
            onCancel={() => {}}
          />
        )}
      </React.Suspense>
      </div>
    </ErrorBoundary>
  );
}
