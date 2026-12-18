import React, { useState, useEffect, useLayoutEffect, useRef, useContext, useCallback, useMemo, useImperativeHandle, useDeferredValue } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { Send, Mic, Phone, Video, Smile, BarChart2, ArrowLeft, Users, Paintbrush, Clock, Sparkles, Image as ImageIcon, Camera, Paperclip, CheckSquare, Trash2, X, Check, MoreVertical, Info, CornerUpLeft, FileText, Ban, ShieldAlert, WifiOff, Palette, UserPlus, Presentation, Music, Flame, Zap, Volume2, VolumeX, Disc, Crown, Gamepad2, Play, Pause, SkipForward, Loader2, Star, Copy, Forward, Pin, PinOff, SlidersHorizontal, Edit3, Ghost, Search, Globe, ChevronUp, ChevronDown, ArrowDown, Lock, Unlock, ChevronLeft, ChevronRight, Bell, BellOff, CloudRain, Tv } from 'lucide-react';
import MessageItem from './MessageItem';
import ChatInputCapsule from './ChatInputCapsule';
import ChatMusicPlayerBar from './ChatMusicPlayerBar';
import ChatMoodTimeline from './ChatMoodTimeline';
import ChatE2eeNotice from './ChatE2eeNotice';
import DuoPromptPill from './DuoPromptPill';
import ChatActionGridDrawer from './ChatActionGridDrawer';
import ChatHeaderMoreMenu from './ChatHeaderMoreMenu';
import ChatMessageActionBar from './ChatMessageActionBar';
import VoiceRecorder from './VoiceRecorder';
import EmojiPicker from './EmojiPicker';
import ChatLiveWallpaper from './ChatLiveWallpaper';
import VibeAuraRing, { resolveUserAura, getProAuraRingClass } from '../common/VibeAuraRing';
import PulseVipBadge from '../common/PulseVipBadge';
import { recordRecentReaction } from '../../utils/quickReactions';
import { uploadMediaDirect, uploadEncryptedMediaDirect, compressImageOnDevice } from '../../utils/mediaUpload';
import { cacheMediaBlobLocally } from '../../utils/mediaCache';
import { playSound, playPulseAuraSound, stopPulseAuraSound, setPulseAuraVolume, registerGlobalMusicAudio, stopGlobalMusicAudio } from '../../utils/audio';
import { BACKEND_URL } from '../../utils/config';
import { executeTranslation } from '../../utils/translator';
import { isEmotionalTriggerMessage, calculateConversationMoodTimeline } from '../../utils/sentiment';
import { useBackHandler, primeBackHistory } from '../../utils/backNavigation';
import { runWorkerTask } from '../../workers/pulseWorkerBridge';

// Core 4-Dot Drawer Modals imported directly to ensure 100% offline availability with ZERO chunk reload errors
import CreatePollModal from './CreatePollModal';
import MediaUploadModal from './MediaUploadModal';
import Animated3DTextModal from './Animated3DTextModal';
import ScheduleMessageModal from './ScheduleMessageModal';
import GiftPickerModal from './GiftPickerModal';
import LiveArrowGameModal from './LiveArrowGameModal';
import TicTacToeModal from './TicTacToeModal';
import { lazyWithRetry, scheduleIdlePreload } from '../../utils/lazyRetry';
const ChatChessModal = lazyWithRetry(() => import('./ChatChessModal'));
import SparksWalletModal from './SparksWalletModal';

// Code-Splitting: Lazy load heavy modals with automatic retry & reload resilience
const SnapCameraModal = lazyWithRetry(() => import('./SnapCameraModal'));
const WatchPartyModal = lazyWithRetry(() => import('./WatchPartyModal'));
const WhiteboardModal = lazyWithRetry(() => import('./WhiteboardModal'));
const UserProfileModal = lazyWithRetry(() => import('./UserProfileModal'));
const GroupProfileModal = lazyWithRetry(() => import('./GroupProfileModal'));
const ChatThemeModal = lazyWithRetry(() => import('./ChatThemeModal'));
const SolidThemeModal = lazyWithRetry(() => import('./SolidThemeModal'));
const PulseProModal = lazyWithRetry(() => import('./PulseProModal'));
const PulseStreakModal = lazyWithRetry(() => import('./PulseStreakModal'));
const VibeAuraSelectorModal = lazyWithRetry(() => import('./VibeAuraSelectorModal'));
const MusicPickerModal = lazyWithRetry(() => import('../vibes/MusicPickerModal'));
const ForwardModal = lazyWithRetry(() => import('./ForwardModal'));
const MessageInfoModal = lazyWithRetry(() => import('./MessageInfoModal'));
const SetDefaultReactionsModal = lazyWithRetry(() => import('./SetDefaultReactionsModal'));
const VibeViewerModal = lazyWithRetry(() => import('../vibes/VibeViewerModal'));
const ChatNicknameModal = lazyWithRetry(() => import('./ChatNicknameModal'));
const ShareableStoryCardModal = lazyWithRetry(() => import('../profile/ShareableStoryCardModal'));
const PinLockModal = lazyWithRetry(() => import('../common/PinLockModal'));
import { isChatLocked, setChatLocked, getSecurityPin, isChatMuted, setChatMuted } from '../../utils/securityLock';
import SparksFeaturePromptModal from '../common/SparksFeaturePromptModal';
import {
  getCachedMessages,
  getCachedMessagesFromLocalDb,
  setCachedMessages,
  appendCachedMessage,
  updateCachedMessageStatus,
  resolveNextMessageStatus,
  getOutbox,
  addToOutbox,
  removeFromOutbox,
  updateRecentChatSnippet,
  mergeIntoAllUsersCache,
  getCachedAllUsers,
  isCachedFriend,
  getCachedFriends,
  setCachedFriends,
  isDeviceOnline,
  subscribeToNetworkChanges,
  updateGroupInStorage,
  clearUnreadCount,
  removeCachedMessages,
  markCachedMessagesDeleted,
  clearCachedMessages,
  getDeletedForMeIds,
  addDeletedForMeId,
  markAllCachedMessagesRead,
  markAllCachedMessagesDelivered
} from '../../utils/offlineStorage';
import { saveMessagesToLocalDb, deleteMessagesFromLocalDb, clearChatFromLocalDb, exportChatTranscript, getCanonicalChatId } from '../../utils/localDatabase';
import { getSyncCachedAudioUrl, getOrCacheAudioBlobUrl } from '../../utils/mediaCache';
import {
  encryptMessageEnvelope,
  ensureDeviceIdentityRegistered,
  fetchPeerDevicePublicKey,
  fetchGroupMemberDeviceKeys,
  decryptMessageIfNeeded,
  invalidatePeerDeviceKeyCache,
  invalidateDeviceRegistration
} from '../../utils/e2eeCrypto';

export const GLOBAL_LANGUAGES = [
  { code: 'hi', name: 'Hindi', flag: '🇮🇳' },
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'es', name: 'Spanish', flag: '🇪🇸' },
  { code: 'fr', name: 'French', flag: '🇫🇷' },
  { code: 'de', name: 'German', flag: '🇩🇪' },
  { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
  { code: 'ru', name: 'Russian', flag: '🇷🇺' },
  { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
  { code: 'ko', name: 'Korean', flag: '🇰🇷' },
  { code: 'pt', name: 'Portuguese', flag: '🇧🇷' },
  { code: 'zh', name: 'Chinese', flag: '🇨🇳' },
  { code: 'ur', name: 'Urdu', flag: '🇵🇰' },
  { code: 'bn', name: 'Bengali', flag: '🇧🇩' },
  { code: 'id', name: 'Indonesian', flag: '🇮🇩' },
  { code: 'tr', name: 'Turkish', flag: '🇹🇷' },
  { code: 'it', name: 'Italian', flag: '🇮🇹' }
];

// =========================================================================
// ATOMIC ISOLATED STREAK FLAME BUTTON (React.memo + 0ms GPU Tap Feedback)
// =========================================================================
export const ChatStreakFlameButton = React.memo(function ChatStreakFlameButton({
  streakCount = 0,
  streakShields = 0,
  onClick
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="chat-neon-streak-pill interactive-tap streak-flame-btn"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        background: 'linear-gradient(135deg, rgba(249, 115, 22, 0.25), rgba(239, 68, 68, 0.18))',
        border: '1px solid rgba(249, 115, 22, 0.65)',
        borderRadius: '12px',
        padding: '2px 8px',
        fontSize: '0.74rem',
        fontWeight: 800,
        color: '#ff8a3d',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        boxShadow: '0 0 8px rgba(249, 115, 22, 0.22)'
      }}
      title="Pulse Streaks with Sparks Reward & Streak Freeze"
    >
      <span className="chat-neon-streak-flame" style={{ fontSize: '0.82rem', lineHeight: 1 }}>🔥</span>
      <span style={{
        background: 'linear-gradient(135deg, #ffb347, #ff4500)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        fontWeight: 800,
        fontSize: '0.76rem',
        lineHeight: 1
      }}>
        {streakCount}
      </span>
      {streakShields > 0 && (
        <span style={{ fontSize: '0.68rem', marginLeft: '1px', filter: 'drop-shadow(0 0 4px #38bdf8)' }} title={`${streakShields} Freeze Shield Active`}>
          ❄️{streakShields}
        </span>
      )}
    </button>
  );
});

const sanitizeFogSnapMessage = (m) => {
  if (!m || (!m.isFogSnap && !m.isDustImage)) return m;
  const isBurnedLocally = (() => {
    try {
      return (m.id && localStorage.getItem(`pulse_fog_burned_${m.id}`) === 'true') ||
             (m._id && localStorage.getItem(`pulse_fog_burned_${m._id}`) === 'true');
    } catch {
      return false;
    }
  })();
  if (m.fogSnapStatus === 'burned' || m.content === '🌫️ Fog Snap Evaporated' || m.content === 'Dust Image Evaporated' || (!m.mediaUrl && (m.isFogSnap || m.isDustImage)) || isBurnedLocally) {
    return null;
  }
  return m;
};

class ChatModalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ChatModalErrorBoundary caught modal error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="modal-overlay" style={{ zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={this.props.onReset}>
          <div className="modal-card" style={{ maxWidth: '380px', width: '100%', padding: '24px', textAlign: 'center', background: 'var(--bg-card, #18181b)', border: '1px solid var(--border, rgba(255, 255, 255, 0.12))', borderRadius: '18px', color: '#fff' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: '2.2rem', marginBottom: '10px' }}>⚠️</div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.15rem', fontWeight: 700, color: '#f8fafc' }}>
              Modal Notice
            </h3>
            <p style={{ margin: '0 0 18px 0', color: '#94a3b8', fontSize: '0.86rem', lineHeight: 1.5 }}>
              This modal encountered an issue or requires an internet connection.
            </p>
            <button
              onClick={this.props.onReset}
              className="interactive-tap action-btn"
              style={{
                width: '100%',
                padding: '11px',
                borderRadius: '12px',
                fontWeight: 700,
                background: 'var(--accent, #6366f1)',
                color: '#fff',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.9rem'
              }}
            >
              Close
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Standalone isolated ChatInputCapsule is imported above to eliminate typing lag and parent re-renders

export function getPeerKeyErrorMessage(peerKeyResult) {
  const err = peerKeyResult?.error;
  if (err === 'NOT_CONTACTS') {
    return {
      errorCode: 'NOT_CONTACTS',
      toast: '🤝 You can only message synced friends. Send a Sync Request first.'
    };
  }
  if (err === 'BLOCKED') {
    return {
      errorCode: 'BLOCKED',
      toast: '🚫 Cannot message this user (blocked).'
    };
  }
  if (err === 'NETWORK_ERROR') {
    return {
      errorCode: 'NETWORK_ERROR',
      toast: '📡 Network error fetching recipient keys. Please check your connection.'
    };
  }
  return {
    errorCode: err || 'NO_E2EE_KEY',
    toast: '🔒 Waiting for recipient E2EE key registration...'
  };
}

async function resolveEncryptionTarget({ userId, partnerId, isGroupChat = false, groupId = '', groupMembers = null, token, backendUrl, identityRef }) {
  let identity = identityRef?.current || null;
  if (!identity && userId && token) {
    identity = await ensureDeviceIdentityRegistered(userId, token, backendUrl);
    if (identityRef) identityRef.current = identity;
  }

  if (isGroupChat) {
    let memberIds = Array.isArray(groupMembers)
      ? groupMembers.map(m => String(m?.id || m?._id || m?.username || m || '').trim()).filter(Boolean)
      : [];
    if (memberIds.length === 0 && groupId) {
      try {
        const gRes = await fetch(`${backendUrl}/api/groups/${encodeURIComponent(groupId)}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (gRes.ok) {
          const gData = await gRes.json();
          if (Array.isArray(gData?.members)) memberIds = gData.members.map(String).filter(Boolean);
        }
      } catch {}
    }
    const cleanMyId = userId ? String(userId).trim() : '';
    if (cleanMyId && !memberIds.includes(cleanMyId)) memberIds.push(cleanMyId);
    const peerDevice = await fetchGroupMemberDeviceKeys(memberIds, token, backendUrl);
    const otherMembers = memberIds.filter(m => m !== cleanMyId);
    const otherDevices = (peerDevice?.devices || []).filter(d => d?.deviceId && d.deviceId !== identity?.deviceId);
    if (!peerDevice || !peerDevice.publicKeyJwk || !Array.isArray(peerDevice.devices) || peerDevice.devices.length === 0 || (otherMembers.length > 0 && otherDevices.length === 0)) {
      const e = new Error('NO_GROUP_E2EE_KEY');
      e.toast = '🔒 Waiting for group members to register E2EE keys...';
      throw e;
    }
    return { peerDevice, identity };
  }

  const peerDevice = await fetchPeerDevicePublicKey(partnerId, token, backendUrl);
  if (!peerDevice || !peerDevice.publicKeyJwk) {
    const err = getPeerKeyErrorMessage(peerDevice);
    const e = new Error(err.errorCode);
    e.toast = err.toast;
    throw e;
  }
  return { peerDevice, identity };
}

async function encryptPayloadForTarget(payloadObj, opts) {
  const { peerDevice, identity } = await resolveEncryptionTarget(opts);
  const envelope = await encryptMessageEnvelope(
    payloadObj,
    peerDevice,
    identity?.deviceId,
    peerDevice.deviceId,
    identity?.publicKeyJwk
  );
  return { envelope, peerDevice, identity };
}

export function matchesConversation(incomingChatId, incomingCanonicalChatId, { isGroup, activeChatId, activeChat, currentUserId, user, chatId, partnerId } = {}) {
  const incoming = [incomingChatId, incomingCanonicalChatId].filter(id => typeof id === 'string' && id.trim().length > 0);
  if (incoming.length === 0) return false;

  if (isGroup) {
    const groupIds = new Set([activeChat?.id, activeChat?._id, activeChatId, chatId].filter(Boolean).map(String));
    return incoming.some(id => groupIds.has(id));
  }

  // Direct 1:1 chat: derive valid IDs strictly from known participant IDs
  const myIds = [user?.id, user?._id, user?.username, currentUserId].filter(Boolean).map(String);
  const partnerIds = [activeChat?.id, activeChat?._id, activeChat?.userId, activeChat?.username, partnerId, activeChatId].filter(Boolean).map(String);
  if (myIds.length === 0 || partnerIds.length === 0) return false;

  const validUnambiguousIds = new Set();
  const validLegacyIds = new Set();

  for (const myId of myIds) {
    for (const pId of partnerIds) {
      // Unambiguous canonical representation using non-colliding '::' separator
      validUnambiguousIds.add(`${myId}::${pId}`);
      validUnambiguousIds.add(`${pId}::${myId}`);
      validUnambiguousIds.add([myId, pId].sort().join('::'));

      validLegacyIds.add(`${myId}_${pId}`);
      validLegacyIds.add(`${pId}_${myId}`);
      validLegacyIds.add([myId, pId].sort().join('_'));
    }
  }

  // If incoming event provides an unambiguous canonical ID (contains '::'), enforce strict unambiguous matching
  const hasUnambiguousIncoming = incoming.some(id => id.includes('::'));
  if (hasUnambiguousIncoming) {
    return incoming.some(id => validUnambiguousIds.has(id));
  }

  // Fallback for legacy events without '::'
  if (chatId) validLegacyIds.add(String(chatId));
  return incoming.some(id => validLegacyIds.has(id));
}

export default function ChatWindow({ activeChat, onBack, onStartCall, onStartGroupCall, onOpenFullDp }) {
  const { user, token, blockUser, unblockUser, updateUserProfile } = useContext(AuthContext);
  const { socket, onlineUsers, typingMap, lastNotification, vibeAuras } = useContext(SocketContext);

  const isGroup = !!activeChat.isGroup;
  const currentUserId = user?.id || user?._id || '';
  const activeChatId = activeChat?.id || activeChat?._id || '';
  const isAnonymousBot = activeChatId === 'anonymous_pulse_bot' || activeChat?.username === 'anonymous_pulse_bot' || !!activeChat?.isAnonymousBot;
  const candidateChatId = (!isGroup && (activeChat?.chatId || activeChat?.canonicalChatId)) ? (activeChat.chatId || activeChat.canonicalChatId) : null;
  const chatId = isGroup ? activeChatId : (candidateChatId || [currentUserId, activeChatId].filter(Boolean).sort().join('_'));
  const partnerId = activeChat?.id || activeChat?._id || activeChat?.userId || '';
  const [showStoryCardModal, setShowStoryCardModal] = useState(false);
  const myIdentityRef = useRef(null);
  const retryingMsgIdsRef = useRef(new Set());
  const [deviceIdentityReady, setDeviceIdentityReady] = useState(false);

  useEffect(() => {
    const myUid = user?.id || user?._id;
    if (myUid && token) {
      ensureDeviceIdentityRegistered(myUid, token, BACKEND_URL)
        .then(ident => {
          myIdentityRef.current = ident;
          setDeviceIdentityReady(true);
        })
        .catch(err => {
          console.warn('E2EE identity registration error:', err);
        });
    }
  }, [user?.id, user?._id, token]);

  // Watchdog effect: When device identity becomes ready or un-decrypted envelopes are in messages, decrypt them
  useEffect(() => {
    if (!deviceIdentityReady || !myIdentityRef.current?.keyPair?.privateKey) return;
    const privKey = myIdentityRef.current.keyPair.privateKey;
    const myIdSet = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));

    setMessages(prev => {
      const undecryptedIndices = [];
      prev.forEach((m, idx) => {
        const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
        if (m?.isEncrypted && m?.envelope && !m?._decrypted && !isSentByMe) {
          undecryptedIndices.push(idx);
        }
      });
      if (undecryptedIndices.length === 0) return prev;

      (async () => {
        const updated = await Promise.all(
          prev.map(async (m, idx) => {
            if (undecryptedIndices.includes(idx)) {
              return await decryptMessageIfNeeded(m, privKey, myIdentityRef.current?.deviceId);
            }
            return m;
          })
        );
        setMessages(updated);
        if (chatId) setCachedMessages(chatId, updated);
      })();
      return prev;
    });
  }, [deviceIdentityReady, chatId, user]);

  const partnerVariants = useMemo(() => {
    return Array.from(new Set([
      activeChat?.id,
      activeChat?._id,
      activeChat?.userId,
      activeChat?.username
    ].filter(Boolean).map(v => String(v).toLowerCase())));
  }, [activeChat]);

  const isOnline = !isGroup && Array.isArray(onlineUsers) && onlineUsers.some(uId =>
    partnerVariants.includes(String(uId).toLowerCase())
  );

  // Instant Delivery Sync: When partner is online (mobile data ON / connected), promote all sent messages from current user to delivered (Double Grey Tick)
  useEffect(() => {
    if (isOnline && !isGroup) {
      setMessages(prev => {
        let changed = false;
        const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
        const next = prev.map(m => {
          if (myVars.has(String(m.senderId)) && m.status === 'sent') {
            changed = true;
            return { ...m, status: 'delivered' };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
          const currentCanonical = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
          if (currentCanonical && currentCanonical !== chatId) {
            setCachedMessages(currentCanonical, next);
          }
          updateRecentChatSnippet(user?.id, chatId, { status: 'delivered' }, activeChat);
          window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
        }
        return changed ? next : prev;
      });
    }
  }, [isOnline, isGroup, chatId, user, activeChat]);
  const unambiguousCanonicalChatId = (!isGroup && currentUserId && activeChatId) ? [String(currentUserId), String(activeChatId)].sort().join('::') : null;
  const legacyCanonicalChatId = (!isGroup && currentUserId && activeChatId) ? [String(currentUserId), String(activeChatId)].sort().join('_') : null;
  const typingUser = typingMap[chatId] || (unambiguousCanonicalChatId && typingMap[unambiguousCanonicalChatId]) || (legacyCanonicalChatId && typingMap[legacyCanonicalChatId]) || (activeChatId && typingMap[activeChatId]);
  const isTyping = Boolean(typingUser && typingUser !== user?.username && typingUser !== user?.id && typingUser !== user?.displayName);
  const typingTimeoutRef = useRef(null);
  const draftSaveTimeoutRef = useRef(null);
  const lastTypingEmitRef = useRef(0);

  useEffect(() => {
    if (isTyping && isPinnedToBottomRef.current) {
      scrollToBottom('smooth');
    }
  }, [isTyping]);

  const partnerAura = useMemo(() => {
    if (isGroup) return null;
    return resolveUserAura(activeChat, vibeAuras);
  }, [isGroup, activeChat, vibeAuras]);

  const myAura = useMemo(() => {
    return resolveUserAura(user, vibeAuras);
  }, [vibeAuras, user]);
  const [showVibeSelector, setShowVibeSelector] = useState(false);
  const [showTicTacToeModal, setShowTicTacToeModal] = useState(false);
  const [showChessModal, setShowChessModal] = useState(false);
  const [tictactoeHostId, setTictactoeHostId] = useState(null);
  const [sparksPromptConfig, setSparksPromptConfig] = useState(null);

  // Scheduled Messages (Send Later) State
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduledList, setScheduledList] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pulsechat_scheduled_messages') || '[]');
    } catch (e) {
      return [];
    }
  });
  const sendBtnHoldTimerRef = useRef(null);

  // Preload remaining lazy modal bundles during idle time for 0ms instantaneous tap open
  useEffect(() => {
    scheduleIdlePreload([
      SnapCameraModal,
      WatchPartyModal,
      WhiteboardModal,
      UserProfileModal,
      GroupProfileModal,
      ChatThemeModal,
      SolidThemeModal,
      PulseProModal,
      PulseStreakModal,
      VibeAuraSelectorModal,
      MusicPickerModal,
      ForwardModal,
      MessageInfoModal,
      SetDefaultReactionsModal,
      ChatNicknameModal,
      ShareableStoryCardModal,
      PinLockModal
    ]);
  }, []);

  const chatScheduledMessages = useMemo(() => {
    return scheduledList.filter(s => s.chatId === chatId);
  }, [scheduledList, chatId]);

  const handleScheduleMessage = ({ text: schedText, scheduledTimestamp }) => {
    const newEntry = {
      id: 'sched_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      chatId,
      text: schedText,
      scheduledTimestamp,
      isGroup,
      senderId: user?.id,
      receiverId: isGroup ? '' : activeChat?.id,
      createdAt: Date.now()
    };
    const nextList = [...scheduledList, newEntry];
    setScheduledList(nextList);
    localStorage.setItem('pulsechat_scheduled_messages', JSON.stringify(nextList));
    setShowScheduleModal(false);
    inputCapsuleRef.current?.clear();
    try {
      if (chatId) localStorage.removeItem(`pulsechat_draft_${chatId}`);
    } catch {}
    setActionToast(`Message scheduled for ${new Date(scheduledTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ⏰`);
    setTimeout(() => setActionToast(''), 3000);
  };

  const handleCancelScheduledMessage = (id) => {
    const nextList = scheduledList.filter(s => s.id !== id);
    setScheduledList(nextList);
    localStorage.setItem('pulsechat_scheduled_messages', JSON.stringify(nextList));
    setActionToast('Scheduled message cancelled ❌');
    setTimeout(() => setActionToast(''), 2500);
  };

  const handleSendBtnMouseDown = () => {
    sendBtnHoldTimerRef.current = setTimeout(() => {
      setShowScheduleModal(true);
    }, 520);
  };

  const handleSendBtnMouseUp = () => {
    if (sendBtnHoldTimerRef.current) {
      clearTimeout(sendBtnHoldTimerRef.current);
      sendBtnHoldTimerRef.current = null;
    }
  };
  const checkGhostModeActive = () => {
    try {
      if (user?.hideReadReceipts || localStorage.getItem('pulsechat_ghost_global') === 'true') {
        return true;
      }
      const userGhostChats = Array.isArray(user?.ghostChats) ? user.ghostChats : [];
      let localGhostChats = [];
      const ghostChatsJson = localStorage.getItem('pulsechat_ghost_chats');
      if (ghostChatsJson) {
        try {
          const list = JSON.parse(ghostChatsJson);
          if (Array.isArray(list)) localGhostChats = list;
        } catch (_) {}
      }
      const allGhostList = Array.from(new Set([...userGhostChats, ...localGhostChats])).filter(Boolean).map(String);

      const targetIds = [
        chatId,
        activeChat?.id,
        activeChat?._id,
        activeChat?.username,
        activeChat?.userId
      ].filter(Boolean).map(String);

      if (allGhostList.some(gId => targetIds.includes(String(gId)))) {
        return true;
      }

      for (const tId of targetIds) {
        if (localStorage.getItem(`pulsechat_ghost_${tId}`) === 'true') {
          return true;
        }
      }

      if (chatId) {
        for (const gId of allGhostList) {
          if (!gId) continue;
          const gStr = String(gId);
          if (chatId === gStr || chatId.startsWith(gStr + '_') || chatId.endsWith('_' + gStr) || chatId.includes('_' + gStr + '_')) {
            return true;
          }
        }
      }

      return false;
    } catch (e) {
      return false;
    }
  };

  const [isGhostMode, setIsGhostMode] = useState(() => checkGhostModeActive());
  const isGhostModeRef = useRef(isGhostMode);

  useEffect(() => {
    const active = checkGhostModeActive();
    setIsGhostMode(active);
    isGhostModeRef.current = active;
  }, [chatId, user?.hideReadReceipts, user?.ghostChats, activeChat?.id, activeChat?.username]);

  useEffect(() => {
    const handleGhostUpdated = () => {
      const active = checkGhostModeActive();
      setIsGhostMode(active);
      isGhostModeRef.current = active;
    };
    window.addEventListener('pulsechat_ghost_mode_updated', handleGhostUpdated);
    return () => window.removeEventListener('pulsechat_ghost_mode_updated', handleGhostUpdated);
  }, [chatId, user?.hideReadReceipts, user?.ghostChats, activeChat?.id, activeChat?.username]);

  // Instagram-style Vanish Mode State
  const [isVanishMode, setIsVanishMode] = useState(false);
  const isVanishModeRef = useRef(false);

  const getSenderPayload = () => ({
    senderName: user?.displayName || user?.username || 'User',
    senderUsername: user?.username || '',
    senderAvatar: user?.avatar || null,
    senderIsPro: Boolean(user?.isPro),
    senderProTier: user?.proTier || 'none',
    senderCustomBadge: user?.customBadge || '',
    isVanish: Boolean(isVanishModeRef.current)
  });

  // In-Chat Search Feature States
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const deferredInChatSearchQuery = useDeferredValue(inChatSearchQuery);
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);
  const inChatSearchInputRef = useRef(null);

  // Floating Scroll-to-Bottom Button States
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const showScrollBottomRef = useRef(false);
  const isPinnedToBottomRef = useRef(true);
  const inputCapsuleRef = useRef(null);
  const [scheduleInitialText, setScheduleInitialText] = useState('');
  const [newScrolledMessagesCount, setNewScrolledMessagesCount] = useState(0);
  const newScrolledMessagesCountRef = useRef(0);
  const scrollRafRef = useRef(null);

  // Pure container scroll helper — smoothly brings latest messages into full view above input bar
  const scrollToBottom = useCallback((behavior = 'instant') => {
    if (chatContainerRef.current) {
      if (behavior === 'smooth') {
        chatContainerRef.current.scrollTo({
          top: chatContainerRef.current.scrollHeight + 5000,
          behavior: 'smooth'
        });
      } else {
        chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight + 5000;
      }
    }
    if (messagesEndRef.current) {
      try {
        messagesEndRef.current.scrollIntoView({
          behavior: behavior === 'smooth' ? 'smooth' : 'auto',
          block: 'end'
        });
      } catch (e) {}
    }
  }, []);

  // WhatsApp-style ResizeObserver: pins chat strictly to the bottom when opening or loading media
  useEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;

    const ro = new ResizeObserver(() => {
      if (isPinnedToBottomRef.current && !scrollPositionRef.current?.isPrepending) {
        container.scrollTop = container.scrollHeight;
      }
    });

    ro.observe(container);
    return () => ro.disconnect();
  }, [chatId]);


  // Instagram-style Story preview modal state
  const [selectedStoryVibeGroup, setSelectedStoryVibeGroup] = useState(null);
  const [selectedStoryVibeId, setSelectedStoryVibeId] = useState(null);

  const handleOpenStory = useCallback(async (storyPayload) => {
    if (!storyPayload) return;
    const authorId = storyPayload.authorId || (activeChat.isGroup ? null : activeChat.id);
    const targetVibeId = storyPayload.storyId || storyPayload.id;
    setSelectedStoryVibeId(targetVibeId);

    if (authorId && token) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/vibes/user/${authorId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.vibes) && data.vibes.length > 0) {
            setSelectedStoryVibeGroup(data);
            return;
          }
        }
      } catch (err) {
        console.warn('Failed to fetch active vibes for story preview, using fallback:', err);
      }
    }

    // Fallback: build snapshot vibeGroup from storyPayload so user can ALWAYS view story card even if expired
    const fallbackVibe = {
      id: targetVibeId || 'story_snapshot_' + Date.now(),
      _id: targetVibeId || 'story_snapshot_' + Date.now(),
      userId: authorId || user?.id,
      caption: storyPayload.caption || '',
      mediaUrl: storyPayload.mediaUrl || null,
      mediaType: storyPayload.mediaType || (storyPayload.mediaUrl?.match(/\.(mp4|webm|mov)$/i) ? 'video' : 'image'),
      bgGradient: storyPayload.bgGradient || 'linear-gradient(135deg, #1e1b4b 0%, #311042 100%)',
      audioUrl: storyPayload.audioUrl || null,
      songTitle: storyPayload.songTitle || null,
      artistName: storyPayload.artistName || null,
      createdAt: storyPayload.createdAt || new Date().toISOString(),
      views: []
    };

    const fallbackGroup = {
      userId: authorId || user?.id,
      displayName: storyPayload.authorName || activeChat?.displayName || 'User',
      username: storyPayload.authorUsername || activeChat?.username || '',
      avatar: storyPayload.authorAvatar || activeChat?.avatar || '',
      vibes: [fallbackVibe]
    };

    setSelectedStoryVibeGroup(fallbackGroup);
  }, [token, activeChat, user]);

  useEffect(() => {
    const onOpenStoryEvent = (e) => {
      if (e.detail) {
        handleOpenStory(e.detail);
      }
    };
    window.addEventListener('pulsechat_open_story', onOpenStoryEvent);
    return () => window.removeEventListener('pulsechat_open_story', onOpenStoryEvent);
  }, [handleOpenStory]);

  // Sparks Wallet Modal state
  const [showSparksWallet, setShowSparksWallet] = useState(false);

  useEffect(() => {
    const handleOpenWallet = () => setShowSparksWallet(true);
    window.addEventListener('pulsechat_open_sparks_wallet', handleOpenWallet);
    return () => window.removeEventListener('pulsechat_open_sparks_wallet', handleOpenWallet);
  }, []);

  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showSolidThemeModal, setShowSolidThemeModal] = useState(false);
  const [showAppsFolderModal, setShowAppsFolderModal] = useState(false);
  const [appsFolderView, setAppsFolderView] = useState('main'); // 'main' | 'games'
  const [showChatMusicPicker, setShowChatMusicPicker] = useState(false);
  const [chatMusicSong, setChatMusicSong] = useState(() => {
    try {
      const saved = localStorage.getItem(`pulsechat_music_${chatId}`);
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`pulsechat_music_${chatId}`);
      setChatMusicSong(saved ? JSON.parse(saved) : null);
    } catch (e) {
      setChatMusicSong(null);
    }
  }, [chatId]);

  const [auraVolume, setAuraVolume] = useState(() => {
    const saved = localStorage.getItem('pulsechat_aura_volume');
    return saved !== null ? Number(saved) : 0.7;
  });

  const handleUpdateChatMusic = useCallback((song) => {
    setChatMusicSong(song);
    try {
      if (song) {
        localStorage.setItem(`pulsechat_music_${chatId}`, JSON.stringify(song));
      } else {
        localStorage.removeItem(`pulsechat_music_${chatId}`);
      }
    } catch (e) {}

    if (socket && chatId) {
      socket.emit('chat_music_changed', { chatId, song: song || null, senderId: user?.id });
    }
  }, [chatId, socket, user?.id]);

  // Auto-upgrade chat background music to full YouTube audio ONLY if no direct audioUrl exists
  useEffect(() => {
    if (chatMusicSong && !chatMusicSong.audioUrl && !chatMusicSong.youtubeId && chatMusicSong.songTitle) {
      const q = `${chatMusicSong.songTitle} ${chatMusicSong.artistName || ''}`;
      const rawToken = localStorage.getItem('pulsechat_token');
      const authHeader = rawToken ? { Authorization: `Bearer ${rawToken}` } : {};
      fetch(`${BACKEND_URL}/api/messages/youtube-search?q=${encodeURIComponent(q)}`, { headers: authHeader })
        .then(r => r.json())
        .then(ytData => {
          if (Array.isArray(ytData) && ytData.length > 0 && ytData[0].youtubeId) {
            const updated = { ...chatMusicSong, youtubeId: ytData[0].youtubeId, isFullSong: true };
            setChatMusicSong(updated);
            try {
              localStorage.setItem(`pulsechat_music_${chatId}`, JSON.stringify(updated));
            } catch (e) {}
          }
        })
        .catch(() => {});
    }
  }, [chatMusicSong, chatId]);

  const [chatTheme, setChatTheme] = useState(() => {
    return localStorage.getItem(`pulsechat_chat_theme_${chatId}`) || 'default';
  });
  const [selectedVibe, setSelectedVibe] = useState('⚡ Quick Pulse');

  const [chatAvatar, setChatAvatar] = useState(() => activeChat?.avatar || '');
  const [chatDisplayName, setChatDisplayName] = useState(() => activeChat?.displayName || activeChat?.name || '');
  const [chatHasKingCrown, setChatHasKingCrown] = useState(() => Boolean(activeChat?.hasKingCrown));
  const [chatHasSilverCrown, setChatHasSilverCrown] = useState(() => Boolean(activeChat?.hasSilverCrown));
  const [chatHasStreakCrown, setChatHasStreakCrown] = useState(() => Boolean(activeChat?.hasStreakCrown));
  const [chatIsPro, setChatIsPro] = useState(() => {
    if (activeChat?.isPro !== undefined) return Boolean(activeChat.isPro);
    if (user?.id) {
      const cached = getCachedAllUsers(user.id)?.find(u =>
        u.id === activeChat?.id || u.id === activeChat?._id || (activeChat?.username && u.username === activeChat.username)
      );
      if (cached?.isPro !== undefined) return Boolean(cached.isPro);
    }
    return false;
  });

  useEffect(() => {
    setChatAvatar(activeChat?.avatar || '');
    setChatDisplayName(activeChat?.displayName || activeChat?.name || '');
    setChatHasKingCrown(Boolean(activeChat?.hasKingCrown));
    setChatHasSilverCrown(Boolean(activeChat?.hasSilverCrown));
    setChatHasStreakCrown(Boolean(activeChat?.hasStreakCrown));
    let isProVal = activeChat?.isPro;
    if (isProVal === undefined && user?.id) {
      const cached = getCachedAllUsers(user.id)?.find(u =>
        u.id === activeChat?.id || u.id === activeChat?._id || (activeChat?.username && u.username === activeChat.username)
      );
      if (cached) {
        if (cached.isPro !== undefined) isProVal = cached.isPro;
        if (cached.hasKingCrown !== undefined) setChatHasKingCrown(Boolean(cached.hasKingCrown));
        if (cached.hasSilverCrown !== undefined) setChatHasSilverCrown(Boolean(cached.hasSilverCrown));
        if (cached.hasStreakCrown !== undefined) setChatHasStreakCrown(Boolean(cached.hasStreakCrown));
      }
    }
    setChatIsPro(Boolean(isProVal));
  }, [activeChat?.id, activeChat?.avatar, activeChat?.displayName, activeChat?.name, activeChat?.isPro, activeChat?.hasKingCrown, activeChat?.hasSilverCrown, activeChat?.hasStreakCrown, user?.id]);

  // Fetch fresh profile on mount to guarantee VIP/Pro aura & badge are always up-to-date
  useEffect(() => {
    const targetUserId = activeChat?.id || activeChat?._id || activeChat?.username || '';
    if (!isGroup && targetUserId && token) {
      fetch(`${BACKEND_URL}/api/users/${targetUserId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => res.json())
        .then(userData => {
          if (userData && !userData.error) {
            const isProVal = Boolean(userData.isPro);
            if (userData.isPro !== undefined) {
              setChatIsPro(isProVal);
              if (activeChat) activeChat.isPro = isProVal;
            }
            if (userData.avatar) {
              setChatAvatar(userData.avatar);
              if (activeChat) activeChat.avatar = userData.avatar;
            }
            if (userData.displayName) {
              setChatDisplayName(userData.displayName);
              if (activeChat) activeChat.displayName = userData.displayName;
            }
            if (userData.hasKingCrown !== undefined) {
              setChatHasKingCrown(Boolean(userData.hasKingCrown));
              if (activeChat) activeChat.hasKingCrown = Boolean(userData.hasKingCrown);
            }
            if (userData.hasSilverCrown !== undefined) {
              setChatHasSilverCrown(Boolean(userData.hasSilverCrown));
              if (activeChat) activeChat.hasSilverCrown = Boolean(userData.hasSilverCrown);
            }
            if (userData.hasStreakCrown !== undefined) {
              setChatHasStreakCrown(Boolean(userData.hasStreakCrown));
              if (activeChat) activeChat.hasStreakCrown = Boolean(userData.hasStreakCrown);
            }

            // Sync with Sidebar recent chats and all users immediately (0ms)
            window.dispatchEvent(new CustomEvent('pulsechat_user_profile_updated', {
              detail: {
                targetUserId: activeChat.id,
                updates: {
                  userId: activeChat.id,
                  userMongoId: userData._id ? userData._id.toString() : null,
                  username: userData.username || activeChat.username,
                  displayName: userData.displayName || activeChat.displayName,
                  avatar: userData.avatar,
                  isPro: isProVal,
                  proTier: userData.proTier,
                  customBadge: userData.customBadge,
                  pulseSparks: userData.pulseSparks,
                  hasKingCrown: Boolean(userData.hasKingCrown),
                  hasSilverCrown: Boolean(userData.hasSilverCrown),
                  hasStreakCrown: Boolean(userData.hasStreakCrown)
                }
              }
            }));
          }
        })
        .catch(err => console.warn('Could not fetch activeChat profile:', err));
    }
  }, [activeChat?.id, isGroup, token]);

  // Real-time DP / Profile updates in ChatWindow header
  useEffect(() => {
    const handleProfileUpdate = (data) => {
      if (!data || isGroup) return;
      const isTarget = activeChat && (
        activeChat.id === data.userId ||
        (data.userMongoId && (activeChat.id === data.userMongoId || activeChat._id === data.userMongoId)) ||
        (data.username && activeChat.username === data.username)
      );
      if (isTarget) {
        if (data.isPro !== undefined) {
          setChatIsPro(Boolean(data.isPro));
          if (activeChat) activeChat.isPro = Boolean(data.isPro);
        }
        if (data.proTier) {
          if (activeChat) activeChat.proTier = data.proTier;
        }
        if (data.customBadge !== undefined) {
          if (activeChat) activeChat.customBadge = data.customBadge;
        }
        if (data.avatar) {
          setChatAvatar(data.avatar);
          if (activeChat) activeChat.avatar = data.avatar;
        }
        if (data.displayName) {
          setChatDisplayName(data.displayName);
          if (activeChat) activeChat.displayName = data.displayName;
        }
        if (data.status) {
          if (activeChat) activeChat.status = data.status;
        }
        if (data.hasKingCrown !== undefined) {
          setChatHasKingCrown(Boolean(data.hasKingCrown));
          if (activeChat) activeChat.hasKingCrown = Boolean(data.hasKingCrown);
        }
        if (data.hasSilverCrown !== undefined) {
          setChatHasSilverCrown(Boolean(data.hasSilverCrown));
          if (activeChat) activeChat.hasSilverCrown = Boolean(data.hasSilverCrown);
        }
        if (data.hasStreakCrown !== undefined) {
          setChatHasStreakCrown(Boolean(data.hasStreakCrown));
          if (activeChat) activeChat.hasStreakCrown = Boolean(data.hasStreakCrown);
        }

        // Also instantly update message sender avatars in active chat
        setMessages(prev => prev.map(m => {
          const isSender = (m.senderId && (m.senderId === data.userId || (data.userMongoId && m.senderId === data.userMongoId))) ||
            (m.sender && data.username && m.sender === data.username);
          if (isSender) {
            return {
              ...m,
              ...(data.avatar && { senderAvatar: data.avatar }),
              ...(data.displayName && { senderName: data.displayName })
            };
          }
          return m;
        }));
      }
    };

    if (socket) socket.on('user_profile_updated', handleProfileUpdate);
    const handleWindowEvent = (e) => {
      if (e.detail?.updates) {
        handleProfileUpdate({ userId: e.detail.targetUserId, ...e.detail.updates });
      }
    };
    window.addEventListener('pulsechat_user_profile_updated', handleWindowEvent);

    // Group updates listener (real-time name and avatar sync)
    const handleGroupUpdated = (data) => {
      if (!data || !isGroup) return;
      const targetId = data.groupId || data.id || data._id;
      if (targetId === activeChat.id || targetId === activeChat._id) {
        const updates = data.updates || data;
        if (updates.name) {
          setChatDisplayName(updates.name);
          activeChat.displayName = updates.name;
          activeChat.name = updates.name;
        }
        if (updates.avatar) {
          setChatAvatar(updates.avatar);
          activeChat.avatar = updates.avatar;
        }
      }
    };

    if (socket) socket.on('group_updated', handleGroupUpdated);
    const handleWindowGroupUpdated = (e) => {
      if (e.detail) {
        handleGroupUpdated(e.detail);
      }
    };
    window.addEventListener('pulsechat_group_updated', handleWindowGroupUpdated);

    return () => {
      if (socket) socket.off('user_profile_updated', handleProfileUpdate);
      if (socket) socket.off('group_updated', handleGroupUpdated);
      window.removeEventListener('pulsechat_user_profile_updated', handleWindowEvent);
      window.removeEventListener('pulsechat_group_updated', handleWindowGroupUpdated);
    };
  }, [socket, activeChat, isGroup]);

  const isDirectFriend = isGroup || isAnonymousBot || isCachedFriend(user?.id, activeChat?.id);

  const [friendshipStatus, setFriendshipStatus] = useState(() => isDirectFriend ? 'friends' : 'checking');
  const [friendRequestId, setFriendRequestId] = useState(null);
  const lastWallpaperUpdateTimestamp = useRef(0);

  const [chatWallpaper, setChatWallpaper] = useState(() => {
    return localStorage.getItem(`pulsechat_chat_wallpaper_${chatId}`) || 'none';
  });
  const [customWallpaper, setCustomWallpaper] = useState(() => {
    return localStorage.getItem(`pulsechat_custom_wallpaper_${chatId}`) || null;
  });

  const isMatchingChatId = (c1, c2) => {
    if (!c1 || !c2) return false;
    if (c1 === c2) return true;
    const s1 = String(c1).replace(/::/g, '_');
    const s2 = String(c2).replace(/::/g, '_');
    if (s1 === s2) return true;
    if (s1.includes('_') && s2.includes('_')) {
      if (s1.split('_').sort().join('_') === s2.split('_').sort().join('_')) return true;
    }
    if (!isGroup && activeChat && user) {
      const myIds = [user.id, user._id, user.username].filter(Boolean).map(String);
      const otherIds = [activeChat.id, activeChat._id, activeChat.userId, activeChat.username].filter(Boolean).map(String);

      const checkMatches = (target) => {
        if (!target) return false;
        const norm = String(target).replace(/::/g, '_');
        if (!norm.includes('_')) return false;
        const parts = norm.split('_');
        if (parts.length === 2) {
          const hasMe = myIds.includes(parts[0]) || myIds.includes(parts[1]);
          const hasOther = otherIds.includes(parts[0]) || otherIds.includes(parts[1]);
          return hasMe && hasOther;
        }
        return false;
      };

      if (checkMatches(c1) || checkMatches(c2)) return true;
    }
    return false;
  };

  useEffect(() => {
    // Check if previous trial expired
    let effectiveTheme = localStorage.getItem(`pulsechat_chat_theme_${chatId}`) || localStorage.getItem('pulsechat_chat_default_theme') || 'midnight_amoled';
    try {
      const themeTrialStr = localStorage.getItem(`pulsechat_theme_trial_${chatId}`);
      if (themeTrialStr) {
        const trial = JSON.parse(themeTrialStr);
        if (trial && trial.expiresAt && Date.now() >= Number(trial.expiresAt)) {
          localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
          localStorage.removeItem(`pulsechat_chat_theme_${chatId}`);
          localStorage.removeItem('pulsechat_chat_default_theme');
          effectiveTheme = 'midnight_amoled';
          if (socket) {
            socket.emit('set_chat_theme', { chatId, themeId: 'midnight_amoled', isTrial: false });
          }
        }
      }
    } catch (e) {}
    setChatTheme(effectiveTheme);

    let effectiveWall = localStorage.getItem(`pulsechat_chat_wallpaper_${chatId}`) || 'none';
    try {
      const wallTrialStr = localStorage.getItem(`pulsechat_wallpaper_trial_${chatId}`);
      if (wallTrialStr) {
        const trial = JSON.parse(wallTrialStr);
        if (trial && trial.expiresAt && Date.now() >= Number(trial.expiresAt)) {
          localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
          localStorage.removeItem(`pulsechat_chat_wallpaper_${chatId}`);
          localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
          effectiveWall = 'none';
          if (socket) {
            socket.emit('set_chat_wallpaper', { chatId, wallpaperId: 'none', isTrial: false });
          }
        }
      }
    } catch (e) {}
    setChatWallpaper(effectiveWall);

    const savedCustom = localStorage.getItem(`pulsechat_custom_wallpaper_${chatId}`);
    setCustomWallpaper(savedCustom || null);

    const handleWallpaperUpdated = (e) => {
      const incomingChatId = e.detail?.chatId;
      const originalChatId = e.detail?.originalChatId;
      if (isMatchingChatId(incomingChatId, chatId) || isMatchingChatId(originalChatId, chatId)) {
        lastWallpaperUpdateTimestamp.current = Date.now();
        const newWall = e.detail.wallpaperId || 'none';
        const incomingCustomUrl = e.detail.customWallpaperUrl || e.detail.customImage;
        const fallbackCustomUrl = localStorage.getItem(`pulsechat_custom_wallpaper_${chatId}`);
        const customUrl = incomingCustomUrl || fallbackCustomUrl || null;

        if (e.detail?.trialExpired) {
          localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
          localStorage.removeItem(`pulsechat_chat_wallpaper_${chatId}`);
          localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
          setChatWallpaper('none');
          setCustomWallpaper(null);
          setActionToast('⏰ 5-Minute VIP Live Wallpaper Trial Expired! Reverted to default.');
          setTimeout(() => setActionToast(''), 3500);
          return;
        }

        setChatWallpaper(newWall);
        if (newWall === 'custom_image' && customUrl) {
          setCustomWallpaper(customUrl);
          localStorage.setItem(`pulsechat_custom_wallpaper_${chatId}`, customUrl);
          localStorage.setItem(`pulsechat_chat_wallpaper_${chatId}`, 'custom_image');
        } else if (newWall === 'none') {
          setCustomWallpaper(null);
          localStorage.removeItem(`pulsechat_chat_wallpaper_${chatId}`);
          localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
          localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
        } else {
          setChatWallpaper(newWall);
          setCustomWallpaper(null);
          localStorage.setItem(`pulsechat_chat_wallpaper_${chatId}`, newWall);
          localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
          if (e.detail.isTrial && e.detail.trialExpiresAt) {
            localStorage.setItem(`pulsechat_wallpaper_trial_${chatId}`, JSON.stringify({
              wallpaperId: newWall,
              expiresAt: new Date(e.detail.trialExpiresAt).getTime()
            }));
          }
        }
      }
    };

    const handleThemeUpdated = (e) => {
      const incomingChatId = e.detail?.chatId;
      const originalChatId = e.detail?.originalChatId;
      if (isMatchingChatId(incomingChatId, chatId) || isMatchingChatId(originalChatId, chatId)) {
        if (e.detail?.trialExpired) {
          localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
          localStorage.removeItem(`pulsechat_chat_theme_${chatId}`);
          localStorage.removeItem('pulsechat_chat_default_theme');
          setChatTheme('midnight_amoled');
          setActionToast('⏰ 5-Minute VIP Theme Trial Expired! Reverted to default.');
          setTimeout(() => setActionToast(''), 3500);
          return;
        }

        const newTheme = e.detail.themeId || 'default';
        setChatTheme(newTheme);
        if (newTheme === 'default' || newTheme === 'midnight_amoled') {
          localStorage.removeItem(`pulsechat_chat_theme_${chatId}`);
          localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
          localStorage.removeItem('pulsechat_chat_default_theme');
        } else {
          localStorage.setItem(`pulsechat_chat_theme_${chatId}`, newTheme);
          localStorage.setItem('pulsechat_chat_default_theme', newTheme);
          if (e.detail.isTrial && e.detail.trialExpiresAt) {
            localStorage.setItem(`pulsechat_theme_trial_${chatId}`, JSON.stringify({
              themeId: newTheme,
              expiresAt: new Date(e.detail.trialExpiresAt).getTime()
            }));
          }
        }
      }
    };

    window.addEventListener('pulsechat_wallpaper_updated', handleWallpaperUpdated);
    window.addEventListener('pulsechat_theme_updated', handleThemeUpdated);

    return () => {
      window.removeEventListener('pulsechat_wallpaper_updated', handleWallpaperUpdated);
      window.removeEventListener('pulsechat_theme_updated', handleThemeUpdated);
    };
  }, [chatId, activeChat, isGroup, user]);

  // Persistent 5-Minute Theme & Wallpaper Trial Watchdog (runs every 3 seconds)
  useEffect(() => {
    if (!chatId) return;

    const checkTrials = () => {
      const themeTrialStr = localStorage.getItem(`pulsechat_theme_trial_${chatId}`);
      const wallTrialStr = localStorage.getItem(`pulsechat_wallpaper_trial_${chatId}`);
      if (!themeTrialStr && !wallTrialStr) return;
      const now = Date.now();

      // 1. Check Theme Trial
      try {
        const themeTrialStr = localStorage.getItem(`pulsechat_theme_trial_${chatId}`);
        if (themeTrialStr) {
          const trial = JSON.parse(themeTrialStr);
          if (trial && trial.expiresAt && now >= Number(trial.expiresAt)) {
            localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
            localStorage.removeItem(`pulsechat_chat_theme_${chatId}`);
            localStorage.removeItem('pulsechat_chat_default_theme');
            handleSelectChatTheme('midnight_amoled', false, null);
            setActionToast('⏰ 5-Minute VIP Theme Trial Expired! Reverted to default.');
            setTimeout(() => setActionToast(''), 3500);
          }
        }
      } catch (e) {}

      // 2. Check Wallpaper Trial
      try {
        const wallTrialStr = localStorage.getItem(`pulsechat_wallpaper_trial_${chatId}`);
        if (wallTrialStr) {
          const trial = JSON.parse(wallTrialStr);
          if (trial && trial.expiresAt && now >= Number(trial.expiresAt)) {
            localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
            localStorage.removeItem(`pulsechat_chat_wallpaper_${chatId}`);
            localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
            handleSelectChatWallpaper('none', null, false, null);
            setActionToast('⏰ 5-Minute VIP Live Wallpaper Trial Expired! Reverted to default.');
            setTimeout(() => setActionToast(''), 3500);
          }
        }
      } catch (e) {}
    };

    checkTrials();
    const interval = setInterval(checkTrials, 15000);
    return () => clearInterval(interval);
  }, [chatId]);

  const handleSelectChatTheme = (newTheme, isTrial = false, trialExpiresAt = null) => {
    setChatTheme(newTheme);
    if (newTheme === 'default' || newTheme === 'midnight_amoled') {
      localStorage.removeItem(`pulsechat_chat_theme_${chatId}`);
      localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
      localStorage.removeItem('pulsechat_chat_default_theme');
    } else {
      localStorage.setItem(`pulsechat_chat_theme_${chatId}`, newTheme);
      if (isTrial) {
        localStorage.setItem(`pulsechat_theme_trial_${chatId}`, JSON.stringify({
          themeId: newTheme,
          expiresAt: trialExpiresAt || (Date.now() + 5 * 60 * 1000)
        }));
      } else {
        localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
        localStorage.setItem('pulsechat_chat_default_theme', newTheme);
      }
    }
    const computedExpiry = isTrial ? (trialExpiresAt || (Date.now() + 5 * 60 * 1000)) : null;
    if (socket) {
      socket.emit('set_chat_theme', {
        chatId,
        themeId: newTheme,
        userId: user?.id,
        setBy: user?.id,
        isTrial,
        trialExpiresAt: computedExpiry
      });
    }
    if (token) {
      fetch(`${BACKEND_URL}/api/messages/settings/${chatId}/theme`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          themeId: newTheme,
          isTrial,
          trialExpiresAt: computedExpiry
        })
      }).catch(() => {});
    }
  };

  const handleSelectChatWallpaper = (newWall, customUrl = null, isTrial = false, trialExpiresAt = null) => {
    lastWallpaperUpdateTimestamp.current = Date.now();
    const finalCustom = newWall === 'custom_image' ? (customUrl || customWallpaper) : null;
    setChatWallpaper(newWall);
    setCustomWallpaper(finalCustom);

    if (newWall === 'none') {
      localStorage.removeItem(`pulsechat_chat_wallpaper_${chatId}`);
      localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
      localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
    } else {
      localStorage.setItem(`pulsechat_chat_wallpaper_${chatId}`, newWall);
      if (isTrial) {
        localStorage.setItem(`pulsechat_wallpaper_trial_${chatId}`, JSON.stringify({
          wallpaperId: newWall,
          expiresAt: trialExpiresAt || (Date.now() + 5 * 60 * 1000)
        }));
      } else {
        localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
      }
      if (newWall === 'custom_image' && finalCustom) {
        localStorage.setItem(`pulsechat_custom_wallpaper_${chatId}`, finalCustom);
      } else {
        localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
      }
    }

    const computedExpiry = isTrial ? (trialExpiresAt || (Date.now() + 5 * 60 * 1000)) : null;
    if (socket) {
      socket.emit('set_chat_wallpaper', {
        chatId,
        wallpaperId: newWall,
        customWallpaperUrl: finalCustom,
        customImage: finalCustom,
        userId: user?.id,
        setBy: user?.id,
        isTrial,
        trialExpiresAt: computedExpiry
      });
    }

    if (token) {
      fetch(`${BACKEND_URL}/api/messages/settings/${chatId}/wallpaper`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          wallpaperId: newWall,
          customWallpaperUrl: finalCustom,
          isTrial,
          trialExpiresAt: computedExpiry
        })
      }).catch(() => {});
    }
  };

  const handleSetCustomWallpaper = async (dataUrl) => {
    if (!dataUrl) {
      setCustomWallpaper(null);
      localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
      handleSelectChatWallpaper('none', null);
      return;
    }

    // 1. Instant local preview on client
    setCustomWallpaper(dataUrl);
    setChatWallpaper('custom_image');
    localStorage.setItem(`pulsechat_custom_wallpaper_${chatId}`, dataUrl);
    localStorage.setItem(`pulsechat_chat_wallpaper_${chatId}`, 'custom_image');

    // 2. Upload to server/Cloudinary so both sides receive a high quality permanent URL
    let finalUrl = dataUrl;
    if (token && dataUrl.startsWith('data:')) {
      try {
        const uploadRes = await fetch(`${BACKEND_URL}/api/upload`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            file: dataUrl,
            folder: 'pulsechat_wallpapers',
            resourceType: 'image'
          })
        });
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          if (uploadData?.url) {
            finalUrl = uploadData.url;
            setCustomWallpaper(finalUrl);
            localStorage.setItem(`pulsechat_custom_wallpaper_${chatId}`, finalUrl);
          }
        }
      } catch (err) {
        console.warn('Direct wallpaper upload failed, using optimized base64 payload:', err);
      }
    }

    // 3. Save to MongoDB & broadcast via Socket.IO
    handleSelectChatWallpaper('custom_image', finalUrl);
  };

  const [messages, setMessages] = useState(() => {
    const cached = getCachedMessages(chatId, user?.id);
    const outbox = getOutbox(user?.id);
    const pendingForThisChat = outbox.filter(m => m.chatId === chatId);
    const cachedIds = new Set(cached.map(m => m.id));
    return [...cached, ...pendingForThisChat.filter(p => !cachedIds.has(p.id))];
  });
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const lastPartnerText = useMemo(() => {
    if (!Array.isArray(messages) || messages.length === 0) return '';
    const myId = String(user?.id || user?._id || '');
    for (let i = messages.length - 1; i >= Math.max(0, messages.length - 15); i--) {
      const m = messages[i];
      if (!m || m.isDeleted || m.type !== 'text') continue;
      const sid = String(m.senderId || m.sender || '');
      if (sid && sid !== myId && typeof m.content === 'string' && m.content.trim()) {
        return m.content.trim();
      }
    }
    return '';
  }, [messages, user?.id, user?._id]);

  const [isNetConnected, setIsNetConnected] = useState(() => isDeviceOnline());

  // Forwarding helper for inputCapsuleRef (isolated typing state avoids ChatWindow re-renders)
  const setText = useCallback((val) => {
    inputCapsuleRef.current?.setText(val);
  }, []);
  const text = inputCapsuleRef.current?.getText() || '';

  // Instagram-style Vanish Mode Swipe Up Gesture State
  const [swipeUpDist, setSwipeUpDist] = useState(0);
  const vanishTouchStartYRef = useRef(null);
  const vanishTouchLastYRef = useRef(null);
  const isVanishSwipeActiveRef = useRef(false);

  const [showRecorder, setShowRecorder] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showCreatePoll, setShowCreatePoll] = useState(false);
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [whiteboardInitialImage, setWhiteboardInitialImage] = useState(null);
  const [whiteboardInitialData, setWhiteboardInitialData] = useState(null);
  const [showUserProfileModal, setShowUserProfileModal] = useState(false);
  const [showGroupProfileModal, setShowGroupProfileModal] = useState(false);
  const [showProModal, setShowProModal] = useState(false);
  const [showGiftPicker, setShowGiftPicker] = useState(false);
  const [show3DTextModal, setShow3DTextModal] = useState(false);
  const [showArrowGameModal, setShowArrowGameModal] = useState(false);
  const [showActionGrid, setShowActionGrid] = useState(false);
  const [showEmojiBurstPicker, setShowEmojiBurstPicker] = useState(false);
  const [customBurstEmoji, setCustomBurstEmoji] = useState('');
  const actionGridRef = useRef(null);
  const actionGridBtnRef = useRef(null);
  const [proModalTab, setProModalTab] = useState('pro');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [moreSubMenuOpen, setMoreSubMenuOpen] = useState(false);
  const moreMenuRef = useRef(null);
  const [isChatLockedState, setIsChatLockedState] = useState(() => isChatLocked(chatId));
  const [isChatMutedState, setIsChatMutedState] = useState(() => isChatMuted(chatId));
  const [showChatLockPinModal, setShowChatLockPinModal] = useState(false);
  const [chatLockPinMode, setChatLockPinMode] = useState('verify');
  const [pendingMedia, setPendingMedia] = useState(null);
  const [showSnapCamera, setShowSnapCamera] = useState(false);
  const [showWatchParty, setShowWatchParty] = useState(false);
  const [watchPartyInitialUrl, setWatchPartyInitialUrl] = useState('');
  const [incomingWatchInvite, setIncomingWatchInvite] = useState(null);

  useEffect(() => {
    setIncomingWatchInvite(null);
  }, [chatId]);

  useEffect(() => {
    const handleOpenWatchFromLink = (e) => {
      const url = e.detail?.url || '';
      setWatchPartyInitialUrl(url);
      setShowWatchParty(true);
    };
    window.addEventListener('pulsechat_open_watch_party', handleOpenWatchFromLink);
    return () => window.removeEventListener('pulsechat_open_watch_party', handleOpenWatchFromLink);
  }, []);

  useEffect(() => {
    setIsChatLockedState(isChatLocked(chatId));
    setIsChatMutedState(isChatMuted(chatId));
    setMoreSubMenuOpen(false);
  }, [chatId]);

  useEffect(() => {
    const handleLockUpdated = (e) => {
      if (e.detail?.chatId === chatId) {
        setIsChatLockedState(Boolean(e.detail.locked));
      }
    };
    const handleMuteUpdated = (e) => {
      if (e.detail?.chatId === chatId) {
        setIsChatMutedState(Boolean(e.detail.muted));
      }
    };
    window.addEventListener('pulsechat_chat_lock_updated', handleLockUpdated);
    window.addEventListener('pulsechat_chat_mute_updated', handleMuteUpdated);
    return () => {
      window.removeEventListener('pulsechat_chat_lock_updated', handleLockUpdated);
      window.removeEventListener('pulsechat_chat_mute_updated', handleMuteUpdated);
    };
  }, [chatId]);

  const handleToggleChatLockFromMenu = () => {
    setShowMoreMenu(false);
    setMoreSubMenuOpen(false);
    if (!chatId) return;
    if (isChatLockedState) {
      setChatLockPinMode('verify');
      setShowChatLockPinModal(true);
    } else {
      const pin = getSecurityPin();
      setChatLockPinMode(pin ? 'verify' : 'setup');
      setShowChatLockPinModal(true);
    }
  };

  const handleChatLockPinSuccess = () => {
    if (!chatId) return;
    if (chatLockPinMode === 'verify') {
      setChatLocked(chatId, false);
      setIsChatLockedState(false);
      window.dispatchEvent(new CustomEvent('pulsechat_chat_lock_updated', { detail: { chatId, locked: false } }));
      setActionToast('Chat unlocked 🔓');
    } else {
      setChatLocked(chatId, true);
      setIsChatLockedState(true);
      window.dispatchEvent(new CustomEvent('pulsechat_chat_lock_updated', { detail: { chatId, locked: true } }));
      setActionToast('Chat locked with PIN 🔒');
    }
    setShowChatLockPinModal(false);
    setTimeout(() => setActionToast(''), 2500);
  };

  const handleToggleChatMuteFromMenu = () => {
    setShowMoreMenu(false);
    setMoreSubMenuOpen(false);
    if (!chatId) return;
    const next = !isChatMutedState;
    setChatMuted(chatId, next);
    setIsChatMutedState(next);
    window.dispatchEvent(new CustomEvent('pulsechat_chat_mute_updated', { detail: { chatId, muted: next } }));
    setActionToast(next ? 'Notifications muted 🔕' : 'Notifications unmuted 🔔');
    setTimeout(() => setActionToast(''), 2500);
  };

  const handleCloseArrowGame = useCallback((broadcast = true) => {
    setShowArrowGameModal(false);
    if (broadcast && socket && chatId) {
      socket.emit('request_close_arrow_game', { chatId, senderId: user?.id });
    }
  }, [socket, chatId, user?.id]);

  const handleCloseWhiteboard = useCallback((broadcast = true) => {
    setShowWhiteboard(false);
    setWhiteboardInitialImage(null);
    setWhiteboardInitialData(null);
    if (broadcast && socket && chatId) {
      socket.emit('request_close_whiteboard', { chatId, senderId: user?.id });
    }
  }, [socket, chatId, user?.id]);

  const handleCloseTicTacToe = useCallback((broadcast = true) => {
    setShowTicTacToeModal(false);
    setTictactoeHostId(null);
    if (broadcast && socket && chatId) {
      socket.emit('request_close_tictactoe', { chatId, senderId: user?.id });
    }
  }, [socket, chatId, user?.id]);

  const handleCloseChess = useCallback((broadcast = true) => {
    setShowChessModal(false);
    if (broadcast && socket && chatId) {
      socket.emit('request_close_chess', { chatId, senderId: user?.id });
    }
  }, [socket, chatId, user?.id]);

  const handleOpenSparksWallet = useCallback(() => setShowSparksWallet(true), []);

  // Universal Back Button registration for all submodals/pickers inside ChatWindow
  useBackHandler(() => setShowActionGrid(false), showActionGrid);
  useBackHandler(() => setShowEmoji(false), showEmoji);
  useBackHandler(() => setShowRecorder(false), showRecorder);
  useBackHandler(() => setPendingMedia(null), Boolean(pendingMedia));
  useBackHandler(() => setShowCreatePoll(false), showCreatePoll);
  useBackHandler(() => handleCloseWhiteboard(true), showWhiteboard);
  useBackHandler(() => setShowMoreMenu(false), showMoreMenu);
  useBackHandler(() => setShowUserProfileModal(false), showUserProfileModal);
  useBackHandler(() => setShowGroupProfileModal(false), showGroupProfileModal);
  useBackHandler(() => setShowGiftPicker(false), showGiftPicker);
  useBackHandler(() => setShow3DTextModal(false), show3DTextModal);
  useBackHandler(() => handleCloseArrowGame(true), showArrowGameModal);
  useBackHandler(() => handleCloseTicTacToe(true), showTicTacToeModal);
  useBackHandler(() => handleCloseChess(true), showChessModal);
  useBackHandler(() => setShowEmojiBurstPicker(false), showEmojiBurstPicker);
  useBackHandler(() => setShowProModal(false), showProModal);
  const [groupMembersMap, setGroupMembersMap] = useState({});
  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const dustImageInputRef = useRef(null);
  const lastMediaSentRef = useRef({ time: 0, key: '' });

  // Live Chat Translation State
  const [targetLang, setTargetLang] = useState(() => {
    try {
      return localStorage.getItem('pulsechat_target_lang') || 'hi';
    } catch {
      return 'hi';
    }
  });
  const [isAutoTranslateActive, setIsAutoTranslateActive] = useState(() => {
    try {
      return localStorage.getItem(`pulsechat_auto_translate_${chatId}`) === 'true';
    } catch {
      return false;
    }
  });
  const [showTranslateBar, setShowTranslateBar] = useState(false);
  const [translationsByMsgId, setTranslationsByMsgId] = useState({});
  const [isTranslatingDraft, setIsTranslatingDraft] = useState(false);

  useEffect(() => {
    try {
      setIsAutoTranslateActive(localStorage.getItem(`pulsechat_auto_translate_${chatId}`) === 'true');
    } catch {
      setIsAutoTranslateActive(false);
    }
  }, [chatId]);

  const handleTranslateMessage = useCallback(async (target, maybeContent, customTargetLang) => {
    let msgId, textToTranslate;
    if (target && typeof target === 'object') {
      msgId = target.id;
      textToTranslate = target.content;
    } else if (typeof target === 'string') {
      msgId = target;
      textToTranslate = maybeContent || messages.find(m => m.id === msgId)?.content;
    }
    if (!msgId || !textToTranslate || typeof textToTranslate !== 'string') return;
    const tLang = customTargetLang || (typeof maybeContent === 'string' && maybeContent.length === 2 ? maybeContent : targetLang);

    setTranslationsByMsgId(prev => ({
      ...prev,
      [msgId]: {
        ...(prev[msgId] || {}),
        isLoading: true,
        showTranslated: true,
        targetLang: tLang
      }
    }));

    try {
      const result = await executeTranslation(textToTranslate, tLang, token);
      if (result && result.translatedText) {
        setTranslationsByMsgId(prev => ({
          ...prev,
          [msgId]: {
            translatedText: result.translatedText,
            sourceLang: result.sourceLang || 'auto',
            targetLang: tLang,
            showTranslated: true,
            isLoading: false
          }
        }));
      } else {
        setTranslationsByMsgId(prev => ({
          ...prev,
          [msgId]: {
            ...(prev[msgId] || {}),
            isLoading: false
          }
        }));
      }
    } catch (err) {
      console.error('Translation error:', err);
      setTranslationsByMsgId(prev => ({
        ...prev,
        [msgId]: {
          ...(prev[msgId] || {}),
          isLoading: false
        }
      }));
    }
  }, [targetLang, token, messages]);

  const handleToggleTranslation = useCallback((msgId) => {
    setTranslationsByMsgId(prev => {
      if (!prev[msgId]) return prev;
      return {
        ...prev,
        [msgId]: {
          ...prev[msgId],
          showTranslated: prev[msgId].showTranslated === false ? true : false
        }
      };
    });
  }, []);

  const handleTranslateDraft = useCallback(async () => {
    if (!text || !text.trim() || isTranslatingDraft) return;
    setIsTranslatingDraft(true);
    try {
      const result = await executeTranslation(text.trim(), targetLang, token);
      if (result && result.translatedText) {
        setText(result.translatedText);
        setActionToast(`Draft translated to ${targetLang.toUpperCase()} ✨`);
        setTimeout(() => setActionToast(''), 2500);
      }
    } catch (err) {
      console.error('Draft translation error:', err);
    } finally {
      setIsTranslatingDraft(false);
    }
  }, [text, isTranslatingDraft, targetLang, token]);

  useEffect(() => {
    if (!isAutoTranslateActive || !messages || messages.length === 0) return;
    const latestIncoming = messages.slice(-5).filter(m => 
      m && 
      m.id && 
      m.senderId !== user?.id && 
      m.content && 
      typeof m.content === 'string' &&
      m.type !== 'deleted' &&
      !translationsByMsgId[m.id]?.translatedText &&
      !translationsByMsgId[m.id]?.isLoading
    );
    latestIncoming.forEach(msg => {
      handleTranslateMessage(msg);
    });
  }, [messages, isAutoTranslateActive, user?.id, handleTranslateMessage, translationsByMsgId]);

  const deduplicatedMessages = useMemo(() => {
    const seen = new Set();
    const deduped = [];
    for (const m of messages) {
      const pKey = m.id ? String(m.id) : (m._id ? String(m._id) : (m.clientTempId ? String(m.clientTempId) : null));
      const tKey = m.clientTempId ? String(m.clientTempId) : null;
      if (pKey && seen.has(pKey)) continue;
      if (tKey && seen.has(tKey)) continue;
      if (pKey) seen.add(pKey);
      if (tKey) seen.add(tKey);
      deduped.push(m);
    }
    return deduped;
  }, [messages]);

  // Reply state (WhatsApp style)
  const [replyTo, setReplyTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const editingMessageRef = useRef(null);
  useEffect(() => {
    editingMessageRef.current = editingMessage;
  }, [editingMessage]);
  useEffect(() => {
    setEditingMessage(null);
    editingMessageRef.current = null;
  }, [chatId]);
  const replyInputRef = useRef(null);

  // Track if this is the initial load (to use instant scroll vs smooth scroll)
  const isInitialLoad = useRef(true);
  const loadedChatIdRef = useRef(null);
  const lastRenderedLastMsgIdRef = useRef(null);
  const scrollPositionRef = useRef({ prevScrollHeight: 0, prevScrollTop: 0, isPrepending: false });
  // Local-First RAM buffer for 0ms predictive scrolling & zero-blink hydration
  const prewarmedOlderBufferRef = useRef([]);
  const isPrefetchingOlderRef = useRef(false);

  // Multi-Select & Clear Chat states
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState([]);
  const [clearedBackup, setClearedBackup] = useState([]);
  const [clearedUndoSecs, setClearedUndoSecs] = useState(0);
  const [multiDeleteBackupIds, setMultiDeleteBackupIds] = useState([]);
  const [multiDeleteUndoSecs, setMultiDeleteUndoSecs] = useState(0);
  // WhatsApp-Style Message Selection, Context Bar & Reactions states
  const [selectedActionMessages, setSelectedActionMessages] = useState([]);
  const selectedActionMessage = selectedActionMessages.length === 1 ? selectedActionMessages[0] : null;
  const isActionSelectionMode = selectedActionMessages.length > 0;
  const [starredMsgIds, setStarredMsgIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`pulsechat_starred_${chatId}`) || '[]');
    } catch (e) {
      return [];
    }
  });
  const [pinnedMessage, setPinnedMessage] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`pulsechat_pinned_${chatId}`) || 'null');
    } catch (e) {
      return null;
    }
  });
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [showMessageInfoModal, setShowMessageInfoModal] = useState(false);
  const [showUnlimitedEmojiPicker, setShowUnlimitedEmojiPicker] = useState(false);
  const [actionMessageForEmoji, setActionMessageForEmoji] = useState(null);
  const [showActionMoreMenu, setShowActionMoreMenu] = useState(false);
  const [actionToast, setActionToast] = useState('');
  const [deleteModalMessages, setDeleteModalMessages] = useState(null);
  const [showCustomizeReactionsModal, setShowCustomizeReactionsModal] = useState(false);

  // Sync starred & pinned when chatId changes
  useEffect(() => {
    try {
      setStarredMsgIds(JSON.parse(localStorage.getItem(`pulsechat_starred_${chatId}`) || '[]'));
    } catch (e) {
      setStarredMsgIds([]);
    }
    try {
      setPinnedMessage(JSON.parse(localStorage.getItem(`pulsechat_pinned_${chatId}`) || 'null'));
    } catch (e) {
      setPinnedMessage(null);
    }
    setSelectedActionMessages([]);
    setShowActionMoreMenu(false);
    setShowUnlimitedEmojiPicker(false);
    setDeleteModalMessages(null);
  }, [chatId]);

  // Listener to dismiss selected message action via backdrop, back button or Esc
  useEffect(() => {
    const handleDismissAction = () => {
      setSelectedActionMessages([]);
      setShowActionMoreMenu(false);
      setShowUnlimitedEmojiPicker(false);
      setDeleteModalMessages(null);
    };
    window.addEventListener('pulsechat_dismiss_message_action', handleDismissAction);
    return () => window.removeEventListener('pulsechat_dismiss_message_action', handleDismissAction);
  }, []);

  // Cooldown timer state (10s delayed send option)
  const [cooldownSecs, setCooldownSecs] = useState(0);
  const [cooldownMsg, setCooldownMsg] = useState(null);

  // Chat settings & block status
  const [chatSetting, setChatSetting] = useState({ disappearingEnabled: false, nicknames: {}, vanishMode: false });
  const [blockStatus, setBlockStatus] = useState({ isBlockedByMe: false, isBlockedByThem: false });

  // Sync vanishMode state from chatSetting
  useEffect(() => {
    if (chatSetting?.vanishMode !== undefined) {
      const mode = Boolean(chatSetting.vanishMode);
      setIsVanishMode(mode);
      isVanishModeRef.current = mode;
    }
  }, [chatSetting?.vanishMode]);

  const handleToggleVanishMode = async () => {
    const nextVal = !isVanishMode;
    setIsVanishMode(nextVal);
    isVanishModeRef.current = nextVal;
    setChatSetting(prev => ({ ...prev, vanishMode: nextVal }));

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate([40, 60, 40]); } catch {}
    }
    setActionToast(nextVal ? '👻 Vanish Mode turned ON' : '✨ Vanish Mode turned OFF');
    setTimeout(() => setActionToast(''), 2500);

    try {
      const curToken = localStorage.getItem('pulsechat_token');
      await fetch(`${BACKEND_URL}/api/messages/settings/${encodeURIComponent(chatId)}/vanish`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${curToken}`
        },
        body: JSON.stringify({ enabled: nextVal })
      });
      if (socket) {
        socket.emit('toggle_vanish_mode', { chatId, enabled: nextVal, userId: user?.id });
      }
    } catch (err) {
      console.error('Failed to toggle vanish mode:', err);
    }
  };

  // Instagram-style swipe up to toggle Vanish Mode (Deliberate deep swipe only)
  const handleVanishTouchStart = (e) => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    // Strictly at the very bottom (<= 5px) to prevent triggering during normal message browsing
    const isAtBottom = scrollHeight - scrollTop - clientHeight <= 5;
    if (isAtBottom && e.touches && e.touches[0]) {
      vanishTouchStartYRef.current = e.touches[0].clientY;
      vanishTouchLastYRef.current = e.touches[0].clientY;
      isVanishSwipeActiveRef.current = true;
    } else {
      isVanishSwipeActiveRef.current = false;
      vanishTouchStartYRef.current = null;
    }
  };

  const handleVanishTouchMove = (e) => {
    if (!isVanishSwipeActiveRef.current || !vanishTouchStartYRef.current || !e.touches || !e.touches[0]) return;
    if (!chatContainerRef.current) return;

    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    // If user is actually scrolling upwards through messages history, cancel vanish swipe immediately!
    if (scrollHeight - scrollTop - clientHeight > 15) {
      isVanishSwipeActiveRef.current = false;
      vanishTouchStartYRef.current = null;
      setSwipeUpDist(0);
      return;
    }

    const curY = e.touches[0].clientY;
    vanishTouchLastYRef.current = curY;
    const deltaY = vanishTouchStartYRef.current - curY; // positive = dragging UP
    if (deltaY > 35) {
      setSwipeUpDist(Math.min(deltaY, 160));
    } else {
      setSwipeUpDist(0);
    }
  };

  const handleVanishTouchEnd = () => {
    if (isVanishSwipeActiveRef.current && vanishTouchStartYRef.current && vanishTouchLastYRef.current) {
      const deltaY = vanishTouchStartYRef.current - vanishTouchLastYRef.current;
      // High deliberate swipe threshold (140px) matching Instagram Vanish mode
      if (deltaY >= 140) {
        handleToggleVanishMode();
      }
    }
    isVanishSwipeActiveRef.current = false;
    vanishTouchStartYRef.current = null;
    vanishTouchLastYRef.current = null;
    setSwipeUpDist(0);
  };

  const socketRef = useRef(socket);
  socketRef.current = socket;
  const activeChatIdRef = useRef(chatId);
  activeChatIdRef.current = chatId;

  const triggerEvaporateVanishMessages = useCallback((targetChatId) => {
    const cid = targetChatId || activeChatIdRef.current;
    if (!cid) return;

    // 0ms Synchronous local purge: Immediately purge isVanish messages from memory and localStorage cache
    setMessages(prev => {
      const nonVanish = prev.filter(m => !m?.isVanish);
      return nonVanish;
    });

    const relatedKeys = [
      cid,
      cid.includes('_') ? cid.split('_').reverse().join('_') : null,
      cid.includes('_') ? cid.split('_').sort().join('_') : null
    ].filter(Boolean);

    relatedKeys.forEach(key => {
      try {
        const cached = getCachedMessages(key);
        if (Array.isArray(cached) && cached.some(m => m?.isVanish)) {
          const cleaned = cached.filter(m => !m?.isVanish);
          setCachedMessages(key, cleaned);
        }
      } catch (err) {}
    });

    try {
      const curToken = localStorage.getItem('pulsechat_token');
      if (curToken) {
        fetch(`${BACKEND_URL}/api/messages/vanish/${encodeURIComponent(cid)}/evaporate`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${curToken}` },
          keepalive: true
        }).catch(() => {});
      }
      if (socketRef.current) {
        socketRef.current.emit('evaporate_vanish_messages', { chatId: cid });
      }
    } catch (e) {}
  }, []);

  // Permanent Auto-evaporate vanish messages ONLY on chat exit / close / switch
  useEffect(() => {
    const activeChatOnMount = chatId;

    const handleWindowExit = () => {
      const hasVanishMessages = (messagesRef.current || []).some(m => m?.isVanish);
      if (isVanishModeRef.current || hasVanishMessages) {
        triggerEvaporateVanishMessages(activeChatOnMount);
      }
    };

    window.addEventListener('beforeunload', handleWindowExit);
    window.addEventListener('pagehide', handleWindowExit);

    return () => {
      window.removeEventListener('beforeunload', handleWindowExit);
      window.removeEventListener('pagehide', handleWindowExit);

      // This cleanup runs ONLY when this ChatWindow unmounts or activeChatOnMount changes (chat switch/exit)
      const hasVanishMessages = (messagesRef.current || []).some(m => m?.isVanish);
      if (isVanishModeRef.current || hasVanishMessages) {
        triggerEvaporateVanishMessages(activeChatOnMount);
      }
    };
  }, [chatId, triggerEvaporateVanishMessages]);

  // Sync draft text on chatId change
  useEffect(() => {
    if (!chatId) return;
    try {
      const savedDraft = localStorage.getItem(`pulsechat_draft_${chatId}`) || '';
      setText(savedDraft);
    } catch {}
  }, [chatId]);

  // In-Chat Mutual Nicknames
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const partnerNickname = useMemo(() => {
    if (!isGroup && chatSetting?.nicknames && typeof chatSetting.nicknames === 'object') {
      const keys = [activeChat?.id, activeChat?._id, activeChat?.userId, activeChat?.username, partnerId].filter(Boolean).map(String);
      for (const k of keys) {
        const val = chatSetting.nicknames[k];
        if (typeof val === 'string' && val.trim()) return val.trim();
      }
    }
    return null;
  }, [isGroup, partnerId, activeChat?.id, activeChat?._id, activeChat?.userId, activeChat?.username, chatSetting?.nicknames]);

  const myNicknameInChat = useMemo(() => {
    if (!isGroup && chatSetting?.nicknames && typeof chatSetting.nicknames === 'object') {
      const keys = [user?.id, user?._id, user?.username].filter(Boolean).map(String);
      for (const k of keys) {
        const val = chatSetting.nicknames[k];
        if (typeof val === 'string' && val.trim()) return val.trim();
      }
    }
    return null;
  }, [isGroup, user?.id, user?._id, user?.username, chatSetting?.nicknames]);

  // Pulse Streaks, Sparks Reward & Freeze Shield
  const [streakData, setStreakData] = useState({ streakCount: 0, streakShields: 0, lastStreakDate: null });
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [screenshotAlert, setScreenshotAlert] = useState(null);

  useEffect(() => {
    if (!chatId || isGroup) return;
    let isMounted = true;
    const fetchStreak = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/messages/settings/${encodeURIComponent(chatId)}/streak`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (isMounted && (data?.success || data?.streakCount !== undefined)) {
            setStreakData({
              streakCount: data.streakCount || 0,
              streakShields: data.shields !== undefined ? data.shields : (data.streakShields || 0),
              lastStreakDate: data.lastStreakDate || null
            });
          }
        }
      } catch (e) {}
    };
    fetchStreak();
    return () => { isMounted = false; };
  }, [chatId, isGroup, token]);

  useEffect(() => {
    const handleOpenNicknameModal = () => {
      if (!isGroup) {
        setShowNicknameModal(true);
      }
    };
    window.addEventListener('pulsechat_open_nickname_modal', handleOpenNicknameModal);
    return () => window.removeEventListener('pulsechat_open_nickname_modal', handleOpenNicknameModal);
  }, [isGroup]);

  useEffect(() => {
    if (!socket) return;
    const handleStreakUpdate = (data) => {
      const isMatch = !data.chatId || data.chatId === chatId || 
        (chatId && data.chatId.includes('_') && chatId.includes('_') &&
         data.chatId.split('_').sort().join('_') === chatId.split('_').sort().join('_'));
      if (isMatch) {
        setStreakData(prev => ({
          ...prev,
          streakCount: data.streakCount !== undefined ? data.streakCount : prev.streakCount,
          streakShields: data.shields !== undefined ? data.shields : (data.streakShields !== undefined ? data.streakShields : prev.streakShields),
          lastStreakDate: data.lastStreakDate || prev.lastStreakDate
        }));
      }
    };

    const handleStreakReward = (data) => {
      if (data.chatId === chatId && (data.userId === currentUserId || data.userId === user?.id)) {
        setActionToast(`🔥 Streak Milestone! +${data.rewardSparks} Sparks reward added!`);
        setTimeout(() => setActionToast(''), 4500);
        try { playSound('notification'); } catch (e) {}
      }
    };

    const handleScreenshotAlert = (data) => {
      if (data.chatId === chatId) {
        setScreenshotAlert({
          takerName: data.takerName || 'Someone',
          timestamp: data.timestamp || Date.now()
        });
        try { playSound('notification'); } catch (e) {}
        setTimeout(() => setScreenshotAlert(null), 8000);
      }
    };

    socket.on('streak_updated', handleStreakUpdate);
    socket.on('streak_sparks_reward', handleStreakReward);
    socket.on('snap_screenshot_alert', handleScreenshotAlert);

    return () => {
      socket.off('streak_updated', handleStreakUpdate);
      socket.off('streak_sparks_reward', handleStreakReward);
      socket.off('snap_screenshot_alert', handleScreenshotAlert);
    };
  }, [socket, chatId, currentUserId, user?.id]);

  // Pagination for infinite fast scroll
  const [hasMoreOlderMessages, setHasMoreOlderMessages] = useState(() => {
    try {
      return localStorage.getItem(`pulsechat_nomore_${chatId}`) !== 'true';
    } catch (e) {
      return true;
    }
  });
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const isLoadingOlderRef = useRef(false);

  // Local-First Predictive Hydration: Pre-warm older messages into RAM buffer from IndexedDB / Server
  const prefetchOlderMessagesIntoRam = useCallback(async (targetChatId, beforeTimestamp) => {
    if (!targetChatId || !beforeTimestamp || isPrefetchingOlderRef.current) return;
    if (prewarmedOlderBufferRef.current.length >= 50) return;

    isPrefetchingOlderRef.current = true;
    try {
      // 1. WhatsApp Local-First check: Try IndexedDB first on device SSD (0ms, 0 bytes network!)
      const localMsgs = await getCachedMessagesFromLocalDb(targetChatId, 100, beforeTimestamp);
      if (Array.isArray(localMsgs) && localMsgs.length > 0) {
        const deletedForMe = getDeletedForMeIds(user?.id);
        const validLocal = localMsgs
          .filter(m => !deletedForMe.has(String(m.id)) && !deletedForMe.has(String(m._id)))
          .map(sanitizeFogSnapMessage)
          .filter(Boolean);
        if (validLocal.length > 0) {
          prewarmedOlderBufferRef.current = validLocal;
          isPrefetchingOlderRef.current = false;
          return;
        }
      }

      // 2. Silent background prefetch from server if device is online
      if (token && isDeviceOnline()) {
        const isCurGhost = isGhostModeRef.current;
        const res = await fetch(`${BACKEND_URL}/api/messages/${targetChatId}?limit=100&before=${encodeURIComponent(beforeTimestamp)}${isCurGhost ? '&ghost=true' : ''}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            ...(isCurGhost ? { 'x-ghost-mode': 'true' } : {})
          }
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            let identity = myIdentityRef.current;
            if (!identity && user?.id && token) {
              try {
                identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
                myIdentityRef.current = identity;
                setDeviceIdentityReady(true);
              } catch {}
            }
            const myIdSet = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
            const decryptedServer = await Promise.all(
              data.map(async m => {
                const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
                if (m?.isEncrypted && m?.envelope && identity?.keyPair?.privateKey && !isSentByMe) {
                  return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
                }
                return m;
              })
            );
            const deletedForMe = getDeletedForMeIds(user?.id);
            const validServer = decryptedServer
              .filter(m => !deletedForMe.has(String(m.id)) && !deletedForMe.has(String(m._id)))
              .map(sanitizeFogSnapMessage)
              .filter(Boolean);
            if (validServer.length > 0) {
              prewarmedOlderBufferRef.current = validServer;
              setCachedMessages(targetChatId, validServer);
            }
          }
        }
      }
    } catch (err) {
      // Silent catch for predictive prewarm
    } finally {
      isPrefetchingOlderRef.current = false;
    }
  }, [token, user?.id]);

  // Pulse Aura Soundscapes State
  const [activeAura, setActiveAura] = useState(() => {
    return localStorage.getItem(`pulsechat_aura_${chatId}`) || 'off';
  });
  const [showAuraMenu, setShowAuraMenu] = useState(false);

  useEffect(() => {
    const savedAura = localStorage.getItem(`pulsechat_aura_${chatId}`) || 'off';
    setActiveAura(savedAura);
    if (savedAura && savedAura !== 'off') {
      playPulseAuraSound(savedAura, auraVolume);
    }

    const handleAuraChange = (e) => {
      if (e.detail?.chatId === chatId) {
        const newAura = e.detail.auraId || 'off';
        setActiveAura(newAura);
        playPulseAuraSound(newAura, auraVolume);
        localStorage.setItem(`pulsechat_aura_${chatId}`, newAura);
      }
    };

    const handleStealthDissolved = (e) => {
      const detail = e.detail || {};
      const targetChatId = detail.chatId;
      const isMatchChat = !targetChatId || targetChatId === chatId || (typeof targetChatId === 'string' && (targetChatId.includes(chatId) || chatId.includes(targetChatId)));
      const idsToFilter = new Set([detail.messageId, detail.messageMongoId, detail.clientTempId].filter(Boolean).map(String));

      if (isMatchChat && idsToFilter.size > 0) {
        setMessages(prev => {
          const updated = prev.filter(m =>
            !idsToFilter.has(String(m.id)) &&
            !idsToFilter.has(String(m._id)) &&
            (!m.clientTempId || !idsToFilter.has(String(m.clientTempId)))
          );
          try {
            setCachedMessages(chatId, updated);
            localStorage.setItem(`pulsechat_msgs_${chatId}`, JSON.stringify(updated));
            if (chatId.includes('_')) {
              const parts = chatId.split('_');
              localStorage.setItem(`pulsechat_msgs_${parts[1]}_${parts[0]}`, JSON.stringify(updated));
            }
            if (updated.length > 0 && user?.id) {
              const lastMsg = updated[updated.length - 1];
              updateRecentChatSnippet(user.id, chatId, lastMsg, activeChat);
            }
          } catch (err) {}
          return updated;
        });
      }
    };

    const handleChatMusicUpdated = (e) => {
      if (isMatchingChatId(e.detail?.chatId, chatId)) {
        const song = e.detail.song || null;
        setChatMusicSong(song);
        try {
          if (song) {
            localStorage.setItem(`pulsechat_music_${chatId}`, JSON.stringify(song));
          } else {
            localStorage.removeItem(`pulsechat_music_${chatId}`);
          }
        } catch (err) {}
      }
    };

    window.addEventListener('pulsechat_aura_changed', handleAuraChange);
    window.addEventListener('pulsechat_stealth_dust_dissolved', handleStealthDissolved);
    window.addEventListener('pulsechat_music_updated', handleChatMusicUpdated);

    return () => {
      window.removeEventListener('pulsechat_aura_changed', handleAuraChange);
      window.removeEventListener('pulsechat_stealth_dust_dissolved', handleStealthDissolved);
      window.removeEventListener('pulsechat_music_updated', handleChatMusicUpdated);
      stopPulseAuraSound();
    };
  }, [chatId, auraVolume, user?.id]);

  useEffect(() => {
    const handleOpenWallet = () => setShowSparksWallet(true);
    window.addEventListener('pulsechat_open_sparks_wallet', handleOpenWallet);
    return () => window.removeEventListener('pulsechat_open_sparks_wallet', handleOpenWallet);
  }, []);

  const handleSelectAura = (auraId) => {
    if (auraId !== 'off' && auraId !== 'waves' && !user?.isPro) {
      setShowAuraMenu(false);
      setShowProModal(true);
      return;
    }
    setActiveAura(auraId);
    playPulseAuraSound(auraId, auraVolume);
    localStorage.setItem(`pulsechat_aura_${chatId}`, auraId);
    setShowAuraMenu(false);
    if (socket) {
      socket.emit('set_aura', { chatId, auraId, userId: user?.id });
    }
  };

  const handleSendStealthDust = () => {
    setShowActionGrid(false);
    const isPro = Boolean(user?.isPro && (!user?.proExpiresAt || new Date(user.proExpiresAt) > new Date()));
    const sparksBalance = user?.pulseSparks ?? 0;

    if (!isPro && sparksBalance < 5) {
      alert(`⚡ Insufficient Sparks\nDust Text requires 5 Sparks.\nYour balance: ${sparksBalance} Sparks.\n\nEarn Sparks via Daily Bonus or Sparks Wallet.`);
      return;
    }

    const dustText = prompt(`⚡ Enter your Dust Text Secret Note:\n(It will render blurred until recipient holds down, then shatters into digital dust)\n\n${isPro ? "👑 VIP Member: FREE (0 Sparks)" : "⚡ Cost: 5 Sparks (Balance: " + sparksBalance + ")"}`);
    if (!dustText || !dustText.trim()) return;

    if (!isPro && updateUserProfile) {
      updateUserProfile({ ...user, pulseSparks: Math.max(0, sparksBalance - 5) });
    }

    const isOnlineNow = isDeviceOnline() && Boolean(socket?.connected);
    const tempMsgId = 'msg_stealth_' + Date.now();
    const msgData = {
      ...getSenderPayload(),
      id: tempMsgId,
      clientTempId: tempMsgId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      content: dustText.trim(),
      type: 'stealth_dust',
      status: isOnlineNow ? 'sent' : 'pending',
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, msgData]);
    appendCachedMessage(chatId, msgData);
    updateRecentChatSnippet(user.id, chatId, msgData, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    playSound('sent');

    if (!isOnlineNow) {
      addToOutbox(user.id, msgData);
      return;
    }

    if (socket) {
      socket.emit('send_message', msgData);
    }
  };

  const handleTriggerEmojiBurst = (emoji = '🔥') => {
    if (!emoji || !emoji.trim()) return;
    const cleanEmoji = emoji.trim();
    setShowActionGrid(false);
    setShowEmojiBurstPicker(false);

    const isPro = Boolean(user?.isPro && (!user?.proExpiresAt || new Date(user.proExpiresAt) > new Date()));
    const sparksBalance = user?.pulseSparks ?? 0;

    if (!isPro && sparksBalance < 5) {
      alert(`⚡ Insufficient Sparks\nEmoji Rain requires 5 Sparks.\nYour balance: ${sparksBalance} Sparks.\n\nEarn free Sparks by watching Ads in Sparks Wallet, or upgrade to Pulse Pro!`);
      setShowSparksWallet(true);
      return;
    }

    if (!isPro && updateUserProfile && sparksBalance >= 5) {
      updateUserProfile({ ...user, pulseSparks: Math.max(0, sparksBalance - 5) });
    }

    if (socket) {
      socket.emit('trigger_emoji_burst', { chatId, emoji: cleanEmoji, userId: user?.id });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_trigger_emoji_burst', { detail: { emoji: cleanEmoji, mode: 'burst', duration: 7, chatId } }));
    }
  };

  // Close 4-dot action grid on click outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (
        actionGridRef.current &&
        !actionGridRef.current.contains(e.target) &&
        actionGridBtnRef.current &&
        !actionGridBtnRef.current.contains(e.target)
      ) {
        setShowActionGrid(false);
      }
    };
    if (showActionGrid) {
      const timer = setTimeout(() => {
        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('touchstart', handleOutsideClick);
      }, 0);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('click', handleOutsideClick);
        document.removeEventListener('touchstart', handleOutsideClick);
      };
    }
  }, [showActionGrid]);

  // Automatic Outbox Sync when network or socket reconnects
  const isSyncingOutboxRef = useRef(false);
  const activeSyncIdsRef = useRef(new Set());

  const syncOutbox = useCallback(() => {
    if (isSyncingOutboxRef.current) return;
    if (!user?.id || !socket || !socket.connected) return;
    const outbox = getOutbox(user.id);
    if (!outbox || outbox.length === 0) return;

    isSyncingOutboxRef.current = true;
    try {
      outbox.forEach((pendingMsg) => {
        const msgKey = pendingMsg.id || pendingMsg.clientTempId || pendingMsg.tempId;
        if (!msgKey || activeSyncIdsRef.current.has(msgKey)) return;
        activeSyncIdsRef.current.add(msgKey);

        // Smart Offline Queue: If pending voice note needs upload
        if (pendingMsg.type === 'voice') {
          (async () => {
            try {
              const curToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
              const sourceAudio = pendingMsg.audioDataUrl || pendingMsg.audioUrl;
              let finalAudio = sourceAudio;
              let mediaKey = pendingMsg.mediaKey || null;
              let mediaIv = pendingMsg.mediaIv || null;
              let isEncrypted = Boolean(pendingMsg.isEncrypted);
              let envelope = pendingMsg.envelope || null;
              const outboxTargetId = String(pendingMsg.receiverId || '').trim();

              if (outboxTargetId !== 'anonymous_pulse_bot' && (pendingMsg.isGroup ? Boolean(pendingMsg.chatId) : Boolean(outboxTargetId))) {
                if (sourceAudio && (sourceAudio.startsWith('data:') || sourceAudio.startsWith('blob:'))) {
                  const encRes = await uploadEncryptedMediaDirect(sourceAudio, 'pulsechat_voice', curToken, false);
                  finalAudio = encRes.mediaUrl;
                  mediaKey = encRes.mediaKey;
                  mediaIv = encRes.mediaIv;
                  if (encRes.plainBlob) {
                    await cacheMediaBlobLocally(finalAudio, encRes.plainBlob, { encrypted: true }).catch(() => {});
                  }
                }
                const enc = await encryptPayloadForTarget(
                  {
                    type: 'voice',
                    audioUrl: finalAudio,
                    mediaKey,
                    mediaIv,
                    voiceFilter: pendingMsg.voiceFilter || null,
                    replyTo: pendingMsg.replyTo || null
                  },
                  { userId: user.id, partnerId: outboxTargetId, isGroupChat: Boolean(pendingMsg.isGroup), groupId: pendingMsg.chatId, token: curToken, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
                );
                envelope = enc.envelope;
                isEncrypted = true;
              } else if (finalAudio && finalAudio.startsWith('data:')) {
                try {
                  finalAudio = await uploadMediaDirect(finalAudio, 'pulsechat_voice', curToken);
                } catch (e) {
                  console.warn('Voice outbox upload error:', e);
                }
              }

              socket.emit('send_message', {
                ...getSenderPayload(),
                chatId: pendingMsg.chatId,
                senderId: pendingMsg.senderId || user.id,
                receiverId: pendingMsg.receiverId,
                isGroup: pendingMsg.isGroup,
                audioUrl: finalAudio,
                type: 'voice',
                isEncrypted,
                envelope,
                content: '',
                voiceFilter: pendingMsg.voiceFilter || null,
                clientTempId: msgKey,
                replyTo: isEncrypted ? null : pendingMsg.replyTo
              });
              if (pendingMsg.chatId && msgKey) {
                updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'sent', audioUrl: finalAudio, mediaKey, mediaIv, isEncrypted, envelope });
              }
              removeFromOutbox(user.id, msgKey);
              if (pendingMsg.id) removeFromOutbox(user.id, pendingMsg.id);
              if (pendingMsg.clientTempId) removeFromOutbox(user.id, pendingMsg.clientTempId);
              setMessages(prev => prev.map(m =>
                (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'sent', audioUrl: finalAudio, mediaKey, mediaIv, isEncrypted, envelope } : m
              ));
            } catch (voiceOutboxErr) {
              console.warn('Voice outbox encryption/upload error:', voiceOutboxErr);
              if (pendingMsg.chatId && msgKey) updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'failed' });
              setMessages(prev => prev.map(m => (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'failed' } : m));
            } finally {
              activeSyncIdsRef.current.delete(msgKey);
            }
          })();
          return;
        }

        // Smart Offline Queue: If pending multi-photo needs upload
        if (pendingMsg.needsUpload && Array.isArray(pendingMsg.mediaUrls) && pendingMsg.mediaUrls.length > 1) {
          (async () => {
            try {
              const curToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
              const outboxTargetId = String(pendingMsg.receiverId || '').trim();
              let uploadedUrls = [];
              let mediaItems = null;
              let isEncrypted = false;
              let envelope = null;

              if (outboxTargetId !== 'anonymous_pulse_bot' && (pendingMsg.isGroup ? Boolean(pendingMsg.chatId) : Boolean(outboxTargetId))) {
                const encResults = await Promise.all(
                  pendingMsg.mediaUrls.map((src) => uploadEncryptedMediaDirect(src, 'pulsechat_media', curToken, false))
                );
                uploadedUrls = encResults.map(r => r.mediaUrl);
                mediaItems = encResults.map(r => ({ url: r.mediaUrl, mediaKey: r.mediaKey, mediaIv: r.mediaIv }));
                await Promise.all(
                  encResults.map(r => r.plainBlob ? cacheMediaBlobLocally(r.mediaUrl, r.plainBlob, { encrypted: true }) : Promise.resolve())
                ).catch(() => {});
                const enc = await encryptPayloadForTarget(
                  { type: 'image_group', mediaUrls: uploadedUrls, mediaUrl: uploadedUrls[0], mediaItems, replyTo: pendingMsg.replyTo || null },
                  { userId: user.id, partnerId: outboxTargetId, isGroupChat: Boolean(pendingMsg.isGroup), groupId: pendingMsg.chatId, token: curToken, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
                );
                envelope = enc.envelope;
                isEncrypted = true;
              } else {
                uploadedUrls = await Promise.all(
                  pendingMsg.mediaUrls.map((src) => uploadMediaDirect(src, 'pulsechat_media', curToken, false))
                );
                await Promise.all(
                  uploadedUrls.map((u, idx) => cacheMediaBlobLocally(u, pendingMsg.mediaUrls[idx]))
                ).catch(() => {});
              }

              socket.emit('send_message', {
                ...getSenderPayload(),
                chatId: pendingMsg.chatId,
                senderId: pendingMsg.senderId || user.id,
                receiverId: pendingMsg.receiverId,
                isGroup: pendingMsg.isGroup,
                mediaUrls: uploadedUrls,
                mediaUrl: uploadedUrls[0],
                type: 'image_group',
                isEncrypted,
                envelope,
                content: '',
                clientTempId: msgKey,
                replyTo: isEncrypted ? null : pendingMsg.replyTo
              }, (ack) => handleSendMessageAck(msgKey, ack));

              if (pendingMsg.chatId && msgKey) {
                updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'sent', mediaUrls: uploadedUrls, mediaUrl: uploadedUrls[0], mediaItems, isEncrypted, envelope });
              }
              removeFromOutbox(user.id, msgKey);
              if (pendingMsg.id) removeFromOutbox(user.id, pendingMsg.id);
              if (pendingMsg.clientTempId) removeFromOutbox(user.id, pendingMsg.clientTempId);
              setMessages(prev => prev.map(m =>
                (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'sent', mediaUrls: uploadedUrls, mediaUrl: uploadedUrls[0], mediaItems, isEncrypted, envelope } : m
              ));
            } catch (multiOutboxErr) {
              console.warn('Multi-photo outbox upload/encryption error:', multiOutboxErr);
              if (pendingMsg.chatId && msgKey) updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'failed' });
              setMessages(prev => prev.map(m => (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'failed' } : m));
            } finally {
              activeSyncIdsRef.current.delete(msgKey);
            }
          })();
          return;
        }

        // Smart Offline Queue: If pending photo / video / document needs upload
        if (pendingMsg.needsUpload && (pendingMsg.mediaDataUrl || pendingMsg.mediaUrl)) {
          (async () => {
            try {
              const curToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
              const sourceMedia = pendingMsg.mediaDataUrl || pendingMsg.mediaUrl;
              let finalMedia = sourceMedia;
              let mediaKey = pendingMsg.mediaKey || null;
              let mediaIv = pendingMsg.mediaIv || null;
              let isEncrypted = false;
              let envelope = null;
              const outboxTargetId = String(pendingMsg.receiverId || '').trim();

              if (outboxTargetId !== 'anonymous_pulse_bot' && (pendingMsg.isGroup ? Boolean(pendingMsg.chatId) : Boolean(outboxTargetId))) {
                const encRes = await uploadEncryptedMediaDirect(sourceMedia, 'pulsechat_media', curToken, pendingMsg.type === 'video');
                finalMedia = encRes.mediaUrl;
                mediaKey = encRes.mediaKey;
                mediaIv = encRes.mediaIv;
                if (encRes.plainBlob) {
                  await cacheMediaBlobLocally(finalMedia, encRes.plainBlob, { encrypted: true });
                }
                const enc = await encryptPayloadForTarget(
                  {
                    type: pendingMsg.type || 'image',
                    mediaUrl: finalMedia,
                    mediaKey,
                    mediaIv,
                    fileName: pendingMsg.fileName || null,
                    fileSize: pendingMsg.fileSize || null,
                    isViewOnce: Boolean(pendingMsg.isViewOnce),
                    isViewTwice: Boolean(pendingMsg.isViewTwice),
                    viewLimit: pendingMsg.viewLimit,
                    isFogSnap: Boolean(pendingMsg.isFogSnap),
                    isDustImage: Boolean(pendingMsg.isDustImage),
                    fogSnapDuration: pendingMsg.fogSnapDuration || 10,
                    replyTo: pendingMsg.replyTo || null
                  },
                  { userId: user.id, partnerId: outboxTargetId, isGroupChat: Boolean(pendingMsg.isGroup), groupId: pendingMsg.chatId, token: curToken, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
                );
                envelope = enc.envelope;
                isEncrypted = true;
              } else if (finalMedia && (finalMedia.startsWith('data:') || finalMedia.startsWith('blob:'))) {
                finalMedia = await uploadMediaDirect(finalMedia, 'pulsechat_media', curToken, pendingMsg.type === 'video');
                if (!finalMedia) throw new Error('UPLOAD_FAILED');
                await cacheMediaBlobLocally(finalMedia, sourceMedia);
              }

              socket.emit('send_message', {
                ...getSenderPayload(),
                chatId: pendingMsg.chatId,
                senderId: pendingMsg.senderId || user.id,
                receiverId: pendingMsg.receiverId,
                isGroup: pendingMsg.isGroup,
                mediaUrl: finalMedia,
                type: pendingMsg.type || 'image',
                isEncrypted,
                envelope,
                fileName: isEncrypted ? null : pendingMsg.fileName,
                fileSize: isEncrypted ? null : pendingMsg.fileSize,
                clientTempId: msgKey,
                replyTo: isEncrypted
                  ? (pendingMsg.replyTo ? { id: pendingMsg.replyTo.id, type: pendingMsg.replyTo.type, senderId: pendingMsg.replyTo.senderId } : null)
                  : pendingMsg.replyTo,
                isFogSnap: pendingMsg.isFogSnap,
                isDustImage: pendingMsg.isDustImage,
                fogSnapDuration: pendingMsg.fogSnapDuration,
                fogSnapStatus: pendingMsg.fogSnapStatus,
                isViewOnce: pendingMsg.isViewOnce,
                isViewTwice: pendingMsg.isViewTwice,
                viewLimit: pendingMsg.viewLimit,
                content: isEncrypted ? '' : (pendingMsg.content || '')
              }, (ack) => handleSendMessageAck(msgKey, ack));

              if (pendingMsg.chatId && msgKey) {
                updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'sent', mediaUrl: finalMedia, mediaKey, mediaIv, isEncrypted, envelope });
              }
              removeFromOutbox(user.id, msgKey);
              if (pendingMsg.id) removeFromOutbox(user.id, pendingMsg.id);
              if (pendingMsg.clientTempId) removeFromOutbox(user.id, pendingMsg.clientTempId);
              setMessages(prev => prev.map(m =>
                (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'sent', mediaUrl: finalMedia, mediaKey, mediaIv, isEncrypted, envelope } : m
              ));
            } catch (e) {
              console.warn('Media outbox upload/encryption error:', e);
              if (pendingMsg.chatId && msgKey) {
                updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'failed' });
              }
              setMessages(prev => prev.map(m =>
                (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'failed' } : m
              ));
            } finally {
              activeSyncIdsRef.current.delete(msgKey);
            }
          })();
          return;
        }

        // Standard text / deferred outbox queue (encrypt 1-on-1 items if not yet encrypted)
        (async () => {
          try {
            const curToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
            const outboxTargetId = String(pendingMsg.receiverId || '').trim();
            let isEncrypted = Boolean(pendingMsg.isEncrypted);
            let envelope = pendingMsg.envelope || null;

            if (outboxTargetId !== 'anonymous_pulse_bot' && (pendingMsg.isGroup ? Boolean(pendingMsg.chatId) : Boolean(outboxTargetId)) && (!isEncrypted || !envelope)) {
              const enc = await encryptPayloadForTarget(
                {
                  content: pendingMsg.content || '',
                  type: pendingMsg.type || 'text',
                  textStyle: pendingMsg.textStyle || null,
                  mediaUrl: pendingMsg.mediaUrl || null,
                  mediaUrls: pendingMsg.mediaUrls || null,
                  mediaItems: pendingMsg.mediaItems || null,
                  audioUrl: pendingMsg.audioUrl || null,
                  mediaKey: pendingMsg.mediaKey || null,
                  mediaIv: pendingMsg.mediaIv || null,
                  fileName: pendingMsg.fileName || null,
                  fileSize: pendingMsg.fileSize || null,
                  isForwarded: pendingMsg.isForwarded || false,
                  replyTo: pendingMsg.replyTo || null
                },
                { userId: user.id, partnerId: outboxTargetId, isGroupChat: Boolean(pendingMsg.isGroup), groupId: pendingMsg.chatId, token: curToken, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
              );
              envelope = enc.envelope;
              isEncrypted = true;
            }

            removeFromOutbox(user.id, msgKey);
            if (pendingMsg.id) removeFromOutbox(user.id, pendingMsg.id);
            if (pendingMsg.clientTempId) removeFromOutbox(user.id, pendingMsg.clientTempId);
            if (pendingMsg.tempId) removeFromOutbox(user.id, pendingMsg.tempId);

            socket.emit('send_message', {
              ...getSenderPayload(),
              chatId: pendingMsg.chatId,
              senderId: pendingMsg.senderId || user.id,
              receiverId: pendingMsg.receiverId,
              isGroup: pendingMsg.isGroup,
              isForwarded: pendingMsg.isForwarded || false,
              isEncrypted,
              envelope,
              content: isEncrypted ? '' : pendingMsg.content,
              type: pendingMsg.type || 'text',
              textStyle: pendingMsg.textStyle,
              audioUrl: pendingMsg.audioUrl,
              mediaUrl: pendingMsg.mediaUrl,
              mediaUrls: pendingMsg.mediaUrls,
              fileName: isEncrypted ? null : pendingMsg.fileName,
              fileSize: isEncrypted ? null : pendingMsg.fileSize,
              pollData: pendingMsg.pollData,
              replyTo: isEncrypted ? null : pendingMsg.replyTo,
              isFogSnap: pendingMsg.isFogSnap,
              isDustImage: pendingMsg.isDustImage,
              fogSnapDuration: pendingMsg.fogSnapDuration,
              fogSnapStatus: pendingMsg.fogSnapStatus,
              isViewOnce: pendingMsg.isViewOnce,
              isViewTwice: pendingMsg.isViewTwice,
              viewLimit: pendingMsg.viewLimit,
              clientTempId: pendingMsg.clientTempId || pendingMsg.tempId || pendingMsg.id
            });

            if (pendingMsg.chatId && msgKey) {
              updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'sent', isEncrypted, envelope });
            }
            setMessages(prev => prev.map(m =>
              (m.id === msgKey || m.clientTempId === msgKey || m.tempId === msgKey || (pendingMsg.id && m.id === pendingMsg.id))
                ? { ...m, status: 'sent', isEncrypted, envelope }
                : m
            ));
          } catch (e) {
            console.warn('Outbox E2EE send failed:', e);
            if (pendingMsg.chatId && msgKey) updateCachedMessageStatus(pendingMsg.chatId, msgKey, { status: 'failed' });
            setMessages(prev => prev.map(m => (m.id === msgKey || m.clientTempId === msgKey) ? { ...m, status: 'failed' } : m));
          } finally {
            activeSyncIdsRef.current.delete(msgKey);
          }
        })();
      });
    } finally {
      isSyncingOutboxRef.current = false;
    }
  }, [user?.id, socket, token, getSenderPayload]);

  useEffect(() => {
    const unsub = subscribeToNetworkChanges((online) => {
      setIsNetConnected(online);
      if (online) {
        syncOutbox();
      }
    });
    return unsub;
  }, [syncOutbox]);

  useEffect(() => {
    if (socket) {
      const handleConnect = () => {
        setIsNetConnected(true);
        syncOutbox();
      };
      socket.on('connect', handleConnect);
      if (socket.connected) {
        syncOutbox();
      }
      return () => socket.off('connect', handleConnect);
    }
  }, [socket, syncOutbox]);

  // Background Runner for Scheduled Messages (checks every 5s)
  useEffect(() => {
    const checkScheduled = () => {
      try {
        const raw = localStorage.getItem('pulsechat_scheduled_messages');
        if (!raw || raw === '[]') return;
        if (!raw) return;
        const list = JSON.parse(raw);
        if (!Array.isArray(list) || list.length === 0) return;

        const now = Date.now();
        const due = list.filter(item => item.scheduledTimestamp <= now);
        if (due.length === 0) return;

        const remaining = list.filter(item => item.scheduledTimestamp > now);
        localStorage.setItem('pulsechat_scheduled_messages', JSON.stringify(remaining));
        setScheduledList(remaining);

        due.forEach(async (item) => {
          const clientTempId = 'sched_sent_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
          const isOnlineNow = isDeviceOnline() && Boolean(socket?.connected);
          const newMsg = {
            id: clientTempId,
            clientTempId,
            chatId: item.chatId,
            senderId: item.senderId,
            receiverId: item.receiverId,
            isGroup: item.isGroup,
            content: item.text,
            type: 'text',
            status: isOnlineNow ? 'sent' : 'pending',
            timestamp: new Date().toISOString(),
            reactions: {}
          };

          if (item.chatId === chatId) {
            setMessages(prev => [...prev, newMsg]);
            appendCachedMessage(chatId, newMsg);
            scrollToBottom('smooth');
          } else {
            appendCachedMessage(item.chatId, newMsg);
          }

          if (!isOnlineNow) {
            addToOutbox(user?.id || item.senderId, newMsg);
            playSound('sent');
            setActionToast(`⏰ Scheduled message ready in Outbox (Offline): "${item.text.slice(0, 22)}..."`);
            setTimeout(() => setActionToast(''), 3500);
            return;
          }

          let isEncrypted = false;
          let envelope = null;
          const schedPartnerId = String(item.receiverId || '').trim();
          if (schedPartnerId !== 'anonymous_pulse_bot' && (item.isGroup ? Boolean(item.chatId) : Boolean(schedPartnerId))) {
            try {
              const curToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('pulsechat_token') || '') : '');
              const enc = await encryptPayloadForTarget(
                { content: item.text, type: 'text' },
                { userId: user?.id || item.senderId, partnerId: schedPartnerId, isGroupChat: Boolean(item.isGroup), groupId: item.chatId, token: curToken, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
              );
              envelope = enc.envelope;
              isEncrypted = true;
              updateCachedMessageStatus(item.chatId, clientTempId, { isEncrypted: true, envelope });
              if (item.chatId === chatId) {
                setMessages(prev => prev.map(m => m.clientTempId === clientTempId ? { ...m, isEncrypted: true, envelope } : m));
              }
            } catch (schedErr) {
              console.warn('Scheduled message E2EE encryption failed:', schedErr);
              updateCachedMessageStatus(item.chatId, clientTempId, { status: 'failed', error: schedErr.message || 'ENCRYPTION_FAILED' });
              if (item.chatId === chatId) {
                setMessages(prev => prev.map(m => m.clientTempId === clientTempId ? { ...m, status: 'failed', error: schedErr.message || 'ENCRYPTION_FAILED' } : m));
              }
              setActionToast(schedErr.toast || '🔒 Scheduled message encryption failed.');
              setTimeout(() => setActionToast(''), 3500);
              return;
            }
          }

          if (socket) {
            socket.emit('send_message', {
              ...getSenderPayload(),
              clientTempId,
              chatId: item.chatId,
              senderId: item.senderId,
              receiverId: item.receiverId,
              isGroup: item.isGroup,
              isEncrypted,
              envelope,
              content: isEncrypted ? '' : item.text,
              type: 'text'
            });
          }

          playSound('sent');
          setActionToast(`⏰ Scheduled message sent: "${item.text.slice(0, 22)}..."`);
          setTimeout(() => setActionToast(''), 3500);
        });
      } catch (e) {
        console.warn('Scheduled messages runner error:', e);
      }
    };

    let precisionTimer = null;

    const runPrecisionCheck = () => {
      checkScheduled();
      // Check if any upcoming message needs exact to-the-second trigger
      try {
        const raw = localStorage.getItem('pulsechat_scheduled_messages');
        if (raw && raw !== '[]') {
          const list = JSON.parse(raw);
          const now = Date.now();
          const upcoming = list.filter(i => i.scheduledTimestamp > now);
          if (upcoming.length > 0) {
            const nextDue = Math.min(...upcoming.map(i => i.scheduledTimestamp));
            const delta = Math.max(100, Math.min(nextDue - now, 15000));
            precisionTimer = setTimeout(runPrecisionCheck, delta);
          }
        }
      } catch (_) {}
    };

    const interval = setInterval(runPrecisionCheck, 15000);
    runPrecisionCheck();

    return () => {
      clearInterval(interval);
      if (precisionTimer) clearTimeout(precisionTimer);
    };
  }, [chatId, socket]);

  // Close 3-dots more menu ONLY on genuine outside click
  useEffect(() => {
    if (!showMoreMenu) return;
    const handleOutsideClick = (e) => {
      // 1. Check if click was inside container via ref
      if (moreMenuRef.current && moreMenuRef.current.contains(e.target)) {
        return;
      }
      // 2. Check composedPath in case child element unmounted during state change
      if (e.composedPath) {
        const path = e.composedPath();
        if (moreMenuRef.current && path.includes(moreMenuRef.current)) {
          return;
        }
        if (path.some(el => el.classList && el.classList.contains('chat-header-more-container'))) {
          return;
        }
      }
      // 3. Fallback closest check
      if (e.target && e.target.closest && e.target.closest('.chat-header-more-container')) {
        return;
      }

      // Truly outside click: close menu and reset submenu
      setShowMoreMenu(false);
      setMoreSubMenuOpen(false);
    };

    const timer = setTimeout(() => {
      document.addEventListener('click', handleOutsideClick);
      document.addEventListener('touchstart', handleOutsideClick);
    }, 10);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [showMoreMenu]);

  // Load message history & group details
  useEffect(() => {
    const isDifferentChat = loadedChatIdRef.current !== chatId;
    loadedChatIdRef.current = chatId;

    if (isDifferentChat) {
      // Chat badle toh reply aur initial scroll flag reset karo
      isInitialLoad.current = true;
      isPinnedToBottomRef.current = true;
      setShowScrollBottom(false);
      showScrollBottomRef.current = false;
      lastRenderedLastMsgIdRef.current = null;
      scrollPositionRef.current = { prevScrollHeight: 0, prevScrollTop: 0, isPrepending: false };
      prewarmedOlderBufferRef.current = [];
      isPrefetchingOlderRef.current = false;
      const noMoreCached = localStorage.getItem(`pulsechat_nomore_${chatId}`) === 'true';
      setHasMoreOlderMessages(!noMoreCached);
      setReplyTo(null);
      setChatSetting({ disappearingEnabled: false });
      setBlockStatus({ isBlockedByMe: false, isBlockedByThem: false });
    }

    if (activeChat) {
      if (isDifferentChat) {
        // 1. Instantly display cached messages from local storage (0ms sync)
        const cached = getCachedMessages(chatId, user?.id);
        const outbox = getOutbox(user?.id);
        const pendingForThisChat = outbox.filter(m => m.chatId === chatId);
        const cachedIds = new Set(cached.map(m => m.id));
        const combinedInitial = [...cached, ...pendingForThisChat.filter(p => !cachedIds.has(p.id))].map(sanitizeFogSnapMessage).filter(Boolean);

        const myVariants = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
        let latestPartnerTime = 0;
        combinedInitial.forEach(m => {
          if (!myVariants.has(String(m.senderId))) {
            const t = new Date(m.timestamp || m.createdAt || 0).getTime();
            if (t > latestPartnerTime) latestPartnerTime = t;
          }
        });

        // WhatsApp Natural Rule: If partner has sent messages AFTER my sent message, or if activeChat shows 'read', OR if partner reacted to it:
        // Then my message is 100% read (Blue Tick)!
        let hasStatusUpdate = false;
        const resolvedInitial = combinedInitial.map(m => {
          if (myVariants.has(String(m.senderId)) && m.status !== 'read' && m.status !== 'pending') {
            const mTime = new Date(m.timestamp || m.createdAt || 0).getTime();
            const hasPartnerReaction = m.reactions && Object.values(m.reactions).some(uList => Array.isArray(uList) && uList.some(u => !myVariants.has(String(u))));
            if (hasPartnerReaction || activeChat?.lastMessageStatus === 'read' || (latestPartnerTime > 0 && mTime <= latestPartnerTime)) {
              hasStatusUpdate = true;
              return { ...m, status: 'read' };
            }
            if (isOnline && m.status === 'sent') {
              hasStatusUpdate = true;
              return { ...m, status: 'delivered' };
            }
          }
          return m;
        });

        if (hasStatusUpdate) {
          setCachedMessages(chatId, resolvedInitial);
        }
        setMessages(resolvedInitial);

        // Async decrypt pass for any un-decrypted cached messages on initial mount
        const hasUndecryptedCached = resolvedInitial.some(m => m?.isEncrypted && m?.envelope && !m?._decrypted && !myVariants.has(String(m?.senderId)));
        if (hasUndecryptedCached) {
          (async () => {
            let identity = myIdentityRef.current;
            if (!identity && user?.id && token) {
              try {
                identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
                myIdentityRef.current = identity;
                setDeviceIdentityReady(true);
              } catch {}
            }
            if (identity?.keyPair?.privateKey) {
              const decryptedInitial = await Promise.all(
                resolvedInitial.map(async m => {
                  const isSentByMe = m?.senderId && myVariants.has(String(m.senderId));
                  if (m?.isEncrypted && m?.envelope && !m?._decrypted && !isSentByMe) {
                    return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
                  }
                  return m;
                })
              );
              setMessages(decryptedInitial);
              setCachedMessages(chatId, decryptedInitial);

              // Emit read receipt only for messages that were successfully decrypted
              const decryptedUnread = decryptedInitial.filter(m =>
                m && !myVariants.has(String(m.senderId)) && m.status !== 'read' && (m._decrypted || m.content)
              );
              if (decryptedUnread.length > 0 && socket && chatId) {
                const canonical = getCanonicalChatId(chatId);
                const isCurGhost = checkGhostModeActive();
                socket.emit('mark_chat_read', {
                  chatId,
                  canonicalChatId: canonical,
                  userId: user?.id,
                  isGhost: isCurGhost,
                  messageIds: decryptedUnread.map(m => m.id)
                });
              }
            }
          })();
        }

        // Instant Read Receipt Emission over websocket ONLY for unread messages that are already decrypted and persisted
        const unreadPartnerMsgs = resolvedInitial.filter(m =>
          m && !myVariants.has(String(m.senderId)) && m.status !== 'read' && (!m.isEncrypted || m._decrypted || m.content)
        );

        if (socket && chatId) {
          socket.emit('join_chat', chatId);
          const canonical = getCanonicalChatId(chatId);
          if (canonical && canonical !== chatId) socket.emit('join_chat', canonical);
          if (unreadPartnerMsgs.length > 0) {
            const isCurGhost = checkGhostModeActive();
            socket.emit('mark_chat_read', {
              chatId,
              canonicalChatId: canonical,
              userId: user?.id,
              isGhost: isCurGhost,
              messageIds: unreadPartnerMsgs.map(m => m.id)
            });
          }
        }

        // Pre-warm RAM buffer in background for instant zero-lag scrolling
        const oldestInitial = resolvedInitial.find(m => m.timestamp && !m.id?.startsWith('temp_'));
        if (oldestInitial?.timestamp) {
          prefetchOlderMessagesIntoRam(chatId, oldestInitial.timestamp);
        }

        // 2. If memory/localStorage cache was empty on cold start, check IndexedDB once
        if (cached.length === 0) {
          getCachedMessagesFromLocalDb(chatId, 50).then(async (dbMsgs) => {
            if (Array.isArray(dbMsgs) && dbMsgs.length > 0) {
              const deletedIds = getDeletedForMeIds(user?.id);
              const validMsgs = dbMsgs.filter(m => !deletedIds.has(String(m.id)) && !deletedIds.has(String(m._id)));
              if (validMsgs.length > 0) {
                let dbLatestPartnerTime = 0;
                validMsgs.forEach(m => {
                  if (!myVariants.has(m.senderId)) {
                    const t = new Date(m.timestamp || m.createdAt || 0).getTime();
                    if (t > dbLatestPartnerTime) dbLatestPartnerTime = t;
                  }
                });
                const resolvedDb = validMsgs.map(m => {
                  if (myVariants.has(m.senderId) && m.status !== 'read' && m.status !== 'pending') {
                    const mTime = new Date(m.timestamp || m.createdAt || 0).getTime();
                    if (activeChat?.lastMessageStatus === 'read' || (dbLatestPartnerTime > 0 && mTime <= dbLatestPartnerTime)) {
                      return { ...m, status: 'read' };
                    }
                  }
                  return m;
                });
                setMessages(resolvedDb.map(sanitizeFogSnapMessage).filter(Boolean));
                setCachedMessages(chatId, resolvedDb);

                // Async decrypt pass for IndexedDB fallback messages
                let identity = myIdentityRef.current;
                if (!identity && user?.id && token) {
                  try {
                    identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
                    myIdentityRef.current = identity;
                    setDeviceIdentityReady(true);
                  } catch {}
                }
                if (identity?.keyPair?.privateKey) {
                  const decryptedDb = await Promise.all(
                    resolvedDb.map(async m => {
                      const isSentByMe = m?.senderId && myVariants.has(String(m.senderId));
                      if (m?.isEncrypted && m?.envelope && !m?._decrypted && !isSentByMe) {
                        return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
                      }
                      return m;
                    })
                  );
                  setMessages(decryptedDb.map(sanitizeFogSnapMessage).filter(Boolean));
                  setCachedMessages(chatId, decryptedDb);
                }

                const oldestDb = validMsgs.find(m => m.timestamp && !m.id?.startsWith('temp_'));
                if (oldestDb?.timestamp) {
                  prefetchOlderMessagesIntoRam(chatId, oldestDb.timestamp);
                }
              }
            }
          }).catch(() => {});
        }
      }

      // Cache this contact/group into allUsers for future offline searches
      if (user?.id && !activeChat.isGroup) {
        mergeIntoAllUsersCache(user.id, [{ ...activeChat, avatar: chatAvatar || activeChat.avatar }]);
      }

      // 2. Fetch fresh messages: Robust Local-First History Reconciliation
      // Fetches the latest window (100 messages) without restrictive timestamp cutoffs,
      // ensuring any messages sent from other devices or missed during background states are unified.
      const isCurrentGhost = checkGhostModeActive();

      fetch(`${BACKEND_URL}/api/messages/${chatId}?limit=100${isCurrentGhost ? '&ghost=true' : ''}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(isCurrentGhost ? { 'x-ghost-mode': 'true' } : {})
        }
      })
        .then(res => res.json())
        .then(async data => {
          if (Array.isArray(data)) {
            // Filter out any locally deleted messages
            const deletedForMe = getDeletedForMeIds(user?.id);
            const rawServerMsgs = data.filter(m => !deletedForMe.has(String(m.id)) && !deletedForMe.has(String(m._id)));

            // E2EE: Decrypt any incoming encrypted messages (never attempt to decrypt own sent messages with local private key)
            let identity = myIdentityRef.current;
            if (!identity && user?.id && token) {
              try {
                identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
                myIdentityRef.current = identity;
              } catch {}
            }
            const myIdSet = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
            const serverMsgs = await Promise.all(
              rawServerMsgs.map(async m => {
                const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
                if (m && m.isEncrypted && m.envelope && identity?.keyPair?.privateKey && !isSentByMe) {
                  return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
                }
                return m;
              })
            );

            const noMore = localStorage.getItem(`pulsechat_nomore_${chatId}`) === 'true';
            setHasMoreOlderMessages(!noMore && data.length >= 50);
            const currentOutbox = getOutbox(user?.id);
            const pendingForChat = currentOutbox.filter(m => m.chatId === chatId);
            const serverIds = new Set(serverMsgs.map(m => m.id));

            // Retain any pending messages from outbox
            const pendingMap = new Map();
            pendingForChat.forEach(p => {
              const k = p.clientTempId || p.id;
              if (!serverIds.has(p.id) && !serverIds.has(p.clientTempId)) {
                pendingMap.set(k, p);
              }
            });

            // WhatsApp Local-First Master Store:
            // Local storage (IndexedDB + localStorage) is the permanent home of chat history.
            // Server only delivers new transient messages or returns empty if already delivered.
            let cachedNow = getCachedMessages(chatId, user?.id);
            if (!cachedNow || cachedNow.length === 0) {
              try {
                const dbMsgs = await getCachedMessagesFromLocalDb(chatId, 100);
                if (Array.isArray(dbMsgs) && dbMsgs.length > 0) {
                  const validDb = dbMsgs.filter(m => !deletedForMe.has(String(m.id)) && !deletedForMe.has(String(m._id)));
                  if (identity?.keyPair?.privateKey) {
                    cachedNow = await Promise.all(
                      validDb.map(async m => {
                        const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
                        if (m?.isEncrypted && m?.envelope && !m?._decrypted && !isSentByMe) {
                          return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
                        }
                        return m;
                      })
                    );
                  } else {
                    cachedNow = validDb;
                  }
                }
              } catch (_) {}
            }
            const messageMap = new Map();

            // 1. Populate all local cached messages
            (cachedNow || []).forEach(c => {
              const k = c.clientTempId || c.id;
              if (k) messageMap.set(k, c);
            });

            // 2. Merge any incoming server messages (queued offline messages or updates)
            serverMsgs.forEach(m => {
              if (m && m.id) {
                const existing = messageMap.get(m.id) ||
                  (m.clientTempId && messageMap.get(m.clientTempId)) ||
                  (m.tempId && messageMap.get(m.tempId));
                if (m.clientTempId && messageMap.has(m.clientTempId)) {
                  messageMap.delete(m.clientTempId);
                }
                if (m.tempId && messageMap.has(m.tempId)) {
                  messageMap.delete(m.tempId);
                }
                const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
                const finalContent = isSentByMe
                  ? (existing?.content || m.content || '')
                  : (m.content || existing?.content || '');
                messageMap.set(m.id, { ...existing, ...m, content: finalContent });
              }
            });

            // 3. Add pending outbox messages
            pendingMap.forEach((p, k) => {
              messageMap.set(k, p);
            });

            // Sort chronologically
            const merged = Array.from(messageMap.values())
              .sort((a, b) => new Date(a.timestamp || a.createdAt || 0) - new Date(b.timestamp || b.createdAt || 0))
              .map(sanitizeFogSnapMessage)
              .filter(Boolean);

            // WhatsApp pattern: Reconcile server response with local state.
            // Never replace complete local conversation history with empty/incomplete server response.
            // Merge messages using stable message IDs, preserving all previously persisted sent, delivered, read, and socket messages.
            setMessages(prev => {
              const deletedForMe = getDeletedForMeIds(user?.id);
              const combinedMap = new Map();

              // 1. Preserve all existing valid messages from prev state
              (prev || []).forEach(p => {
                if (!p) return;
                const pId = String(p.id || p._id || p.clientTempId || '');
                if (pId && !deletedForMe.has(pId)) {
                  combinedMap.set(pId, p);
                  if (p.clientTempId) combinedMap.set(String(p.clientTempId), p);
                  if (p.id) combinedMap.set(String(p.id), p);
                }
              });

              // 2. Merge all messages from merged (cachedNow + serverMsgs + pendingMap)
              merged.forEach(m => {
                if (!m) return;
                const mId = String(m.id || m._id || m.clientTempId || '');
                if (!mId || deletedForMe.has(mId)) return;

                const existing = (m.id && combinedMap.get(String(m.id))) ||
                  (m.clientTempId && combinedMap.get(String(m.clientTempId))) ||
                  (m.tempId && combinedMap.get(String(m.tempId))) ||
                  combinedMap.get(mId);

                // Clean up optimistic tempId keys if real server ID is known
                if (m.clientTempId && m.id && String(m.clientTempId) !== String(m.id)) {
                  combinedMap.delete(String(m.clientTempId));
                }
                if (m.tempId && m.id && String(m.tempId) !== String(m.id)) {
                  combinedMap.delete(String(m.tempId));
                }

                const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
                const finalContent = isSentByMe
                  ? (existing?.content || m.content || '')
                  : (m.content || existing?.content || '');

                const nextStatus = resolveNextMessageStatus(existing?.status, m?.status);

                const item = {
                  ...existing,
                  ...m,
                  content: finalContent,
                  status: nextStatus || m.status || existing?.status,
                  _decrypted: existing?._decrypted || m._decrypted || false
                };

                const stableKey = String(m.id || m.clientTempId);
                combinedMap.set(stableKey, item);
              });

              // 3. Deduplicate strictly by stable primary ID
              const uniqueItems = new Map();
              for (const item of combinedMap.values()) {
                const uKey = String(item.id || item._id || item.clientTempId || '');
                if (uKey && !deletedForMe.has(uKey) && !uniqueItems.has(uKey)) {
                  uniqueItems.set(uKey, item);
                }
              }

              const finalMerged = Array.from(uniqueItems.values())
                .sort((a, b) => new Date(a.timestamp || a.createdAt || 0) - new Date(b.timestamp || b.createdAt || 0))
                .map(sanitizeFogSnapMessage)
                .filter(Boolean);

              // 4. Persist the complete reconciled state to both localStorage and IndexedDB
              if (finalMerged.length > 0) {
                setCachedMessages(chatId, finalMerged);
                saveMessagesToLocalDb(chatId, finalMerged).catch(() => {});
                const lastMerged = finalMerged[finalMerged.length - 1];
                if (lastMerged) {
                  updateRecentChatSnippet(user?.id, chatId, lastMerged, activeChat);
                }
              }

              // WhatsApp Local-First Guard: If server reconciliation yielded 0 messages but prev has local messages, NEVER wipe local messages!
              if (finalMerged.length === 0 && prev && prev.length > 0) {
                return prev;
              }

              if (prev.length === finalMerged.length) {
                const isIdentical = prev.every((m, idx) => {
                  const o = finalMerged[idx];
                  return m.id === o?.id && m.status === o?.status && m.content === o?.content;
                });
                if (isIdentical) return prev;
              }
              return finalMerged;
            });
            // If user was pinned to bottom before server sync or on initial load, ensure bottom anchor
            if (isPinnedToBottomRef.current || isInitialLoad.current) {
              scrollToBottom('instant');
              requestAnimationFrame(() => scrollToBottom('instant'));
            }
          }
        })
        .catch(() => {
          // Offline: messages already loaded from cache!
        });

      // Fetch disappearing messages and chat wallpaper & theme settings
      fetch(`${BACKEND_URL}/api/messages/settings/${chatId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => res.json())
        .then(data => {
          if (data) {
            if (data.disappearingEnabled !== undefined || data.vanishMode !== undefined) {
              setChatSetting(data);
              if (data.vanishMode !== undefined) {
                const mode = Boolean(data.vanishMode);
                setIsVanishMode(mode);
                isVanishModeRef.current = mode;
              }
            }
            const isRecentUpdate = (Date.now() - (lastWallpaperUpdateTimestamp.current || 0)) < 4000;
            if (data.wallpaperId !== undefined) {
              const wallTrialExpired = data.wallpaperTrialExpiresAt && Date.now() >= new Date(data.wallpaperTrialExpiresAt).getTime();
              if (wallTrialExpired) {
                setChatWallpaper('none');
                setCustomWallpaper(null);
                localStorage.removeItem(`pulsechat_chat_wallpaper_${chatId}`);
                localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
                localStorage.removeItem(`pulsechat_wallpaper_trial_${chatId}`);
              } else if (!isRecentUpdate || data.wallpaperId !== 'none') {
                setChatWallpaper(data.wallpaperId);
                localStorage.setItem(`pulsechat_chat_wallpaper_${chatId}`, data.wallpaperId);
                if (data.customWallpaperUrl !== undefined) {
                  setCustomWallpaper(data.customWallpaperUrl);
                  if (data.customWallpaperUrl) {
                    localStorage.setItem(`pulsechat_custom_wallpaper_${chatId}`, data.customWallpaperUrl);
                  } else {
                    localStorage.removeItem(`pulsechat_custom_wallpaper_${chatId}`);
                  }
                }
                if (data.wallpaperTrialExpiresAt) {
                  localStorage.setItem(`pulsechat_wallpaper_trial_${chatId}`, JSON.stringify({
                    wallpaperId: data.wallpaperId,
                    expiresAt: new Date(data.wallpaperTrialExpiresAt).getTime()
                  }));
                }
              }
            }
            if (data.chatTheme) {
              const themeTrialExpired = data.themeTrialExpiresAt && Date.now() >= new Date(data.themeTrialExpiresAt).getTime();
              if (themeTrialExpired) {
                setChatTheme('midnight_amoled');
                localStorage.removeItem(`pulsechat_chat_theme_${chatId}`);
                localStorage.removeItem(`pulsechat_theme_trial_${chatId}`);
                localStorage.removeItem('pulsechat_chat_default_theme');
              } else {
                setChatTheme(data.chatTheme);
                localStorage.setItem(`pulsechat_chat_theme_${chatId}`, data.chatTheme);
                if (data.themeTrialExpiresAt) {
                  localStorage.setItem(`pulsechat_theme_trial_${chatId}`, JSON.stringify({
                    themeId: data.chatTheme,
                    expiresAt: new Date(data.themeTrialExpiresAt).getTime()
                  }));
                }
              }
            }
          }
        })
        .catch(() => {});

      // Fetch block status (only for 1-to-1 chats)
      if (!isGroup) {
        fetch(`${BACKEND_URL}/api/users/${activeChat.id}/block-status`, {
          headers: { Authorization: `Bearer ${token}` }
        })
          .then(res => res.json())
          .then(data => {
            if (data) setBlockStatus(data);
          })
          .catch(() => {});
      }

      if (isGroup) {
        fetch(`${BACKEND_URL}/api/groups/${activeChat.id}`, {
          headers: { Authorization: `Bearer ${token}` }
        })
          .then(res => res.json())
          .then(data => {
            if (data.memberUsers) {
              const map = {};
              data.memberUsers.forEach(u => {
                map[u.id] = u;
              });
              setGroupMembersMap(map);
            }
          });
      }

      if (typeof window !== 'undefined') {
        window.__pulsechat_active_chat = activeChat || null;
        window.__pulsechat_active_chat_id = chatId || activeChat?.id || activeChat?._id || null;
      }

      // Zero out unread count immediately in cache and notify other components (0ms)
      if (user?.id) {
        if (activeChat?.id) clearUnreadCount(user.id, activeChat.id);
        if (activeChat?._id) clearUnreadCount(user.id, activeChat._id);
        if (activeChat?.username) clearUnreadCount(user.id, activeChat.username);
        if (chatId) clearUnreadCount(user.id, chatId);
        if (isDifferentChat) {
          window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
        }
      }

      // Explicitly mark read / delivered via REST endpoint
      const isCurGhost = checkGhostModeActive();
      if (token && chatId) {
        fetch(`${BACKEND_URL}/api/messages/${chatId}/read${isCurGhost ? '?ghost=true' : ''}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            ...(isCurGhost ? { 'x-ghost-mode': 'true' } : {})
          }
        }).catch(() => {});
      }

      if (socket) {
        socket.emit('join_chat', chatId);
        const canonical = getCanonicalChatId(chatId);
        const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
        const unreadMsgs = (messagesRef.current || []).filter(m =>
          m && !myVars.has(String(m.senderId)) && m.status !== 'read' && (!m.isEncrypted || m._decrypted || m.content)
        );
        if (unreadMsgs.length > 0) {
          socket.emit('mark_chat_read', {
            chatId,
            canonicalChatId: canonical,
            userId: user?.id,
            isGhost: isCurGhost,
            messageIds: unreadMsgs.map(m => m.id)
          });
        }
      }
    }
  }, [chatId, activeChat?.id, isGroup, token, socket, user?.id, isGhostMode]);

  // Read Receipt on Tab / Window Focus or App returning to foreground
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && socket && chatId) {
        const canonical = getCanonicalChatId(chatId);
        const isCurGhost = checkGhostModeActive();
        const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
        const unreadMsgs = (messagesRef.current || []).filter(m =>
          m && !myVars.has(String(m.senderId)) && m.status !== 'read' && (!m.isEncrypted || m._decrypted || m.content)
        );
        if (unreadMsgs.length > 0) {
          socket.emit('mark_chat_read', {
            chatId,
            canonicalChatId: canonical,
            userId: user?.id,
            isGhost: isCurGhost,
            messageIds: unreadMsgs.map(m => m.id)
          });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [socket, chatId, user?.id, isGhostMode]);

  // Track active chat id globally for SocketContext incoming message delivery & unread suppression
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__pulsechat_active_chat = activeChat || null;
      window.__pulsechat_active_chat_id = chatId || activeChat?.id || activeChat?._id || null;
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.__pulsechat_active_chat = null;
        window.__pulsechat_active_chat_id = null;
      }
    };
  }, [chatId, activeChat]);

  // Re-join chat room immediately when socket reconnects
  useEffect(() => {
    const handleRejoin = () => {
      if (socket && chatId) {
        socket.emit('join_chat', chatId);
      }
    };
    window.addEventListener('pulsechat_socket_reconnected', handleRejoin);
    if (socket) socket.on('connect', handleRejoin);
    return () => {
      window.removeEventListener('pulsechat_socket_reconnected', handleRejoin);
      if (socket) socket.off('connect', handleRejoin);
    };
  }, [socket, chatId]);

  // Auto-Open Real-Time Features (Arrow Game, Tic-Tac-Toe, Live Drawboard, Music) Socket Listener
  useEffect(() => {
    if (!socket) return;
    const isMatchingChat = (data) => {
      if (!data || !data.chatId) return false;
      const c1 = String(chatId).replace(/_/g, '');
      const c2 = String(data.chatId).replace(/_/g, '');
      return (
        data.chatId === chatId ||
        c1 === c2 ||
        (data.chatId && data.chatId.includes(chatId)) ||
        (chatId && chatId.includes(data.chatId))
      );
    };

    const handleAutoOpenGame = (data) => {
      if (isMatchingChat(data) && data.senderId !== user?.id) {
        setShowArrowGameModal(true);
        const inviter = data.senderName || activeChat?.displayName || 'Friend';
        setActionToast(`🏹 ${inviter} ne Arrow Battle Game shuru kiya!`);
        setTimeout(() => setActionToast(''), 4000);
      }
    };
    const handleAutoOpenWhiteboard = (data) => {
      if (isMatchingChat(data) && data.senderId !== user?.id) {
        setShowWhiteboard(true);
        const inviter = data.senderName || activeChat?.displayName || 'Friend';
        setActionToast(`🎨 ${inviter} ne Live Drawboard shuru kiya!`);
        setTimeout(() => setActionToast(''), 4000);
      }
    };
    const handleAutoOpenTicTacToe = (data) => {
      if (isMatchingChat(data) && data.senderId !== user?.id) {
        setTictactoeHostId(data.senderId);
        setShowTicTacToeModal(true);
        const inviter = data.senderName || activeChat?.displayName || 'Friend';
        setActionToast(`🎮 ${inviter} ne Tic-Tac-Toe Game shuru kiya!`);
        setTimeout(() => setActionToast(''), 4000);
      }
    };
    const handleAutoOpenChess = (data) => {
      if (isMatchingChat(data) && data.senderId !== user?.id) {
        setShowChessModal(true);
        const inviter = data.senderName || activeChat?.displayName || 'Friend';
        setActionToast(`♟️ ${inviter} ne 3D Chess shuru kiya!`);
        setTimeout(() => setActionToast(''), 4000);
      }
    };
    const handleAutoOpenMusic = (data) => {
      // Do not open music popup on partner's screen; only the user who clicked gets the picker
    };

    const handleAutoCloseGame = (data) => {
      if (isMatchingChat(data)) {
        setShowArrowGameModal(false);
      }
    };
    const handleAutoCloseWhiteboard = (data) => {
      if (isMatchingChat(data)) {
        setShowWhiteboard(false);
        setWhiteboardInitialImage(null);
        setWhiteboardInitialData(null);
      }
    };
    const handleAutoCloseTicTacToe = (data) => {
      if (isMatchingChat(data)) {
        setShowTicTacToeModal(false);
        setTictactoeHostId(null);
      }
    };
    const handleAutoCloseChess = (data) => {
      if (isMatchingChat(data)) {
        setShowChessModal(false);
      }
    };
    const handleWatchPartyInvite = (data) => {
      if (isMatchingChat(data) && String(data.senderId) !== String(user?.id || user?._id)) {
        setIncomingWatchInvite({
          roomId: data.roomId || `chat_${chatId}`,
          videoId: data.videoId || '',
          senderName: data.senderName || activeChat?.displayName || 'Friend'
        });
      }
    };

    socket.on('auto_open_arrow_game', handleAutoOpenGame);
    socket.on('auto_open_whiteboard', handleAutoOpenWhiteboard);
    socket.on('auto_open_tictactoe', handleAutoOpenTicTacToe);
    socket.on('auto_open_chess', handleAutoOpenChess);
    socket.on('auto_open_music', handleAutoOpenMusic);
    socket.on('watch_party_invite', handleWatchPartyInvite);

    socket.on('auto_close_arrow_game', handleAutoCloseGame);
    socket.on('auto_close_whiteboard', handleAutoCloseWhiteboard);
    socket.on('auto_close_tictactoe', handleAutoCloseTicTacToe);
    socket.on('auto_close_chess', handleAutoCloseChess);

    return () => {
      socket.off('auto_open_arrow_game', handleAutoOpenGame);
      socket.off('auto_open_whiteboard', handleAutoOpenWhiteboard);
      socket.off('auto_open_tictactoe', handleAutoOpenTicTacToe);
      socket.off('auto_open_chess', handleAutoOpenChess);
      socket.off('auto_open_music', handleAutoOpenMusic);
      socket.off('watch_party_invite', handleWatchPartyInvite);

      socket.off('auto_close_arrow_game', handleAutoCloseGame);
      socket.off('auto_close_whiteboard', handleAutoCloseWhiteboard);
      socket.off('auto_close_tictactoe', handleAutoCloseTicTacToe);
      socket.off('auto_close_chess', handleAutoCloseChess);
    };
  }, [socket, chatId, user?.id, activeChat?.displayName]);

  // File Transfer Limit Error Socket Listener
  useEffect(() => {
    if (!socket) return;
    const handleFileLimitError = (data) => {
      if (data && data.error) {
        alert(`⚠️ File Sharing Limit:\n\n${data.error}`);
      }
    };
    socket.on('file_limit_error', handleFileLimitError);
    return () => {
      socket.off('file_limit_error', handleFileLimitError);
    };
  }, [socket]);

  // Fail-safe real-time message listener from lastNotification
  useEffect(() => {
    if (lastNotification && lastNotification.chatId === chatId) {
      setMessages(prev => {
        if (prev.some(m => m.id === lastNotification.id || (m.clientTempId && m.clientTempId === lastNotification.clientTempId))) {
          return prev;
        }
        const updated = [...prev, lastNotification];
        setCachedMessages(chatId, updated);
        return updated;
      });
      if (lastNotification.senderId !== user.id) {
        playSound('received');
        const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
        const isAtBottom = !showScrollBottomRef.current;
        const isDecrypted = !lastNotification.isEncrypted || lastNotification._decrypted || Boolean(lastNotification.content);
        if (isVisible && isAtBottom && isDecrypted && !isGhostModeRef.current) {
          socket?.emit('mark_read', { messageId: lastNotification.id, chatId, senderId: lastNotification.senderId });
        }
      }
    }
  }, [lastNotification, chatId, user.id, socket]);

  // Fetch Friendship status for 1-to-1 chats (strictly require friendship)
  useEffect(() => {
    if (isGroup || isAnonymousBot) {
      setFriendshipStatus('friends');
      return;
    }

    let isMounted = true;
    if (token && activeChat?.id) {
      fetch(`${BACKEND_URL}/api/friends/status/${activeChat.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => res.json())
        .then(data => {
          if (!isMounted) return;
          if (data?.status) {
            setFriendshipStatus(data.status);
            if (data.requestId) setFriendRequestId(data.requestId);
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [activeChat?.id, isGroup, token]);

  // Real-time friendship socket events
  useEffect(() => {
    if (!socket || isGroup) return;

    const handleReqAccepted = (data) => {
      if (data?.friend?.id === activeChat?.id || data?.friendId === activeChat?.id) {
        setFriendshipStatus('friends');
      }
    };

    const handleReqReceived = (data) => {
      const sId = data?.senderId || data?.request?.senderId;
      if (sId === activeChat?.id) {
        setFriendshipStatus('pending_received');
        const rId = data?.requestId || data?.id || data?.request?.id;
        if (rId) setFriendRequestId(rId);
      }
    };

    const handleReqCancelled = (data) => {
      if (data?.userId === activeChat?.id || data?.requestId === friendRequestId) {
        setFriendshipStatus('none');
      }
    };

    const handleReqRejected = (data) => {
      if (data?.userId === activeChat?.id || data?.requestId === friendRequestId) {
        setFriendshipStatus('none');
      }
    };

    const handleFriendRemoved = (data) => {
      const otherId = data?.userId === user?.id ? data?.targetId : (data?.userId || data?.targetId);
      if (otherId === activeChat?.id || otherId === activeChat?.username) {
        setFriendshipStatus('none');
        if (user?.id) {
          const cur = getCachedFriends(user.id);
          setCachedFriends(user.id, cur.filter(f => f.id !== otherId && f._id !== otherId));
        }
      }
    };

    const handleLocalFriendRemoved = (e) => {
      const targetId = e.detail?.targetId;
      if (targetId && (targetId === activeChat?.id || targetId === activeChat?.username)) {
        setFriendshipStatus('none');
        if (user?.id) {
          const cur = getCachedFriends(user.id);
          setCachedFriends(user.id, cur.filter(f => f.id !== targetId && f._id !== targetId));
        }
      }
    };

    socket.on('friend_request_accepted', handleReqAccepted);
    socket.on('friend_request_received', handleReqReceived);
    socket.on('friend_request_cancelled', handleReqCancelled);
    socket.on('friend_request_rejected', handleReqRejected);
    socket.on('friend_removed', handleFriendRemoved);
    window.addEventListener('pulsechat_friend_removed', handleLocalFriendRemoved);

    return () => {
      socket.off('friend_request_accepted', handleReqAccepted);
      socket.off('friend_request_received', handleReqReceived);
      socket.off('friend_request_cancelled', handleReqCancelled);
      socket.off('friend_request_rejected', handleReqRejected);
      socket.off('friend_removed', handleFriendRemoved);
      window.removeEventListener('pulsechat_friend_removed', handleLocalFriendRemoved);
    };
  }, [socket, activeChat?.id, isGroup, friendRequestId]);

  const handleSendFriendRequest = async () => {
    if (!token || !activeChat?.id) return;
    try {
      setFriendshipStatus('pending_sent');
      const res = await fetch(`${BACKEND_URL}/api/friends/request/${activeChat.id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data?.status === 'accepted') {
        setFriendshipStatus('friends');
      } else if (data?.request?.id) {
        setFriendRequestId(data.request.id);
      }
    } catch (err) {
      console.error('Failed to send friend request:', err);
    }
  };

  const handleAcceptFriendRequest = async () => {
    if (!token || !friendRequestId) return;
    setFriendshipStatus('friends'); // 0ms Optimistic update
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/accept/${friendRequestId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        setFriendshipStatus('pending_received');
      }
    } catch (err) {
      console.error('Failed to accept friend request:', err);
      setFriendshipStatus('pending_received');
    }
  };

  const handleCancelFriendRequest = async () => {
    if (!token || !activeChat?.id) return;
    const targetReqId = friendRequestId || activeChat.id;
    setFriendshipStatus('none');
    try {
      await fetch(`${BACKEND_URL}/api/friends/cancel/${targetReqId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      setFriendRequestId(null);
      setActionToast('Sync request cancelled');
      setTimeout(() => setActionToast(''), 3000);
      window.dispatchEvent(new CustomEvent('pulsechat_friend_cancelled', { detail: { targetId: activeChat.id } }));
    } catch (err) {
      console.error('Failed to cancel friend request:', err);
    }
  };

  // Listen to incoming messages & poll/deletion updates
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = async (rawMsg) => {
      let msg = rawMsg;
      const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
      const isFromMe = msg?.senderId && myVars.has(String(msg.senderId));

      // Strictly decrypt incoming partner messages; never attempt to decrypt own sent messages (already have local plaintext)
      if (msg && msg.isEncrypted && msg.envelope && !isFromMe) {
        let identity = myIdentityRef.current;
        if (!identity && user?.id && token) {
          try {
            identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
            myIdentityRef.current = identity;
          } catch {}
        }
        if (identity?.keyPair?.privateKey) {
          msg = await decryptMessageIfNeeded(msg, identity.keyPair.privateKey, identity?.deviceId);
        }
      }

      const isThisChat = Boolean(
        msg && (
          matchesConversation(msg.chatId, msg.canonicalChatId || msg.chatId, { isGroup, activeChatId, activeChat, currentUserId, user, chatId, partnerId }) ||
          msg.chatId === chatId ||
          (!isGroup && (
            (msg.senderId === activeChat?.id && (msg.receiverId === user?.id || !msg.receiverId)) ||
            (msg.senderId === user?.id && msg.receiverId === activeChat?.id) ||
            (activeChat?._id && (msg.senderId === activeChat._id || msg.receiverId === activeChat._id)) ||
            (activeChat?.username && (msg.senderName === activeChat.username || msg.senderUsername === activeChat.username))
          )) ||
          (isGroup && activeChat?.id && (msg.chatId === activeChat.id || msg.chatId === activeChat._id))
        )
      );

      if (isThisChat) {
        const sanitizedMsg = sanitizeFogSnapMessage(msg);
        if (!sanitizedMsg) {
          const targetId = msg.id || msg._id || msg.clientTempId;
          if (targetId) {
            setMessages(prev => {
              const updated = prev.filter(m => m.id !== targetId && m._id !== targetId && m.clientTempId !== targetId);
              setCachedMessages(chatId, updated);
              return updated;
            });
            removeCachedMessages(chatId, [targetId], user?.id);
            deleteMessagesFromLocalDb([targetId]);
          }
          return;
        }
        setMessages(prev => {
          const matchIdx = prev.findIndex(m =>
            (sanitizedMsg.clientTempId && (String(m.id) === String(sanitizedMsg.clientTempId) || String(m.clientTempId) === String(sanitizedMsg.clientTempId))) ||
            String(m.id) === String(sanitizedMsg.id) ||
            (m._id && sanitizedMsg._id && String(m._id) === String(sanitizedMsg._id))
          );
          let updated;
          if (matchIdx !== -1) {
            updated = [...prev];
            const existing = updated[matchIdx];
            // Sender preserves their local plaintext; recipient uses decrypted content
            const finalContent = isFromMe
              ? (existing?.content || sanitizedMsg.content || '')
              : (sanitizedMsg.content || existing?.content || '');
            updated[matchIdx] = { ...sanitizedMsg, content: finalContent };
          } else {
            // For own messages not yet in state, check cached storage before falling back to wire content
            if (isFromMe && !sanitizedMsg.content) {
              const cached = getCachedMessages(chatId, user?.id) || [];
              const foundCached = cached.find(c => c.id === sanitizedMsg.id || (sanitizedMsg.clientTempId && c.clientTempId === sanitizedMsg.clientTempId));
              if (foundCached?.content) {
                sanitizedMsg.content = foundCached.content;
              }
            }
            updated = [...prev, sanitizedMsg];
          }
          setCachedMessages(chatId, updated);
          saveMessagesToLocalDb(chatId, updated).catch(() => {});
          return updated;
        });

        if (msg.clientTempId) {
          removeFromOutbox(user?.id, msg.clientTempId);
        }

        updateRecentChatSnippet(user?.id, chatId, sanitizedMsg, activeChat, { isViewing: true, increment: false });
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

        const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean));
        if (!myVars.has(msg.senderId)) {
          // Partner sent a message -> all prior sent messages are confirmed read (Blue Tick)
          setMessages(prev => {
            let changed = false;
            const next = prev.map(m => {
              if (myVars.has(m.senderId) && m.status !== 'read' && m.status !== 'pending') {
                changed = true;
                return { ...m, status: 'read' };
              }
              return m;
            });
            if (changed) {
              setCachedMessages(chatId, next);
            }
            return next;
          });
          playSound('received');
          if (showScrollBottomRef.current) {
            newScrolledMessagesCountRef.current += 1;
            setNewScrolledMessagesCount(newScrolledMessagesCountRef.current);
          }
          // Invariant: Do not acknowledge read status if encrypted message is not yet decrypted, window is in background, or scrolled up
          const isDecrypted = !msg.isEncrypted || msg._decrypted || Boolean(msg.content);
          if (isDecrypted) {
            saveMessagesToLocalDb(chatId, [msg]).catch(() => {});
            const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
            const isAtBottom = !showScrollBottomRef.current;
            if (isVisible && isAtBottom && !isGhostModeRef.current) {
              socket.emit('mark_read', { messageId: msg.id, chatId, senderId: msg.senderId });
            }
          }
        }
      }
    };

    const handlePollUpdate = ({ messageId, pollData }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, pollData } : m));
    };

    const handlePollEdit = ({ messageId, pollData }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, pollData } : m));
    };

    const handleMessageDeleted = ({ messageId }) => {
      if (!messageId) return;
      const targetId = String(messageId).trim();
      if (!targetId || targetId === 'undefined' || targetId === 'null') return;

      setMessages(prev => {
        let changed = false;
        const next = prev.map(m => {
          const isMatch = Boolean(
            (m.id && String(m.id).trim() === targetId) ||
            (m._id && String(m._id).trim() === targetId) ||
            (m.clientTempId && String(m.clientTempId).trim() === targetId)
          );
          if (isMatch) {
            changed = true;
            return { ...m, type: 'deleted', content: 'This message was deleted', mediaUrl: null, audioUrl: null, pollData: null };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
          return next;
        }
        return prev;
      });
      markCachedMessagesDeleted(chatId, [targetId]);
    };

    const handleReadUpdate = ({ messageId, status }) => {
      if (!messageId) return;
      const targetId = String(messageId).trim();
      if (!targetId || targetId === 'undefined' || targetId === 'null') return;

      setMessages(prev => {
        let changed = false;
        const next = prev.map(m => {
          const isMatch = Boolean(
            (m.id && String(m.id).trim() === targetId) ||
            (m._id && String(m._id).trim() === targetId) ||
            (m.clientTempId && String(m.clientTempId).trim() === targetId)
          );
          if (isMatch) {
            changed = true;
            return { ...m, status: 'read' };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
          return next;
        }
        return prev;
      });
      updateCachedMessageStatus(chatId, targetId, { status: 'read' });
      updateRecentChatSnippet(user?.id, chatId, { status: 'read' }, activeChat);
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    };

    const handleReactionUpdated = ({ messageId, reactions }) => {
      if (!messageId) return;
      const targetId = String(messageId).trim();
      if (!targetId || targetId === 'undefined' || targetId === 'null') return;

      setMessages(prev => {
        const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
        let changed = false;
        const next = prev.map(m => {
          const isMatch = Boolean(
            (m.id && String(m.id).trim() === targetId) ||
            (m._id && String(m._id).trim() === targetId) ||
            (m.clientTempId && String(m.clientTempId).trim() === targetId)
          );
          if (isMatch) {
            changed = true;
            // A reaction confirms the message has been read by recipient (Double Blue Tick)!
            const hasPartnerReaction = reactions && Object.values(reactions).some(uList => Array.isArray(uList) && uList.some(u => !myVars.has(String(u))));
            const newStatus = (hasPartnerReaction && m.status !== 'pending') ? 'read' : m.status;
            return { ...m, reactions, status: newStatus };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
          return next;
        }
        return prev;
      });
      updateCachedMessageStatus(chatId, targetId, { reactions, status: 'read' });
      updateRecentChatSnippet(user?.id, chatId, { status: 'read' }, activeChat);
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    };

    const handleOptimisticReaction = (e) => {
      const { messageId, reactions } = e.detail || {};
      if (!messageId) return;
      setMessages(prev => {
        const next = prev.map(m => (m.id === messageId || m._id === messageId || m.clientTempId === messageId) ? { ...m, reactions } : m);
        setCachedMessages(chatId, next);
        return next;
      });
    };
    window.addEventListener('pulsechat_optimistic_reaction', handleOptimisticReaction);

    const handleMessageRestored = ({ restoredMsg }) => {
      setMessages(prev => prev.map(m => m.id === restoredMsg.id ? restoredMsg : m));
    };

    const handleChatCleared = ({ chatId: targetChatId }) => {
      const currentCanonical = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
      const targetCanonical = (targetChatId && targetChatId.includes('_')) ? targetChatId.split('_').sort().join('_') : targetChatId;
      if (targetChatId === chatId || (currentCanonical && currentCanonical === targetCanonical)) {
        setMessages([]);
        clearCachedMessages(chatId);
        updateRecentChatSnippet(user?.id, chatId, null, activeChat);
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
    };

    const handleViewOnceUpdated = ({ messageId, messageMongoId, viewedBy, viewCounts, status }) => {
      setMessages(prev => {
        const next = prev.map(m => {
          const isMatch = (
            m.id === messageId ||
            (messageMongoId && (m._id === messageMongoId || m.id === messageMongoId)) ||
            m._id === messageId ||
            m.clientTempId === messageId
          );
          if (isMatch) {
            return {
              ...m,
              viewedBy: viewedBy || m.viewedBy,
              viewCounts: viewCounts || m.viewCounts,
              status: status || m.status || 'read'
            };
          }
          return m;
        });
        setCachedMessages(chatId, next);
        return next;
      });
    };

    const handleChatRestored = ({ chatId: targetChatId, messages: restoredMsgs }) => {
      if (targetChatId === chatId && Array.isArray(restoredMsgs)) {
        setMessages(restoredMsgs);
      }
    };

    const handleMultipleDeleted = ({ messageIds: targetIds, chatId: targetChatId }) => {
      if (targetChatId !== chatId || !Array.isArray(targetIds) || targetIds.length === 0) return;
      const validIds = targetIds
        .filter(id => id && String(id).trim().length > 0 && String(id) !== 'undefined' && String(id) !== 'null')
        .map(id => String(id).trim());
      if (validIds.length === 0) return;

      const idSet = new Set(validIds);
      setMessages(prev => {
        let changed = false;
        const next = prev.map(m => {
          const isMatch = Boolean(
            (m.id && idSet.has(String(m.id).trim())) ||
            (m._id && idSet.has(String(m._id).trim())) ||
            (m.clientTempId && idSet.has(String(m.clientTempId).trim()))
          );
          if (isMatch) {
            changed = true;
            return { ...m, type: 'deleted', content: 'This message was deleted', mediaUrl: null, audioUrl: null, pollData: null };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
          return next;
        }
        return prev;
      });
      markCachedMessagesDeleted(chatId, validIds);
    };

    const handleMultipleRestored = ({ messageIds: targetIds, chatId: targetChatId }) => {
      if (targetChatId === chatId) {
        const isCurGhost = isGhostModeRef.current;
        fetch(`${BACKEND_URL}/api/messages/${chatId}${isCurGhost ? '?ghost=true' : ''}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            ...(isCurGhost ? { 'x-ghost-mode': 'true' } : {})
          }
        })
          .then(res => res.json())
          .then(async data => {
            if (Array.isArray(data)) {
              let identity = myIdentityRef.current;
              if (!identity && user?.id && token) {
                try {
                  identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
                  myIdentityRef.current = identity;
                } catch {}
              }
              const decrypted = await Promise.all(
                data.map(async m => {
                  if (m?.isEncrypted && m?.envelope && identity?.keyPair?.privateKey) {
                    return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
                  }
                  return m;
                })
              );
              setMessages(decrypted);
            }
          });
      }
    };

    const isMatchingConversation = (incomingChatId, incomingCanonicalChatId) => {
      return matchesConversation(incomingChatId, incomingCanonicalChatId, {
        isGroup,
        activeChatId,
        activeChat,
        currentUserId,
        user,
        chatId,
        partnerId
      });
    };

    const handleChatReadUpdate = ({ chatId: targetChatId, canonicalChatId, userId, readerId, otherId, messageIds }) => {
      const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
      const eventReader = readerId || userId;
      if (eventReader && myVars.has(String(eventReader))) return;

      const currentCanonical = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
      const targetCanonical = canonicalChatId || ((targetChatId && targetChatId.includes('_')) ? targetChatId.split('_').sort().join('_') : targetChatId);

      const isReaderPartner = eventReader && partnerVariants.some(pv => String(pv).toLowerCase() === String(eventReader).toLowerCase());
      const isTargetMe = otherId && myVars.has(String(otherId));

      const isMatch = Boolean(
        isReaderPartner ||
        isTargetMe ||
        !targetChatId ||
        targetChatId === chatId ||
        isMatchingConversation(targetChatId, canonicalChatId || targetCanonical) ||
        (targetCanonical && targetCanonical === currentCanonical) ||
        (targetChatId && (targetChatId === activeChat?.id || targetChatId === activeChat?._id || targetChatId === activeChat?.username)) ||
        (activeChat?.id && targetChatId && targetChatId.includes(activeChat.id)) ||
        (activeChat?._id && targetChatId && targetChatId.includes(String(activeChat._id))) ||
        (activeChat?.username && targetChatId && targetChatId.toLowerCase().includes(String(activeChat.username).toLowerCase())) ||
        (chatId && targetChatId && (String(chatId).replace(/_/g, '') === String(targetChatId).replace(/_/g, '')))
      );

      if (isMatch) {
        setMessages(prev => {
          let changed = false;
          const hasExplicitIds = Array.isArray(messageIds) && messageIds.length > 0;
          const next = prev.map(m => {
            if (myVars.has(String(m.senderId)) && m.status !== 'read') {
              const isExplicitId = hasExplicitIds && (
                messageIds.includes(m.id) ||
                (m._id && messageIds.includes(m._id)) ||
                (m.clientTempId && messageIds.includes(m.clientTempId))
              );
              if (!hasExplicitIds || isExplicitId) {
                changed = true;
                return { ...m, status: 'read' };
              }
            }
            return m;
          });
          if (changed) {
            setCachedMessages(chatId, next);
            if (currentCanonical && currentCanonical !== chatId) {
              setCachedMessages(currentCanonical, next);
            }
          }
          return changed ? next : prev;
        });
        const hasExplicitIds = Array.isArray(messageIds) && messageIds.length > 0;
        if (!hasExplicitIds) {
          markAllCachedMessagesRead(chatId, user?.id);
          if (currentCanonical && currentCanonical !== chatId) {
            markAllCachedMessagesRead(currentCanonical, user?.id);
          }
        }
        updateRecentChatSnippet(user?.id, chatId, { status: 'read' }, activeChat);
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
    };

    const handleMessageDeliveredUpdate = ({ messageId, clientTempId, chatId: incomingChatId, canonicalChatId, status }) => {
      if (!isMatchingConversation(incomingChatId, canonicalChatId)) return;

      setMessages(prev => {
        let changed = false;
        const next = prev.map(m => {
          const isMatch = Boolean(
            (messageId && (m.id === messageId || m._id === messageId || m.clientTempId === messageId)) ||
            (clientTempId && (m.clientTempId === clientTempId || m.id === clientTempId))
          );
          if (isMatch) {
            changed = true;
            return {
              ...m,
              id: (messageId && !m.id.startsWith('msg_') ? messageId : m.id),
              status: resolveNextMessageStatus(m.status, status || 'delivered')
            };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
        }
        return changed ? next : prev;
      });
      if (messageId) updateCachedMessageStatus(chatId, messageId, { status: status || 'delivered' });
      if (clientTempId) updateCachedMessageStatus(chatId, clientTempId, { status: status || 'delivered' });
      updateRecentChatSnippet(user?.id, chatId, { status: status || 'delivered' }, activeChat);
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    };

    const handleMessagesDelivered = ({ messageIds, clientTempIds, chatId: incomingChatId, canonicalChatId, status, senderId }) => {
      if (!isMatchingConversation(incomingChatId, canonicalChatId)) return;

      const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
      const idSet = Array.isArray(messageIds) && messageIds.length > 0 ? new Set(messageIds.map(String)) : null;
      const tempIdSet = Array.isArray(clientTempIds) && clientTempIds.length > 0 ? new Set(clientTempIds.map(String)) : null;

      setMessages(prev => {
        let changed = false;
        const next = prev.map(m => {
          const isTarget = !idSet ||
            idSet.has(String(m.id)) ||
            (m._id && idSet.has(String(m._id))) ||
            (m.clientTempId && idSet.has(String(m.clientTempId))) ||
            (m.clientTempId && tempIdSet && tempIdSet.has(String(m.clientTempId)));
          if ((isTarget || myVars.has(String(m.senderId))) && m.status !== 'read') {
            changed = true;
            return { ...m, status: resolveNextMessageStatus(m.status, status || 'delivered') };
          }
          return m;
        });
        if (changed) {
          setCachedMessages(chatId, next);
        }
        return changed ? next : prev;
      });
      if (idSet) {
        idSet.forEach(mId => updateCachedMessageStatus(chatId, mId, { status: status || 'delivered' }));
      }
      if (tempIdSet) {
        tempIdSet.forEach(tId => updateCachedMessageStatus(chatId, tId, { status: status || 'delivered' }));
      }
      if (!idSet && !tempIdSet) {
        markAllCachedMessagesDelivered(chatId, user?.id);
      }
      updateRecentChatSnippet(user?.id, chatId, { status: status || 'delivered' }, activeChat);
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    };

    const handleChatSettingUpdated = (setting) => {
      if (setting && (setting.chatId === chatId || (chatId && setting.chatId === chatId.split('_').sort().join('_')))) {
        setChatSetting(prev => ({ ...prev, ...setting }));
      }
    };

    const handleChatNicknameUpdated = (payload) => {
      if (!payload) return;
      const targetChat = payload.chatId;
      const currentCanonical = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
      if (targetChat === chatId || targetChat === currentCanonical || payload.originalChatId === chatId) {
        setChatSetting(prev => ({
          ...prev,
          nicknames: (payload.nicknames && typeof payload.nicknames === 'object') ? payload.nicknames : {}
        }));
      }
    };

    const handleChatVanishModeUpdated = (payload) => {
      if (!payload) return;
      const targetChat = payload.chatId;
      const currentCanonical = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
      if (targetChat === chatId || targetChat === currentCanonical || payload.originalChatId === chatId) {
        const mode = Boolean(payload.vanishMode);
        setIsVanishMode(mode);
        isVanishModeRef.current = mode;
        setChatSetting(prev => ({ ...prev, vanishMode: mode }));
      }
    };

    const handleVanishMessagesEvaporated = (payload) => {
      if (!payload) return;
      const targetChat = payload.chatId;
      const currentCanonical = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
      if (targetChat === chatId || targetChat === currentCanonical) {
        const deletedIds = payload.deletedMessageIds || [];
        setMessages(prev => {
          const filtered = prev.filter(m => !deletedIds.includes(m.id) && !deletedIds.includes(m._id) && !m.isVanish);
          setCachedMessages(chatId, filtered);
          if (currentCanonical && currentCanonical !== chatId) {
            setCachedMessages(currentCanonical, filtered);
          }
          return filtered;
        });
      }
    };

    const handleMessageBlocked = ({ reason }) => {
      alert(reason || 'Message blocked: Communication not allowed.');
    };

    // NOTE: SocketContext is the single source of truth for incoming durable messages;
    // it decrypts and persists to IndexedDB before dispatching pulsechat_new_message below.
    socket.on('poll_updated', handlePollUpdate);
    socket.on('poll_edited', handlePollEdit);
    const handleMessageEdited = async (data) => {
      if (!data || !data.messageId) return;
      const incomingChat = data.chatId || data.canonicalChatId;
      if (incomingChat && !matchesConversation(data.chatId, data.canonicalChatId, { isGroup, activeChatId, activeChat, currentUserId: user?.id, user, chatId, partnerId: activeChat?.id })) {
        return;
      }
      const targetId = String(data.messageId).trim();
      const tempMatchId = data.clientTempId ? String(data.clientTempId).trim() : '';
      const myIds = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));

      let decryptedContent = data.content;
      let wasDecrypted = !data.isEncrypted;
      if (data.isEncrypted && data.envelope) {
        try {
          const identity = myIdentityRef.current || (user?.id && token ? await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL) : null);
          if (identity && !myIdentityRef.current) myIdentityRef.current = identity;
          if (identity?.keyPair?.privateKey) {
            const dec = await decryptMessageIfNeeded(
              { id: targetId, isEncrypted: true, envelope: data.envelope, content: data.content, chatId: incomingChat || chatId },
              identity.keyPair.privateKey,
              identity.deviceId
            );
            if (dec && typeof dec.content === 'string' && dec._decrypted) {
              decryptedContent = dec.content;
              wasDecrypted = true;
            }
          }
        } catch (_) {}
      }

      const editedAtVal = data.editedAt || new Date().toISOString();
      setMessages(prev => {
        let updatedLatest = null;
        const next = prev.map((m, idx) => {
          const isMatch = Boolean(
            (m.id && String(m.id).trim() === targetId) ||
            (m._id && String(m._id).trim() === targetId) ||
            (tempMatchId && m.clientTempId && String(m.clientTempId).trim() === tempMatchId)
          );
          if (!isMatch) return m;
          const isMine = m.senderId && myIds.has(String(m.senderId));
          const preservedMinePlaintext = !wasDecrypted && isMine && m._decrypted && m.content && m.content !== '[Encrypted Message]';
          const nextMsg = {
            ...m,
            content: preservedMinePlaintext ? m.content : decryptedContent,
            isEncrypted: Boolean(data.isEncrypted),
            envelope: data.envelope || null,
            isEdited: true,
            editedAt: editedAtVal,
            ...((wasDecrypted || preservedMinePlaintext) ? { _decrypted: true } : {})
          };
          if (idx === prev.length - 1) updatedLatest = nextMsg;
          return nextMsg;
        });
        setCachedMessages(chatId, next);
        if (updatedLatest && user?.id) {
          updateRecentChatSnippet(user.id, chatId, updatedLatest, { ...activeChat, avatar: chatAvatar || activeChat?.avatar });
          window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
        }
        return next;
      });

      updateCachedMessageStatus(chatId, targetId, {
        ...(wasDecrypted ? { content: decryptedContent, _decrypted: true } : {}),
        isEncrypted: Boolean(data.isEncrypted),
        envelope: data.envelope || null,
        isEdited: true,
        editedAt: editedAtVal
      });
    };

    socket.on('message_deleted', handleMessageDeleted);
    socket.on('message_edited', handleMessageEdited);
    socket.on('message_read_update', handleReadUpdate);
    socket.on('chat_read_update', handleChatReadUpdate);
    socket.on('message_delivered_update', handleMessageDeliveredUpdate);
    socket.on('messages_delivered', handleMessagesDelivered);
    socket.on('reaction_updated', handleReactionUpdated);
    socket.on('message_restored', handleMessageRestored);
    socket.on('view_once_updated', handleViewOnceUpdated);
    socket.on('chat_cleared', handleChatCleared);
    socket.on('chat_restored', handleChatRestored);
    const handleGroupUpdated = (data) => {
      if (!data) return;
      if (isGroup && (data.id === activeChat?.id || data._id === activeChat?.id)) {
        if (data.name) {
          activeChat.displayName = data.name;
          activeChat.name = data.name;
        }
        if (data.avatar) {
          activeChat.avatar = data.avatar;
          setChatAvatar(data.avatar);
        }
      }
    };

    socket.on('multiple_messages_deleted', handleMultipleDeleted);
    socket.on('multiple_messages_restored', handleMultipleRestored);
    socket.on('chat_setting_updated', handleChatSettingUpdated);
    socket.on('chat_nickname_updated', handleChatNicknameUpdated);
    socket.on('chat_vanish_mode_updated', handleChatVanishModeUpdated);
    socket.on('vanish_messages_evaporated', handleVanishMessagesEvaporated);
    socket.on('message_blocked', handleMessageBlocked);
    socket.on('group_updated', handleGroupUpdated);

    const handleFogBurned = ({ messageId }) => {
      if (!messageId) return;
      try {
        localStorage.setItem(`pulse_fog_burned_${messageId}`, 'true');
      } catch (e) {}
      setMessages(prev => {
        const next = prev.filter(m => m.id !== messageId && m._id !== messageId && m.clientTempId !== messageId);
        setCachedMessages(chatId, next);
        return next;
      });
      removeCachedMessages(chatId, [messageId], user?.id);
      deleteMessagesFromLocalDb([messageId]);
    };
    const handleFogRevealed = ({ messageId }) => {
      if (!messageId) return;
      setMessages(prev => {
        const updated = prev.map(m => {
          if (m.id === messageId || m._id === messageId || m.clientTempId === messageId) {
            return { ...m, fogSnapStatus: 'revealed', status: 'read' };
          }
          return m;
        });
        setCachedMessages(chatId, updated);
        return updated;
      });
      updateCachedMessageStatus(chatId, messageId, { fogSnapStatus: 'revealed', status: 'read' });
    };
    socket.on('fog_snap_burned', handleFogBurned);
    socket.on('fog_snap_revealed', handleFogRevealed);

    const handleWindowFogBurned = (e) => {
      if (e.detail?.messageId) {
        handleFogBurned({ messageId: e.detail.messageId });
      }
    };
    window.addEventListener('pulsechat_fog_snap_burned', handleWindowFogBurned);

    const handleGroupWindowEvent = (e) => {
      if (e.detail?.groupId && e.detail?.updates) {
        if (isGroup && (activeChat?.id === e.detail.groupId || activeChat?._id === e.detail.groupId)) {
          if (e.detail.updates.name) {
            activeChat.displayName = e.detail.updates.name;
            activeChat.name = e.detail.updates.name;
          }
          if (e.detail.updates.avatar) {
            activeChat.avatar = e.detail.updates.avatar;
            setChatAvatar(e.detail.updates.avatar);
          }
        }
      }
    };
    const handleLocalNewMessage = (e) => {
      if (e.detail) {
        handleNewMessage(e.detail);
      }
    };
    window.addEventListener('pulsechat_new_message', handleLocalNewMessage);

    const handleLocalChatCleared = (e) => {
      if (e?.detail) handleChatCleared(e.detail);
    };
    window.addEventListener('pulsechat_chat_cleared', handleLocalChatCleared);

    return () => {
      window.removeEventListener('pulsechat_new_message', handleLocalNewMessage);
      window.removeEventListener('pulsechat_chat_cleared', handleLocalChatCleared);
      socket.off('poll_updated', handlePollUpdate);
      socket.off('poll_edited', handlePollEdit);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('message_edited', handleMessageEdited);
      socket.off('message_read_update', handleReadUpdate);
      socket.off('chat_read_update', handleChatReadUpdate);
      socket.off('message_delivered_update', handleMessageDeliveredUpdate);
      socket.off('messages_delivered', handleMessagesDelivered);
      socket.off('reaction_updated', handleReactionUpdated);
      socket.off('message_restored', handleMessageRestored);
      socket.off('view_once_updated', handleViewOnceUpdated);
      socket.off('chat_cleared', handleChatCleared);
      socket.off('chat_restored', handleChatRestored);
      socket.off('multiple_messages_deleted', handleMultipleDeleted);
      socket.off('multiple_messages_restored', handleMultipleRestored);
      socket.off('chat_setting_updated', handleChatSettingUpdated);
      socket.off('chat_nickname_updated', handleChatNicknameUpdated);
      socket.off('chat_vanish_mode_updated', handleChatVanishModeUpdated);
      socket.off('vanish_messages_evaporated', handleVanishMessagesEvaporated);
      socket.off('message_blocked', handleMessageBlocked);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('fog_snap_burned', handleFogBurned);
      socket.off('fog_snap_revealed', handleFogRevealed);
      socket.off('vanish_messages_evaporated', handleVanishMessagesEvaporated);
      socket.off('message_blocked', handleMessageBlocked);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('fog_snap_burned', handleFogBurned);
      window.removeEventListener('pulsechat_fog_snap_burned', handleWindowFogBurned);
      window.removeEventListener('pulsechat_group_updated', handleGroupWindowEvent);
      window.removeEventListener('pulsechat_optimistic_reaction', handleOptimisticReaction);
    };
  }, [socket, chatId, user.id, token, isGroup, activeChat]);

  const [undoMessageId, setUndoMessageId] = useState(null);

  const handleUndoDelete = () => {
    if (undoMessageId && socket) {
      socket.emit('restore_message', { messageId: undoMessageId, chatId });
      setUndoMessageId(null);
    }
  };

  const handleTriggerUndoToast = useCallback((msgId) => {
    setUndoMessageId(msgId);
    setTimeout(() => {
      setUndoMessageId(prev => (prev === msgId ? null : prev));
    }, 6000);
  }, []);

  // Seamless scroll anchoring when older messages are loaded at top (Zero Layout Shift / Jump)
  useLayoutEffect(() => {
    if (scrollPositionRef.current.isPrepending && chatContainerRef.current) {
      const { prevScrollHeight, prevScrollTop } = scrollPositionRef.current;
      const currentScrollHeight = chatContainerRef.current.scrollHeight;
      const diff = currentScrollHeight - prevScrollHeight;
      if (diff > 0) {
        const prevBehavior = chatContainerRef.current.style.scrollBehavior;
        chatContainerRef.current.style.scrollBehavior = 'auto';
        chatContainerRef.current.scrollTop = prevScrollTop + diff;
        chatContainerRef.current.style.scrollBehavior = prevBehavior;

        // Microtask affirmation in case dynamic elements settle in the next layout pass
        requestAnimationFrame(() => {
          if (chatContainerRef.current) {
            const recheckDiff = chatContainerRef.current.scrollHeight - prevScrollHeight;
            if (recheckDiff > 0 && Math.abs(chatContainerRef.current.scrollTop - (prevScrollTop + recheckDiff)) > 2) {
              chatContainerRef.current.scrollTop = prevScrollTop + recheckDiff;
            }
          }
        });
      }
      scrollPositionRef.current.isPrepending = false;
    }
  }, [messages]);

  // Scroll to bottom handler — opens chat at the latest message (WhatsApp style)
  useEffect(() => {
    if (messages.length === 0) return;

    // Older messages were prepended at top -> do NOT scroll to bottom!
    if (scrollPositionRef.current.isPrepending) return;

    const lastMsg = messages[messages.length - 1];
    const lastMsgId = lastMsg?.id || lastMsg?._id || lastMsg?.clientTempId;
    const prevLastId = lastRenderedLastMsgIdRef.current;

    // 1. Initial Load / Chat Open: Always jump to the latest message at the very bottom
    if (isInitialLoad.current) {
      scrollToBottom('instant');
      const t1 = setTimeout(() => scrollToBottom('instant'), 50);
      const t2 = setTimeout(() => scrollToBottom('instant'), 150);
      const t3 = setTimeout(() => {
        scrollToBottom('instant');
        isInitialLoad.current = false;
      }, 350);
      lastRenderedLastMsgIdRef.current = lastMsgId;
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
    }

    const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
    const isSentByMe = Boolean(
      (lastMsg.senderId && myVars.has(String(lastMsg.senderId))) ||
      (typeof lastMsg.id === 'string' && (lastMsg.id.startsWith('temp_') || lastMsg.id.startsWith('sched_')))
    );

    // 2. User sent a message: ALWAYS smoothly scroll to bottom and keep visible above input bar!
    if (isSentByMe) {
      lastRenderedLastMsgIdRef.current = lastMsgId;
      setShowScrollBottom(false);
      showScrollBottomRef.current = false;
      isPinnedToBottomRef.current = true;
      scrollToBottom('smooth');
      const t1 = setTimeout(() => scrollToBottom('smooth'), 50);
      const t2 = setTimeout(() => scrollToBottom('smooth'), 150);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }

    // 3. New message arrived from partner:
    const isGenuinelyNew = lastMsgId && lastMsgId !== prevLastId;
    if (isPinnedToBottomRef.current || isGenuinelyNew) {
      lastRenderedLastMsgIdRef.current = lastMsgId;
      setShowScrollBottom(false);
      showScrollBottomRef.current = false;
      scrollToBottom('smooth');
      const t = setTimeout(() => scrollToBottom('smooth'), 50);
      return () => clearTimeout(t);
    }
  }, [messages, chatId, user?.id, user?._id, user?.username, scrollToBottom]);

  // Clear Chat Undo Timer
  useEffect(() => {
    let timer;
    if (clearedUndoSecs > 0) {
      timer = setInterval(() => {
        setClearedUndoSecs(prev => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [clearedUndoSecs]);

  // Multi-Delete Undo Timer
  useEffect(() => {
    let timer;
    if (multiDeleteUndoSecs > 0) {
      timer = setInterval(() => {
        setMultiDeleteUndoSecs(prev => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [multiDeleteUndoSecs]);

  // Clear Entire Current Chat
  const handleClearCurrentChat = async () => {
    if (!messages || messages.length === 0) return;
    const chatTitle = activeChat?.displayName || activeChat?.name || 'this chat';
    if (!window.confirm(`Clear all messages in "${chatTitle}"?`)) return;

    const backup = [...messages];
    setClearedBackup(backup);
    setClearedUndoSecs(8);

    setMessages([]);
    clearCachedMessages(chatId);
    updateRecentChatSnippet(user?.id, chatId, null, activeChat);
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

    if (socket) {
      socket.emit('clear_chat', { chatId });
    }

    try {
      fetch(`${BACKEND_URL}/api/messages/clear/${chatId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => {});
    } catch (e) {}
  };

  const handleUndoClearChat = () => {
    if (clearedBackup.length > 0 && socket) {
      socket.emit('restore_chat_messages', { chatId, messages: clearedBackup });
      setMessages(clearedBackup);
      setClearedBackup([]);
      setClearedUndoSecs(0);
    }
  };

  // WhatsApp-Style Client-Side Chat Export (Zero Server Bandwidth)
  const handleExportChat = useCallback(async () => {
    try {
      const chatTitle = activeChat?.displayName || activeChat?.name || activeChat?.username || 'Chat';
      const result = await exportChatTranscript({
        chatId,
        chatTitle,
        currentUserId: user?.id || user?._id,
        currentUserName: user?.displayName || user?.username,
        fallbackMessages: messages || []
      });
      if (result?.success) {
        if (!result.cancelled) {
          setActionToast(`Exported ${result.count} messages (${result.filename}) 📤`);
          setTimeout(() => setActionToast(''), 3000);
        }
      } else {
        setActionToast('Export completed.');
        setTimeout(() => setActionToast(''), 2500);
      }
    } catch (err) {
      console.warn('handleExportChat error:', err);
      setActionToast('Unable to export chat.');
      setTimeout(() => setActionToast(''), 2500);
    }
  }, [activeChat, chatId, messages, user]);

  // Multi-Select Message Operations
  const handleToggleSelectMsg = useCallback((msgId) => {
    setSelectedMsgIds(prev =>
      prev.includes(msgId) ? prev.filter(id => id !== msgId) : [...prev, msgId]
    );
  }, []);

  const handleDeleteSelectedMessages = () => {
    if (selectedMsgIds.length === 0) return;

    const idsToDelete = selectedMsgIds
      .filter(id => id && String(id).trim().length > 0 && String(id) !== 'undefined' && String(id) !== 'null')
      .map(id => String(id).trim());
    if (idsToDelete.length === 0) return;

    setMultiDeleteBackupIds(idsToDelete);
    setMultiDeleteUndoSecs(8);

    if (socket) {
      socket.emit('delete_multiple_messages', { messageIds: idsToDelete, chatId });
    }
    const idSet = new Set(idsToDelete);
    setMessages(prev => {
      const next = prev.map(m => {
        const isMatch = Boolean(
          (m.id && idSet.has(String(m.id).trim())) ||
          (m._id && idSet.has(String(m._id).trim())) ||
          (m.clientTempId && idSet.has(String(m.clientTempId).trim()))
        );
        return isMatch ? { ...m, type: 'deleted', content: 'This message was deleted', mediaUrl: null, audioUrl: null, pollData: null } : m;
      });
      setCachedMessages(chatId, next);
      return next;
    });
    markCachedMessagesDeleted(chatId, idsToDelete);
    setSelectedMsgIds([]);
    setIsMultiSelectMode(false);
  };

  const handleUndoMultiDelete = () => {
    if (multiDeleteBackupIds.length > 0 && socket) {
      socket.emit('restore_multiple_messages', { messageIds: multiDeleteBackupIds, chatId });
      setMultiDeleteBackupIds([]);
      setMultiDeleteUndoSecs(0);
    }
  };

  const handleLoadOlderMessages = async () => {
    if (isLoadingOlderRef.current || messages.length === 0) return;

    // 0ms Predictive Hydration: If RAM buffer is pre-warmed, prepend instantly without any network wait or spinner!
    if (prewarmedOlderBufferRef.current.length > 0 && chatContainerRef.current) {
      const buffered = [...prewarmedOlderBufferRef.current];
      prewarmedOlderBufferRef.current = [];

      // Synchronously capture scroll metrics in the exact same render frame
      scrollPositionRef.current = {
        prevScrollHeight: chatContainerRef.current.scrollHeight,
        prevScrollTop: chatContainerRef.current.scrollTop,
        isPrepending: true
      };

      setMessages(prev => {
        const currentIds = new Set(prev.map(m => m.clientTempId || m.id));
        const newOldMsgs = buffered.filter(m => !currentIds.has(m.clientTempId || m.id));
        if (newOldMsgs.length === 0) {
          scrollPositionRef.current.isPrepending = false;
          return prev;
        }
        return [...newOldMsgs, ...prev];
      });

      // Silently replenish the RAM buffer with the next batch in background
      const oldestOfBatch = buffered[0];
      if (oldestOfBatch?.timestamp) {
        prefetchOlderMessagesIntoRam(chatId, oldestOfBatch.timestamp);
      }
      return;
    }

    const oldestMsg = messages.find(m => m.timestamp && !m.id?.startsWith('temp_'));
    if (!oldestMsg || !oldestMsg.timestamp) return;

    isLoadingOlderRef.current = true;

    try {
      // 1. WhatsApp Local-First check: Try IndexedDB first on device SSD (0ms, 0 bytes network!)
      const localOlder = await getCachedMessagesFromLocalDb(chatId, 100, oldestMsg.timestamp);
      if (Array.isArray(localOlder) && localOlder.length > 0) {
        const deletedForMe = getDeletedForMeIds(user?.id);
        const validMsgs = localOlder
          .filter(m => !deletedForMe.has(String(m.id)) && !deletedForMe.has(String(m._id)))
          .map(sanitizeFogSnapMessage)
          .filter(Boolean);

        if (validMsgs.length > 0 && chatContainerRef.current) {
          // Synchronously capture scroll metrics immediately before state update (eliminates scroll jumping)
          scrollPositionRef.current = {
            prevScrollHeight: chatContainerRef.current.scrollHeight,
            prevScrollTop: chatContainerRef.current.scrollTop,
            isPrepending: true
          };

          setMessages(prev => {
            const currentIds = new Set(prev.map(m => m.clientTempId || m.id));
            const newOldMsgs = validMsgs.filter(m => !currentIds.has(m.clientTempId || m.id));
            if (newOldMsgs.length === 0) {
              scrollPositionRef.current.isPrepending = false;
              return prev;
            }
            return [...newOldMsgs, ...prev];
          });

          if (validMsgs[0]?.timestamp) {
            prefetchOlderMessagesIntoRam(chatId, validMsgs[0].timestamp);
          }
          return;
        }
      }

      // 2. If not found locally in IndexedDB, fetch from server
      if (!token) {
        isLoadingOlderRef.current = false;
        return;
      }
      const isCurGhost = isGhostModeRef.current;
      const res = await fetch(`${BACKEND_URL}/api/messages/${chatId}?limit=100&before=${encodeURIComponent(oldestMsg.timestamp)}${isCurGhost ? '&ghost=true' : ''}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(isCurGhost ? { 'x-ghost-mode': 'true' } : {})
        }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        if (data.length < 50) {
          setHasMoreOlderMessages(false);
          try { localStorage.setItem(`pulsechat_nomore_${chatId}`, 'true'); } catch {}
        } else {
          setHasMoreOlderMessages(true);
        }
        if (data.length > 0) {
          let identity = myIdentityRef.current;
          if (!identity && user?.id && token) {
            try {
              identity = await ensureDeviceIdentityRegistered(user.id, token, BACKEND_URL);
              myIdentityRef.current = identity;
            } catch {}
          }
          const myIdSet = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
          const decryptedData = await Promise.all(
            data.map(async m => {
              const isSentByMe = m?.senderId && myIdSet.has(String(m.senderId));
              if (m?.isEncrypted && m?.envelope && identity?.keyPair?.privateKey && !isSentByMe) {
                return await decryptMessageIfNeeded(m, identity.keyPair.privateKey, identity?.deviceId);
              }
              return m;
            })
          );
          const deletedForMe = getDeletedForMeIds(user?.id);
          const validServer = decryptedData
            .filter(m => !deletedForMe.has(String(m.id)) && !deletedForMe.has(String(m._id)))
            .map(sanitizeFogSnapMessage)
            .filter(Boolean);

          if (chatContainerRef.current) {
            scrollPositionRef.current = {
              prevScrollHeight: chatContainerRef.current.scrollHeight,
              prevScrollTop: chatContainerRef.current.scrollTop,
              isPrepending: true
            };
          }

          setMessages(prev => {
            const currentIds = new Set(prev.map(m => m.clientTempId || m.id));
            const newOldMsgs = validServer.filter(m => !currentIds.has(m.clientTempId || m.id));
            if (newOldMsgs.length === 0) {
              scrollPositionRef.current.isPrepending = false;
              setHasMoreOlderMessages(false);
              try { localStorage.setItem(`pulsechat_nomore_${chatId}`, 'true'); } catch {}
              return prev;
            }
            const merged = [...newOldMsgs, ...prev];
            setCachedMessages(chatId, merged);
            return merged;
          });

          if (validServer[0]?.timestamp) {
            prefetchOlderMessagesIntoRam(chatId, validServer[0].timestamp);
          }
        } else {
          scrollPositionRef.current.isPrepending = false;
          setHasMoreOlderMessages(false);
          try { localStorage.setItem(`pulsechat_nomore_${chatId}`, 'true'); } catch {}
        }
      } else {
        scrollPositionRef.current.isPrepending = false;
      }
    } catch (err) {
      console.warn('Failed to load older messages:', err);
      scrollPositionRef.current.isPrepending = false;
    } finally {
      isLoadingOlderRef.current = false;
    }
  };

  const handleChatContainerScroll = (e) => {
    const target = e.currentTarget;
    if (!target || scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const scrollHeight = target.scrollHeight;
      const scrollTop = target.scrollTop;
      const clientHeight = target.clientHeight;
      // Scroll Horizon Threshold: Trigger older messages ONLY when user scrolls near the top ceiling (<= 150px)
      if (scrollHeight > clientHeight + 150 && scrollTop <= 150 && hasMoreOlderMessages && !isLoadingOlderRef.current) {
        handleLoadOlderMessages();
      }

      // Track if user has scrolled away from the latest messages (> 50px)
      const distFromBottom = scrollHeight - scrollTop - clientHeight;
      const isScrolledUp = distFromBottom > 50;
      isPinnedToBottomRef.current = !isScrolledUp;
      if (showScrollBottomRef.current !== isScrolledUp) {
        setShowScrollBottom(isScrolledUp);
        showScrollBottomRef.current = isScrolledUp;
      }
      if (!isScrolledUp && newScrolledMessagesCountRef.current > 0) {
        newScrolledMessagesCountRef.current = 0;
        setNewScrolledMessagesCount(0);
        if (socket && chatId && !isGhostModeRef.current) {
          const canonical = getCanonicalChatId(chatId);
          const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
          const unreadMsgs = (messagesRef.current || []).filter(m =>
            m && !myVars.has(String(m.senderId)) && m.status !== 'read' && (!m.isEncrypted || m._decrypted || m.content)
          );
          if (unreadMsgs.length > 0) {
            socket.emit('mark_chat_read', {
              chatId,
              canonicalChatId: canonical,
              userId: user?.id,
              isGhost: false,
              messageIds: unreadMsgs.map(m => m.id)
            });
          }
        }
      }
    });
  };

  const handleSendMessageAck = useCallback((tempId, ack) => {
    // Validate expected success ACK shape: { success: true, message: { id: ... } }
    if (ack && typeof ack === 'object' && ack.success === true && ack.message && typeof ack.message.id === 'string' && ack.message.id.startsWith('msg_')) {
      const serverId = ack.message.id;
      setMessages(prev => prev.map(m => {
        if (m.clientTempId === tempId || m.id === tempId) {
          const nextStatus = resolveNextMessageStatus(m.status, 'sent');
          const updatedMsg = { ...m, id: serverId, status: nextStatus };
          saveMessagesToLocalDb(chatId, [updatedMsg]).catch(() => {});
          return updatedMsg;
        }
        return m;
      }));
      updateCachedMessageStatus(chatId, tempId, { id: serverId, status: 'sent' });
    } else if (ack && typeof ack === 'object' && (ack.error || ack.success === false)) {
      // Definitive server rejection: update ONLY the corresponding message to 'failed'
      const errorReason = ack.message || ack.error || 'Message rejected by server';
      setMessages(prev => prev.map(m => {
        if (m.clientTempId === tempId || m.id === tempId) {
          if (m.status === 'delivered' || m.status === 'read') return m;
          return {
            ...m,
            status: 'failed',
            error: typeof ack.error === 'string' ? ack.error : errorReason,
            errorMessage: errorReason
          };
        }
        return m;
      }));
      updateCachedMessageStatus(chatId, tempId, { status: 'failed', error: ack.error || errorReason });
      setActionToast(errorReason);
      setTimeout(() => setActionToast(''), 4000);
    }
    // Missing ACK, timeout, or unexpected shape leaves the message in current state without false promotion/rejection
  }, [chatId]);

  const dispatchMessage = async (msgContent) => {
    if (!msgContent) return;

    const tempId = 'temp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const isOnlineNow = isDeviceOnline() && socket?.connected;
    const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();

    const replyPayload = replyTo ? {
      id: replyTo.id,
      content: replyTo.content,
      type: replyTo.type,
      senderId: replyTo.senderId,
      senderName: replyTo.senderName || replyTo.senderId
    } : null;

    // 1. Optimistic UI update: message appears INSTANTLY in chat without awaiting network!
    const pendingMsg = {
      ...getSenderPayload(),
      id: tempId,
      tempId,
      clientTempId: tempId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : targetPartnerId,
      isGroup,
      content: msgContent,
      type: 'text',
      status: isOnlineNow ? 'sent' : 'pending',
      timestamp: new Date().toISOString(),
      reactions: {},
      viewedBy: [],
      isEncrypted: false,
      envelope: null,
      replyTo: replyPayload
    };

    setMessages(prev => [...prev, pendingMsg]);
    appendCachedMessage(chatId, pendingMsg);
    saveMessagesToLocalDb(chatId, [pendingMsg]).catch(() => {});

    // 2. Update recent chats snippet in localStorage & dispatch event for sidebar
    updateRecentChatSnippet(user.id, chatId, pendingMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

    // 3. If offline or socket disconnected, save to outbox
    if (!isOnlineNow) {
      addToOutbox(user.id, pendingMsg);
      setReplyTo(null);
      playSound('sent');
      return;
    }

    let isEncrypted = false;
    let envelope = null;

    // E2EE for both 1-on-1 direct messages and Group chats (fail-closed if keys missing)
    const shouldEncryptMsg = !isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId));
    if (shouldEncryptMsg) {
      try {
        const enc = await encryptPayloadForTarget(
          { content: msgContent, type: 'text', replyTo: replyPayload },
          {
            userId: user.id,
            partnerId: targetPartnerId,
            isGroupChat: isGroup,
            groupId: chatId,
            groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
            token,
            backendUrl: BACKEND_URL,
            identityRef: myIdentityRef
          }
        );
        envelope = enc.envelope;
        isEncrypted = true;
      } catch (err) {
        console.error('E2EE message encryption failed:', err);
        const errCode = err.message || 'ENCRYPTION_FAILED';
        setMessages(prev => prev.map(m => (m.clientTempId === tempId || m.id === tempId) ? { ...m, status: 'failed', error: errCode } : m));
        updateCachedMessageStatus(chatId, tempId, 'failed');
        setActionToast(err.toast || '🔒 E2EE encryption failed. Message not sent.');
        setTimeout(() => setActionToast(''), 4000);
        return;
      }

      // Update local message in state with encryption metadata
      setMessages(prev => prev.map(m => (m.clientTempId === tempId || m.id === tempId) ? { ...m, isEncrypted: true, envelope } : m));
    }

    // 4. Online: emit over socket (Zero plaintext to server when isEncrypted is true)
    socket.emit('send_message', {
      ...getSenderPayload(),
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : targetPartnerId,
      isGroup,
      content: isEncrypted ? '' : msgContent,
      type: 'text',
      isEncrypted,
      envelope,
      clientTempId: tempId,
      replyTo: isEncrypted
        ? (pendingMsg.replyTo ? { id: pendingMsg.replyTo.id, type: pendingMsg.replyTo.type, senderId: pendingMsg.replyTo.senderId } : null)
        : pendingMsg.replyTo
    }, (ack) => handleSendMessageAck(tempId, ack));

    setReplyTo(null);
    playSound('sent');
  };

  const myIdVariantsSet = useMemo(
    () => new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String)),
    [user?.id, user?._id, user?.username]
  );

  const handleSendDuoPromptAnswer = useCallback(async ({ dateStr, question, answer }) => {
    if (!answer?.trim() || isGroup || isAnonymousBot) return;
    const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();
    if (!targetPartnerId || !socket?.connected) {
      setActionToast('📡 Connect online to sync your encrypted Duo answer.');
      setTimeout(() => setActionToast(''), 3000);
      return;
    }

    const duoPayload = { dateStr, question, answer: answer.trim() };
    const bubbleText = "✨ Answered today's Daily Duo Question";
    const tempId = 'duo_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);

    try {
      const enc = await encryptPayloadForTarget(
        { content: bubbleText, type: 'text', duoPrompt: duoPayload },
        { userId: user.id, partnerId: targetPartnerId, isGroupChat: false, token, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
      );
      const localMsg = {
        ...getSenderPayload(),
        id: tempId,
        clientTempId: tempId,
        chatId,
        senderId: user.id,
        receiverId: targetPartnerId,
        isGroup: false,
        content: bubbleText,
        duoPrompt: duoPayload,
        type: 'text',
        status: 'sent',
        isEncrypted: true,
        envelope: enc.envelope,
        timestamp: new Date().toISOString(),
        reactions: {}
      };
      setMessages(prev => [...prev, localMsg]);
      appendCachedMessage(chatId, localMsg);
      updateRecentChatSnippet(user.id, chatId, localMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

      socket.emit('send_message', {
        ...getSenderPayload(),
        chatId,
        senderId: user.id,
        receiverId: targetPartnerId,
        isGroup: false,
        content: '',
        type: 'text',
        isEncrypted: true,
        envelope: enc.envelope,
        clientTempId: tempId
      }, (ack) => handleSendMessageAck(tempId, ack));
      playSound('sent');
    } catch (err) {
      setActionToast(err.toast || '🔒 Could not encrypt Duo answer.');
      setTimeout(() => setActionToast(''), 3500);
    }
  }, [activeChat, chatAvatar, chatId, isAnonymousBot, isGroup, socket, token, user?.id]);

  const handleSend3DText = async (textContent, styleType) => {
    if (!textContent || !textContent.trim()) return;

    const trimmed = textContent.trim();
    const tempId = 'temp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const isOnlineNow = isDeviceOnline() && socket?.connected;
    const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();

    // Optimistically update trial flag and sparks in user state
    if (!user?.hasUsed3DTrial) {
      if (typeof updateUserProfile === 'function') {
        updateUserProfile({ ...user, hasUsed3DTrial: true });
      }
    } else {
      const currentSparks = user?.pulseSparks ?? 0;
      if (typeof updateUserProfile === 'function') {
        updateUserProfile({ ...user, pulseSparks: Math.max(0, currentSparks - 10) });
      }
    }

    const replyPayload = replyTo ? {
      id: replyTo.id,
      content: replyTo.content,
      type: replyTo.type,
      senderId: replyTo.senderId,
      senderName: replyTo.senderName || replyTo.senderId
    } : null;

    // 1. Optimistic UI update: message appears INSTANTLY in chat!
    const pendingMsg = {
      ...getSenderPayload(),
      id: tempId,
      tempId,
      clientTempId: tempId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : targetPartnerId,
      isGroup,
      content: trimmed,
      type: '3d_text',
      textStyle: styleType || 'cyber-neon',
      status: isOnlineNow ? 'sent' : 'pending',
      timestamp: new Date().toISOString(),
      reactions: {},
      viewedBy: [],
      isEncrypted: false,
      envelope: null,
      replyTo: replyPayload
    };

    setMessages(prev => [...prev, pendingMsg]);
    appendCachedMessage(chatId, pendingMsg);
    saveMessagesToLocalDb(chatId, [pendingMsg]).catch(() => {});

    updateRecentChatSnippet(user.id, chatId, pendingMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

    if (!isOnlineNow) {
      addToOutbox(user.id, pendingMsg);
      setReplyTo(null);
      playSound('sent');
      return;
    }

    let isEncrypted = false;
    let envelope = null;

    if (!isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId))) {
      try {
        const enc = await encryptPayloadForTarget(
          { content: trimmed, type: '3d_text', textStyle: styleType || 'cyber-neon', replyTo: replyPayload },
          {
            userId: user.id,
            partnerId: targetPartnerId,
            isGroupChat: isGroup,
            groupId: chatId,
            groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
            token,
            backendUrl: BACKEND_URL,
            identityRef: myIdentityRef
          }
        );
        envelope = enc.envelope;
        isEncrypted = true;
      } catch (err) {
        console.error('E2EE 3D text encryption failed:', err);
        const errCode = err.message || 'ENCRYPTION_FAILED';
        setMessages(prev => prev.map(m => (m.clientTempId === tempId || m.id === tempId) ? { ...m, status: 'failed', error: errCode } : m));
        updateCachedMessageStatus(chatId, tempId, 'failed');
        setActionToast(err.toast || '🔒 E2EE encryption failed. Message not sent.');
        setTimeout(() => setActionToast(''), 4000);
        return;
      }

      setMessages(prev => prev.map(m => (m.clientTempId === tempId || m.id === tempId) ? { ...m, isEncrypted: true, envelope } : m));
    }

    socket.emit('send_message', {
      ...getSenderPayload(),
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : targetPartnerId,
      isGroup,
      content: isEncrypted ? '' : trimmed,
      type: '3d_text',
      textStyle: styleType || 'cyber-neon',
      isEncrypted,
      envelope,
      clientTempId: tempId,
      replyTo: isEncrypted
        ? (pendingMsg.replyTo ? { id: pendingMsg.replyTo.id, type: pendingMsg.replyTo.type, senderId: pendingMsg.replyTo.senderId } : null)
        : pendingMsg.replyTo
    }, (ack) => handleSendMessageAck(tempId, ack));

    setReplyTo(null);
    playSound('sent');
  };

  const handleOpenScheduleModal = useCallback((schedText) => {
    setScheduleInitialText(schedText);
    setShowScheduleModal(true);
  }, []);

  const handleStartEditMessage = useCallback((msg) => {
    if (!msg || msg.type !== 'text') return;
    setReplyTo(null);
    setEditingMessage(msg);
    editingMessageRef.current = msg;
    inputCapsuleRef.current?.setText(msg.content || '');
    replyInputRef.current?.focus();
  }, []);

  const handleSubmitEditMessage = useCallback(async (rawText, targetMsg) => {
    const trimmed = String(rawText || '').trim();
    setEditingMessage(null);
    editingMessageRef.current = null;
    if (!trimmed || !targetMsg) return;
    if (trimmed === String(targetMsg.content || '').trim()) return;

    const createdMs = new Date(targetMsg.timestamp || targetMsg.createdAt || 0).getTime();
    if (!createdMs || Date.now() - createdMs > 15 * 60 * 1000) {
      setActionToast('Messages can only be edited within 15 minutes.');
      setTimeout(() => setActionToast(''), 3000);
      return;
    }

    const msgId = targetMsg.id || targetMsg._id || targetMsg.clientTempId;
    if (!msgId) return;
    const editedAt = new Date().toISOString();
    const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();

    let wireContent = trimmed;
    let isEncrypted = false;
    let envelope = null;

    if (!isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId))) {
      try {
        const enc = await encryptPayloadForTarget(
          {
            type: 'text',
            content: trimmed,
            ...(targetMsg.replyTo ? { replyTo: targetMsg.replyTo } : {})
          },
          {
            userId: user.id,
            partnerId: targetPartnerId,
            isGroupChat: isGroup,
            groupId: chatId,
            groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
            token,
            backendUrl: BACKEND_URL,
            identityRef: myIdentityRef
          }
        );
        envelope = enc.envelope;
        isEncrypted = true;
        wireContent = '[Encrypted Message]';
      } catch (e) {
        console.warn('Edit E2EE re-encryption error:', e);
        setActionToast(e.toast || '🔒 Encryption failed. Edit not sent.');
        setTimeout(() => setActionToast(''), 3500);
        return;
      }
    }

    setMessages(prev => {
      let updatedLatest = null;
      const next = prev.map((m, idx) => {
        const isMatch = Boolean(
          (m.id && String(m.id) === String(msgId)) ||
          (m._id && String(m._id) === String(msgId)) ||
          (m.clientTempId && String(m.clientTempId) === String(msgId))
        );
        if (!isMatch) return m;
        const nextMsg = {
          ...m,
          content: trimmed,
          isEdited: true,
          editedAt,
          isEncrypted,
          envelope,
          _decrypted: true
        };
        if (idx === prev.length - 1) updatedLatest = nextMsg;
        return nextMsg;
      });
      setCachedMessages(chatId, next);
      if (updatedLatest && user?.id) {
        updateRecentChatSnippet(user.id, chatId, updatedLatest, { ...activeChat, avatar: chatAvatar || activeChat?.avatar });
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
      return next;
    });

    updateCachedMessageStatus(chatId, msgId, {
      content: trimmed,
      isEdited: true,
      editedAt,
      isEncrypted,
      envelope,
      _decrypted: true
    });

    if (socket && socket.connected) {
      socket.emit('edit_message', {
        messageId: msgId,
        chatId,
        content: wireContent,
        isEncrypted,
        envelope
      }, (ack) => {
        if (ack?.error) {
          setActionToast('Could not save edit on server.');
          setTimeout(() => setActionToast(''), 3000);
        }
      });
    }
  }, [activeChat, isAnonymousBot, isGroup, chatId, user?.id, groupMembersMap, token, chatAvatar, socket]);

  const handleSendText = useCallback((incomingText, forceInstant = false) => {
    if (editingMessageRef.current) {
      handleSubmitEditMessage(incomingText, editingMessageRef.current);
      return;
    }
    const textToSend = typeof incomingText === 'string' ? incomingText : (inputCapsuleRef.current?.getText() || '');
    if (!textToSend || !textToSend.trim()) return;

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (socket && user?.id) {
      socket.emit('typing_stop', { chatId, userId: user.id, receiverId: isGroup ? '' : activeChat?.id });
    }

    // Check emotional trigger words for 3s cooldown using sentiment utility
    if (isEmotionalTriggerMessage(textToSend) && !forceInstant) {
      setCooldownMsg(textToSend);
      setCooldownSecs(3);
      inputCapsuleRef.current?.clear();
      if (replyInputRef.current) {
        replyInputRef.current.focus({ preventScroll: true });
      }
      return;
    }

    dispatchMessage(textToSend);
    inputCapsuleRef.current?.clear();
    if (draftSaveTimeoutRef.current) clearTimeout(draftSaveTimeoutRef.current);
    lastTypingEmitRef.current = 0;
    try {
      if (chatId) localStorage.removeItem(`pulsechat_draft_${chatId}`);
    } catch {}

    // Clean container scroll to bottom without jumping or moving window
    isPinnedToBottomRef.current = true;
    setShowScrollBottom(false);
    showScrollBottomRef.current = false;
    scrollToBottom('smooth');
    requestAnimationFrame(() => scrollToBottom('smooth'));
    setTimeout(() => scrollToBottom('smooth'), 50);
    setTimeout(() => scrollToBottom('smooth'), 150);

    // Keep mobile virtual keyboard open continuously
    if (replyInputRef.current) {
      replyInputRef.current.focus({ preventScroll: true });
    }
  }, [socket, user?.id, chatId, isGroup, activeChat?.id]);

  // Emotional Message Countdown Timer (3s -> auto send)
  useEffect(() => {
    let timer;
    if (cooldownSecs > 0) {
      timer = setInterval(() => {
        setCooldownSecs(prev => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldownSecs]);

  // When cooldown reaches 0, auto-send message so it doesn't get stuck!
  useEffect(() => {
    if (cooldownSecs === 0 && cooldownMsg) {
      dispatchMessage(cooldownMsg);
      setCooldownMsg(null);
    }
  }, [cooldownSecs, cooldownMsg]);

  const sendCooldownNow = () => {
    if (cooldownMsg) {
      dispatchMessage(cooldownMsg);
      setCooldownMsg(null);
      setCooldownSecs(0);
    }
  };

  const cancelCooldown = () => {
    // Cancel karne par text wapas input box mein daal do taaki edit kar sake
    if (cooldownMsg) {
      inputCapsuleRef.current?.setText(cooldownMsg);
    }
    setCooldownSecs(0);
    setCooldownMsg(null);
  };

  const handleSendVoice = useCallback(async (audioUrl, voiceFilter = 'normal') => {
    setShowRecorder(false);
    const tempId = 'temp_voice_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const isOnlineNow = isDeviceOnline() && Boolean(socket?.connected);

    const pendingVoiceMsg = {
      ...getSenderPayload(),
      id: tempId,
      tempId,
      clientTempId: tempId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      audioUrl,
      type: 'voice',
      voiceFilter: voiceFilter !== 'normal' ? voiceFilter : null,
      status: isOnlineNow ? 'sent' : 'pending',
      timestamp: new Date().toISOString(),
      reactions: {},
      replyTo: replyTo ? {
        id: replyTo.id,
        content: replyTo.content,
        type: replyTo.type,
        senderId: replyTo.senderId,
        senderName: replyTo.senderName || replyTo.senderId
      } : null
    };

    setMessages(prev => [...prev, pendingVoiceMsg]);
    appendCachedMessage(chatId, pendingVoiceMsg);
    updateRecentChatSnippet(user.id, chatId, pendingVoiceMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    isPinnedToBottomRef.current = true;
    setShowScrollBottom(false);
    showScrollBottomRef.current = false;
    scrollToBottom('smooth');
    playSound('sent');

    if (!isOnlineNow) {
      addToOutbox(user.id, { ...pendingVoiceMsg, needsUpload: true, audioDataUrl: audioUrl });
      return;
    }

    let finalAudioUrl = audioUrl;
    let mediaKey = null;
    let mediaIv = null;
    let isEncrypted = false;
    let envelope = null;
    const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();

    if (!isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId))) {
      try {
        const { uploadEncryptedMediaDirect } = await import('../../utils/mediaUpload');
        const encRes = await uploadEncryptedMediaDirect(audioUrl, 'pulsechat_voice', token, false);
        finalAudioUrl = encRes.mediaUrl;
        mediaKey = encRes.mediaKey;
        mediaIv = encRes.mediaIv;

        const enc = await encryptPayloadForTarget(
          {
            type: 'voice',
            audioUrl: finalAudioUrl,
            mediaKey,
            mediaIv,
            voiceFilter: voiceFilter !== 'normal' ? voiceFilter : null,
            replyTo: pendingVoiceMsg.replyTo
          },
          {
            userId: user.id,
            partnerId: targetPartnerId,
            isGroupChat: isGroup,
            groupId: chatId,
            groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
            token,
            backendUrl: BACKEND_URL,
            identityRef: myIdentityRef
          }
        );
        envelope = enc.envelope;
        isEncrypted = true;
      } catch (e) {
        console.warn('Voice encryption/upload error:', e);
        const errCode = e.message || 'ENCRYPTION_FAILED';
        setMessages(prev => prev.map(m => (m.clientTempId === tempId || m.id === tempId) ? { ...m, status: 'failed', error: errCode } : m));
        updateCachedMessageStatus(chatId, tempId, 'failed');
        setActionToast(e.toast || '🔒 Voice encryption failed. Message not sent.');
        setTimeout(() => setActionToast(''), 4000);
        return;
      }
    } else if (audioUrl && audioUrl.startsWith('data:')) {
      try {
        finalAudioUrl = await uploadMediaDirect(audioUrl, 'pulsechat_voice', token);
      } catch (e) {
        console.warn('Voice upload direct error:', e);
      }
    }

    socket.emit('send_message', {
      ...getSenderPayload(),
      clientTempId: tempId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : targetPartnerId,
      isGroup,
      audioUrl: finalAudioUrl,
      type: 'voice',
      voiceFilter: voiceFilter !== 'normal' ? voiceFilter : null,
      isEncrypted,
      envelope,
      content: '',
      replyTo: isEncrypted
        ? (pendingVoiceMsg.replyTo ? { id: pendingVoiceMsg.replyTo.id, type: pendingVoiceMsg.replyTo.type, senderId: pendingVoiceMsg.replyTo.senderId } : null)
        : pendingVoiceMsg.replyTo
    });
  }, [chatId, user?.id, activeChat?.id, isGroup, replyTo, socket, token, chatAvatar]);

  const handleCancelRecorder = useCallback(() => {
    setShowRecorder(false);
  }, []);

  const handleSelectChatEmoji = useCallback((emoji) => {
    inputCapsuleRef.current?.insertEmoji(emoji);
  }, []);

  const handleCloseChatEmoji = useCallback(() => {
    setShowEmoji(false);
  }, []);

  const handleCreatePoll = (pollData) => {
    const isPro = Boolean(user?.isPro && (!user?.proExpiresAt || new Date(user.proExpiresAt) > new Date()));
    const sparksBalance = user?.pulseSparks ?? 0;

    if (!isPro && sparksBalance < 5) {
      alert(`⚡ Insufficient Sparks\nCreating a poll requires 5 Sparks.\nYour balance: ${sparksBalance} Sparks.\n\nEarn Sparks via Daily Bonus or Sparks Wallet.`);
      return;
    }

    if (!isPro && updateUserProfile) {
      updateUserProfile({ ...user, pulseSparks: Math.max(0, sparksBalance - 5) });
    }

    socket.emit('send_message', {
      ...getSenderPayload(),
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      type: 'poll',
      pollData
    });
    playSound('sent');
  };

  // Real-time actual presence verification for live interactive features (Game, Whiteboard, Music)
  // Allows friends to play/draw/sync music together even if the partner has stealth indicator on
  const verifyRealPresenceAndProceed = (activityName, onProceed) => {
    if (isGroup) {
      onProceed?.();
      return;
    }

    // 1. If public indicator already confirms online, proceed immediately with 0ms delay!
    if (isOnline) {
      onProceed?.();
      return;
    }

    // 2. If partner hid their indicator (Stealth mode) or socket connected, check real socket presence on server!
    if (socket && socket.connected) {
      socket.emit('check_real_presence', {
        targetUserId: partnerId,
        targetUsername: activeChat?.username,
        targetMongoId: activeChat?._id || activeChat?.id
      }, (res) => {
        if (res && res.isOnline) {
          // User is ACTUALLY online in app (just indicator is hidden) -> START ACTIVITY!
          onProceed?.();
        } else {
          // Genuinely not in app / offline
          const name = activeChat?.displayName || activeChat?.username || 'User';
          const msg = `${name} is currently offline`;
          setActionToast(msg);
          setTimeout(() => setActionToast(''), 3000);
        }
      });
      return;
    }

    // 3. Fallback if disconnected
    const name = activeChat?.displayName || activeChat?.username || 'User';
    const msg = `${name} is currently offline`;
    setActionToast(msg);
    setTimeout(() => setActionToast(''), 3000);
  };

  const checkCanOpenActivity = (activityName) => {
    const isDeviceConn = isDeviceOnline() && socket?.connected;
    if (!isDeviceConn) {
      alert("⚠️ Live match requires an active internet connection! To play games offline, open the Games Zone from the sidebar.");
      return false;
    }
    if (!isGroup && !isOnline) {
      alert(`⚠️ ${activeChat?.displayName || 'Partner'} is currently offline! Live chat games require both players to be online together. To play offline vs AI or Pass & Play, open the Games Zone.`);
      return false;
    }
    return true;
  };

  const launchArrowGame = () => {
    if (!checkCanOpenActivity('Arrow Battle')) return;
    setShowAppsFolderModal(false);
    setShowArrowGameModal(true);
    if (socket && chatId) {
      socket.emit('request_open_arrow_game', {
        chatId,
        senderId: user?.id,
        senderName: user?.displayName || user?.username,
        receiverId: isGroup ? '' : (activeChat?.id || activeChat?._id)
      });
    }
  };

  const handleOpenArrowGame = () => {
    if (!checkCanOpenActivity('Arrow Battle')) return;
    verifyRealPresenceAndProceed('Game (Arrow Battle)', () => {
      const isUserPro = Boolean(user?.isPro && (!user?.proExpiresAt || new Date(user.proExpiresAt) > new Date()));

      if (isUserPro) {
        launchArrowGame();
        return;
      }

      setShowAppsFolderModal(false);
      setSparksPromptConfig({
        featureKey: 'chat_game',
        featureName: 'Arrow Battle Arena',
        sparksCost: 5,
        icon: '🎯',
        description: '👑 VIP Chat Game: Free with Pulse Pro, or unlock this session for 5 Sparks ⚡!',
        onSuccess: () => launchArrowGame()
      });
    });
  };

  const launchTicTacToe = () => {
    if (!checkCanOpenActivity('Tic-Tac-Toe')) return;
    setShowAppsFolderModal(false);
    setTictactoeHostId(user?.id);
    setShowTicTacToeModal(true);
    if (socket && chatId) {
      socket.emit('request_open_tictactoe', {
        chatId,
        senderId: user?.id,
        senderName: user?.displayName || user?.username,
        receiverId: isGroup ? '' : (activeChat?.id || activeChat?._id)
      });
    }
  };

  const handleOpenTicTacToe = () => {
    if (!checkCanOpenActivity('Tic-Tac-Toe')) return;
    verifyRealPresenceAndProceed('Game (Tic-Tac-Toe)', () => {
      const isUserPro = Boolean(user?.isPro && (!user?.proExpiresAt || new Date(user.proExpiresAt) > new Date()));

      if (isUserPro) {
        launchTicTacToe();
        return;
      }

      setShowAppsFolderModal(false);
      setSparksPromptConfig({
        featureKey: 'chat_game',
        featureName: 'Tic-Tac-Toe Arena',
        sparksCost: 5,
        icon: '❌⭕',
        description: '👑 VIP Chat Game: Free with Pulse Pro, or unlock this session for 5 Sparks ⚡!',
        onSuccess: () => launchTicTacToe()
      });
    });
  };

  const launchChess = () => {
    if (!checkCanOpenActivity('Chess')) return;
    setShowAppsFolderModal(false);
    setShowChessModal(true);
    if (socket && chatId) {
      socket.emit('request_open_chess', {
        chatId,
        senderId: user?.id,
        senderName: user?.displayName || user?.username,
        receiverId: isGroup ? '' : (activeChat?.id || activeChat?._id)
      });
    }
  };

  const handleOpenChess = () => {
    if (!checkCanOpenActivity('Chess')) return;
    verifyRealPresenceAndProceed('Game (3D Chess)', () => {
      const isUserPro = Boolean(user?.isPro && (!user?.proExpiresAt || new Date(user.proExpiresAt) > new Date()));

      if (isUserPro) {
        launchChess();
        return;
      }

      setShowAppsFolderModal(false);
      setSparksPromptConfig({
        featureKey: 'chat_game',
        featureName: '3D Chess 1v1',
        sparksCost: 5,
        icon: '♟️',
        description: '👑 VIP Chat Game: Free with Pulse Pro, or unlock this session for 5 Sparks ⚡!',
        onSuccess: () => launchChess()
      });
    });
  };

  const handleOpenWhiteboard = () => {
    verifyRealPresenceAndProceed('Live Drawboard', () => {
      setShowAppsFolderModal(false);
      setShowMoreMenu(false);
      setWhiteboardInitialImage(null);
      setWhiteboardInitialData(null);
      setShowWhiteboard(true);
      if (socket && chatId) {
        socket.emit('request_open_whiteboard', {
          chatId,
          senderId: user?.id,
          senderName: user?.displayName || user?.username,
          receiverId: isGroup ? '' : (activeChat?.id || activeChat?._id)
        });
      }
    });
  };

  const handleOpenMusic = () => {
    verifyRealPresenceAndProceed('Music', () => {
      setShowAppsFolderModal(false);
      if (!user?.isPro) {
        setProModalTab('pro');
        setShowProModal(true);
        return;
      }
      // Open music picker only on sender's own screen; partner will not get popup
      setShowChatMusicPicker(true);
    });
  };

  const handleOpenWhiteboardForEdit = useCallback((drawingUrl, whiteboardData) => {
    setWhiteboardInitialImage(drawingUrl);
    setWhiteboardInitialData(whiteboardData || null);
    setShowWhiteboard(true);
  }, []);

  const handleSendDrawing = async (mediaUrl) => {
    setShowWhiteboard(false);
    const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();
    const fileName = `pulsechat_drawing_${Date.now()}.png`;
    let finalMediaUrl = mediaUrl;
    let mediaKey = null;
    let mediaIv = null;
    let isEncrypted = false;
    let envelope = null;

    if (!isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId))) {
      try {
        const encRes = await uploadEncryptedMediaDirect(mediaUrl, 'pulsechat_drawings', token, false);
        finalMediaUrl = encRes.mediaUrl;
        mediaKey = encRes.mediaKey;
        mediaIv = encRes.mediaIv;
        if (encRes.plainBlob) {
          await cacheMediaBlobLocally(finalMediaUrl, encRes.plainBlob, { encrypted: true }).catch(() => {});
        }
        const enc = await encryptPayloadForTarget(
          { type: 'image', content: '🎨 Whiteboard Drawing', mediaUrl: finalMediaUrl, mediaKey, mediaIv, fileName, isDrawing: true },
          {
            userId: user.id,
            partnerId: targetPartnerId,
            isGroupChat: isGroup,
            groupId: chatId,
            groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
            token,
            backendUrl: BACKEND_URL,
            identityRef: myIdentityRef
          }
        );
        envelope = enc.envelope;
        isEncrypted = true;
      } catch (e) {
        console.warn('Drawing E2EE upload/encryption failed:', e);
        setActionToast(e.toast || '🔒 Drawing encryption failed. Not sent.');
        setTimeout(() => setActionToast(''), 3500);
        return;
      }
    } else if (mediaUrl && mediaUrl.startsWith('data:')) {
      try {
        finalMediaUrl = await uploadMediaDirect(mediaUrl, 'pulsechat_drawings', token);
      } catch (e) {
        console.warn('Drawing direct upload error:', e);
      }
    }

    const drawingClientId = 'temp_draw_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const localDrawingMsg = {
      ...getSenderPayload(),
      id: drawingClientId,
      clientTempId: drawingClientId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      mediaUrl: finalMediaUrl,
      mediaKey,
      mediaIv,
      type: 'image',
      content: '🎨 Whiteboard Drawing',
      fileName,
      isDrawing: true,
      isEncrypted,
      envelope,
      status: 'sent',
      timestamp: new Date().toISOString(),
      reactions: {}
    };
    setMessages(prev => [...prev, localDrawingMsg]);
    appendCachedMessage(chatId, localDrawingMsg);

    socket.emit('send_message', {
      ...getSenderPayload(),
      clientTempId: drawingClientId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      mediaUrl: finalMediaUrl,
      type: 'image',
      isEncrypted,
      envelope,
      content: isEncrypted ? '' : '🎨 Whiteboard Drawing',
      fileName: isEncrypted ? null : fileName,
      isDrawing: true
    }, (ack) => handleSendMessageAck(drawingClientId, ack));
    playSound('sent');
    setWhiteboardInitialImage(null);
    setWhiteboardInitialData(null);
  };

  const handleSendMultiPhotos = async (files) => {
    if (!files || files.length === 0) return;

    // Enforce 5MB limit per file
    const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024;
    for (const f of files) {
      if (f.size > MAX_SINGLE_FILE_BYTES) {
        alert(`⚠️ File "${f.name}" exceeds 5MB limit (${(f.size / (1024 * 1024)).toFixed(2)}MB). Maximum allowed size is 5MB per photo.`);
        return;
      }
    }

    // Daily quota check
    const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
    const todayStr = new Date().toISOString().split('T')[0];
    const storageKey = `pulsechat_daily_file_bytes_${user?.id || 'guest'}_${todayStr}`;
    const todayUsed = parseInt(localStorage.getItem(storageKey) || '0', 10);
    const MAX_DAILY_FILE_BYTES = 10 * 1024 * 1024;

    if (todayUsed + totalBytes > MAX_DAILY_FILE_BYTES) {
      const usedMB = (todayUsed / (1024 * 1024)).toFixed(1);
      alert(`⚠️ Daily file sharing limit of 10MB reached! (Used: ${usedMB}MB / 10MB). Cannot send ${files.length} photos (${(totalBytes / (1024 * 1024)).toFixed(2)}MB).`);
      return;
    }
    localStorage.setItem(storageKey, String(todayUsed + totalBytes));

    const currentReplyTo = replyTo;
    setReplyTo(null);

    const localBlobUrls = files.map(f => URL.createObjectURL(f));
    const tempMediaId = 'temp_media_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);

    const optimisticMsg = {
      ...getSenderPayload(),
      id: tempMediaId,
      clientTempId: tempMediaId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      mediaUrls: localBlobUrls,
      mediaUrl: localBlobUrls[0],
      type: 'image_group',
      status: 'uploading',
      isUploading: true,
      timestamp: new Date().toISOString(),
      reactions: {},
      replyTo: currentReplyTo
    };

    const isOnlineNow = isDeviceOnline() && Boolean(socket?.connected);
    if (!isOnlineNow) {
      let persistentUrls = localBlobUrls;
      try {
        persistentUrls = await Promise.all(files.map(async f => {
          try {
            if (f.type?.startsWith('image/')) {
              return await compressImageOnDevice(f, 1280, 0.75);
            }
            return await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result);
              reader.onerror = () => resolve(URL.createObjectURL(f));
              reader.readAsDataURL(f);
            });
          } catch {
            return URL.createObjectURL(f);
          }
        }));
      } catch (e) {
        persistentUrls = localBlobUrls;
      }

      const offlineMsg = {
        ...optimisticMsg,
        mediaUrls: persistentUrls,
        mediaUrl: persistentUrls[0],
        status: 'pending',
        isUploading: false
      };
      setMessages(prev => [...prev, offlineMsg]);
      appendCachedMessage(chatId, offlineMsg);
      addToOutbox(user.id, {
        ...offlineMsg,
        needsUpload: true,
        mediaUrls: persistentUrls
      });
      updateRecentChatSnippet(user.id, chatId, offlineMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      isPinnedToBottomRef.current = true;
      setShowScrollBottom(false);
      showScrollBottomRef.current = false;
      scrollToBottom('smooth');
      playSound('sent');
      return;
    }

    setMessages(prev => [...prev, optimisticMsg]);
    appendCachedMessage(chatId, optimisticMsg);
    updateRecentChatSnippet(user.id, chatId, optimisticMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    isPinnedToBottomRef.current = true;
    setShowScrollBottom(false);
    showScrollBottomRef.current = false;
    scrollToBottom('smooth');
    playSound('sent');

    // Background upload all photos concurrently (E2EE encrypted for both 1-on-1 and Group chats)
    (async () => {
      try {
        const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();
        const shouldEncrypt = !isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId));
        let uploadedUrls = [];
        let mediaItems = null;
        let isEncrypted = false;
        let envelope = null;

        if (shouldEncrypt) {
          // Verify E2EE keys BEFORE uploading any encrypted binary
          let encTarget;
          try {
            encTarget = await resolveEncryptionTarget({
              userId: user.id,
              partnerId: targetPartnerId,
              isGroupChat: isGroup,
              groupId: chatId,
              groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
              token,
              backendUrl: BACKEND_URL,
              identityRef: myIdentityRef
            });
          } catch (keyErr) {
            const errCode = keyErr.message || 'NO_E2EE_KEY';
            setMessages(prev => prev.map(m => m.id === tempMediaId ? { ...m, status: 'failed', error: errCode, isUploading: false } : m));
            updateCachedMessageStatus(chatId, tempMediaId, { status: 'failed', error: errCode, isUploading: false });
            setActionToast(keyErr.toast || '🔒 Waiting for recipient E2EE keys...');
            setTimeout(() => setActionToast(''), 4000);
            return;
          }
          const { peerDevice, identity } = encTarget;

          const encResults = await Promise.all(
            files.map(file => uploadEncryptedMediaDirect(file, 'pulsechat_media', token, false))
          );
          if (!encResults.length || encResults.some(r => !r?.mediaUrl)) {
            throw new Error('MULTI_PHOTO_UPLOAD_FAILED');
          }
          uploadedUrls = encResults.map(r => r.mediaUrl);
          mediaItems = encResults.map(r => ({
            url: r.mediaUrl,
            mediaKey: r.mediaKey,
            mediaIv: r.mediaIv
          }));

          await Promise.all(
            encResults.map((r) => r.plainBlob ? cacheMediaBlobLocally(r.mediaUrl, r.plainBlob, { encrypted: true }) : Promise.resolve())
          ).catch(() => {});

          envelope = await encryptMessageEnvelope(
            {
              type: 'image_group',
              mediaUrls: uploadedUrls,
              mediaUrl: uploadedUrls[0],
              mediaItems,
              replyTo: currentReplyTo
            },
            peerDevice,
            identity?.deviceId,
            peerDevice.deviceId,
            identity?.publicKeyJwk
          );
          isEncrypted = true;
        } else {
          const uploadPromises = files.map(file => uploadMediaDirect(file, 'pulsechat_media', token, false));
          uploadedUrls = await Promise.all(uploadPromises);
          if (!uploadedUrls.length || uploadedUrls.some(u => !u)) {
            throw new Error('MULTI_PHOTO_UPLOAD_FAILED');
          }

          // Persist sender's own photos locally in phone IndexedDB
          await Promise.all(
            uploadedUrls.map((url, idx) => cacheMediaBlobLocally(url, files[idx]))
          ).catch(() => {});
        }

        setMessages(prev => prev.map(m => {
          if (m.id === tempMediaId) {
            const updated = { ...m, mediaUrls: uploadedUrls, mediaUrl: uploadedUrls[0], mediaItems, isEncrypted, envelope, status: 'sent', isUploading: false };
            saveMessagesToLocalDb(chatId, [updated]).catch(() => {});
            return updated;
          }
          return m;
        }));
        updateCachedMessageStatus(chatId, tempMediaId, { mediaUrls: uploadedUrls, mediaUrl: uploadedUrls[0], mediaItems, isEncrypted, envelope, status: 'sent', isUploading: false });

        socket.emit('send_message', {
          ...getSenderPayload(),
          clientTempId: tempMediaId,
          chatId,
          senderId: user.id,
          receiverId: isGroup ? '' : activeChat.id,
          isGroup,
          mediaUrls: uploadedUrls,
          mediaUrl: uploadedUrls[0],
          type: 'image_group',
          isEncrypted,
          envelope,
          content: '',
          replyTo: isEncrypted ? (currentReplyTo ? { id: currentReplyTo.id, type: currentReplyTo.type, senderId: currentReplyTo.senderId } : null) : currentReplyTo
        }, (ack) => handleSendMessageAck(tempMediaId, ack));
      } catch (err) {
        console.error('Multi-photo upload error:', err);
        setMessages(prev => prev.map(m => m.id === tempMediaId ? { ...m, status: 'failed', error: 'UPLOAD_FAILED', isUploading: false } : m));
        updateCachedMessageStatus(chatId, tempMediaId, { status: 'failed', error: 'UPLOAD_FAILED', isUploading: false });
        setActionToast('🔒 Photo upload failed. Please tap retry.');
        setTimeout(() => setActionToast(''), 3500);
      }
    })();
  };

  const handleFileSelect = (e) => {
    const rawFiles = Array.from(e.target.files || []);
    if (!rawFiles || rawFiles.length === 0) return;

    // Check if user selected multiple images (Max 6)
    if (rawFiles.length > 1) {
      if (rawFiles.length > 6) {
        alert('⚠️ You can send a maximum of 6 photos at a time. The first 6 photos will be sent.');
      }
      const chosenFiles = rawFiles.slice(0, 6);
      const allImages = chosenFiles.every(f => f.type.startsWith('image/'));
      if (allImages) {
        handleSendMultiPhotos(chosenFiles);
        e.target.value = '';
        return;
      }
    }

    const file = rawFiles[0];
    if (!file) return;

    // Enforce 5MB single file limit
    const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024; // 5MB
    if (file.size > MAX_SINGLE_FILE_BYTES) {
      alert(`⚠️ File size exceeds 5MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). You cannot send files larger than 5MB.`);
      e.target.value = '';
      return;
    }

    // Enforce 10MB 24-hour daily quota limit
    const todayStr = new Date().toISOString().split('T')[0];
    const storageKey = `pulsechat_daily_file_bytes_${user?.id || 'guest'}_${todayStr}`;
    const todayUsed = parseInt(localStorage.getItem(storageKey) || '0', 10);
    const MAX_DAILY_FILE_BYTES = 10 * 1024 * 1024; // 10MB

    if (todayUsed + file.size > MAX_DAILY_FILE_BYTES) {
      const usedMB = (todayUsed / (1024 * 1024)).toFixed(1);
      alert(`⚠️ Daily file sharing limit of 10MB reached! (Used: ${usedMB}MB / 10MB). You cannot send more than 10MB total per day. Try again tomorrow!`);
      e.target.value = '';
      return;
    }

    // Telegram-Style 0ms Instant Optimistic Upload
    const localBlobUrl = URL.createObjectURL(file);
    const isDoc = !file.type.startsWith('image/') && !file.type.startsWith('video/');
    const formattedSize = (file.size / 1024 < 1024)
      ? `${(file.size / 1024).toFixed(1)} KB`
      : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

    handleSendMedia({
      mediaUrl: localBlobUrl,
      rawFile: file,
      type: isDoc ? 'document' : file.type,
      fileName: file.name,
      fileSize: formattedSize,
      rawSizeBytes: file.size
    });

    e.target.value = '';
  };

  const handleSpecificMediaSelect = (e, initialMode) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024; // 5MB
    if (file.size > MAX_SINGLE_FILE_BYTES) {
      alert(`⚠️ File size exceeds 5MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). You cannot send files larger than 5MB.`);
      e.target.value = '';
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const storageKey = `pulsechat_daily_file_bytes_${user?.id || 'guest'}_${todayStr}`;
    const todayUsed = parseInt(localStorage.getItem(storageKey) || '0', 10);
    const MAX_DAILY_FILE_BYTES = 10 * 1024 * 1024; // 10MB
    if (todayUsed + file.size > MAX_DAILY_FILE_BYTES) {
      const usedMB = (todayUsed / (1024 * 1024)).toFixed(1);
      alert(`⚠️ Daily file sharing limit of 10MB reached! (Used: ${usedMB}MB / 10MB). You cannot send more than 10MB total per day. Try again tomorrow!`);
      e.target.value = '';
      return;
    }

    const localBlobUrl = URL.createObjectURL(file);
    const formattedSize = (file.size / 1024 < 1024)
      ? `${(file.size / 1024).toFixed(1)} KB`
      : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

    setPendingMedia({
      dataUrl: localBlobUrl,
      file,
      fileName: file.name,
      fileSize: formattedSize,
      rawSizeBytes: file.size,
      type: file.type,
      initialMode
    });

    e.target.value = '';
  };

  const handleSendMedia = async ({
    mediaUrl,
    rawFile,
    type,
    isViewOnce,
    isViewTwice,
    viewLimit,
    isFogSnap,
    isDustImage,
    fogSnapDuration,
    fileName,
    fileSize,
    rawSizeBytes
  }) => {
    const msgType = type === 'document'
      ? 'document'
      : (type?.startsWith('video/') ? 'video' : 'image');

    const bytesUsed = rawSizeBytes || rawFile?.size || pendingMedia?.rawSizeBytes || 0;
    if (bytesUsed) {
      const todayStr = new Date().toISOString().split('T')[0];
      const storageKey = `pulsechat_daily_file_bytes_${user?.id || 'guest'}_${todayStr}`;
      const todayUsed = parseInt(localStorage.getItem(storageKey) || '0', 10);
      localStorage.setItem(storageKey, String(todayUsed + bytesUsed));
    }

    const currentReplyTo = replyTo;
    setPendingMedia(null);
    setReplyTo(null);

    const isDust = Boolean(isFogSnap || isDustImage);
    const isTwice = Boolean(isViewTwice);
    const isOnce = Boolean(isViewOnce);
    const isEphemeralPhoto = Boolean(isOnce || isTwice || isDust);
    const calculatedLimit = isTwice ? 2 : (isOnce ? 1 : null);

    // Deduplication Lock: drop rapid duplicate triggers within 1200ms
    const mediaDedupeKey = `${fileName || rawFile?.name || ''}_${fileSize || rawFile?.size || ''}_${msgType}_${isDust ? 'dust' : (isTwice ? 'twice' : (isOnce ? 'once' : 'normal'))}`;
    const now = Date.now();
    if (now - lastMediaSentRef.current.time < 1200 && lastMediaSentRef.current.key === mediaDedupeKey) {
      console.warn('Blocked duplicate media send invocation:', mediaDedupeKey);
      return;
    }
    lastMediaSentRef.current = { time: now, key: mediaDedupeKey };

    // 0ms Optimistic Media Bubble (Telegram Magic):
    // Instantly renders in chat with circular progress ring while uploading in background!
    const tempMediaId = 'temp_media_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const optimisticMediaMsg = {
      ...getSenderPayload(),
      id: tempMediaId,
      clientTempId: tempMediaId,
      chatId,
      senderId: user.id,
      receiverId: isGroup ? '' : activeChat.id,
      isGroup,
      mediaUrl, // local preview instantly visible
      type: msgType,
      isViewOnce: msgType === 'document' ? false : isEphemeralPhoto,
      isViewTwice: isTwice,
      viewLimit: isEphemeralPhoto ? calculatedLimit : undefined,
      viewCounts: {},
      isFogSnap: isDust,
      isDustImage: Boolean(isDustImage || isDust),
      fogSnapDuration: fogSnapDuration || 10,
      fogSnapStatus: isDust ? 'unrevealed' : undefined,
      fileName: fileName || null,
      fileSize: fileSize || null,
      status: 'uploading',
      isUploading: true,
      timestamp: new Date().toISOString(),
      reactions: {},
      replyTo: currentReplyTo
    };

    // Smart Offline Queue: If offline, queue photo/media in grayed out state
    const isOnlineNow = isDeviceOnline() && Boolean(socket?.connected);
    if (!isOnlineNow) {
      let persistentDataUrl = mediaUrl;
      try {
        if (rawFile && rawFile.type?.startsWith('image/')) {
          persistentDataUrl = await compressImageOnDevice(rawFile, 1280, 0.78);
        } else if (rawFile) {
          persistentDataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = () => resolve(mediaUrl);
            reader.readAsDataURL(rawFile);
          });
        } else if (mediaUrl && mediaUrl.startsWith('data:image/')) {
          persistentDataUrl = await compressImageOnDevice(mediaUrl, 1280, 0.78);
        }
      } catch (e) {
        persistentDataUrl = mediaUrl;
      }

      const offlineMediaMsg = {
        ...optimisticMediaMsg,
        mediaUrl: persistentDataUrl,
        mediaDataUrl: persistentDataUrl,
        status: 'pending',
        isUploading: false
      };
      setMessages(prev => [...prev, offlineMediaMsg]);
      appendCachedMessage(chatId, offlineMediaMsg);
      addToOutbox(user.id, {
        ...offlineMediaMsg,
        needsUpload: true,
        mediaDataUrl: persistentDataUrl,
        mediaUrl: persistentDataUrl
      });
      updateRecentChatSnippet(user.id, chatId, offlineMediaMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      isPinnedToBottomRef.current = true;
      setShowScrollBottom(false);
      showScrollBottomRef.current = false;
      scrollToBottom('smooth');
      playSound('sent');
      return;
    }

    setMessages(prev => [...prev, optimisticMediaMsg]);
    appendCachedMessage(chatId, optimisticMediaMsg);
    updateRecentChatSnippet(user.id, chatId, optimisticMediaMsg, { ...activeChat, avatar: chatAvatar || activeChat.avatar });
    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    isPinnedToBottomRef.current = true;
    setShowScrollBottom(false);
    showScrollBottomRef.current = false;
    scrollToBottom('smooth');
    playSound('sent');

    // Direct background upload + on-device IndexedDB persistence
    (async () => {
      let finalMediaUrl = mediaUrl;
      let mediaKey = null;
      let mediaIv = null;
      let isEncrypted = false;
      let envelope = null;
      const targetPartnerId = String(activeChat?.id || activeChat?._id || activeChat?.userId || activeChat?.username || '').trim();

      try {
        const payloadToUpload = rawFile || mediaUrl;
        if (!isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId))) {
          // Verify device identity & E2EE keys BEFORE uploading
          let encTarget;
          try {
            encTarget = await resolveEncryptionTarget({
              userId: user.id,
              partnerId: targetPartnerId,
              isGroupChat: isGroup,
              groupId: chatId,
              groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
              token,
              backendUrl: BACKEND_URL,
              identityRef: myIdentityRef
            });
          } catch (keyErr) {
            const errCode = keyErr.message || 'NO_E2EE_KEY';
            setMessages(prev => prev.map(m => m.id === tempMediaId ? { ...m, status: 'failed', error: errCode, isUploading: false } : m));
            updateCachedMessageStatus(chatId, tempMediaId, { status: 'failed', error: errCode, isUploading: false });
            setActionToast(keyErr.toast || '🔒 Waiting for recipient E2EE keys...');
            setTimeout(() => setActionToast(''), 4000);
            return;
          }
          const { peerDevice, identity } = encTarget;

          // Encrypt attachment client-side with AES-256-GCM before uploading ciphertext to CDN
          const encRes = await uploadEncryptedMediaDirect(payloadToUpload, 'pulsechat_media', token, msgType === 'video');
          finalMediaUrl = encRes.mediaUrl;
          mediaKey = encRes.mediaKey;
          mediaIv = encRes.mediaIv;

          // Cache plaintext blob on sender's own phone (IndexedDB) for instant display & offline history
          if (encRes.plainBlob) {
            await cacheMediaBlobLocally(finalMediaUrl, encRes.plainBlob, { encrypted: true }).catch(() => {});
          }

          envelope = await encryptMessageEnvelope(
            {
              type: msgType,
              mediaUrl: finalMediaUrl,
              mediaKey,
              mediaIv,
              fileName: fileName || null,
              fileSize: fileSize || null,
              isViewOnce: msgType === 'document' ? false : isEphemeralPhoto,
              isViewTwice: isTwice,
              viewLimit: isEphemeralPhoto ? calculatedLimit : undefined,
              isFogSnap: isDust,
              isDustImage: Boolean(isDustImage || isDust),
              fogSnapDuration: fogSnapDuration || 10,
              replyTo: currentReplyTo
            },
            peerDevice,
            identity?.deviceId,
            peerDevice.deviceId,
            identity?.publicKeyJwk
          );
          isEncrypted = true;
        } else {
          finalMediaUrl = await uploadMediaDirect(payloadToUpload, 'pulsechat_media', token, msgType === 'video');
          if (!finalMediaUrl) {
            throw new Error('UPLOAD_EMPTY_URL');
          }
          await cacheMediaBlobLocally(finalMediaUrl, payloadToUpload).catch(() => {});
        }
      } catch (e) {
        console.warn('Direct media upload / encryption error:', e);
        setMessages(prev => prev.map(m => m.id === tempMediaId ? { ...m, status: 'failed', error: 'UPLOAD_FAILED', isUploading: false } : m));
        updateCachedMessageStatus(chatId, tempMediaId, { status: 'failed', error: 'UPLOAD_FAILED', isUploading: false });
        setActionToast('🔒 Media send failed.');
        setTimeout(() => setActionToast(''), 3000);
        return;
      }

      // Update local optimistic message with finalized CDN URL & persist in IndexedDB
      setMessages(prev => prev.map(m => {
        if (m.id === tempMediaId) {
          const updatedMsg = {
            ...m,
            mediaUrl: finalMediaUrl,
            mediaKey,
            mediaIv,
            isEncrypted,
            envelope,
            status: 'sent',
            isUploading: false
          };
          saveMessagesToLocalDb(chatId, [updatedMsg]).catch(() => {});
          return updatedMsg;
        }
        return m;
      }));
      updateCachedMessageStatus(chatId, tempMediaId, {
        mediaUrl: finalMediaUrl,
        mediaKey,
        mediaIv,
        isEncrypted,
        envelope,
        status: 'sent',
        isUploading: false
      });

      socket.emit('send_message', {
        ...getSenderPayload(),
        clientTempId: tempMediaId,
        chatId,
        senderId: user.id,
        receiverId: isGroup ? '' : targetPartnerId,
        isGroup,
        mediaUrl: finalMediaUrl,
        type: msgType,
        isEncrypted,
        envelope,
        content: '',
        isViewOnce: msgType === 'document' ? false : isEphemeralPhoto,
        isViewTwice: isTwice,
        viewLimit: isEphemeralPhoto ? calculatedLimit : undefined,
        isFogSnap: isDust,
        isDustImage: Boolean(isDustImage || isDust),
        fogSnapDuration: fogSnapDuration || 10,
        fogSnapStatus: isDust ? 'unrevealed' : undefined,
        fileName: isEncrypted ? null : (fileName || null),
        fileSize: isEncrypted ? null : (fileSize || null),
        replyTo: isEncrypted
          ? (currentReplyTo ? { id: currentReplyTo.id, type: currentReplyTo.type, senderId: currentReplyTo.senderId } : null)
          : currentReplyTo
      }, (ack) => handleSendMessageAck(tempMediaId, ack));
    })();
  };

  // Consume Snap captured from Sidebar's floating Snap Camera button
  const handleSendMediaLatestRef = useRef(null);
  handleSendMediaLatestRef.current = handleSendMedia;
  useEffect(() => {
    const flushPendingSnap = (payload) => {
      if (!payload || !chatId) return;
      if (typeof window !== 'undefined') window.__pulsechat_pending_snap = null;
      handleSendMediaLatestRef.current?.(payload);
    };
    if (typeof window !== 'undefined' && window.__pulsechat_pending_snap && chatId) {
      const p = window.__pulsechat_pending_snap;
      flushPendingSnap(p);
    }
    const onSnapEvent = (e) => {
      if (e.detail) flushPendingSnap(e.detail);
    };
    window.addEventListener('pulsechat_send_captured_snap', onSnapEvent);
    return () => window.removeEventListener('pulsechat_send_captured_snap', onSnapEvent);
  }, [chatId]);

  const handleDeleteLocalMessage = useCallback((msgId) => {
    if (!msgId) return;
    const targetId = String(msgId).trim();
    if (!targetId || targetId === 'undefined' || targetId === 'null') return;

    setMessages(prev => {
      const next = prev.filter(m => {
        const isMatch = Boolean(
          (m.id && String(m.id).trim() === targetId) ||
          (m._id && String(m._id).trim() === targetId) ||
          (m.clientTempId && String(m.clientTempId).trim() === targetId)
        );
        return !isMatch;
      });
      setCachedMessages(chatId, next);
      return next;
    });
    removeCachedMessages(chatId, [targetId], user?.id);
    deleteMessagesFromLocalDb([targetId]);
    if (socket && user?.id) {
      socket.emit('delete_message_for_me', { messageId: targetId, chatId, userId: user.id });
    }
  }, [chatId, socket, user?.id]);

  const handleRetryMessage = useCallback(async (msgToRetry) => {
    if (!msgToRetry || msgToRetry.status !== 'failed') return;
    const msgId = msgToRetry.clientTempId || msgToRetry.id || msgToRetry._id;
    if (!msgId) return;

    if (retryingMsgIdsRef.current.has(msgId)) return;
    retryingMsgIdsRef.current.add(msgId);

    // Optimistically transition status to 'pending' to block subsequent clicks and provide immediate feedback
    setMessages(prev => prev.map(m => {
      const isMatch = Boolean(
        (m.clientTempId && m.clientTempId === msgId) ||
        (m.id && m.id === msgId) ||
        (m._id && m._id === msgId)
      );
      return isMatch ? { ...m, status: 'pending', error: null } : m;
    }));

    try {
      const myUid = user?.id || user?._id;
      const targetPartnerId = String(
        msgToRetry.receiverId ||
        activeChat?.id ||
        activeChat?._id ||
        activeChat?.userId ||
        activeChat?.username ||
        ''
      ).trim();

      if (!isAnonymousBot && (isGroup ? Boolean(chatId) : Boolean(targetPartnerId))) {
        setActionToast('🔄 Checking encryption keys...');
        if (!isGroup && targetPartnerId) invalidatePeerDeviceKeyCache(targetPartnerId);

        let peerDevice = null;
        let identity = myIdentityRef.current;
        try {
          const resolved = await resolveEncryptionTarget({
            userId: myUid,
            partnerId: targetPartnerId,
            isGroupChat: isGroup,
            groupId: chatId,
            groupMembers: activeChat?.members || (isGroup ? Object.keys(groupMembersMap || {}) : null),
            token,
            backendUrl: BACKEND_URL,
            identityRef: myIdentityRef
          });
          peerDevice = resolved.peerDevice;
          identity = resolved.identity;
        } catch (err) {
          const errorCode = err.message || 'NO_E2EE_KEY';
          setMessages(prev => prev.map(m => {
            const isMatch = Boolean(
              (m.clientTempId && m.clientTempId === msgId) ||
              (m.id && m.id === msgId) ||
              (m._id && m._id === msgId)
            );
            return isMatch ? { ...m, status: 'failed', error: errorCode } : m;
          }));
          updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: errorCode });
          setActionToast(err.toast || '🔒 Waiting for recipient E2EE key registration...');
          setTimeout(() => setActionToast(''), 4000);
          return;
        }

        try {
          const replyPayload = msgToRetry.replyTo
            ? { id: msgToRetry.replyTo.id, type: msgToRetry.replyTo.type, senderId: msgToRetry.replyTo.senderId }
            : null;

          const isMediaMsg = ['image', 'video', 'document', 'audio'].includes(msgToRetry.type);
          let retryMediaUrl = msgToRetry.mediaUrl || null;
          let retryAudioUrl = msgToRetry.audioUrl || null;
          let retryMediaKey = msgToRetry.mediaKey || null;
          let retryMediaIv = msgToRetry.mediaIv || null;

          if (isMediaMsg && retryMediaUrl && ((!retryMediaUrl.startsWith('http://') && !retryMediaUrl.startsWith('https://')) || !retryMediaKey)) {
            const encRes = await uploadEncryptedMediaDirect(retryMediaUrl, 'pulsechat_media', token, msgToRetry.type === 'video');
            retryMediaUrl = encRes.mediaUrl;
            retryMediaKey = encRes.mediaKey;
            retryMediaIv = encRes.mediaIv;
            if (encRes.plainBlob) {
              await cacheMediaBlobLocally(retryMediaUrl, encRes.plainBlob, { encrypted: true }).catch(() => {});
            }
          } else if (msgToRetry.type === 'voice' && retryAudioUrl && ((!retryAudioUrl.startsWith('http://') && !retryAudioUrl.startsWith('https://')) || !retryMediaKey)) {
            const encRes = await uploadEncryptedMediaDirect(retryAudioUrl, 'pulsechat_voice', token, false);
            retryAudioUrl = encRes.mediaUrl;
            retryMediaKey = encRes.mediaKey;
            retryMediaIv = encRes.mediaIv;
          }

          const envelope = await encryptMessageEnvelope(
            {
              content: msgToRetry.content,
              type: msgToRetry.type || 'text',
              mediaUrl: retryMediaUrl,
              mediaUrls: msgToRetry.mediaUrls || null,
              mediaItems: msgToRetry.mediaItems || null,
              audioUrl: retryAudioUrl,
              mediaKey: retryMediaKey,
              mediaIv: retryMediaIv,
              fileName: msgToRetry.fileName || null,
              fileSize: msgToRetry.fileSize || null,
              isViewOnce: Boolean(msgToRetry.isViewOnce),
              isViewTwice: Boolean(msgToRetry.isViewTwice),
              viewLimit: msgToRetry.viewLimit,
              isFogSnap: Boolean(msgToRetry.isFogSnap),
              isDustImage: Boolean(msgToRetry.isDustImage),
              fogSnapDuration: msgToRetry.fogSnapDuration,
              replyTo: replyPayload
            },
            peerDevice,
            identity?.deviceId,
            peerDevice.deviceId,
            identity?.publicKeyJwk
          );

          if (!socket || !socket.connected) {
            setMessages(prev => prev.map(m => {
              const isMatch = Boolean(
                (m.clientTempId && m.clientTempId === msgId) ||
                (m.id && m.id === msgId) ||
                (m._id && m._id === msgId)
              );
              return isMatch ? { ...m, status: 'failed', error: 'SOCKET_DISCONNECTED' } : m;
            }));
            updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: 'SOCKET_DISCONNECTED' });
            setActionToast('📡 Network disconnected. Please reconnect before retrying.');
            setTimeout(() => setActionToast(''), 3000);
            return;
          }

          socket.emit('send_message', {
            ...getSenderPayload(),
            chatId,
            senderId: myUid,
            receiverId: isGroup ? '' : targetPartnerId,
            isGroup: Boolean(isGroup),
            content: '', // Zero server plaintext
            isEncrypted: true,
            envelope,
            clientTempId: msgToRetry.clientTempId || msgId,
            type: msgToRetry.type || 'text',
            mediaUrl: retryMediaUrl,
            mediaUrls: msgToRetry.mediaUrls || null,
            audioUrl: retryAudioUrl,
            isViewOnce: Boolean(msgToRetry.isViewOnce),
            isViewTwice: Boolean(msgToRetry.isViewTwice),
            viewLimit: msgToRetry.viewLimit,
            isFogSnap: Boolean(msgToRetry.isFogSnap),
            isDustImage: Boolean(msgToRetry.isDustImage),
            fogSnapDuration: msgToRetry.fogSnapDuration,
            fogSnapStatus: msgToRetry.fogSnapStatus,
            replyTo: replyPayload
          }, (ack) => {
            if (ack && typeof ack === 'object' && ack.success === true && ack.message && typeof ack.message.id === 'string') {
              handleSendMessageAck(msgId, ack);
              setActionToast('✅ Message sent securely!');
              setTimeout(() => setActionToast(''), 3000);
            } else {
              const errCode = ack?.error || 'SEND_RETRY_FAILED';
              setMessages(prev => prev.map(m => {
                const isMatch = Boolean(
                  (m.clientTempId && m.clientTempId === msgId) ||
                  (m.id && m.id === msgId) ||
                  (m._id && m._id === msgId)
                );
                return isMatch ? { ...m, status: 'failed', error: errCode } : m;
              }));
              updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: errCode });
              setActionToast('❌ Message send rejected by server.');
              setTimeout(() => setActionToast(''), 3000);
            }
          });
        } catch (err) {
          console.error('Retry encryption failed:', err);
          setMessages(prev => prev.map(m => {
            const isMatch = Boolean(
              (m.clientTempId && m.clientTempId === msgId) ||
              (m.id && m.id === msgId) ||
              (m._id && m._id === msgId)
            );
            return isMatch ? { ...m, status: 'failed', error: 'ENCRYPTION_FAILED' } : m;
          }));
          updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: 'ENCRYPTION_FAILED' });
          setActionToast('🔒 Encryption failed during retry.');
          setTimeout(() => setActionToast(''), 3000);
        }
      } else {
        if (!socket || !socket.connected) {
          setMessages(prev => prev.map(m => {
            const isMatch = Boolean(
              (m.clientTempId && m.clientTempId === msgId) ||
              (m.id && m.id === msgId) ||
              (m._id && m._id === msgId)
            );
            return isMatch ? { ...m, status: 'failed', error: 'SOCKET_DISCONNECTED' } : m;
          }));
          updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: 'SOCKET_DISCONNECTED' });
          setActionToast('📡 Network disconnected. Please reconnect before retrying.');
          setTimeout(() => setActionToast(''), 3000);
          return;
        }

        if (!isGroup && targetPartnerId && !isAnonymousBot) {
          try {
            const enc = await encryptPayloadForTarget(
              { content: msgToRetry.content || '', type: msgToRetry.type || 'text', textStyle: msgToRetry.textStyle || null, replyTo: msgToRetry.replyTo || null },
              { userId: user.id, partnerId: targetPartnerId, token, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
            );
            socket.emit('send_message', {
              ...getSenderPayload(),
              chatId,
              receiverId: targetPartnerId,
              isGroup: false,
              isEncrypted: true,
              envelope: enc.envelope,
              content: '',
              clientTempId: msgToRetry.clientTempId || msgId,
              type: msgToRetry.type || 'text'
            }, (ack) => {
              if (ack && typeof ack === 'object' && ack.success === true && ack.message && typeof ack.message.id === 'string') {
                handleSendMessageAck(msgId, ack);
                setActionToast('✅ Message sent securely!');
                setTimeout(() => setActionToast(''), 3000);
              } else {
                const errCode = ack?.error || 'SEND_RETRY_FAILED';
                setMessages(prev => prev.map(m => {
                  const isMatch = Boolean((m.clientTempId && m.clientTempId === msgId) || (m.id && m.id === msgId) || (m._id && m._id === msgId));
                  return isMatch ? { ...m, status: 'failed', error: errCode } : m;
                }));
                updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: errCode });
                setActionToast('❌ Message send rejected by server.');
                setTimeout(() => setActionToast(''), 3000);
              }
            });
          } catch (retryErr) {
            setMessages(prev => prev.map(m => ((m.clientTempId === msgId || m.id === msgId || m._id === msgId) ? { ...m, status: 'failed', error: retryErr.message || 'ENCRYPTION_FAILED' } : m)));
            updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: retryErr.message || 'ENCRYPTION_FAILED' });
            setActionToast(retryErr.toast || '🔒 Encryption failed during retry.');
            setTimeout(() => setActionToast(''), 3000);
          }
          return;
        }

        socket.emit('send_message', {
          ...getSenderPayload(),
          chatId,
          content: msgToRetry.content,
          clientTempId: msgToRetry.clientTempId || msgId,
          type: msgToRetry.type || 'text',
          replyTo: msgToRetry.replyTo
        }, (ack) => {
          if (ack && typeof ack === 'object' && ack.success === true && ack.message && typeof ack.message.id === 'string') {
            handleSendMessageAck(msgId, ack);
            setActionToast('✅ Message resent successfully!');
            setTimeout(() => setActionToast(''), 3000);
          } else {
            const errCode = ack?.error || 'SEND_RETRY_FAILED';
            setMessages(prev => prev.map(m => {
              const isMatch = Boolean(
                (m.clientTempId && m.clientTempId === msgId) ||
                (m.id && m.id === msgId) ||
                (m._id && m._id === msgId)
              );
              return isMatch ? { ...m, status: 'failed', error: errCode } : m;
            }));
            updateCachedMessageStatus(chatId, msgId, { status: 'failed', error: errCode });
            setActionToast('❌ Message send rejected by server.');
            setTimeout(() => setActionToast(''), 3000);
          }
        });
      }
    } finally {
      retryingMsgIdsRef.current.delete(msgId);
    }
  }, [isGroup, activeChat?.id, activeChat?._id, activeChat?.userId, activeChat?.username, isAnonymousBot, token, BACKEND_URL, user?.id, user?._id, chatId, socket, getSenderPayload, handleSendMessageAck]);

  const lastActionSelectTimeRef = useRef(0);

  const handleSelectForAction = useCallback((msg) => {
    if (!msg) return;
    const msgId = msg.id || msg._id || msg.clientTempId;
    if (!msgId) return;
    lastActionSelectTimeRef.current = Date.now();
    setSelectedActionMessages(prev => {
      const exists = prev.some(m => (m.id || m._id || m.clientTempId) === msgId);
      if (exists) {
        return prev;
      } else {
        return [...prev, msg];
      }
    });
    setShowActionMoreMenu(false);
  }, []);

  const handleToggleActionSelect = useCallback((msg) => {
    if (!msg) return;
    const msgId = msg.id || msg._id || msg.clientTempId;
    if (!msgId) return;
    if (Date.now() - lastActionSelectTimeRef.current < 450) {
      return;
    }
    setSelectedActionMessages(prev => {
      const exists = prev.some(m => (m.id || m._id || m.clientTempId) === msgId);
      if (exists) {
        return prev.filter(m => (m.id || m._id || m.clientTempId) !== msgId);
      } else {
        return [...prev, msg];
      }
    });
  }, []);

  const handleDismissActionMessage = useCallback(() => {
    if (Date.now() - lastActionSelectTimeRef.current < 450) {
      return;
    }
    setSelectedActionMessages([]);
    setShowActionMoreMenu(false);
    setDeleteModalMessages(null);
  }, []);

  const handleToggleStarMessages = useCallback((msgs) => {
    const targetMsgs = Array.isArray(msgs) ? msgs : (msgs ? [msgs] : selectedActionMessages);
    if (!targetMsgs || targetMsgs.length === 0) return;
    const targetIds = targetMsgs.map(m => m.id);
    setStarredMsgIds(prev => {
      const allStarred = targetIds.every(id => prev.includes(id));
      let next;
      if (allStarred) {
        next = prev.filter(id => !targetIds.includes(id));
        setActionToast('Messages unstarred');
      } else {
        next = Array.from(new Set([...prev, ...targetIds]));
        setActionToast('Messages starred ⭐');
      }
      try {
        localStorage.setItem(`pulsechat_starred_${chatId}`, JSON.stringify(next));
      } catch (e) {}
      setTimeout(() => setActionToast(''), 2200);
      return next;
    });
    handleDismissActionMessage();
  }, [chatId, selectedActionMessages, handleDismissActionMessage]);

  const handleCopyMessages = useCallback((msgs) => {
    const targetMsgs = Array.isArray(msgs) ? msgs : (msgs ? [msgs] : selectedActionMessages);
    if (!targetMsgs || targetMsgs.length === 0) return;
    const textToCopy = targetMsgs
      .map(m => m.content || m.fileName || (m.mediaUrl ? 'Media: ' + m.mediaUrl : ''))
      .filter(Boolean)
      .join('\n\n');
    if (textToCopy && navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy);
      setActionToast(targetMsgs.length > 1 ? `${targetMsgs.length} messages copied 📋` : 'Message copied to clipboard 📋');
      setTimeout(() => setActionToast(''), 2200);
    }
    handleDismissActionMessage();
  }, [selectedActionMessages, handleDismissActionMessage]);

  const handlePinMessage = useCallback((msg) => {
    if (!msg) return;
    setPinnedMessage(msg);
    try {
      localStorage.setItem(`pulsechat_pinned_${chatId}`, JSON.stringify(msg));
    } catch (e) {}
    setActionToast('Message pinned to chat 📌');
    setTimeout(() => setActionToast(''), 2200);
    handleDismissActionMessage();
  }, [chatId, handleDismissActionMessage]);

  const handleUnpinMessage = useCallback(() => {
    setPinnedMessage(null);
    try {
      localStorage.removeItem(`pulsechat_pinned_${chatId}`);
    } catch (e) {}
    setActionToast('Message unpinned');
    setTimeout(() => setActionToast(''), 2000);
  }, [chatId]);

  const handleJumpToMessage = useCallback((msgId) => {
    if (!msgId) return;
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.style.transition = 'all 0.3s ease';
      el.style.filter = 'drop-shadow(0 0 16px var(--accent))';
      setTimeout(() => {
        el.style.filter = 'none';
      }, 1000);
    }
  }, []);

  // Compute matched message IDs for In-Chat Search on dedicated Web Worker thread
  const [matchedMessageIds, setMatchedMessageIds] = useState([]);

  useEffect(() => {
    if (!deferredInChatSearchQuery.trim()) {
      setMatchedMessageIds([]);
      return;
    }
    let isCancelled = false;
    runWorkerTask('SEARCH_MESSAGES', {
      messages: messages.map(m => ({
        id: m.id || m._id || m.clientTempId,
        text: m.content || '',
        mediaName: m.fileName || ''
      })),
      query: deferredInChatSearchQuery
    }).then((ids) => {
      if (!isCancelled && Array.isArray(ids)) {
        setMatchedMessageIds(ids);
      }
    }).catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [messages, deferredInChatSearchQuery]);

  useEffect(() => {
    setSearchMatchIndex(0);
    if (matchedMessageIds.length > 0) {
      handleJumpToMessage(matchedMessageIds[0]);
    }
  }, [deferredInChatSearchQuery, matchedMessageIds.length, handleJumpToMessage]);

  const handleNextSearchMatch = () => {
    if (matchedMessageIds.length === 0) return;
    const nextIdx = (searchMatchIndex + 1) % matchedMessageIds.length;
    setSearchMatchIndex(nextIdx);
    handleJumpToMessage(matchedMessageIds[nextIdx]);
  };

  const handlePrevSearchMatch = () => {
    if (matchedMessageIds.length === 0) return;
    const prevIdx = (searchMatchIndex - 1 + matchedMessageIds.length) % matchedMessageIds.length;
    setSearchMatchIndex(prevIdx);
    handleJumpToMessage(matchedMessageIds[prevIdx]);
  };

  const handleForwardMessage = useCallback(async (selectedTargets, msg) => {
    if (!selectedTargets || !msg) return;
    const isOnlineNow = isDeviceOnline() && socket?.connected;
    const { getMediaBlobFromLocalDb } = await import('../../utils/localDatabase');

    for (const target of selectedTargets) {
      const targetIsGroup = !!target.isGroup;
      const targetChatId = targetIsGroup ? target.id : [user.id, target.id].sort().join('_');
      const receiverId = targetIsGroup ? '' : target.id;
      const fwdTempId = 'fwd_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);

      let fwdMediaUrl = msg.mediaUrl || null;
      let fwdAudioUrl = msg.audioUrl || null;
      let fwdMediaKey = msg.mediaKey || null;
      let fwdMediaIv = msg.mediaIv || null;
      let fwdMediaUrls = msg.mediaUrls || null;
      let fwdMediaItems = msg.mediaItems || null;
      let isEncrypted = false;
      let envelope = null;

      if (receiverId !== 'anonymous_pulse_bot' && (targetIsGroup ? Boolean(targetChatId) : Boolean(receiverId)) && isOnlineNow) {
        try {
          if (fwdMediaUrl && (fwdMediaKey || fwdMediaUrl.startsWith('http'))) {
            const localBlob = await getMediaBlobFromLocalDb(`enc_${fwdMediaUrl}`) || await getMediaBlobFromLocalDb(fwdMediaUrl);
            if (localBlob && localBlob.size > 0) {
              const encRes = await uploadEncryptedMediaDirect(localBlob, 'pulsechat_media', token, msg.type === 'video');
              fwdMediaUrl = encRes.mediaUrl;
              fwdMediaKey = encRes.mediaKey;
              fwdMediaIv = encRes.mediaIv;
              await cacheMediaBlobLocally(fwdMediaUrl, localBlob, { encrypted: true }).catch(() => {});
            }
          }
          const enc = await encryptPayloadForTarget(
            {
              content: msg.content || '',
              type: msg.type || 'text',
              textStyle: msg.textStyle || null,
              mediaUrl: fwdMediaUrl,
              mediaUrls: fwdMediaUrls,
              mediaItems: fwdMediaItems,
              audioUrl: fwdAudioUrl,
              mediaKey: fwdMediaKey,
              mediaIv: fwdMediaIv,
              fileName: msg.fileName || null,
              fileSize: msg.fileSize || null,
              isForwarded: true
            },
            { userId: user.id, partnerId: receiverId, isGroupChat: targetIsGroup, groupId: targetChatId, groupMembers: target.members, token, backendUrl: BACKEND_URL, identityRef: myIdentityRef }
          );
          envelope = enc.envelope;
          isEncrypted = true;
        } catch (fwdErr) {
          console.warn('Forward E2EE encryption failed:', fwdErr);
          setActionToast(fwdErr.toast || '🔒 Forward failed: recipient E2EE key unavailable.');
          setTimeout(() => setActionToast(''), 3500);
          continue;
        }
      }

      const fwdPayload = {
        ...getSenderPayload(),
        chatId: targetChatId,
        senderId: user.id,
        receiverId,
        isGroup: targetIsGroup,
        isForwarded: true,
        isEncrypted,
        envelope,
        content: isEncrypted ? '' : (msg.content || ''),
        type: msg.type || 'text',
        textStyle: msg.textStyle || null,
        mediaUrl: fwdMediaUrl,
        mediaUrls: fwdMediaUrls,
        audioUrl: fwdAudioUrl,
        fileName: isEncrypted ? null : (msg.fileName || null),
        fileSize: isEncrypted ? null : (msg.fileSize || null),
        clientTempId: fwdTempId,
        timestamp: new Date().toISOString()
      };

      const tempFwdMsg = {
        ...fwdPayload,
        content: msg.content || '',
        fileName: msg.fileName || null,
        fileSize: msg.fileSize || null,
        mediaKey: fwdMediaKey,
        mediaIv: fwdMediaIv,
        mediaItems: fwdMediaItems,
        id: fwdTempId,
        tempId: fwdTempId,
        clientTempId: fwdTempId,
        status: isOnlineNow ? 'sent' : 'pending',
        reactions: {},
        viewedBy: []
      };

      appendCachedMessage(targetChatId, tempFwdMsg);

      if (targetChatId === chatId) {
        setMessages(prev => [...prev, tempFwdMsg]);
      }

      updateRecentChatSnippet(user.id, targetChatId, tempFwdMsg, target);
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));

      if (!isOnlineNow) {
        addToOutbox(user.id, tempFwdMsg);
      } else if (socket) {
        socket.emit('send_message', fwdPayload);
      }
    }

    try { playSound('sent'); } catch {}
    setActionToast(`Forwarded to ${selectedTargets.length} chat${selectedTargets.length > 1 ? 's' : ''} ➡️`);
    setTimeout(() => setActionToast(''), 2500);
    handleDismissActionMessage();
  }, [user, socket, chatId, token, handleDismissActionMessage]);

  const handleDeleteActionMessage = useCallback((msgOrMsgs) => {
    if (!msgOrMsgs) return;
    if (Array.isArray(msgOrMsgs)) {
      if (msgOrMsgs.length > 0) setDeleteModalMessages(msgOrMsgs);
    } else {
      setDeleteModalMessages([msgOrMsgs]);
    }
  }, []);

  const handleTextChange = useCallback((e) => {
    const val = typeof e === 'string' ? e : e?.target?.value;
    inputCapsuleRef.current?.setText(val);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (draftSaveTimeoutRef.current) clearTimeout(draftSaveTimeoutRef.current);
      if (socket && user?.id && chatId) {
        socket.emit('typing_stop', { chatId, userId: user.id, receiverId: isGroup ? '' : activeChat?.id });
      }
    };
  }, [chatId]);

  // AI Smart Suggested Replies
  const smartReplies = ["Sounds great! 👍", "I'll check and reply soon.", "Let's call! 📞", "Thanks! 🔥"];

  // WhatsApp-style message date grouping helpers
  const formatMessageDateHeader = (timestamp) => {
    if (!timestamp) return 'Today';
    const msgDate = new Date(timestamp);
    if (isNaN(msgDate.getTime())) return 'Today';

    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (msgDate.toDateString() === today.toDateString()) return 'Today';
    if (msgDate.toDateString() === yesterday.toDateString()) return 'Yesterday';

    const isCurrentYear = msgDate.getFullYear() === today.getFullYear();
    return msgDate.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: isCurrentYear ? undefined : 'numeric'
    });
  };

  const isDifferentDay = (ts1, ts2) => {
    if (!ts1 || !ts2) return true;
    const d1 = new Date(ts1);
    const d2 = new Date(ts2);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return true;
    return d1.toDateString() !== d2.toDateString();
  };

  // Memoized MessageItem callbacks to prevent list re-rendering lag
  const handleOpenUnlimitedEmojiCallback = useCallback((targetMsg) => {
    setActionMessageForEmoji(targetMsg);
    setShowUnlimitedEmojiPicker(true);
  }, []);

  const handleOpenCustomizeReactionsCallback = useCallback(() => {
    setShowCustomizeReactionsModal(true);
  }, []);

  const handleReplyCallback = useCallback((msg) => {
    const senderInfo = groupMembersMap[msg.senderId];
    const isMsgMine = Boolean(
      msg?.senderId && (
        String(msg.senderId) === String(user?.id || '') ||
        String(msg.senderId) === String(user?._id || '') ||
        String(msg.senderId) === String(user?.username || '')
      )
    );
    setReplyTo({
      ...msg,
      senderName: isMsgMine
        ? (myNicknameInChat || 'You')
        : (isGroup ? (senderInfo?.displayName || senderInfo?.username || activeChat?.displayName) : (partnerNickname || senderInfo?.displayName || activeChat?.displayName))
    });
    replyInputRef.current?.focus();
  }, [groupMembersMap, user?.id, user?._id, user?.username, myNicknameInChat, isGroup, partnerNickname, activeChat?.displayName]);

  const handleOpenSparksWalletCallback = useCallback(() => {
    setShowSparksWallet(true);
  }, []);

  const handleJoinGroupCallCallback = useCallback((isVideo = false) => {
    if (onStartGroupCall && activeChat) {
      onStartGroupCall(activeChat, Boolean(isVideo));
    }
  }, [onStartGroupCall, activeChat]);

  // Progressive first-paint windowing: paint latest 45 messages immediately on chat open, then hydrate older history on next rAF
  const [initialWindowExpanded, setInitialWindowExpanded] = useState(false);
  useEffect(() => {
    setInitialWindowExpanded(false);
    let raf1 = null;
    let raf2 = null;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        React.startTransition(() => setInitialWindowExpanded(true));
      });
    });
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [chatId]);

  const visibleMessagesSlice = useMemo(() => {
    if (initialWindowExpanded || showInChatSearch || deduplicatedMessages.length <= 45) {
      return deduplicatedMessages;
    }
    return deduplicatedMessages.slice(-45);
  }, [deduplicatedMessages, initialWindowExpanded, showInChatSearch]);

  // O(1) lookup Sets so large message lists never scan arrays inside .map()
  const selectedMsgIdSet = useMemo(() => new Set(selectedMsgIds), [selectedMsgIds]);
  const actionSelectedIdSet = useMemo(
    () => new Set(selectedActionMessages.map(m => m.id || m._id || m.clientTempId)),
    [selectedActionMessages]
  );
  const starredMsgIdSet = useMemo(() => new Set(starredMsgIds), [starredMsgIds]);

  // Memoized Messages List: Prevents entire message history and DOM nodes from re-evaluating when typing in the input box
  const renderedMessagesList = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yesterdayStr = yest.toDateString();
    const curYear = now.getFullYear();

    const formatHeaderFast = (timestamp) => {
      if (!timestamp) return 'Today';
      const msgDate = new Date(timestamp);
      if (isNaN(msgDate.getTime())) return 'Today';
      const str = msgDate.toDateString();
      if (str === todayStr) return 'Today';
      if (str === yesterdayStr) return 'Yesterday';
      return msgDate.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: msgDate.getFullYear() === curYear ? undefined : 'numeric'
      });
    };

    const myUid = String(user?.id || '');
    const myMongo = String(user?._id || '');
    const myUname = String(user?.username || '');
    const actionCount = selectedActionMessages.length;
    const isActionMode = actionCount > 0;
    const searchHighlight = showInChatSearch ? inChatSearchQuery : '';

    return visibleMessagesSlice.map((msg, index) => {
      const senderObj = groupMembersMap[msg.senderId];
      const prevMsg = index > 0 ? visibleMessagesSlice[index - 1] : null;
      const showDateHeader = index === 0 || isDifferentDay(prevMsg?.timestamp, msg.timestamp);
      const dateLabel = showDateHeader ? formatHeaderFast(msg.timestamp) : null;
      const sid = msg?.senderId ? String(msg.senderId) : '';
      const isMsgMine = Boolean(
        sid && (sid === myUid || sid === myMongo || sid === myUname)
      );
      const msgLookupKey = msg.id || msg._id || msg.clientTempId;

      return (
        <React.Fragment key={msg.clientTempId || msg.id || index}>
          {showDateHeader && (
            <div style={{ display: 'flex', justifyContent: 'center', margin: '0.5rem 0' }}>
              <div
                style={{
                  background: 'var(--bg-card)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border)',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  padding: '4px 12px',
                  borderRadius: '10px',
                  boxShadow: '0 2px 5px rgba(0,0,0,0.12)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em'
                }}
              >
                {dateLabel}
              </div>
            </div>
          )}
          <MessageItem
            message={msg}
            isMine={isMsgMine}
            chatId={chatId}
            socket={socket}
            currentUser={user}
            senderName={
              isMsgMine
                ? (myNicknameInChat || user?.displayName || user?.username)
                : (isGroup ? (senderObj?.displayName || senderObj?.username) : (partnerNickname || senderObj?.displayName || activeChat?.displayName || senderObj?.username))
            }
            senderIsPro={isMsgMine ? user?.isPro : (isGroup ? senderObj?.isPro : chatIsPro)}
            onDeleteLocal={handleDeleteLocalMessage}
            onDeleteTrigger={handleTriggerUndoToast}
            onRetryMessage={handleRetryMessage}
            isMultiSelectMode={isMultiSelectMode}
            isSelected={selectedMsgIdSet.has(msgLookupKey)}
            onToggleSelect={handleToggleSelectMsg}
            onJoinGroupCall={handleJoinGroupCallCallback}
            isSelectedForAction={actionSelectedIdSet.has(msgLookupKey)}
            isInActionSelectionMode={isActionMode}
            actionSelectedCount={actionCount}
            onToggleActionSelect={handleToggleActionSelect}
            onSelectForAction={handleSelectForAction}
            isStarred={starredMsgIdSet.has(msgLookupKey)}
            onOpenUnlimitedEmoji={handleOpenUnlimitedEmojiCallback}
            onOpenCustomizeReactions={handleOpenCustomizeReactionsCallback}
            onDismissAction={handleDismissActionMessage}
            onReply={handleReplyCallback}
            onOpenStory={handleOpenStory}
            onOpenSparksWallet={handleOpenSparksWalletCallback}
            onEditDrawing={handleOpenWhiteboardForEdit}
            highlightSearchTerm={searchHighlight}
            translationData={translationsByMsgId[msg.id]}
            onTranslateMessage={handleTranslateMessage}
            onToggleTranslation={handleToggleTranslation}
            targetLang={targetLang}
          />
        </React.Fragment>
      );
    });
  }, [
    visibleMessagesSlice,
    groupMembersMap,
    user,
    chatId,
    socket,
    myNicknameInChat,
    partnerNickname,
    activeChat?.displayName,
    isGroup,
    chatIsPro,
    handleDeleteLocalMessage,
    handleRetryMessage,
    handleTriggerUndoToast,
    isMultiSelectMode,
    selectedMsgIdSet,
    handleToggleSelectMsg,
    handleJoinGroupCallCallback,
    actionSelectedIdSet,
    selectedActionMessages.length,
    handleToggleActionSelect,
    handleSelectForAction,
    starredMsgIdSet,
    handleOpenUnlimitedEmojiCallback,
    handleOpenCustomizeReactionsCallback,
    handleDismissActionMessage,
    handleReplyCallback,
    handleOpenStory,
    handleOpenSparksWalletCallback,
    handleOpenWhiteboardForEdit,
    showInChatSearch,
    inChatSearchQuery,
    translationsByMsgId,
    handleTranslateMessage,
    handleToggleTranslation,
    targetLang
  ]);

  return (
    <div
      className={`chat-window-container ${isVanishMode ? 'vanish-mode-active-container' : ''}`}
      data-chat-theme={chatTheme !== 'default' ? chatTheme : undefined}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        background: 'var(--bg-chat)',
        overflow: 'hidden',
        position: 'relative',
        boxShadow: isVanishMode ? 'inset 0 0 40px rgba(168, 85, 247, 0.28), inset 0 0 80px rgba(147, 51, 234, 0.16)' : undefined,
        transition: 'box-shadow 0.4s ease'
      }}
    >
      <ChatLiveWallpaper wallpaperId={chatWallpaper} customImage={customWallpaper} />

      {/* Isolated High-Performance Chat Music Player Bar (0ms typing lag, isolated audio progress) */}
      <ChatMusicPlayerBar
        chatMusicSong={chatMusicSong}
        chatId={chatId}
        socket={socket}
        user={user}
        auraVolume={auraVolume}
        onUpdateChatMusic={handleUpdateChatMusic}
      />

      {/* Header Bar */}
      {!isActionSelectionMode ? (
        <div className="chat-glass-bar" style={{
        padding: 'calc(6px + env(safe-area-inset-top, 0px)) 0.75rem 6px 0.75rem',
        borderBottom: '1px solid var(--border)',
        background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 85%, transparent)' : 'var(--bg-sidebar)',
        backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
        WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        position: 'relative',
        zIndex: 150,
        overflow: 'visible'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flex: 1, minWidth: 0 }}>
            {onBack && (
              <button
                className="chat-back-btn icon-btn-ghost"
                onClick={() => {
                  if (user?.id && activeChat?.id) {
                    clearUnreadCount(user.id, activeChat.id);
                    if (chatId) clearUnreadCount(user.id, chatId);
                    window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
                  }
                  if (isVanishModeRef.current || (messagesRef.current || []).some(m => m?.isVanish)) {
                    triggerEvaporateVanishMessages(chatId);
                  }
                  if (onBack) onBack();
                }}
                title="Back to Home / Chats"
                style={{ width: '32px', height: '32px' }}
              >
                <ArrowLeft size={20} />
              </button>
            )}

            <VibeAuraRing aura={partnerAura} size={38} isGroup={isGroup} hasCrown={Boolean(!isGroup && (chatHasKingCrown || chatHasSilverCrown || chatHasStreakCrown))}>
              <div
                className={!isGroup ? getProAuraRingClass(partnerAura, chatIsPro) : ''}
                style={{ position: 'relative', flexShrink: 0, display: 'inline-flex' }}
              >
                {!isGroup && chatHasKingCrown ? (
                  <div style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', filter: 'drop-shadow(0 2px 5px rgba(245, 158, 11, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
                ) : !isGroup && chatHasSilverCrown ? (
                  <div style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', filter: 'drop-shadow(0 2px 5px rgba(203, 213, 225, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
                ) : !isGroup && chatHasStreakCrown ? (
                  <div style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', filter: 'drop-shadow(0 2px 5px rgba(239, 68, 68, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
                ) : null}
                <img
                  src={chatAvatar || activeChat.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${activeChat.username || 'pulse'}`}
                  alt="Avatar"
                  onClick={() => isGroup ? setShowGroupProfileModal(true) : (onOpenFullDp && onOpenFullDp(chatAvatar || activeChat.avatar, chatDisplayName || activeChat.displayName, activeChat.username))}
                  onError={(e) => {
                    e.target.src = isGroup
                      ? `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(chatDisplayName || activeChat.name || 'Group')}`
                      : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(activeChat.username || chatDisplayName || 'User')}`;
                  }}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: isGroup ? '10px' : '50%',
                    cursor: 'pointer',
                    objectFit: 'cover',
                    flexShrink: 0,
                    border: !isGroup && chatHasKingCrown
                      ? '2px solid #fbbf24'
                      : !isGroup && chatHasSilverCrown
                      ? '2px solid #cbd5e1'
                      : !isGroup && chatHasStreakCrown
                      ? '2px solid #f97316'
                      : (!isGroup && chatIsPro ? 'none' : 'none')
                  }}
                  title={isGroup ? 'Click for group details & members' : 'Click to view full screen DP'}
                />
              </div>
            </VibeAuraRing>

            <div
              className="chat-header-title-box"
              onClick={() => isAnonymousBot ? setShowStoryCardModal(true) : (isGroup ? setShowGroupProfileModal(true) : setShowUserProfileModal(true))}
              style={{ cursor: 'pointer', flex: 1, minWidth: 0 }}
              title={isGroup ? 'Click to view group bio, members & edit info' : (partnerNickname ? `Nickname: ${partnerNickname} (Real: ${chatDisplayName || activeChat.displayName}) · Click for profile` : 'Click to view profile & bio')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'nowrap' }}>
                <h3 style={{ fontSize: '0.96rem', fontWeight: 700, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
                  {partnerNickname || chatDisplayName || activeChat.displayName}
                </h3>
                {!isGroup && chatIsPro && (
                  <PulseVipBadge size={15} showLabel={false} />
                )}
                {isGroup && <span className="group-pill-badge"><Users size={11} /> Group</span>}
                {chatSetting?.disappearingEnabled && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '0.7rem',
                      padding: '2px 7px',
                      borderRadius: '10px',
                      background: 'rgba(99, 102, 241, 0.15)',
                      color: 'var(--accent)',
                      fontWeight: 600,
                      flexShrink: 0
                    }}
                    title="24h Disappearing Messages are ON"
                  >
                    <Clock size={11} /> 24h
                  </span>
                )}
                {isGhostMode && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '0.68rem',
                      padding: '2px 7px',
                      borderRadius: '10px',
                      background: 'rgba(168, 85, 247, 0.22)',
                      color: '#c084fc',
                      fontWeight: 700,
                      border: '1px solid rgba(168, 85, 247, 0.45)',
                      flexShrink: 0
                    }}
                    title="Ghost Mode is Active: Your contact cannot see blue double ticks or when you read messages!"
                  >
                    👻 Ghost Mode
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 400, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {isGroup
                  ? `${activeChat.members?.length || 0} members`
                  : isAnonymousBot
                    ? '🤫 Public Q&A Link Active'
                    : isOnline
                      ? 'Online'
                      : 'Offline'}
              </p>
            </div>
          </div>

          <div className="chat-header-actions" style={{ display: 'flex', gap: '4px', alignItems: 'center', flexShrink: 0 }}>
            {/* Position 2: Mobile App Folder Button (Animated Cyber-Neon Glassmorphic Folder) */}
            <button
              onClick={() => {
                setAppsFolderView('main');
                setShowAppsFolderModal(true);
              }}
              className="chat-apps-folder-btn chat-neon-app-folder"
              title="Apps & Games (Games, Drawboard, Music, Theatre)"
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.25), rgba(236, 72, 153, 0.16))',
                border: '1.5px solid rgba(168, 85, 247, 0.6)',
                backdropFilter: 'blur(12px)',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '2.5px',
                padding: '3.5px',
                cursor: 'pointer',
                flexShrink: 0,
                alignItems: 'center',
                justifyItems: 'center'
              }}
            >
              {/* Mini App 1: Game */}
              <div style={{
                width: '11px',
                height: '11px',
                borderRadius: '3px',
                background: 'linear-gradient(135deg, #ec4899, #f43f5e)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 5px rgba(236, 72, 153, 0.6)'
              }}>
                <Gamepad2 size={7} color="#fff" />
              </div>
              {/* Mini App 2: Drawboard */}
              <div style={{
                width: '11px',
                height: '11px',
                borderRadius: '3px',
                background: 'linear-gradient(135deg, #10b981, #06b6d4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 5px rgba(16, 185, 129, 0.6)'
              }}>
                <Presentation size={7} color="#fff" />
              </div>
              {/* Mini App 3: Music */}
              <div style={{
                width: '11px',
                height: '11px',
                borderRadius: '3px',
                background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 5px rgba(245, 158, 11, 0.6)'
              }}>
                <Music size={7} color="#fff" />
              </div>
              {/* Mini App 4: Theatre */}
              <div style={{
                width: '11px',
                height: '11px',
                borderRadius: '3px',
                background: 'linear-gradient(135deg, #f43f5e, #a855f7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 5px rgba(244, 63, 94, 0.6)'
              }}>
                <Tv size={7} color="#fff" />
              </div>
            </button>

            {/* 3-Dots More Options Menu */}
            <div
              ref={moreMenuRef}
              className="chat-header-more-container"
              style={{ position: 'relative', zIndex: 500 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMoreMenu(prev => {
                    if (!prev) setMoreSubMenuOpen(false);
                    return !prev;
                  });
                }}
                className="icon-btn-ghost"
                title="More Options"
                style={{ width: '34px', height: '34px', borderRadius: '50%', background: showMoreMenu ? 'var(--hover-bg)' : 'transparent' }}
              >
                <MoreVertical size={18} />
              </button>

              <ChatHeaderMoreMenu
                showMoreMenu={showMoreMenu}
                setShowMoreMenu={setShowMoreMenu}
                moreSubMenuOpen={moreSubMenuOpen}
                setMoreSubMenuOpen={setMoreSubMenuOpen}
                isGroup={isGroup}
                activeChat={activeChat}
                onStartCall={onStartCall}
                onStartGroupCall={onStartGroupCall}
                setShowInChatSearch={setShowInChatSearch}
                inChatSearchInputRef={inChatSearchInputRef}
                setShowThemeModal={setShowThemeModal}
                setShowSolidThemeModal={setShowSolidThemeModal}
                setShowUserProfileModal={setShowUserProfileModal}
                setShowGroupProfileModal={setShowGroupProfileModal}
                chatSetting={chatSetting}
                isVanishMode={isVanishMode}
                handleToggleVanishMode={handleToggleVanishMode}
                isChatLockedState={isChatLockedState}
                handleToggleChatLockFromMenu={handleToggleChatLockFromMenu}
                isChatMutedState={isChatMutedState}
                handleToggleChatMuteFromMenu={handleToggleChatMuteFromMenu}
                handleClearCurrentChat={handleClearCurrentChat}
                onExportChat={handleExportChat}
                currentUserId={user?.id || user?._id}
                blockStatus={blockStatus}
                setBlockStatus={setBlockStatus}
                blockUser={blockUser}
                unblockUser={unblockUser}
              />

              {/* Pulse Aura Background Soundscape Dropdown Selector Card */}
              {showAuraMenu && (
                <div style={{
                  position: 'absolute',
                  top: '46px',
                  right: 0,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  padding: '8px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                  zIndex: 1100,
                  width: '220px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px'
                }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 8px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>🎵 Background Music</span>
                    <button onClick={() => setShowAuraMenu(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                      <X size={14} />
                    </button>
                  </div>

                  {/* Search Music Button (VIP Exclusive) */}
                  <button
                    onClick={() => {
                      setShowAuraMenu(false);
                      handleOpenMusic();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                      color: '#ffffff',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      textAlign: 'center',
                      margin: '4px 0'
                    }}
                  >
                    <Music size={16} />
                    <span>{chatMusicSong ? '🎵 Change Song' : '🎵 Search & Play Music'}</span>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'rgba(245, 158, 11, 0.2)',
                      border: '1px solid rgba(245, 158, 11, 0.55)',
                      padding: '2px 5px',
                      borderRadius: '5px'
                    }}>
                      <Crown size={12} color="#fbbf24" strokeWidth={2.4} fill="rgba(245, 158, 11, 0.3)" />
                    </span>
                  </button>

                  {/* Active Selected Song Badge if any */}
                  {chatMusicSong && (
                    <div style={{
                      padding: '8px',
                      borderRadius: '10px',
                      background: 'rgba(99, 102, 241, 0.15)',
                      border: '1px solid rgba(99, 102, 241, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <img
                          src={chatMusicSong.albumArt || `https://api.dicebear.com/7.x/identicon/svg?seed=${chatMusicSong.songTitle}`}
                          alt="Track"
                          style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', animation: 'spin 4s linear infinite' }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {chatMusicSong.songTitle}
                          </span>
                          <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {chatMusicSong.artistName}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleUpdateChatMusic(null)}
                        style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                        title="Remove Music"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {/* Mute Music / Sound Option */}
                  <button
                    onClick={() => {
                      if (chatMusicSong) handleUpdateChatMusic(null);
                      handleSelectAura('off');
                      setShowAuraMenu(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'transparent',
                      color: 'var(--text-muted)',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      textAlign: 'left'
                    }}
                  >
                    <VolumeX size={14} color="#ef4444" />
                    <span>Mute Music / Sound</span>
                  </button>

                  {/* Volume Adjustment Control Slider */}
                  <div style={{
                    padding: '8px 10px',
                    borderTop: '1px solid var(--border)',
                    marginTop: '4px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: '8px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-main)', fontWeight: 600 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Volume2 size={14} color="var(--accent)" /> Music Volume
                      </span>
                      <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{Math.round(auraVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={auraVolume}
                      onChange={(e) => {
                        const newVol = parseFloat(e.target.value);
                        setAuraVolume(newVol);
                        localStorage.setItem('pulsechat_aura_volume', String(newVol));
                        setPulseAuraVolume(newVol);
                      }}
                      style={{
                        width: '100%',
                        accentColor: 'var(--accent)',
                        cursor: 'pointer',
                        height: '4px'
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      ) : (
        <ChatMessageActionBar
          chatWallpaper={chatWallpaper}
          handleDismissActionMessage={handleDismissActionMessage}
          selectedActionMessages={selectedActionMessages}
          setSelectedActionMessages={setSelectedActionMessages}
          messages={messages}
          groupMembersMap={groupMembersMap}
          setReplyTo={setReplyTo}
          replyInputRef={replyInputRef}
          user={user}
          activeChat={activeChat}
          handleCopyMessages={handleCopyMessages}
          setShowForwardModal={setShowForwardModal}
          handleDeleteActionMessage={handleDeleteActionMessage}
          showActionMoreMenu={showActionMoreMenu}
          setShowActionMoreMenu={setShowActionMoreMenu}
          handleToggleStarMessages={handleToggleStarMessages}
          starredMsgIds={starredMsgIds}
          pinnedMessage={pinnedMessage}
          handlePinMessage={handlePinMessage}
          handleUnpinMessage={handleUnpinMessage}
          setShowMessageInfoModal={setShowMessageInfoModal}
          onStartEditMessage={handleStartEditMessage}
          isGroup={isGroup}
          blockUser={blockUser}
          setBlockStatus={setBlockStatus}
          setActionToast={setActionToast}
        />
      )}

      {/* Screenshot Alert Floating Banner */}
      {screenshotAlert && (
        <div style={{
          position: 'sticky',
          top: '8px',
          zIndex: 9999,
          margin: '6px 16px',
          background: 'linear-gradient(135deg, #ef4444, #dc2626)',
          color: '#fff',
          padding: '9px 16px',
          borderRadius: '16px',
          boxShadow: '0 6px 20px rgba(239, 68, 68, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          fontSize: '0.85rem',
          fontWeight: 700,
          border: '1px solid rgba(255,255,255,0.3)',
          animation: 'pulse 1.2s infinite'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} />
            <span>🚨 {screenshotAlert.takerName} took a screenshot of a Fog Snap!</span>
          </div>
          <button onClick={() => setScreenshotAlert(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '2px', display: 'flex' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {pinnedMessage && (
        <div
          className="pinned-message-banner chat-glass-bar"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 14px',
            background: (chatWallpaper && chatWallpaper !== 'none')
              ? 'color-mix(in srgb, var(--bg-card) 92%, transparent)'
              : 'var(--bg-card)',
            borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            fontSize: '0.82rem',
            color: 'var(--text-main)',
            zIndex: 15,
            position: 'relative',
            boxShadow: '0 2px 10px rgba(0,0,0,0.2)'
          }}
        >
          <div
            onClick={() => handleJumpToMessage(pinnedMessage.id)}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flex: 1, minWidth: 0 }}
            title="Click to jump to pinned message"
          >
            <Pin size={15} color="#f59e0b" style={{ flexShrink: 0, transform: 'rotate(45deg)' }} />
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: '#f59e0b', fontWeight: 700, marginRight: '6px' }}>Pinned:</span>
              <span style={{ color: 'var(--text-muted)' }}>
                {pinnedMessage.type === 'image' ? '📷 Photo' :
                 pinnedMessage.type === 'audio' ? '🎵 Voice Note' :
                 pinnedMessage.type === 'gift' ? '🎁 Sticker' :
                 pinnedMessage.type === 'poll' ? '📊 Poll' :
                 (pinnedMessage.content || 'Message')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUnpinMessage}
            className="icon-btn-ghost"
            style={{ width: '26px', height: '26px', borderRadius: '50%', padding: 0 }}
            title="Unpin message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Tap-outside Backdrop to dismiss Message Action */}
      {selectedActionMessages.length > 0 && (
        <div
          className="message-action-backdrop"
          onClick={handleDismissActionMessage}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.45)',
            zIndex: 40,
            touchAction: 'none'
          }}
        />
      )}

      {/* WhatsApp-Style Offline Indicator */}
      {!isNetConnected && (
        <div style={{
          background: '#18181b',
          borderBottom: '1px solid rgba(234, 179, 8, 0.45)',
          color: '#facc15',
          padding: '8px 16px',
          fontSize: '0.8rem',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
          zIndex: 120,
          position: 'relative'
        }}>
          <WifiOff size={15} color="#facc15" style={{ flexShrink: 0 }} />
          <span>Waiting for network · Messages will send automatically when online</span>
        </div>
      )}

        {/* Multi-Select Messages Action Bar */}
        {isMultiSelectMode && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px', background: 'rgba(99, 102, 241, 0.15)', borderTop: '1px solid var(--accent)', fontSize: '0.85rem' }}>
            <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
              Select Messages ({selectedMsgIds.length} selected)
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn-secondary"
                onClick={() => { setIsMultiSelectMode(false); setSelectedMsgIds([]); }}
                style={{ padding: '4px 10px', fontSize: '0.78rem' }}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={handleDeleteSelectedMessages}
                disabled={selectedMsgIds.length === 0}
                style={{ padding: '4px 12px', fontSize: '0.78rem', background: selectedMsgIds.length > 0 ? '#ef4444' : 'var(--bg-card)' }}
              >
                Delete Selected ({selectedMsgIds.length})
              </button>
            </div>
          </div>
        )}

        {/* In-Chat Search Bar Overlay (Message Finder) */}
        {showInChatSearch && (
          <div
            className="chat-glass-bar"
            style={{
              padding: '8px 14px',
              background: (chatWallpaper && chatWallpaper !== 'none')
                ? 'color-mix(in srgb, var(--bg-card) 92%, transparent)'
                : 'var(--bg-card)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              borderBottom: '1px solid var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              zIndex: 30,
              boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
              animation: 'pulseFadeIn 0.2s ease'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0, background: 'var(--hover-bg)', borderRadius: '20px', padding: '5px 12px', border: '1px solid var(--border)' }}>
              <Search size={15} color="var(--accent)" style={{ flexShrink: 0 }} />
              <input
                ref={inChatSearchInputRef}
                type="text"
                value={inChatSearchQuery}
                onChange={(e) => setInChatSearchQuery(e.target.value)}
                placeholder="Search words in conversation..."
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-main)',
                  fontSize: '0.86rem',
                  outline: 'none'
                }}
              />
              {inChatSearchQuery && (
                <button
                  type="button"
                  onClick={() => setInChatSearchQuery('')}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Match Counter & Jump Arrows */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <span style={{ fontSize: '0.76rem', color: matchedMessageIds.length > 0 ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: 600, minWidth: '42px', textAlign: 'center' }}>
                {inChatSearchQuery.trim() ? (matchedMessageIds.length > 0 ? `${searchMatchIndex + 1}/${matchedMessageIds.length}` : '0 found') : ''}
              </span>
              <button
                type="button"
                onClick={handlePrevSearchMatch}
                disabled={matchedMessageIds.length === 0}
                className="icon-btn-ghost"
                style={{ width: '28px', height: '28px', borderRadius: '50%', padding: 0, opacity: matchedMessageIds.length > 0 ? 1 : 0.35, cursor: matchedMessageIds.length > 0 ? 'pointer' : 'default' }}
                title="Previous match"
              >
                <ChevronUp size={16} />
              </button>
              <button
                type="button"
                onClick={handleNextSearchMatch}
                disabled={matchedMessageIds.length === 0}
                className="icon-btn-ghost"
                style={{ width: '28px', height: '28px', borderRadius: '50%', padding: 0, opacity: matchedMessageIds.length > 0 ? 1 : 0.35, cursor: matchedMessageIds.length > 0 ? 'pointer' : 'default' }}
                title="Next match"
              >
                <ChevronDown size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInChatSearch(false);
                  setInChatSearchQuery('');
                }}
                className="icon-btn-ghost"
                style={{ width: '28px', height: '28px', borderRadius: '50%', padding: 0, color: 'var(--text-muted)' }}
                title="Close search"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Live In-Line Translation Control Bar */}
        {showTranslateBar && (
          <div
            style={{
              padding: '7px 14px',
              background: (chatWallpaper && chatWallpaper !== 'none')
                ? 'color-mix(in srgb, var(--bg-card) 94%, transparent)'
                : 'var(--bg-card)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              borderBottom: '1px solid rgba(6, 182, 212, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              zIndex: 28,
              boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
              animation: 'pulseFadeIn 0.2s ease',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Globe size={15} color="#06b6d4" />
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#06b6d4' }}>
                  Live Translation:
                </span>
              </div>

              {/* Target Language Dropdown */}
              <select
                value={targetLang}
                onChange={(e) => {
                  const newLang = e.target.value;
                  setTargetLang(newLang);
                  try {
                    localStorage.setItem('pulsechat_target_lang', newLang);
                  } catch (_) {}
                  if (isAutoTranslateActive) {
                    messages.slice(-15).forEach(m => {
                      if (m.content && m.senderId !== user?.id && m.type !== 'deleted') {
                        handleTranslateMessage(m, newLang);
                      }
                    });
                  }
                }}
                style={{
                  background: 'var(--hover-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '3px 8px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {GLOBAL_LANGUAGES.map(l => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.name} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>

              {/* Auto Translate Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  const nextVal = !isAutoTranslateActive;
                  setIsAutoTranslateActive(nextVal);
                  try {
                    localStorage.setItem(`pulsechat_auto_translate_${chatId}`, String(nextVal));
                  } catch (_) {}
                  if (nextVal) {
                    setActionToast(`Auto-translate to ${targetLang.toUpperCase()} turned ON 🌐`);
                    messages.slice(-15).forEach(m => {
                      if (m.content && m.senderId !== user?.id && m.type !== 'deleted') {
                        handleTranslateMessage(m);
                      }
                    });
                  } else {
                    setActionToast('Auto-translate turned OFF');
                  }
                  setTimeout(() => setActionToast(''), 2500);
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  background: isAutoTranslateActive ? 'linear-gradient(135deg, #06b6d4, #3b82f6)' : 'var(--hover-bg)',
                  color: isAutoTranslateActive ? '#fff' : 'var(--text-muted)',
                  border: isAutoTranslateActive ? 'none' : '1px solid var(--border)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                {isAutoTranslateActive ? '⚡ Auto-Translate ON' : 'Auto-Translate OFF'}
              </button>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={() => setShowTranslateBar(false)}
              className="icon-btn-ghost"
              style={{ width: '26px', height: '26px', borderRadius: '50%', padding: 0, color: 'var(--text-muted)' }}
              title="Close translation bar"
            >
              <X size={15} />
            </button>
          </div>
        )}

      {/* Top Mood Timeline: Ultra-Slim Pencil Line with Micro Typography (Isolated React.memo) */}
      <ChatMoodTimeline
        messages={messages}
        cooldownMsg={cooldownMsg}
        isBlockedByMe={blockStatus.isBlockedByMe}
        isBlockedByThem={blockStatus.isBlockedByThem}
        chatId={chatId}
      />

      {/* Instagram-style Vanish Mode Alert Banner - Directly Below Mood Timeline */}
      {isVanishMode && (
        <div className="chat-glass-bar" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '7px 16px',
          background: 'linear-gradient(90deg, rgba(88, 28, 135, 0.5) 0%, rgba(126, 34, 206, 0.6) 50%, rgba(88, 28, 135, 0.5) 100%)',
          borderBottom: '1px solid rgba(192, 132, 252, 0.35)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          color: '#f3e8ff',
          fontSize: '0.78rem',
          fontWeight: 600,
          boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
          animation: 'fadeIn 0.2s ease-out',
          position: 'relative',
          zIndex: 8
        }}>
          <Ghost size={15} color="#c084fc" />
          <span>
            <strong>Vanish Mode Active</strong> · Messages will vanish permanently when the chat is closed
          </span>
          <button
            type="button"
            onClick={handleToggleVanishMode}
            style={{
              marginLeft: '8px',
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              borderRadius: '8px',
              padding: '2px 8px',
              color: '#ffffff',
              fontSize: '0.72rem',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Turn Off
          </button>
        </div>
      )}

      {/* Message Stream with Live Wallpaper Overlay & WhatsApp-Style Date Dividers */}
      <div
        ref={chatContainerRef}
        className="chat-messages-scroll-area chat-scroll-stream"
        onScroll={handleChatContainerScroll}
        onTouchStart={handleVanishTouchStart}
        onTouchMove={handleVanishTouchMove}
        onTouchEnd={handleVanishTouchEnd}
        onClick={() => {
          if (selectedActionMessages.length > 0) handleDismissActionMessage();
        }}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowAnchor: 'none',
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          position: 'relative',
          zIndex: selectedActionMessages.length > 0 ? 45 : 1,
          WebkitOverflowScrolling: 'touch',
          overscrollBehaviorY: 'contain',
          willChange: 'scroll-position',
          contain: 'layout style'
        }}
      >
        {/* Instagram-style Vanish Mode Swipe-Up Gesture Indicator */}
        {swipeUpDist > 35 && (
          <div
            className="vanish-swipe-indicator"
            style={{
              position: 'fixed',
              bottom: '90px',
              left: '50%',
              transform: `translateX(-50%) translateY(-${Math.min(swipeUpDist * 0.3, 35)}px)`,
              background: swipeUpDist >= 140
                ? 'linear-gradient(135deg, #a855f7, #c084fc)'
                : 'rgba(15, 23, 42, 0.92)',
              border: `1.5px solid ${swipeUpDist >= 140 ? '#e9d5ff' : 'rgba(168, 85, 247, 0.6)'}`,
              borderRadius: '24px',
              padding: '8px 18px',
              color: '#ffffff',
              fontSize: '0.78rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: swipeUpDist >= 140
                ? '0 0 24px rgba(168, 85, 247, 0.8), 0 4px 16px rgba(0,0,0,0.5)'
                : '0 4px 16px rgba(0,0,0,0.5)',
              zIndex: 9999,
              pointerEvents: 'none'
            }}
          >
            <Ghost size={16} color={swipeUpDist >= 140 ? '#ffffff' : '#c084fc'} />
            <span>
              {swipeUpDist >= 140
                ? (isVanishMode ? 'Release to turn off Vanish Mode' : 'Release to turn on Vanish Mode')
                : (isVanishMode ? 'Swipe up to turn off Vanish Mode' : 'Swipe up to turn on Vanish Mode')}
            </span>
          </div>
        )}
        {incomingWatchInvite && !showWatchParty && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            margin: '4px 8px 6px 8px',
            padding: '8px 12px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.2), rgba(168, 85, 247, 0.18))',
            border: '1px solid rgba(244, 63, 94, 0.45)',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: 'var(--text-main)'
          }}>
            <span>🍿 {incomingWatchInvite.senderName} started a Watch Party!</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => {
                  primeBackHistory('watch_party_invite');
                  setWatchPartyInitialUrl(incomingWatchInvite.videoId ? `https://www.youtube.com/watch?v=${incomingWatchInvite.videoId}` : '');
                  setShowWatchParty(true);
                  setIncomingWatchInvite(null);
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #f43f5e, #a855f7)',
                  color: '#fff',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Join Together
              </button>
              <button
                type="button"
                onClick={() => setIncomingWatchInvite(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {!isAnonymousBot && (
          <ChatE2eeNotice
            isGroup={isGroup}
            isSelfChat={!isGroup && Boolean(
              activeChatId && (
                (user?.id && String(activeChatId) === String(user.id)) ||
                (user?._id && String(activeChatId) === String(user._id)) ||
                (user?.username && String(activeChatId) === String(user.username))
              )
            )}
            partnerName={partnerNickname || activeChat?.displayName || activeChat?.username || ''}
          />
        )}

        {renderedMessagesList}

        {/* WhatsApp-Style Inline Animated Typing Bubble */}
        {isTyping && (
          <div
            className="inline-typing-bubble-container"
          >
            {isGroup && typingUser && (
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 600,
                  color: 'var(--primary-color, #10b981)',
                  marginBottom: '2px',
                  marginLeft: '8px'
                }}
              >
                {typingUser}
              </span>
            )}
            <div
              className="inline-typing-bubble"
              title={`${typingUser || 'Contact'} is typing...`}
            >
              <span className="typing-dot dot-1" />
              <span className="typing-dot dot-2" />
              <span className="typing-dot dot-3" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} style={{ overflowAnchor: 'none', height: '1px' }} />
      </div>

      {/* Floating "Scroll to Bottom" Button with New Messages Counter */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={() => {
            scrollToBottom('smooth');
            setShowScrollBottom(false);
            showScrollBottomRef.current = false;
            isPinnedToBottomRef.current = true;
            setNewScrolledMessagesCount(0);
            if (socket && chatId && !isGhostModeRef.current) {
              const canonical = getCanonicalChatId(chatId);
              const myVars = new Set([user?.id, user?._id, user?.username].filter(Boolean).map(String));
              const unreadMsgs = (messagesRef.current || []).filter(m =>
                m && !myVars.has(String(m.senderId)) && m.status !== 'read' && (!m.isEncrypted || m._decrypted || m.content)
              );
              if (unreadMsgs.length > 0) {
                socket.emit('mark_chat_read', {
                  chatId,
                  canonicalChatId: canonical,
                  userId: user?.id,
                  isGhost: false,
                  messageIds: unreadMsgs.map(m => m.id)
                });
              }
            }
          }}
          style={{
            position: 'absolute',
            bottom: replyTo ? '140px' : '78px',
            right: '18px',
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            background: 'var(--bg-card)',
            color: 'var(--accent)',
            border: '1.5px solid var(--border)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.45), 0 0 12px rgba(99, 102, 241, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            zIndex: 35,
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            animation: 'pulseModalPop 0.18s ease-out'
          }}
          title="Jump to latest message"
        >
          <ChevronDown size={22} strokeWidth={2.5} />
          {newScrolledMessagesCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: '-6px',
                right: '-4px',
                background: 'var(--accent)',
                color: '#fff',
                fontSize: '0.68rem',
                fontWeight: 800,
                minWidth: '18px',
                height: '18px',
                borderRadius: '9px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 4px',
                boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                border: '1.5px solid var(--bg-card)'
              }}
            >
              {newScrolledMessagesCount}
            </span>
          )}
        </button>
      )}

      {/* Clear Chat Undo Banner */}
      {clearedUndoSecs > 0 && (
        <div style={{
          position: 'relative',
          zIndex: 80,
          background: '#18181b',
          border: '1.5px solid rgba(239, 68, 68, 0.7)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderRadius: '14px',
          margin: '0 1rem 0.6rem 1rem',
          boxShadow: '0 8px 25px rgba(0,0,0,0.85)'
        }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>🧹</span> Chat cleared for {activeChat.displayName} ({clearedUndoSecs}s)
          </span>
          <button
            type="button"
            onClick={handleUndoClearChat}
            style={{
              background: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 16px',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(239, 68, 68, 0.5)'
            }}
          >
            ↩ Undo
          </button>
        </div>
      )}

      {/* Multi-Select Delete Undo Banner */}
      {multiDeleteUndoSecs > 0 && (
        <div style={{
          position: 'relative',
          zIndex: 80,
          background: '#18181b',
          border: '1.5px solid rgba(239, 68, 68, 0.7)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderRadius: '14px',
          margin: '0 1rem 0.6rem 1rem',
          boxShadow: '0 8px 25px rgba(0,0,0,0.85)'
        }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>🗑️</span> {multiDeleteBackupIds.length} messages deleted ({multiDeleteUndoSecs}s)
          </span>
          <button
            type="button"
            onClick={handleUndoMultiDelete}
            style={{
              background: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 16px',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(239, 68, 68, 0.5)'
            }}
          >
            ↩ Undo
          </button>
        </div>
      )}

      {/* Single Delete Undo Banner */}
      {undoMessageId && (
        <div style={{
          position: 'relative',
          zIndex: 80,
          background: '#18181b',
          border: '1.5px solid rgba(139, 92, 246, 0.7)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderRadius: '14px',
          margin: '0 1rem 0.6rem 1rem',
          boxShadow: '0 8px 25px rgba(0,0,0,0.85)'
        }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>🗑️</span> Message deleted
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            style={{
              background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 16px',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(139, 92, 246, 0.5)'
            }}
          >
            ↩ Undo
          </button>
        </div>
      )}

      {/* Cooldown Timer — elegant countdown bar (no red alert) */}
      {cooldownSecs > 0 && (
        <div style={{
          background: 'rgba(99, 102, 241, 0.12)',
          border: '1px solid rgba(99, 102, 241, 0.3)',
          color: 'var(--text-main)',
          borderRadius: '12px',
          margin: '0 1rem 0.5rem 1rem',
          padding: '8px 14px',
          boxShadow: '0 2px 10px rgba(99, 102, 241, 0.15)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={15} color="var(--accent)" />
              <span style={{ fontSize: '0.82rem', color: 'var(--text-main)' }}>
                ⏳ Sending in <strong style={{ color: 'var(--accent)' }}>{cooldownSecs}s</strong>...
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                onClick={sendCooldownNow}
                style={{
                  background: 'var(--accent)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '3px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Send Now
              </button>
              <button
                onClick={cancelCooldown}
                style={{
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  padding: '3px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            </div>
          </div>
          {/* Smooth animated countdown progress bar */}
          <div style={{ width: '100%', height: '3px', borderRadius: '2px', background: 'rgba(99, 102, 241, 0.15)', overflow: 'hidden' }}>
            <div style={{
              width: `${(cooldownSecs / 3) * 100}%`,
              height: '100%',
              borderRadius: '2px',
              background: 'var(--accent)',
              transition: 'width 1s linear'
            }} />
          </div>
        </div>
      )}

      {/* Bottom Pulse Streaks Badge & Daily Duo Pill (Isolated React.memo + 0ms GPU Feedback) */}
      {!isGroup && !blockStatus.isBlockedByMe && !blockStatus.isBlockedByThem && (
        <div style={{ padding: '0.15rem 1rem 0.15rem 1rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', background: 'transparent', position: 'relative', zIndex: 20 }}>
          <ChatStreakFlameButton
            streakCount={streakData?.streakCount || 0}
            streakShields={streakData?.streakShields || 0}
            onClick={() => setShowStreakModal(true)}
          />
          {!isAnonymousBot && friendshipStatus === 'friends' && !Boolean(
            activeChatId && (
              (user?.id && String(activeChatId) === String(user.id)) ||
              (user?._id && String(activeChatId) === String(user._id)) ||
              (user?.username && String(activeChatId) === String(user.username))
            )
          ) && (
            <DuoPromptPill
              chatId={chatId}
              partnerName={partnerNickname || activeChat?.displayName || activeChat?.username || 'Partner'}
              messages={deduplicatedMessages}
              myIdVariants={myIdVariantsSet}
              onSubmitAnswer={handleSendDuoPromptAnswer}
            />
          )}
        </div>
      )}

      {/* WhatsApp-Style Edit Message Preview Strip */}
      {editingMessage && (
        <div className="chat-glass-bar" style={{
          padding: '8px 16px',
          background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 85%, transparent)' : 'var(--bg-sidebar)',
          backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          position: 'relative',
          zIndex: 2
        }}>
          <div style={{ color: 'var(--accent)', flexShrink: 0 }}>
            <Edit3 size={16} />
          </div>
          <div style={{
            flex: 1,
            background: 'rgba(0,0,0,0.15)',
            borderLeft: '3px solid var(--accent)',
            borderRadius: '8px',
            padding: '6px 10px',
            minWidth: 0
          }}>
            <div style={{ fontWeight: 700, fontSize: '0.75rem', color: 'var(--accent)', marginBottom: '2px' }}>
              Editing message
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {editingMessage.content || ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingMessage(null);
              editingMessageRef.current = null;
              inputCapsuleRef.current?.clear();
            }}
            className="icon-btn-ghost"
            title="Cancel edit"
            style={{ flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* WhatsApp-Style Reply Preview Strip */}
      {replyTo && (
        <div className="chat-glass-bar" style={{
          padding: '8px 16px',
          background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 85%, transparent)' : 'var(--bg-sidebar)',
          backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          position: 'relative',
          zIndex: 2
        }}>
          <div style={{ color: 'var(--accent)', flexShrink: 0 }}>
            <CornerUpLeft size={16} />
          </div>
          <div style={{
            flex: 1,
            background: 'rgba(0,0,0,0.15)',
            borderLeft: '3px solid var(--accent)',
            borderRadius: '8px',
            padding: '6px 10px',
            minWidth: 0
          }}>
            <div style={{ fontWeight: 700, fontSize: '0.75rem', color: 'var(--accent)', marginBottom: '2px' }}>
              {replyTo.senderName || 'Someone'}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {replyTo.type === 'text'
                ? (replyTo.content || '')
                : replyTo.type === 'voice'
                  ? '🎤 Voice note'
                  : replyTo.type === 'image'
                    ? '🖼️ Photo'
                    : replyTo.type === 'video'
                      ? '🎥 Video'
                      : replyTo.type || 'Message'}
            </div>
          </div>
          <button
            onClick={() => setReplyTo(null)}
            className="icon-btn-ghost"
            title="Cancel reply"
            style={{ flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Block Banner or Input Bar */}
      {blockStatus.isBlockedByMe ? (
        <div className="chat-glass-bar" style={{
          padding: '1.1rem',
          background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 85%, transparent)' : 'var(--bg-sidebar)',
          backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          color: 'var(--text-muted)',
          fontSize: '0.9rem',
          position: 'relative',
          zIndex: 2
        }}>
          <Ban size={18} color="#ef4444" />
          <span>You have blocked this contact.</span>
          <button
            onClick={async () => {
              await unblockUser(activeChat.id);
              setBlockStatus(prev => ({ ...prev, isBlockedByMe: false }));
            }}
            className="btn-primary"
            style={{ padding: '5px 16px', fontSize: '0.82rem', borderRadius: '14px' }}
          >
            Unblock
          </button>
        </div>
      ) : blockStatus.isBlockedByThem ? (
        <div className="chat-glass-bar" style={{
          padding: '1.1rem',
          background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 85%, transparent)' : 'var(--bg-sidebar)',
          backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          color: 'var(--text-muted)',
          fontSize: '0.88rem',
          position: 'relative',
          zIndex: 2
        }}>
          <ShieldAlert size={18} color="var(--text-muted)" />
          <span>You cannot reply to this conversation.</span>
        </div>
      ) : (!isGroup && !isAnonymousBot && friendshipStatus !== 'friends') ? (
        <div className="chat-glass-bar" style={{
          padding: '0.85rem 1rem calc(0.85rem + env(safe-area-inset-bottom, 0px)) 1rem',
          background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 88%, transparent)' : 'var(--bg-sidebar)',
          backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          position: 'relative',
          zIndex: 2
        }}>
          {friendshipStatus === 'checking' ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', width: '100%', color: 'var(--text-muted)', fontSize: '0.84rem', padding: '4px 0' }}>
              <Clock size={16} color="var(--text-muted)" />
              <span>Checking sync status...</span>
            </div>
          ) : friendshipStatus === 'pending_sent' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Clock size={16} color="#f59e0b" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Sync request sent to {activeChat.displayName || activeChat.username}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Not synced yet — messaging unlocks once accepted
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelFriendRequest}
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: '#f87171',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: '16px',
                  padding: '6px 14px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  flexShrink: 0,
                  whiteSpace: 'nowrap'
                }}
                title="Cancel sync request"
              >
                Cancel Request
              </button>
            </>
          ) : friendshipStatus === 'pending_received' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Sparkles size={16} color="var(--accent)" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {activeChat.displayName || activeChat.username} wants to connect
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Accept sync request to unlock chat & calls
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAcceptFriendRequest}
                style={{
                  background: 'var(--accent, #6366f1)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '16px',
                  padding: '7px 16px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)',
                  flexShrink: 0,
                  whiteSpace: 'nowrap'
                }}
              >
                Accept
              </button>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Lock size={15} color="var(--accent)" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Not friends with {activeChat.displayName || activeChat.username}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Chat is unavailable until you sync
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSendFriendRequest}
                style={{
                  background: 'var(--accent, #6366f1)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '16px',
                  padding: '7px 16px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)',
                  flexShrink: 0,
                  whiteSpace: 'nowrap'
                }}
              >
                <Sparkles size={13} /> Sync
              </button>
            </>
          )}
        </div>
      ) : isAnonymousBot ? (
        <div className="chat-glass-bar" style={{
          padding: '1rem 1.2rem',
          paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          background: (chatWallpaper && chatWallpaper !== 'none') ? 'color-mix(in srgb, var(--bg-sidebar) 88%, transparent)' : 'var(--bg-sidebar)',
          backdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: (chatWallpaper && chatWallpaper !== 'none') ? 'blur(16px)' : 'none',
          borderTop: '1px solid rgba(168, 85, 247, 0.28)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
          position: 'relative',
          zIndex: 2,
          textAlign: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.15rem' }}>🤫</span>
            <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
              Anonymous Pulse Inbox
            </span>
            <span style={{
              fontSize: '0.64rem',
              padding: '2px 8px',
              borderRadius: '999px',
              background: 'rgba(168, 85, 247, 0.22)',
              border: '1px solid rgba(168, 85, 247, 0.5)',
              color: '#c084fc',
              fontWeight: 800
            }}>
              NGL Q&A
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '460px', lineHeight: 1.45 }}>
            Secret questions & messages from your Instagram Bio link arrive here! Tap <strong style={{ color: 'var(--text-main)' }}>"📸 Share to Instagram Story"</strong> on any message card above to post your answer.
          </p>
          <div style={{ display: 'flex', gap: '10px', width: '100%', maxWidth: '420px', marginTop: '2px' }}>
            <button
              type="button"
              onClick={() => {
                const shareUrl = typeof window !== 'undefined'
                  ? `${window.location.origin}/ask/@${user?.username || 'user'}`
                  : `https://pulsechat.me/ask/@${user?.username || 'user'}`;
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(shareUrl);
                }
                setActionToast('Bio link copied to clipboard! 🔗');
                setTimeout(() => setActionToast(''), 2500);
              }}
              style={{
                flex: 1,
                padding: '9px 14px',
                borderRadius: '14px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                color: 'var(--text-main)',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <Copy size={15} />
              <span>Copy Bio Link</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStoryCardModal(true)}
              style={{
                flex: 1,
                padding: '9px 14px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                border: 'none',
                color: '#fff',
                fontSize: '0.82rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(168, 85, 247, 0.35)',
                transition: 'all 0.15s ease'
              }}
            >
              <Sparkles size={15} />
              <span>Story Card 📸</span>
            </button>
          </div>
        </div>
      ) : (
        <>
        {/* Scheduled Messages Banner for active chat */}
        {chatScheduledMessages.length > 0 && (
          <div style={{
            background: 'rgba(245, 158, 11, 0.12)',
            borderTop: '1px solid rgba(245, 158, 11, 0.3)',
            padding: '7px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.78rem',
            color: 'var(--text-main)',
            position: 'relative',
            zIndex: 5
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, overflow: 'hidden' }}>
              <Clock size={14} color="#f59e0b" style={{ flexShrink: 0 }} />
              <span style={{ fontWeight: 700, color: '#f59e0b' }}>
                {chatScheduledMessages.length} Scheduled
              </span>
              <span style={{ color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                • Next at {new Date(chatScheduledMessages[0].scheduledTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: "{chatScheduledMessages[0].text.slice(0, 24)}"
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCancelScheduledMessage(chatScheduledMessages[0].id)}
              style={{
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '2px 8px',
                borderRadius: '8px',
                flexShrink: 0
              }}
              title="Cancel this scheduled message"
            >
              Cancel ✕
            </button>
          </div>
        )}

        <div style={{
          padding: '0.35rem 0.5rem',
          paddingBottom: 'calc(0.45rem + env(safe-area-inset-bottom, 0px))',
          background: 'transparent',
          borderTop: 'none',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          position: 'relative',
          zIndex: 2,
          width: '100%',
          boxSizing: 'border-box'
        }}>
          {showEmoji && (
            <EmojiPicker onSelectEmoji={handleSelectChatEmoji} onClose={handleCloseChatEmoji} />
          )}

          <input
            type="file"
            ref={fileInputRef}
            multiple
            accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar"
            onChange={handleFileSelect}
            style={{ display: 'none' }}
          />
          <input
            type="file"
            ref={dustImageInputRef}
            accept="image/*,video/*"
            onChange={(e) => handleSpecificMediaSelect(e, 'dust')}
            style={{ display: 'none' }}
          />

          {/* 4-Dot Quick Action Drawer - Isolated Memoized Component */}
          <ChatActionGridDrawer
            ref={actionGridRef}
            isOpen={showActionGrid}
            onClose={() => setShowActionGrid(false)}
            fileInputRef={fileInputRef}
            dustImageInputRef={dustImageInputRef}
            onOpen3DText={() => setShow3DTextModal(true)}
            onOpenGiftPicker={() => setShowGiftPicker(true)}
            onSendStealthDust={handleSendStealthDust}
            onOpenEmojiBurst={() => setShowEmojiBurstPicker(true)}
            onOpenCreatePoll={() => setShowCreatePoll(true)}
            onOpenScheduleModal={() => setShowScheduleModal(true)}
            onToggleTranslateBar={() => setShowTranslateBar(prev => !prev)}
            isAutoTranslateActive={isAutoTranslateActive}
          />

          {/* 3D Emoji Particle Rain Selector */}
          {showEmojiBurstPicker && (
            <div
              style={{
                position: 'absolute',
                bottom: 'calc(100% + 10px)',
                left: '12px',
                background: 'color-mix(in srgb, var(--accent) 26%, transparent)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1.5px solid var(--accent)',
                borderRadius: '20px',
                padding: '14px',
                boxShadow: '0 0 22px color-mix(in srgb, var(--accent) 55%, transparent), 0 4px 14px rgba(0,0,0,0.3)',
                zIndex: 1150,
                width: 'min(330px, 92vw)',
                maxHeight: '380px',
                display: 'flex',
                flexDirection: 'column',
                animation: 'pulseModalPop 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  🌧️ 3D Floating Emoji Rain
                </span>
                <button
                  type="button"
                  onClick={() => setShowEmojiBurstPicker(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Sparks Cost / VIP Perks Info */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.72rem',
                color: 'var(--text-muted)',
                marginBottom: '10px',
                padding: '5px 10px',
                background: 'rgba(255, 255, 255, 0.05)',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}>
                <span style={{ color: user?.isPro ? '#10b981' : '#38bdf8', fontWeight: 700 }}>
                  {user?.isPro ? '👑 VIP: FREE (0 Sparks)' : '⚡ Cost: 5 Sparks / rain'}
                </span>
                <span>Balance: <strong>{user?.pulseSparks ?? 0} ⚡</strong></span>
              </div>

              {/* Custom Any Emoji Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (customBurstEmoji.trim()) {
                    handleTriggerEmojiBurst(customBurstEmoji.trim());
                    setCustomBurstEmoji('');
                  }
                }}
                style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}
              >
                <input
                  type="text"
                  value={customBurstEmoji}
                  onChange={(e) => setCustomBurstEmoji(e.target.value)}
                  placeholder="Type or paste ANY emoji to rain..."
                  maxLength={10}
                  style={{
                    flex: 1,
                    background: 'var(--hover-bg)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    padding: '8px 12px',
                    fontSize: '0.86rem',
                    color: 'var(--text-main)',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  disabled={!customBurstEmoji.trim()}
                  style={{
                    background: 'linear-gradient(135deg, #0284c7, #0ea5e9)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '8px 14px',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    cursor: customBurstEmoji.trim() ? 'pointer' : 'default',
                    opacity: customBurstEmoji.trim() ? 1 : 0.6,
                    boxShadow: '0 2px 8px rgba(14, 165, 233, 0.4)'
                  }}
                >
                  Rain 🌧️
                </button>
              </form>

              {/* Popular Emojis Grid (Scrollable) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '8px',
                overflowY: 'auto',
                maxHeight: '190px',
                paddingRight: '2px'
              }}>
                {[
                  '🔥', '❤️', '⚡', '🎉',
                  '🚀', '💎', '💩', '🥳',
                  '😂', '🌟', '👑', '🦄',
                  '💀', '👻', '💯', '🌸',
                  '🍕', '🎯', '🏆', '🎸',
                  '👾', '🍔', '🌹', '💋',
                  '😈', '🥶', '🤯', '✨'
                ].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleTriggerEmojiBurst(emoji)}
                    style={{
                      fontSize: '1.6rem',
                      padding: '8px 2px',
                      background: 'var(--hover-bg)',
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'transform 0.12s ease'
                    }}
                    onMouseDown={(e) => e.currentTarget.style.transform = 'scale(1.2)'}
                    onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 4-Dot Feature Button Beside Typing Input Box */}
          {!showRecorder && (
            <button
              ref={actionGridBtnRef}
              type="button"
              onClick={() => {
                setShowActionGrid(prev => !prev);
                setShowEmoji(false);
              }}
              className="icon-btn-ghost interactive-action"
              title="Features & Attachments (4 Dots)"
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: showActionGrid ? 'var(--accent, #6366f1)' : 'var(--bg-card, #202c33)',
                color: showActionGrid ? '#fff' : 'var(--accent, #6366f1)',
                border: showActionGrid ? '1px solid var(--accent, #6366f1)' : '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'all 0.15s ease',
                cursor: 'pointer',
                boxShadow: showActionGrid ? '0 0 12px rgba(99, 102, 241, 0.4)' : 'none'
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="7" cy="7" r="2.5" />
                <circle cx="17" cy="7" r="2.5" />
                <circle cx="7" cy="17" r="2.5" />
                <circle cx="17" cy="17" r="2.5" />
              </svg>
            </button>
          )}

          {/* Camera Button Right Beside 4-Dot Menu */}
          {!showRecorder && (
            <button
              type="button"
              onClick={() => setShowSnapCamera(true)}
              className="icon-btn-ghost interactive-action"
              title="Snap Camera & Multi-Face Filters"
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'var(--bg-card, #202c33)',
                color: 'var(--text-muted, #8696a0)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'all 0.15s ease',
                cursor: 'pointer'
              }}
            >
              <Camera size={20} />
            </button>
          )}

          {showRecorder ? (
            <VoiceRecorder onSendVoice={handleSendVoice} onCancel={handleCancelRecorder} />
          ) : (
            <ChatInputCapsule
              ref={inputCapsuleRef}
              chatId={chatId}
              isGroup={isGroup}
              user={user}
              activeChat={activeChat}
              socket={socket}
              token={token}
              targetLang={targetLang}
              replyInputRef={replyInputRef}
              onSendText={handleSendText}
              onOpenScheduleModal={handleOpenScheduleModal}
              showEmoji={showEmoji}
              setShowEmoji={setShowEmoji}
              setShowActionGrid={setShowActionGrid}
              setShowRecorder={setShowRecorder}
              setActionToast={setActionToast}
              lastIncomingText={lastPartnerText}
            />
          )}
        </div>
        </>
      )}

      <ChatModalErrorBoundary onReset={() => {
        setShowGiftPicker(false);
        setShowTicTacToeModal(false);
        setShowChessModal(false);
        setShowArrowGameModal(false);
        setShowSparksWallet(false);
        setShowWhiteboard(false);
        setShowThemeModal(false);
        setShowSolidThemeModal(false);
        setShowProModal(false);
        setShowStreakModal(false);
        setShowVibeSelector(false);
        setShowChatMusicPicker(false);
        setShowForwardModal(false);
        setShowMessageInfoModal(false);
        setShowCustomizeReactionsModal(false);
        setShowNicknameModal(false);
        setShowStoryCardModal(false);
        setShowChatLockPinModal(false);
        setShowSnapCamera(false);
        setShowWatchParty(false);
      }}>
      <React.Suspense fallback={null}>
      {pendingMedia && (
        <MediaUploadModal
          mediaFile={pendingMedia}
          onSend={handleSendMedia}
          onClose={() => setPendingMedia(null)}
        />
      )}

      {showSnapCamera && (
        <SnapCameraModal
          isOpen={showSnapCamera}
          onClose={() => setShowSnapCamera(false)}
          onFallbackGallery={() => fileInputRef.current?.click()}
          partnerName={partnerNickname || activeChat?.displayName || activeChat?.username || ''}
          onSendSnap={(snapPayload) => {
            setShowSnapCamera(false);
            handleSendMedia(snapPayload);
          }}
        />
      )}

      {showWatchParty && (
        <WatchPartyModal
          isOpen={showWatchParty}
          onClose={() => {
            setShowWatchParty(false);
            setWatchPartyInitialUrl('');
          }}
          roomId={`chat_${chatId}`}
          chatId={chatId}
          partnerId={!isGroup ? (activeChat?.id || activeChat?._id || null) : null}
          partnerName={partnerNickname || activeChat?.displayName || activeChat?.username || 'Friend'}
          initialUrl={watchPartyInitialUrl}
          notifyChat={true}
          onShareLinkToChat={(shareUrl) => {
            handleSendText?.(`🍿 Join my Pulse Watch Party: ${shareUrl}`);
          }}
        />
      )}

      {showCreatePoll && (
        <CreatePollModal
          user={user}
          onClose={() => setShowCreatePoll(false)}
          onCreatePoll={handleCreatePoll}
          onOpenProModal={(tab = 'pro') => {
            setShowCreatePoll(false);
            setProModalTab(tab);
            setShowProModal(true);
          }}
        />
      )}

      {showWhiteboard && (
        <WhiteboardModal
          onClose={handleCloseWhiteboard}
          chatTitle={activeChat.displayName}
          chatId={chatId}
          onSendDrawing={handleSendDrawing}
          initialImage={whiteboardInitialImage}
          initialData={whiteboardInitialData}
        />
      )}

      {showUserProfileModal && (
        <UserProfileModal
          targetUser={{ ...activeChat, avatar: chatAvatar || activeChat.avatar, isPro: chatIsPro }}
          onClose={() => setShowUserProfileModal(false)}
          onStartCall={onStartCall}
          onOpenFullDp={onOpenFullDp}
          messages={messages}
          onDeleteMessages={(ids) => {
            if (socket && chatId) {
              socket.emit('delete_multiple_messages', { messageIds: ids, chatId });
            }
            setMessages(prev => prev.map(m => ids.includes(m.id) ? { ...m, type: 'deleted', content: 'This message was deleted' } : m));
          }}
          onForwardMessages={(msgs) => {
            setSelectedActionMessages(msgs);
            setShowForwardModal(true);
          }}
        />
      )}

      {showChatLockPinModal && (
        <PinLockModal
          isOpen={true}
          mode={chatLockPinMode}
          title={isChatLockedState ? 'Unlock Chat' : (chatLockPinMode === 'setup' ? 'Set Chat Lock PIN' : 'Confirm PIN to Lock')}
          description={isChatLockedState ? 'Enter your 4-digit security PIN to unlock this chat' : (chatLockPinMode === 'setup' ? 'Create a 4-digit PIN to protect locked chats' : 'Enter your 4-digit PIN to lock this chat')}
          onSuccess={handleChatLockPinSuccess}
          onClose={() => setShowChatLockPinModal(false)}
          onCancel={() => setShowChatLockPinModal(false)}
        />
      )}

      {showGroupProfileModal && (
        <GroupProfileModal
          group={activeChat}
          onClose={() => setShowGroupProfileModal(false)}
          onGroupUpdated={(updatedGroup) => {
            if (updatedGroup) {
              if (updatedGroup.name) {
                activeChat.displayName = updatedGroup.name;
                activeChat.name = updatedGroup.name;
                setChatDisplayName(updatedGroup.name);
              }
              if (updatedGroup.avatar) {
                activeChat.avatar = updatedGroup.avatar;
                setChatAvatar(updatedGroup.avatar);
              }
              updateGroupInStorage(updatedGroup.id || activeChat.id, updatedGroup, user?.id);
            }
          }}
          onStartCall={onStartCall}
          onOpenFullDp={onOpenFullDp}
        />
      )}

      {showThemeModal && (
        <ChatThemeModal
          chatId={chatId}
          currentTheme={chatTheme}
          onSelectTheme={handleSelectChatTheme}
          currentWallpaper={chatWallpaper}
          onSelectWallpaper={handleSelectChatWallpaper}
          customWallpaper={customWallpaper}
          onSetCustomWallpaper={handleSetCustomWallpaper}
          onClose={() => setShowThemeModal(false)}
        />
      )}

      {showSolidThemeModal && (
        <SolidThemeModal
          currentTheme={chatTheme}
          onClose={() => setShowSolidThemeModal(false)}
          onSelectTheme={handleSelectChatTheme}
        />
      )}

      {showGiftPicker && (
        <GiftPickerModal
          chatId={chatId}
          receiverId={activeChat?.id}
          receiverName={activeChat?.displayName || activeChat?.username}
          isGroup={isGroup}
          onClose={() => setShowGiftPicker(false)}
          onOpenSparksStore={() => {
            setShowGiftPicker(false);
            setShowSparksWallet(true);
          }}
        />
      )}

      {showProModal && (
        <PulseProModal
          initialTab={proModalTab}
          onClose={() => setShowProModal(false)}
        />
      )}

      {show3DTextModal && (
        <Animated3DTextModal
          onClose={() => setShow3DTextModal(false)}
          onSend3D={handleSend3DText}
          onOpenProModal={(tab = 'pro') => {
            setShow3DTextModal(false);
            setProModalTab(tab);
            setShowProModal(true);
          }}
        />
      )}

      {/* Mobile-OS App Folder Expanded Modal */}
      {showAppsFolderModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowAppsFolderModal(false)}
          style={{
            zIndex: 1000,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '310px',
              background: 'var(--bg-card)',
              borderRadius: '26px',
              border: '1px solid var(--border)',
              padding: '1.25rem 1.1rem',
              boxShadow: '0 20px 40px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08)',
              animation: 'folderPopIn 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            {/* Folder Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '1.25rem',
              paddingBottom: '0.65rem',
              borderBottom: '1px solid var(--border)'
            }}>
              {appsFolderView === 'games' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setAppsFolderView('main')}
                    className="icon-btn-ghost"
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      background: 'rgba(255, 255, 255, 0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-main)',
                      padding: 0
                    }}
                    title="Back to Apps"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      Games
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Choose a game to play
                    </p>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '9px',
                    background: 'rgba(99, 102, 241, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent)'
                  }}>
                    <Sparkles size={16} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      Chat Apps
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Instant live features
                    </p>
                  </div>
                </div>
              )}
              <button
                onClick={() => setShowAppsFolderModal(false)}
                className="icon-btn-ghost"
                style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'transparent' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Folder App Grid (Mobile App Icon Style) */}
            {appsFolderView === 'main' ? (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '14px 10px',
                textAlign: 'center'
              }}>
                {/* App 1: Unified Games Button */}
                <button
                  type="button"
                  onClick={() => setAppsFolderView('games')}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 6px 16px rgba(236, 72, 153, 0.42)',
                    marginBottom: '7px',
                    position: 'relative'
                  }}>
                    <Gamepad2 size={27} />
                    <span style={{
                      position: 'absolute',
                      top: '-4px',
                      right: '-4px',
                      background: '#10b981',
                      color: '#fff',
                      fontSize: '0.62rem',
                      fontWeight: 800,
                      padding: '1px 5px',
                      borderRadius: '8px',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
                    }}>
                      2
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    Games
                  </span>
                </button>

                {/* App 2: Live Drawboard */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAppsFolderModal(false);
                    handleOpenWhiteboard();
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 6px 16px rgba(16, 185, 129, 0.42)',
                    marginBottom: '7px'
                  }}>
                    <Presentation size={26} />
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    Drawboard
                  </span>
                </button>

                {/* App 3: Background Music */}
                <button
                  type="button"
                  onClick={handleOpenMusic}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 6px 16px rgba(245, 158, 11, 0.42)',
                    marginBottom: '7px',
                    position: 'relative'
                  }}>
                    <Music size={26} />
                    {!user?.isPro && (
                      <span style={{ position: 'absolute', top: -4, right: -4, fontSize: '0.8rem' }}>👑</span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    Music {!user?.isPro ? '👑' : ''}
                  </span>
                </button>

                {/* App 4: Theatre (Watch Party) */}
                <button
                  type="button"
                  onClick={() => {
                    primeBackHistory('watch_party_folder');
                    setShowAppsFolderModal(false);
                    setWatchPartyInitialUrl('');
                    setShowWatchParty(true);
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, #f43f5e, #a855f7)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 6px 16px rgba(244, 63, 94, 0.42)',
                    marginBottom: '7px'
                  }}>
                    <Tv size={26} />
                  </div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    Theatre
                  </span>
                </button>
              </div>
            ) : (
              /* Games Sub-View */
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '14px 16px',
                textAlign: 'center',
                padding: '4px 6px'
              }}>
                {/* Game 1: Live Arrow Battle */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAppsFolderModal(false);
                    handleOpenArrowGame();
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, #ec4899, #f43f5e)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 6px 16px rgba(236, 72, 153, 0.42)',
                    marginBottom: '7px'
                  }}>
                    <Gamepad2 size={28} />
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    Arrow Battle
                  </span>
                  <span style={{ fontSize: '0.62rem', color: '#f59e0b', fontWeight: 800, marginTop: '2px' }}>
                    👑 PRO / ⚡ 5
                  </span>
                </button>

                {/* Game 2: Tic-Tac-Toe Arena */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAppsFolderModal(false);
                    handleOpenTicTacToe();
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(236, 72, 153, 0.22))',
                    border: '1.5px solid rgba(56, 189, 248, 0.55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 6px 16px rgba(56, 189, 248, 0.35)',
                    marginBottom: '7px'
                  }}>
                    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
                      <line x1="7" y1="9" x2="19" y2="27" stroke="#38bdf8" strokeWidth="4.2" strokeLinecap="round" />
                      <line x1="19" y1="9" x2="7" y2="27" stroke="#38bdf8" strokeWidth="4.2" strokeLinecap="round" />
                      <circle cx="27" cy="18" r="7.2" stroke="#ec4899" strokeWidth="4.2" />
                    </svg>
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    Tic-Tac-Toe
                  </span>
                  <span style={{ fontSize: '0.62rem', color: '#f59e0b', fontWeight: 800, marginTop: '2px' }}>
                    👑 PRO / ⚡ 5
                  </span>
                </button>

                {/* Game 3: 3D Chess 1v1 */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAppsFolderModal(false);
                    handleOpenChess();
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '6px 4px',
                    borderRadius: '16px',
                    transition: 'transform 0.18s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '17px',
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(217, 119, 6, 0.22))',
                    border: '1.5px solid rgba(245, 158, 11, 0.55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 6px 16px rgba(245, 158, 11, 0.35)',
                    marginBottom: '7px'
                  }}>
                    <span style={{ fontSize: '28px' }}>♟️</span>
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.2 }}>
                    3D Chess
                  </span>
                  <span style={{ fontSize: '0.62rem', color: '#f59e0b', fontWeight: 800, marginTop: '2px' }}>
                    👑 PRO / ⚡ 5
                  </span>
                </button>
              </div>
            )}
            <style>{`
              @keyframes folderPopIn {
                0% { transform: scale(0.88); opacity: 0; }
                100% { transform: scale(1); opacity: 1; }
              }
            `}</style>
          </div>
        </div>
      )}

      {showTicTacToeModal && (
        <TicTacToeModal
          chatId={chatId}
          partnerName={chatDisplayName || activeChat?.displayName}
          hostId={tictactoeHostId}
          onClose={handleCloseTicTacToe}
          onOpenSparksWallet={handleOpenSparksWallet}
        />
      )}

      {showChessModal && (
        <React.Suspense fallback={null}>
          <ChatChessModal
            chatId={chatId}
            partnerName={chatDisplayName || activeChat?.displayName}
            partnerAvatar={activeChat?.avatar}
            partnerId={isGroup ? '' : (activeChat?.id || activeChat?._id)}
            onClose={() => handleCloseChess(true)}
          />
        </React.Suspense>
      )}

      {showArrowGameModal && (
        <LiveArrowGameModal
          activeChat={activeChat}
          onClose={handleCloseArrowGame}
        />
      )}

      {sparksPromptConfig && (
        <SparksFeaturePromptModal
          isOpen={Boolean(sparksPromptConfig)}
          onClose={() => setSparksPromptConfig(null)}
          featureKey={sparksPromptConfig.featureKey}
          featureName={sparksPromptConfig.featureName}
          sparksCost={sparksPromptConfig.sparksCost}
          icon={sparksPromptConfig.icon}
          description={sparksPromptConfig.description}
          onSuccess={sparksPromptConfig.onSuccess}
          onOpenProModal={() => {
            setSparksPromptConfig(null);
            setShowProModal(true);
          }}
        />
      )}

      {showChatMusicPicker && (
        <MusicPickerModal
          isOpen={showChatMusicPicker}
          onClose={() => setShowChatMusicPicker(false)}
          selectedSong={chatMusicSong}
          onSelectSong={(song) => {
            handleUpdateChatMusic(song);
            setShowChatMusicPicker(false);
          }}
        />
      )}

      {/* Forward Modal */}
      {showForwardModal && selectedActionMessages.length > 0 && (
        <ForwardModal
          messages={selectedActionMessages}
          message={selectedActionMessages[0]}
          currentUserId={user?.id}
          onClose={() => setShowForwardModal(false)}
          onForward={handleForwardMessage}
        />
      )}

      {/* Message Info Modal */}
      {showMessageInfoModal && selectedActionMessage && (
        <MessageInfoModal
          message={selectedActionMessage}
          isMine={Boolean(
            selectedActionMessage.senderId && (
              String(selectedActionMessage.senderId) === String(user?.id || '') ||
              String(selectedActionMessage.senderId) === String(user?._id || '') ||
              String(selectedActionMessage.senderId) === String(user?.username || '')
            )
          )}
          onClose={() => setShowMessageInfoModal(false)}
        />
      )}

      {/* Unlimited Emoji Picker Modal */}
      {showUnlimitedEmojiPicker && actionMessageForEmoji && (
        <div
          className="modal-overlay"
          style={{ zIndex: 9999 }}
          onClick={() => { setShowUnlimitedEmojiPicker(false); setActionMessageForEmoji(null); }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '380px',
              width: '92vw',
              padding: '12px',
              borderRadius: '20px',
              background: 'var(--bg-card)',
              border: '1px solid rgba(255,255,255,0.12)',
              boxShadow: '0 20px 50px rgba(0,0,0,0.6)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px 10px 8px', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
                React with Emoji
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setShowCustomizeReactionsModal(true)}
                  className="icon-btn-ghost"
                  style={{
                    padding: '4px 10px',
                    height: '28px',
                    borderRadius: '14px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'rgba(255,255,255,0.06)'
                  }}
                  title="Customize default reaction emojis"
                >
                  <SlidersHorizontal size={13} />
                  <span>Set Defaults</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowUnlimitedEmojiPicker(false); setActionMessageForEmoji(null); }}
                  className="icon-btn-ghost"
                  style={{ width: '30px', height: '30px', borderRadius: '50%' }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div style={{ height: '360px', marginTop: '6px' }}>
              <EmojiPicker
                inline={true}
                onSelectEmoji={(em) => {
                  recordRecentReaction(em);
                  if (socket && user?.id && actionMessageForEmoji) {
                    const curMsg = actionMessageForEmoji;
                    const existingReactions = { ...(curMsg.reactions || {}) };
                    const userList = Array.isArray(existingReactions[em]) ? [...existingReactions[em]] : [];
                    if (userList.includes(user.id)) {
                      existingReactions[em] = userList.filter(u => u !== user.id);
                      if (existingReactions[em].length === 0) delete existingReactions[em];
                    } else {
                      existingReactions[em] = [...userList, user.id];
                    }
                    socket.emit('add_reaction', {
                      messageId: curMsg.id,
                      chatId,
                      emoji: em,
                      userId: user.id,
                      reactions: existingReactions
                    });
                    setMessages(prev => prev.map(m => (m.id === curMsg.id || m._id === curMsg.id || m.clientTempId === curMsg.id) ? { ...m, reactions: existingReactions } : m));
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('pulsechat_trigger_emoji_burst', {
                        detail: { emoji: em || '❤️', mode: 'reaction', duration: 3 }
                      }));
                    }
                  }
                  setShowUnlimitedEmojiPicker(false);
                  setActionMessageForEmoji(null);
                  handleDismissActionMessage();
                }}
                onClose={() => {
                  setShowUnlimitedEmojiPicker(false);
                  setActionMessageForEmoji(null);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Toast Notification */}
      {actionToast && (
        <div style={{
          position: 'fixed',
          bottom: '85px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(15, 23, 42, 0.96)',
          color: '#fff',
          border: '1px solid rgba(255,255,255,0.18)',
          borderRadius: '30px',
          padding: '8px 20px',
          fontSize: '0.84rem',
          fontWeight: 600,
          boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          pointerEvents: 'none',
          backdropFilter: 'blur(12px)',
          animation: 'fadeInUp 0.2s ease'
        }}>
          <span>{actionToast}</span>
        </div>
      )}

      {/* Delete Message Confirmation Modal with Cancel Option */}
      {deleteModalMessages && deleteModalMessages.length > 0 && (() => {
        const canDeleteForEveryone = deleteModalMessages.every(m => m.senderId === user.id);
        const count = deleteModalMessages.length;
        return (
          <div
            className="modal-overlay"
            style={{ zIndex: 99999 }}
            onClick={() => setDeleteModalMessages(null)}
          >
            <div
              className="modal-card"
              style={{
                maxWidth: '360px',
                width: '90vw',
                padding: '20px',
                borderRadius: '20px',
                background: 'var(--bg-card)',
                border: '1px solid rgba(255,255,255,0.12)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.7)',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Trash2 size={20} color="#ef4444" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {count > 1 ? `Delete ${count} Messages?` : 'Delete Message?'}
                  </h3>
                  <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {canDeleteForEveryone
                      ? (count > 1 ? `Delete ${count} selected messages.` : 'Choose an option to delete this message.')
                      : 'Delete for everyone is only available for messages sent by you.'}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                {canDeleteForEveryone && (
                  <button
                    type="button"
                    onClick={() => {
                      const ids = (deleteModalMessages || [])
                        .map(m => m.id || m._id || m.clientTempId)
                        .filter(id => id && String(id).trim().length > 0 && String(id) !== 'undefined' && String(id) !== 'null')
                        .map(id => String(id).trim());
                      if (ids.length > 0) {
                        const idSet = new Set(ids);
                        setMessages(prev => {
                          const next = prev.map(m => {
                            const isMatch = Boolean(
                              (m.id && idSet.has(String(m.id).trim())) ||
                              (m._id && idSet.has(String(m._id).trim())) ||
                              (m.clientTempId && idSet.has(String(m.clientTempId).trim()))
                            );
                            return isMatch ? { ...m, type: 'deleted', content: 'This message was deleted', mediaUrl: null, audioUrl: null, pollData: null } : m;
                          });
                          setCachedMessages(chatId, next);
                          return next;
                        });
                        markCachedMessagesDeleted(chatId, ids);
                        ids.forEach(targetId => {
                          if (socket) socket.emit('delete_message', { messageId: targetId, chatId });
                          handleTriggerUndoToast(targetId);
                        });
                      }
                      setDeleteModalMessages(null);
                      handleDismissActionMessage();
                      try { playSound('sent'); } catch {}
                    }}
                    style={{
                      width: '100%',
                      padding: '11px 16px',
                      borderRadius: '12px',
                      background: '#ef4444',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 600,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)'
                    }}
                  >
                    <Trash2 size={16} />
                    <span>Delete for Everyone</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const ids = (deleteModalMessages || [])
                      .map(m => m.id || m._id || m.clientTempId)
                      .filter(id => id && String(id).trim().length > 0 && String(id) !== 'undefined' && String(id) !== 'null')
                      .map(id => String(id).trim());
                    ids.forEach(targetId => {
                      handleDeleteLocalMessage(targetId);
                      handleTriggerUndoToast(targetId);
                    });
                    setDeleteModalMessages(null);
                    handleDismissActionMessage();
                  }}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: '12px',
                    background: 'rgba(255, 255, 255, 0.08)',
                    color: 'var(--text-main)',
                    border: '1px solid var(--border)',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <span>Delete for Me</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteModalMessages(null)}
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: '12px',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    marginTop: '2px'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Set Default Reaction Emojis Modal */}
      {showCustomizeReactionsModal && (
        <SetDefaultReactionsModal
          onClose={() => setShowCustomizeReactionsModal(false)}
          onSaved={() => {
            setActionToast('Default reaction emojis saved! ✨');
            setTimeout(() => setActionToast(''), 2200);
          }}
        />
      )}

      {/* Story / Vibe Viewer Modal */}
      {selectedStoryVibeGroup && (
        <VibeViewerModal
          vibeGroup={selectedStoryVibeGroup}
          initialVibeId={selectedStoryVibeId}
          onClose={() => {
            setSelectedStoryVibeGroup(null);
            setSelectedStoryVibeId(null);
          }}
        />
      )}

      {/* Sparks Wallet Modal */}
      {showSparksWallet && (
        <SparksWalletModal onClose={() => setShowSparksWallet(false)} />
      )}

      {/* Pulse Streaks & Freeze Shield Modal */}
      {showStreakModal && (
        <PulseStreakModal
          chatId={chatId}
          partnerName={chatDisplayName || activeChat?.displayName || activeChat?.name || 'Friend'}
          currentUserId={currentUserId}
          streakCount={streakData?.streakCount || 0}
          streakShields={streakData?.streakShields || 0}
          shieldsCount={streakData?.streakShields || 0}
          userSparks={user?.pulseSparks || 0}
          lastStreakDate={streakData?.lastStreakDate}
          onClose={() => setShowStreakModal(false)}
          onFreezeBought={(newShields, newSparks) => {
            setStreakData(prev => ({ ...prev, streakShields: newShields }));
            if (typeof updateUserProfile === 'function' && newSparks !== undefined) {
              updateUserProfile({ ...user, pulseSparks: newSparks });
            }
          }}
          onStreakUpdated={(updated) => setStreakData(prev => ({ ...prev, ...updated }))}
        />
      )}

      {/* Pulse Vibe & Live Aura Modal */}
      {showVibeSelector && (
        <VibeAuraSelectorModal
          onClose={() => setShowVibeSelector(false)}
          currentAura={myAura}
        />
      )}

      {/* Schedule Message Modal (Send Later / Birthday Wish) */}
      {showScheduleModal && (
        <ScheduleMessageModal
          initialText={scheduleInitialText || text || ''}
          onSchedule={handleScheduleMessage}
          onClose={() => setShowScheduleModal(false)}
        />
      )}

      {/* Mutual In-Chat Nicknames Modal */}
      {showNicknameModal && (
        <ChatNicknameModal
          isOpen={showNicknameModal}
          onClose={() => setShowNicknameModal(false)}
          chatId={chatId}
          partner={activeChat}
          currentUser={user}
          nicknames={chatSetting?.nicknames || {}}
          onNicknameUpdated={(targetUserId, newNick, newNicknames) => {
            setChatSetting(prev => ({
              ...prev,
              nicknames: newNicknames
            }));
            window.dispatchEvent(new CustomEvent('pulsechat_nickname_updated', {
              detail: { chatId, targetUserId, nickname: newNick, nicknames: newNicknames }
            }));
          }}
        />
      )}

      {/* One-Click Insta Story Card Modal */}
      {showStoryCardModal && (
        <ShareableStoryCardModal
          user={user}
          onClose={() => setShowStoryCardModal(false)}
        />
      )}
      </React.Suspense>
      </ChatModalErrorBoundary>
    </div>
  );
}
