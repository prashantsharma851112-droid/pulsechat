import React, { useState, useEffect, useRef, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Share2,
  Users,
  Link2,
  Camera,
  Video,
  VideoOff,
  RefreshCw,
  Check,
  Tv,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  FolderOpen,
  KeyRound,
  Leaf,
  ExternalLink,
  MessageCircle,
  Captions,
  Send,
  ListPlus,
  ListVideo,
  PictureInPicture2,
  SkipForward,
  Trash2
} from 'lucide-react';
import { Search } from 'lucide-react';
import { SocketContext } from '../../context/SocketContext';
import { AuthContext } from '../../context/AuthContext';
import { useBackHandler } from '../../utils/backNavigation';
import { BACKEND_URL, getPublicAppOrigin } from '../../utils/config';

function buildWatchRtcConfig() {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  const envTurnUrls = String(import.meta.env.VITE_TURN_URLS || '').trim();
  if (envTurnUrls) {
    const urls = envTurnUrls.split(',').map((u) => u.trim()).filter(Boolean);
    if (urls.length > 0) {
      servers.push({
        urls,
        username: String(import.meta.env.VITE_TURN_USERNAME || ''),
        credential: String(import.meta.env.VITE_TURN_CREDENTIAL || '')
      });
    }
  }

  servers.push(
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelay',
      credential: 'openrelay'
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelay',
      credential: 'openrelay'
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelay',
      credential: 'openrelay'
    }
  );

  return { iceServers: servers, iceCandidatePoolSize: 8 };
}

const WATCH_RTC_CONFIG = buildWatchRtcConfig();

function convertSrtToVtt(rawText) {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return 'WEBVTT\n\n';
  if (/^WEBVTT/i.test(normalized)) return normalized;
  const converted = normalized.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${converted}\n`;
}

function RemotePeerAudio({ stream, muted, onAutoplayBlocked }) {
  const audioRef = useRef(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    el.muted = Boolean(muted);
    el.volume = 1.0;
    const p = el.play?.();
    if (p && typeof p.catch === 'function') {
      p.catch(() => onAutoplayBlocked?.());
    }
  }, [stream, muted, onAutoplayBlocked]);

  return <audio ref={audioRef} autoPlay playsInline muted={Boolean(muted)} style={{ display: 'none' }} />;
}

/**
 * Canonicalize Watch Party room IDs so WATCH-3856, 3856, watch 3856, ?watchRoom=..., and chat_<id1>_<id2> match identically.
 */
export function canonicalWatchRoomId(raw) {
  let clean = String(raw || '').trim();
  if (!clean) return '';
  const queryMatch = clean.match(/[?&]watchRoom=([^&#\s]+)/i);
  if (queryMatch && queryMatch[1]) {
    try { clean = decodeURIComponent(queryMatch[1]); } catch (_) { clean = queryMatch[1]; }
  }
  const safe = clean.replace(/[^A-Za-z0-9_:\s-]/g, '').trim();
  if (!safe) return '';
  const lower = safe.toLowerCase();
  if (/^\d{4,6}$/.test(lower)) {
    return `watch-${lower}`;
  }
  const watchMatch = lower.match(/^watch[\s_-]*([a-z0-9]+)$/);
  if (watchMatch && watchMatch[1]) {
    return `watch-${watchMatch[1]}`;
  }
  const compact = lower.replace(/\s+/g, '');
  if (compact.startsWith('chat_')) {
    const body = compact.slice(5);
    if (!body.startsWith('group_')) {
      const parts = body.split('_').filter(Boolean);
      if (parts.length === 2) {
        return `chat_${parts.sort().join('_')}`;
      }
    }
  }
  return compact;
}

/**
 * Extract 11-character YouTube Video ID from watch, youtu.be, shorts, live, embed URLs, or pasted share text.
 */
export function extractYouTubeId(input) {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;

  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const target = urlMatch ? urlMatch[0] : trimmed;

  try {
    const withProto = /^https?:\/\//i.test(target) ? target : `https://${target}`;
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0] || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['shorts', 'live', 'embed', 'v'].includes(parts[0])) {
        const candidate = parts[1];
        return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : '';
      }
    }
  } catch (_) {}

  const regexMatch = target.match(/(?:v=|\/shorts\/|\/live\/|\/embed\/|\/v\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (regexMatch && regexMatch[1]) return regexMatch[1];
  return '';
}

/**
 * Resolve YouTube, direct MP4/WebM/HLS streams, web video embeds (Vimeo, Dailymotion, Google Drive, Streamable), or generic web video URLs.
 */
export function resolveWatchVideoSource(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    return { kind: 'youtube', videoId: ytId, mediaUrl: '', title: '' };
  }

  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;
  let parsed;
  try {
    const withProto = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    parsed = new URL(withProto);
  } catch (_) {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const path = parsed.pathname || '';

  // Vimeo share link -> embed player
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = path.match(/\/(?:video\/)?(\d+)/);
    if (m && m[1]) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://player.vimeo.com/video/${m[1]}?autoplay=1`,
        title: `Vimeo #${m[1]}`
      };
    }
  }

  // Dailymotion share link -> embed player
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const m = host === 'dai.ly' ? path.match(/^\/([A-Za-z0-9]+)/) : path.match(/\/(?:embed\/)?video\/([A-Za-z0-9]+)/);
    if (m && m[1]) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://www.dailymotion.com/embed/video/${m[1]}?autoplay=1`,
        title: 'Dailymotion Video'
      };
    }
  }

  // Google Drive shared video -> embed preview
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    const idParam = parsed.searchParams.get('id');
    const driveId = fileMatch?.[1] || idParam || '';
    if (driveId) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        title: 'Google Drive Video'
      };
    }
  }

  // Streamable share link -> embed player
  if (host === 'streamable.com') {
    const m = path.match(/\/(?:e\/)?([A-Za-z0-9]+)/);
    if (m && m[1]) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://streamable.com/e/${m[1]}`,
        title: 'Streamable Video'
      };
    }
  }

  // Ok.ru share link -> embed player
  if (host === 'ok.ru' || host === 'odnoklassniki.ru') {
    const m = path.match(/\/(?:video|videoembed)\/(\d+)/);
    if (m && m[1]) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://ok.ru/videoembed/${m[1]}?autoplay=1`,
        title: 'OK.ru Video'
      };
    }
  }

  // Twitch VOD / Channel link -> embed player
  if (host === 'twitch.tv' || host === 'm.twitch.tv') {
    const parentHost = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    const vodMatch = path.match(/^\/videos\/(\d+)/);
    if (vodMatch && vodMatch[1]) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://player.twitch.tv/?video=${vodMatch[1]}&parent=${encodeURIComponent(parentHost)}&autoplay=true`,
        title: `Twitch VOD #${vodMatch[1]}`
      };
    }
    const chMatch = path.match(/^\/([A-Za-z0-9_]+)\/?$/);
    if (chMatch && chMatch[1] && !['directory', 'downloads', 'jobs', 'turbo'].includes(chMatch[1].toLowerCase())) {
      return {
        kind: 'iframe',
        videoId: '',
        mediaUrl: `https://player.twitch.tv/?channel=${chMatch[1]}&parent=${encodeURIComponent(parentHost)}&autoplay=true`,
        title: `Twitch: ${chMatch[1]}`
      };
    }
  }

  // Dropbox link -> raw direct stream
  if (host.endsWith('dropbox.com')) {
    parsed.searchParams.delete('dl');
    parsed.searchParams.set('raw', '1');
    return {
      kind: 'video',
      videoId: '',
      mediaUrl: parsed.toString(),
      title: decodeURIComponent(path.split('/').pop() || 'Dropbox Video')
    };
  }

  const fileName = decodeURIComponent(path.split('/').filter(Boolean).pop() || host);
  if (/\.(html?|php|aspx|jsp)$/i.test(path)) {
    return {
      kind: 'iframe',
      videoId: '',
      mediaUrl: parsed.toString(),
      title: fileName.slice(0, 80)
    };
  }

  return {
    kind: 'video',
    videoId: '',
    mediaUrl: parsed.toString(),
    title: fileName.slice(0, 80)
  };
}

function isHlsStreamUrl(url) {
  return typeof url === 'string' && /\.m3u8(\?|#|$)/i.test(url.trim());
}

let hlsApiPromise = null;
function loadHlsJs() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.Hls) return Promise.resolve(window.Hls);
  if (hlsApiPromise) return hlsApiPromise;

  hlsApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    const done = (ok, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(tid);
      if (ok) resolve(val);
      else {
        hlsApiPromise = null;
        reject(val);
      }
    };
    const existing = document.querySelector('script[src*="hls.min.js"]');
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
      s.async = true;
      s.onload = () => done(Boolean(window.Hls), window.Hls || new Error('HLS missing'));
      s.onerror = () => done(false, new Error('HLS script load failed'));
      document.head.appendChild(s);
    } else {
      const poll = setInterval(() => {
        if (window.Hls) {
          clearInterval(poll);
          done(true, window.Hls);
        }
      }, 100);
      setTimeout(() => clearInterval(poll), 7000);
    }
    const tid = setTimeout(() => {
      done(Boolean(window.Hls), window.Hls || new Error('HLS load timeout'));
    }, 7500);
  });

  return hlsApiPromise;
}

const QUICK_REACTION_EMOJIS = ['❤️', '😂', '🔥', '😮', '🥹', '👏', '🍿'];
const AR_BADGES = [
  { id: 'dog', badge: '🐶', label: 'Puppy' },
  { id: 'shades', badge: '😎', label: 'Vibe' },
  { id: 'love', badge: '😍', label: 'Love' },
  { id: 'party', badge: '🥳', label: 'Hype' },
  { id: 'cyber', badge: '🤖', label: 'Cyber' }
];

const QUICK_STARTER_VIDEOS = [
  { label: '🎧 Lofi Chill', url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk' },
  { label: '🌌 Space 4K', url: 'https://www.youtube.com/watch?v=86YLFOog4GM' },
  { label: '🍿 Classic Song', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }
];

let ytApiPromise = null;
function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    const finishOk = (yt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      resolve(yt);
    };
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      ytApiPromise = null;
      reject(err);
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try { prevReady(); } catch (_) {}
      }
      if (window.YT && window.YT.Player) {
        finishOk(window.YT);
      }
    };

    const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => finishErr(new Error('YouTube API blocked/offline'));
      document.head.appendChild(tag);
    }

    const pollInterval = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(pollInterval);
        finishOk(window.YT);
      }
    }, 120);

    const timeoutId = setTimeout(() => {
      clearInterval(pollInterval);
      if (window.YT && window.YT.Player) {
        finishOk(window.YT);
      } else {
        finishErr(new Error('YouTube IFrame API timeout'));
      }
    }, 8000);
  });

  return ytApiPromise;
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${rem < 10 ? '0' : ''}${rem}`;
  }
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export default function WatchPartyModal({
  isOpen,
  onClose,
  roomId,
  chatId = null,
  partnerId = null,
  partnerName = 'Partner',
  initialUrl = '',
  notifyChat = false,
  onShareLinkToChat = null
}) {
  const { socket } = useContext(SocketContext);
  const { user, token } = useContext(AuthContext);

  const fallbackRoomRef = useRef(`watch-${Math.floor(1000 + Math.random() * 9000)}`);
  const [activeRoomId, setActiveRoomId] = useState(() =>
    canonicalWatchRoomId(roomId || (chatId ? `chat_${chatId}` : fallbackRoomRef.current))
  );
  useEffect(() => {
    const next = canonicalWatchRoomId(roomId || (chatId ? `chat_${chatId}` : fallbackRoomRef.current));
    if (next) setActiveRoomId(next);
  }, [roomId, chatId]);

  const normalizedRoomId = activeRoomId;
  const [showJoinRoomInput, setShowJoinRoomInput] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket?.connected));
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [ytEmbedError, setYtEmbedError] = useState('');

  const [urlInput, setUrlInput] = useState(initialUrl || '');
  const [urlError, setUrlError] = useState('');
  const [ytSearchResults, setYtSearchResults] = useState([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [showYtSearchDropdown, setShowYtSearchDropdown] = useState(false);
  const [ytSearchError, setYtSearchError] = useState('');
  const ytSearchAbortRef = useRef(null);
  const ytSearchTimerRef = useRef(null);

  const handleSearchYouTube = useCallback(async (rawQuery) => {
    const queryStr = String(typeof rawQuery === 'string' ? rawQuery : urlInput || '').trim();
    if (!queryStr || resolveWatchVideoSource(queryStr)) {
      setShowYtSearchDropdown(false);
      return;
    }
    if (!token) {
      setYtSearchError('Please sign in again to search YouTube.');
      setShowYtSearchDropdown(true);
      return;
    }
    if (ytSearchAbortRef.current) {
      try { ytSearchAbortRef.current.abort(); } catch (_) {}
    }
    const controller = new AbortController();
    ytSearchAbortRef.current = controller;
    setYtSearching(true);
    setYtSearchError('');
    setShowYtSearchDropdown(true);
    try {
      const resp = await fetch(
        `${BACKEND_URL}/api/messages/youtube-search?q=${encodeURIComponent(queryStr)}&mode=video`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        }
      );
      if (!resp.ok) throw new Error('Search failed');
      const items = await resp.json();
      if (controller.signal.aborted) return;
      setYtSearchResults(Array.isArray(items) ? items : []);
      if (!Array.isArray(items) || items.length === 0) {
        setYtSearchError('No videos found. Try another search.');
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setYtSearchResults([]);
      setYtSearchError('Could not load YouTube search results.');
    } finally {
      if (ytSearchAbortRef.current === controller) {
        setYtSearching(false);
      }
    }
  }, [urlInput, token]);

  useEffect(() => {
    if (ytSearchTimerRef.current) clearTimeout(ytSearchTimerRef.current);
    const trimmed = String(urlInput || '').trim();
    if (trimmed.length < 3 || resolveWatchVideoSource(trimmed)) {
      if (!trimmed) {
        setShowYtSearchDropdown(false);
        setYtSearchResults([]);
        setYtSearchError('');
      }
      return;
    }
    ytSearchTimerRef.current = setTimeout(() => {
      handleSearchYouTube(trimmed);
    }, 450);
    return () => {
      if (ytSearchTimerRef.current) clearTimeout(ytSearchTimerRef.current);
    };
  }, [urlInput, handleSearchYouTube]);
  const initialResolved = resolveWatchVideoSource(initialUrl);
  const [sourceKind, setSourceKind] = useState(() => initialResolved?.kind || '');
  const [videoId, setVideoId] = useState(() => initialResolved?.videoId || '');
  const [mediaUrl, setMediaUrl] = useState(() => initialResolved?.mediaUrl || '');
  const [mediaTitle, setMediaTitle] = useState(() => initialResolved?.title || '');
  const [partnerLocalNotice, setPartnerLocalNotice] = useState('');
  const [dataSaver, setDataSaver] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isForceLandscape, setIsForceLandscape] = useState(false);
  const [isViewportPortrait, setIsViewportPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : true
  );
  const [showFsControls, setShowFsControls] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [participants, setParticipants] = useState([]);
  const [syncBanner, setSyncBanner] = useState('Connecting room...');
  const [ytReady, setYtReady] = useState(false);
  const [ytUnavailable, setYtUnavailable] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);

  // Floating AR Snap Reaction + Live Voice & Camera WebRTC States (100% Ephemeral)
  const [reactions, setReactions] = useState([]); // { id, emoji, arBadge, snapDataUrl, senderName, xPct }
  const [activeArSnapBubble, setActiveArSnapBubble] = useState(null);
  const [selectedArIdx, setSelectedArIdx] = useState(0);
  const [cornerCamActive, setCornerCamActive] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [isMediaBuffering, setIsMediaBuffering] = useState(false);
  const [remoteMirrorStream, setRemoteMirrorStream] = useState(null);
  const [remotePeers, setRemotePeers] = useState({}); // { [socketId]: { socketId, name, stream, hasVideoTrack, fallbackFrameUrl, micOn, camOn, connected } }
  const [subtitleUrl, setSubtitleUrl] = useState('');
  const [subtitleName, setSubtitleName] = useState('');
  const [subtitlesVisible, setSubtitlesVisible] = useState(true);
  const [showTheaterChat, setShowTheaterChat] = useState(false);
  const [theaterMessages, setTheaterMessages] = useState([]);
  const [theaterChatInput, setTheaterChatInput] = useState('');
  const [unreadTheaterCount, setUnreadTheaterCount] = useState(0);
  const [watchQueue, setWatchQueue] = useState([]);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);

  const playerMountRef = useRef(null);
  const playerRef = useRef(null);
  const htmlVideoRef = useRef(null);
  const galleryInputRef = useRef(null);
  const subtitleInputRef = useRef(null);
  const subtitleUrlRef = useRef('');
  const showTheaterChatRef = useRef(false);
  const watchQueueRef = useRef([]);
  const wakeLockRef = useRef(null);
  const mediaControlsRef = useRef({});
  const theaterChatEndRef = useRef(null);
  const stageContainerRef = useRef(null);
  const localBlobUrlRef = useRef('');
  const localFileRef = useRef(null);
  const localStreamOwnerRef = useRef('');
  const pendingHtmlSyncRef = useRef(null);
  const hlsInstanceRef = useRef(null);
  const codecWatchTimerRef = useRef(null);
  const mirrorPeersRef = useRef(new Map());
  const mirrorPendingIceRef = useRef(new Map());
  const mirrorRequestedForUrlRef = useRef('');
  const fsControlsTimerRef = useRef(null);
  const clockOffsetMsRef = useRef(0);
  const remoteSyncBlockUntilRef = useRef(0);
  const lastLoadTsRef = useRef(0);
  const lastRemoteStateRef = useRef(null);
  const cornerVideoRef = useRef(null);
  const cornerStreamRef = useRef(null);
  const localMicStreamRef = useRef(null);
  const isMicOnRef = useRef(false);
  const cornerCamActiveRef = useRef(false);
  const isDeafenedRef = useRef(false);
  const rtcPeersRef = useRef(new Map());
  const pendingIceRef = useRef(new Map());
  const camFrameTimerRef = useRef(null);
  const arBubbleTimerRef = useRef(null);
  const autoplayCheckTimerRef = useRef(null);
  const isPlayingRef = useRef(false);
  const isFullscreenRef = useRef(false);
  const currentSecRef = useRef(0);
  const playbackRateRef = useRef(1);
  const sourceKindRef = useRef(sourceKind);
  const mediaUrlRef = useRef(mediaUrl);
  const videoIdRef = useRef(videoId);
  const dataSaverRef = useRef(dataSaver);
  const remoteMirrorStreamRef = useRef(remoteMirrorStream);

  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { isFullscreenRef.current = isFullscreen; }, [isFullscreen]);
  useEffect(() => { watchQueueRef.current = watchQueue; }, [watchQueue]);
  useEffect(() => { currentSecRef.current = currentSec; }, [currentSec]);
  useEffect(() => { playbackRateRef.current = playbackRate; }, [playbackRate]);
  useEffect(() => { isMicOnRef.current = isMicOn; }, [isMicOn]);
  useEffect(() => { cornerCamActiveRef.current = cornerCamActive; }, [cornerCamActive]);
  useEffect(() => { isDeafenedRef.current = isDeafened; }, [isDeafened]);
  useEffect(() => { sourceKindRef.current = sourceKind; }, [sourceKind]);
  useEffect(() => { mediaUrlRef.current = mediaUrl; }, [mediaUrl]);
  useEffect(() => { videoIdRef.current = videoId; }, [videoId]);
  useEffect(() => { dataSaverRef.current = dataSaver; }, [dataSaver]);
  useEffect(() => { remoteMirrorStreamRef.current = remoteMirrorStream; }, [remoteMirrorStream]);

  const closeAllMirrorPeers = useCallback(() => {
    for (const pc of mirrorPeersRef.current.values()) {
      try { pc.close(); } catch (_) {}
    }
    mirrorPeersRef.current.clear();
    mirrorPendingIceRef.current.clear();
    setRemoteMirrorStream(null);
  }, []);

  const destroyHls = useCallback(() => {
    if (hlsInstanceRef.current) {
      try { hlsInstanceRef.current.destroy(); } catch (_) {}
      hlsInstanceRef.current = null;
    }
  }, []);

  const clearLocalGalleryFile = useCallback(() => {
    localFileRef.current = null;
  }, []);

  const closeAllRtcPeers = useCallback(() => {
    for (const pc of rtcPeersRef.current.values()) {
      try { pc.close(); } catch (_) {}
    }
    rtcPeersRef.current.clear();
    pendingIceRef.current.clear();
    setRemotePeers({});
  }, []);

  const stopMicStream = useCallback(() => {
    if (localMicStreamRef.current) {
      try {
        localMicStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      localMicStreamRef.current = null;
    }
    for (const pc of rtcPeersRef.current.values()) {
      try {
        const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio' || s.dtmf);
        audioSender?.replaceTrack(null).catch(() => {});
      } catch (_) {}
    }
    setIsMicOn(false);
    isMicOnRef.current = false;
  }, []);

  const stopCornerCam = useCallback(() => {
    if (camFrameTimerRef.current) {
      clearInterval(camFrameTimerRef.current);
      camFrameTimerRef.current = null;
    }
    if (cornerStreamRef.current) {
      try {
        cornerStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      cornerStreamRef.current = null;
    }
    if (cornerVideoRef.current) {
      try { cornerVideoRef.current.srcObject = null; } catch (_) {}
    }
    for (const pc of rtcPeersRef.current.values()) {
      try {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        videoSender?.replaceTrack(null).catch(() => {});
      } catch (_) {}
    }
    setCornerCamActive(false);
    cornerCamActiveRef.current = false;
    if (socket?.connected && normalizedRoomId) {
      socket.emit('watch_party_media_state', { roomId: normalizedRoomId, camOn: false });
    }
  }, [socket, normalizedRoomId]);

  const revokeLocalBlob = useCallback(() => {
    if (localBlobUrlRef.current) {
      try { URL.revokeObjectURL(localBlobUrlRef.current); } catch (_) {}
      localBlobUrlRef.current = '';
    }
  }, []);

  const destroyYtPlayer = useCallback(() => {
    if (playerRef.current) {
      try { playerRef.current.destroy?.(); } catch (_) {}
      playerRef.current = null;
    }
    setYtReady(false);
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    setIsForceLandscape(false);
    setShowFsControls(true);
    try { window.screen?.orientation?.unlock?.(); } catch (_) {}
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
      }
    } catch (_) {}
  }, []);

  const enterFullscreen = useCallback((preferLandscape = true) => {
    setIsFullscreen(true);
    setIsForceLandscape(Boolean(preferLandscape));
    setShowFsControls(true);
    try {
      const el = stageContainerRef.current;
      const req = el?.requestFullscreen || el?.webkitRequestFullscreen;
      if (typeof req === 'function' && !document.fullscreenElement) {
        Promise.resolve(req.call(el)).then(() => {
          if (preferLandscape) {
            window.screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
          }
        }).catch(() => {});
      } else if (preferLandscape) {
        window.screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
      }
    } catch (_) {}
  }, []);

  const toggleLandscapeMode = useCallback(() => {
    if (!isFullscreen) {
      enterFullscreen(true);
      return;
    }
    setIsForceLandscape((prev) => {
      const next = !prev;
      try {
        if (next) {
          window.screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
        } else {
          window.screen?.orientation?.unlock?.();
        }
      } catch (_) {}
      return next;
    });
    setShowFsControls(true);
  }, [isFullscreen, enterFullscreen]);

  // Keep viewport portrait detection & native fullscreen exit in sync
  useEffect(() => {
    const updateOrientation = () => {
      setIsViewportPortrait(window.innerHeight > window.innerWidth);
    };
    const onFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (!fsEl) {
        try { window.screen?.orientation?.unlock?.(); } catch (_) {}
        if (isFullscreenRef.current) {
          setIsFullscreen(false);
          setIsForceLandscape(false);
          setShowFsControls(true);
        }
      }
      updateOrientation();
    };
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Auto-hide fullscreen HUD after 3.5s while video is playing
  useEffect(() => {
    if (fsControlsTimerRef.current) {
      clearTimeout(fsControlsTimerRef.current);
      fsControlsTimerRef.current = null;
    }
    if (isFullscreen && showFsControls && isPlaying) {
      fsControlsTimerRef.current = setTimeout(() => {
        setShowFsControls(false);
      }, 3500);
    }
    return () => {
      if (fsControlsTimerRef.current) {
        clearTimeout(fsControlsTimerRef.current);
        fsControlsTimerRef.current = null;
      }
    };
  }, [isFullscreen, showFsControls, isPlaying]);

  const handleCloseModal = useCallback(() => {
    exitFullscreen();
    stopCornerCam();
    stopMicStream();
    closeAllRtcPeers();
    closeAllMirrorPeers();
    clearLocalGalleryFile();
    destroyHls();
    destroyYtPlayer();
    revokeLocalBlob();
    if (codecWatchTimerRef.current) {
      clearTimeout(codecWatchTimerRef.current);
      codecWatchTimerRef.current = null;
    }
    if (arBubbleTimerRef.current) {
      clearTimeout(arBubbleTimerRef.current);
      arBubbleTimerRef.current = null;
    }
    if (autoplayCheckTimerRef.current) {
      clearTimeout(autoplayCheckTimerRef.current);
      autoplayCheckTimerRef.current = null;
    }
    if (socket) {
      socket.emit('watch_party_leave', { roomId: normalizedRoomId });
    }
    onClose?.();
  }, [exitFullscreen, stopCornerCam, stopMicStream, closeAllRtcPeers, closeAllMirrorPeers, clearLocalGalleryFile, destroyHls, destroyYtPlayer, revokeLocalBlob, socket, normalizedRoomId, onClose]);

  useBackHandler(handleCloseModal, isOpen, { id: 'watch-party-modal' });
  useBackHandler(exitFullscreen, isOpen && isFullscreen, { id: 'watch-party-fullscreen' });
  useBackHandler(() => {
    showTheaterChatRef.current = false;
    setShowTheaterChat(false);
  }, isOpen && showTheaterChat, { id: 'watch-party-chat' });
  useBackHandler(() => setShowJoinRoomInput(false), isOpen && showJoinRoomInput, { id: 'watch-party-join' });

  // Sync incoming initialUrl if modal opened with a link
  useEffect(() => {
    if (initialUrl) {
      setUrlInput(initialUrl);
      const resolved = resolveWatchVideoSource(initialUrl);
      if (resolved) {
        setSourceKind(resolved.kind);
        setVideoId(resolved.videoId);
        setMediaUrl(resolved.mediaUrl);
        setMediaTitle(resolved.title);
        setIsPlaying(true);
      }
    }
  }, [initialUrl]);

  // Apply authoritative remote playback state onto YT or HTML5 Video player without feedback loop
  const applyRemoteState = useCallback((state, allowOwnEcho = false) => {
    if (!state) return;
    if (Array.isArray(state.queue)) {
      setWatchQueue(state.queue);
    }
    lastRemoteStateRef.current = state;

    const mySocketId = socket?.id;
    const isSelfOrigin = !allowOwnEcho && mySocketId && state.actorSocketId === mySocketId && state.action !== 'join' && state.action !== 'sync_poll';

    const nextKind = state.sourceKind || (state.videoId ? 'youtube' : (state.mediaUrl ? 'video' : sourceKindRef.current));
    if (nextKind === 'youtube' && state.videoId) {
      if (sourceKindRef.current !== 'youtube') {
        destroyHls();
        closeAllMirrorPeers();
        revokeLocalBlob();
        setSourceKind('youtube');
      }
      if (state.videoId !== videoIdRef.current) {
        setVideoId(state.videoId);
        setMediaUrl('');
        setMediaTitle(state.videoTitle || '');
        setPartnerLocalNotice('');
        setIsMediaBuffering(false);
      }
    } else if ((nextKind === 'video' || nextKind === 'iframe') && state.mediaUrl) {
      if (sourceKindRef.current === 'youtube') destroyYtPlayer();
      if (mediaUrlRef.current !== state.mediaUrl || sourceKindRef.current !== nextKind) {
        destroyHls();
        closeAllMirrorPeers();
        revokeLocalBlob();
        setSourceKind(nextKind);
        setVideoId('');
        setMediaUrl(state.mediaUrl);
        setMediaTitle(state.videoTitle || '');
        setPartnerLocalNotice('');
        setIsMediaBuffering(nextKind === 'video');
      }
    } else if (nextKind === 'local') {
      const ls = state.localStream;
      if (ls && ls.fileId && ls.streamKey && ls.ownerSocketId && ls.ownerSocketId !== mySocketId) {
        localStreamOwnerRef.current = ls.ownerSocketId;
        const streamUrl = `${BACKEND_URL}/api/watch/stream/${encodeURIComponent(normalizedRoomId)}/${encodeURIComponent(ls.fileId)}?k=${encodeURIComponent(ls.streamKey)}`;
        if (mediaUrlRef.current !== streamUrl) {
          destroyHls();
          destroyYtPlayer();
          closeAllMirrorPeers();
          revokeLocalBlob();
          mirrorRequestedForUrlRef.current = '';
          setSourceKind('local');
          setVideoId('');
          setMediaUrl(streamUrl);
          setMediaTitle(ls.name || state.videoTitle || 'Partner Video');
          setPartnerLocalNotice('');
          setIsMediaBuffering(true);
        }
      } else if (state.action === 'load' && !isSelfOrigin && !mediaUrlRef.current && (!ls || !ls.streamKey)) {
        setPartnerLocalNotice(
          `Waiting for ${state.actorName || 'Partner'}'s video stream...`
        );
      }
    }

    if (typeof state.playbackRate === 'number') {
      setPlaybackRate(state.playbackRate);
    }

    const elapsedSec = state.isPlaying
      ? Math.max(0, ((Date.now() + clockOffsetMsRef.current) - (state.serverNowMs || Date.now())) / 1000)
      : 0;
    const expectedSec = Math.max(0, Number(state.positionSec || 0) + elapsedSec * Number(state.playbackRate || 1));

    setIsPlaying(Boolean(state.isPlaying));
    if (nextKind === 'youtube' || nextKind === 'iframe' || (htmlVideoRef.current && htmlVideoRef.current.readyState >= 1)) {
      setCurrentSec(expectedSec);
    }
    if (state.actorName) {
      const verb = state.action === 'load'
        ? (nextKind === 'local' ? `loaded "${state.videoTitle || 'local video'}"` : 'loaded video')
        : state.action === 'pause'
          ? 'paused'
          : state.action === 'seek'
            ? `seeked to ${formatClock(expectedSec)}`
            : state.action === 'rate'
              ? `set ${state.playbackRate}x`
              : state.isPlaying ? 'playing' : 'synced';
      setSyncBanner(`${state.actorName}: ${verb}`);
    }

    if (isSelfOrigin && !state.autoAdvanced) return;

    remoteSyncBlockUntilRef.current = Date.now() + 1500;

    // Sync HTML5 Video element (direct link or local gallery movie)
    if (nextKind === 'video' || nextKind === 'local' || sourceKindRef.current === 'local') {
      const htmlEl = htmlVideoRef.current;
      if (!htmlEl || htmlEl.readyState < 1 || !Number.isFinite(htmlEl.duration)) {
        // Queue until loadedmetadata/canplay fires so we never abort initial buffering!
        pendingHtmlSyncRef.current = state;
        return;
      }
      pendingHtmlSyncRef.current = null;
      try {
        if (typeof state.playbackRate === 'number' && htmlEl.playbackRate !== state.playbackRate) {
          htmlEl.playbackRate = state.playbackRate;
        }
        const dur = Number.isFinite(htmlEl.duration) ? htmlEl.duration : 0;
        const clampedTarget = dur > 1 && expectedSec >= dur - 0.5 ? 0 : expectedSec;
        const localTime = Number(htmlEl.currentTime || 0);
        if (Math.abs(localTime - clampedTarget) > 0.75 && !htmlEl.seeking) {
          htmlEl.currentTime = clampedTarget;
        }
        if (state.isPlaying && htmlEl.paused) {
          htmlEl.play().catch(() => {
            htmlEl.muted = true;
            setAutoplayMuted(true);
            htmlEl.play().catch(() => {});
          });
        } else if (!state.isPlaying && !htmlEl.paused) {
          htmlEl.pause();
        }
      } catch (_) {}
      return;
    }

    const player = playerRef.current;
    if (!player || typeof player.getPlayerState !== 'function') return;

    try {
      const loadedId = player.getVideoData?.()?.video_id;
      if (state.videoId && loadedId !== state.videoId) {
        lastLoadTsRef.current = Date.now();
        setYtEmbedError('');
        if (state.isPlaying && typeof player.loadVideoById === 'function') {
          player.loadVideoById({ videoId: state.videoId, startSeconds: expectedSec });
        } else if (typeof player.cueVideoById === 'function') {
          player.cueVideoById({ videoId: state.videoId, startSeconds: expectedSec });
        }
      } else {
        const localTime = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : expectedSec;
        if (Math.abs(localTime - expectedSec) > 0.75 && typeof player.seekTo === 'function') {
          player.seekTo(expectedSec, true);
        }
      }

      if (typeof player.setPlaybackRate === 'function' && typeof state.playbackRate === 'number') {
        if (player.getPlaybackRate?.() !== state.playbackRate) {
          player.setPlaybackRate(state.playbackRate);
        }
      }

      const ytState = player.getPlayerState();
      if (state.isPlaying && ytState !== 1 && ytState !== 3) {
        player.playVideo?.();
        if (autoplayCheckTimerRef.current) clearTimeout(autoplayCheckTimerRef.current);
        autoplayCheckTimerRef.current = setTimeout(() => {
          try {
            const p = playerRef.current;
            if (!p || !isPlayingRef.current || typeof p.getPlayerState !== 'function') return;
            const st = p.getPlayerState();
            if (st === -1 || st === 2 || st === 5) {
              p.mute?.();
              p.playVideo?.();
              setAutoplayMuted(true);
            }
          } catch (_) {}
        }, 700);
      } else if (!state.isPlaying && ytState === 1) {
        player.pauseVideo?.();
      }
    } catch (_) {}
  }, [socket?.id, normalizedRoomId, revokeLocalBlob, destroyYtPlayer, destroyHls, closeAllMirrorPeers]);

  const emitWatchCommand = useCallback((action, overrides = {}) => {
    if (!normalizedRoomId) return;
    const activeKind = overrides.sourceKind ?? sourceKindRef.current;
    const player = playerRef.current;
    const htmlEl = htmlVideoRef.current;
    let livePos = currentSecRef.current;
    if (activeKind === 'youtube' && player && typeof player.getCurrentTime === 'function') {
      livePos = Number(player.getCurrentTime() || 0);
    } else if ((activeKind === 'video' || activeKind === 'local') && htmlEl && !remoteMirrorStreamRef.current) {
      livePos = Number(htmlEl.currentTime || 0);
    }

    const outgoingMediaUrl = activeKind === 'local' ? '' : (overrides.mediaUrl ?? mediaUrlRef.current);

    const payload = {
      roomId: normalizedRoomId,
      action,
      sourceKind: activeKind || 'youtube',
      videoId: overrides.videoId ?? videoIdRef.current,
      mediaUrl: outgoingMediaUrl,
      videoTitle: overrides.videoTitle ?? mediaTitle,
      positionSec: overrides.positionSec ?? livePos,
      isPlaying: overrides.isPlaying ?? isPlayingRef.current,
      playbackRate: overrides.playbackRate ?? playbackRateRef.current,
      commandId: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    };
    lastRemoteStateRef.current = {
      ...payload,
      serverNowMs: Date.now() + clockOffsetMsRef.current
    };
    if (socket?.connected) {
      socket.emit('watch_party_command', payload);
    }
  }, [socket, normalizedRoomId, mediaTitle]);

  const applyRtcBitrateCaps = useCallback(async (pc, saveData = dataSaverRef.current) => {
    if (!pc || pc.signalingState === 'closed') return;
    for (const sender of pc.getSenders?.() || []) {
      const kind = sender.track?.kind;
      if (!kind || typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') continue;
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
        if (kind === 'video') {
          params.encodings[0].maxBitrate = saveData ? 75000 : 280000;
          params.encodings[0].maxFramerate = saveData ? 10 : 24;
        } else if (kind === 'audio') {
          params.encodings[0].maxBitrate = saveData ? 20000 : 48000;
        }
        await sender.setParameters(params);
      } catch (_) {}
    }
  }, []);

  const bindLocalTracksToPeer = useCallback(async (pc) => {
    if (!pc || pc.signalingState === 'closed') return;
    const audioTrack = localMicStreamRef.current?.getAudioTracks?.()[0] || null;
    const videoTrack = cornerStreamRef.current?.getVideoTracks?.()[0] || null;
    const transceivers = pc.getTransceivers?.() || [];
    for (const t of transceivers) {
      const kind = t.receiver?.track?.kind || t.sender?.track?.kind;
      if (kind === 'audio' && t.sender) {
        try { t.direction = 'sendrecv'; } catch (_) {}
        if (t.sender.track !== audioTrack) {
          await t.sender.replaceTrack(audioTrack).catch(() => {});
        }
      } else if (kind === 'video' && t.sender) {
        try { t.direction = 'sendrecv'; } catch (_) {}
        if (t.sender.track !== videoTrack) {
          await t.sender.replaceTrack(videoTrack).catch(() => {});
        }
      }
    }
    await applyRtcBitrateCaps(pc, dataSaverRef.current);
  }, [applyRtcBitrateCaps]);

  const sendRtcOfferToPeer = useCallback(async (pc, remoteSocketId) => {
    if (!pc || !socket?.connected || !normalizedRoomId || !remoteSocketId) return;
    if (pc.signalingState !== 'stable') return;
    try {
      await bindLocalTracksToPeer(pc);
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      socket.emit('watch_party_rtc_signal', {
        roomId: normalizedRoomId,
        toSocketId: remoteSocketId,
        type: 'offer',
        signal: pc.localDescription
      });
    } catch (_) {}
  }, [socket, normalizedRoomId, bindLocalTracksToPeer]);

  const ensureRtcPeer = useCallback((remoteSocketId, remoteName = 'Partner', isOfferer = false) => {
    if (!remoteSocketId || !socket) return null;
    if (rtcPeersRef.current.has(remoteSocketId)) {
      return rtcPeersRef.current.get(remoteSocketId);
    }

    const pc = new RTCPeerConnection(WATCH_RTC_CONFIG);
    rtcPeersRef.current.set(remoteSocketId, pc);
    pendingIceRef.current.set(remoteSocketId, []);

    if (isOfferer) {
      try {
        pc.addTransceiver('audio', { direction: 'sendrecv' });
        pc.addTransceiver('video', { direction: 'sendrecv' });
      } catch (_) {}
      bindLocalTracksToPeer(pc).catch(() => {});
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate && socket?.connected && normalizedRoomId) {
        socket.emit('watch_party_rtc_signal', {
          roomId: normalizedRoomId,
          toSocketId: remoteSocketId,
          type: 'candidate',
          signal: evt.candidate
        });
      }
    };

    pc.ontrack = (evt) => {
      const track = evt.track;
      const updateStreamState = () => {
        setRemotePeers((prev) => {
          const cur = prev[remoteSocketId] || {
            socketId: remoteSocketId,
            name: remoteName,
            stream: new MediaStream(),
            hasVideoTrack: false,
            fallbackFrameUrl: '',
            micOn: false,
            camOn: false,
            connected: false
          };
          const existingTracks = cur.stream ? cur.stream.getTracks() : [];
          const merged = existingTracks.some((t) => t.id === track.id)
            ? existingTracks
            : [...existingTracks, track];
          const nextStream = new MediaStream(merged);
          const hasVideoTrack = nextStream.getVideoTracks().some((t) => t.readyState === 'live');
          return {
            ...prev,
            [remoteSocketId]: { ...cur, stream: nextStream, hasVideoTrack }
          };
        });
      };
      updateStreamState();
      track.onunmute = updateStreamState;
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      setRemotePeers((prev) => {
        const cur = prev[remoteSocketId];
        if (!cur) return prev;
        return { ...prev, [remoteSocketId]: { ...cur, connected: st === 'connected' } };
      });
      if (st === 'failed') {
        try { pc.restartIce?.(); } catch (_) {}
      }
    };

    return pc;
  }, [socket, normalizedRoomId, bindLocalTracksToPeer]);

  const reconcileRtcPeers = useCallback((participantsList) => {
    const mySid = socket?.id;
    if (!mySid || !Array.isArray(participantsList)) return;

    const remoteList = participantsList.filter((p) => p?.socketId && p.socketId !== mySid);
    const activeSet = new Set(remoteList.map((p) => p.socketId));

    for (const [sid, pc] of rtcPeersRef.current.entries()) {
      if (!activeSet.has(sid)) {
        try { pc.close(); } catch (_) {}
        rtcPeersRef.current.delete(sid);
        pendingIceRef.current.delete(sid);
      }
    }

    setRemotePeers((prev) => {
      const next = {};
      for (const p of remoteList) {
        const existing = prev[p.socketId] || {
          socketId: p.socketId,
          stream: new MediaStream(),
          hasVideoTrack: false,
          fallbackFrameUrl: '',
          connected: false
        };
        next[p.socketId] = {
          ...existing,
          name: p.name || existing.name || 'Partner',
          micOn: Boolean(p.micOn),
          camOn: Boolean(p.camOn),
          fallbackFrameUrl: p.camOn ? existing.fallbackFrameUrl : ''
        };
      }
      return next;
    });

    for (const p of remoteList) {
      const alreadyHad = rtcPeersRef.current.has(p.socketId);
      const isOfferer = String(mySid) < String(p.socketId);
      const pc = ensureRtcPeer(p.socketId, p.name, isOfferer);
      if (pc && !alreadyHad && isOfferer) {
        sendRtcOfferToPeer(pc, p.socketId);
      }
    }
  }, [socket?.id, ensureRtcPeer, sendRtcOfferToPeer]);

  // 1. Join Ephemeral Socket.IO Watch Room + Clock Calibration + Live AV Signaling + Auto Rejoin on Reconnect
  useEffect(() => {
    if (!isOpen || !normalizedRoomId) return;
    if (!socket) {
      setSocketConnected(false);
      setSyncBanner('Local theater mode (Sign in / connect to sync)');
      return;
    }

    const joinWatchRoom = () => {
      setSocketConnected(Boolean(socket.connected));
      const pingSent = Date.now();
      socket.emit('watch_party_ping', pingSent, (pong) => {
        if (pong && pong.serverNowMs) {
          const rtt = Math.max(0, Date.now() - pingSent);
          clockOffsetMsRef.current = pong.serverNowMs - (pingSent + rtt / 2);
        }
      });

      const resolvedInitial = resolveWatchVideoSource(initialUrl);
      socket.emit('watch_party_join', {
        roomId: normalizedRoomId,
        initialVideoId: resolvedInitial?.videoId || '',
        initialMediaUrl: resolvedInitial?.mediaUrl || '',
        initialSourceKind: resolvedInitial?.kind || '',
        autoPlay: Boolean(resolvedInitial),
        chatId,
        partnerId,
        notifyChat: Boolean(notifyChat),
        micOn: isMicOnRef.current,
        camOn: cornerCamActiveRef.current,
        user: {
          id: user?.id || user?._id,
          displayName: user?.displayName || user?.username || 'Viewer',
          avatar: user?.avatar || ''
        }
      }, (res) => {
        if (res?.success && res.state) {
          const list = res.state.participants || [];
          setParticipants(list);
          reconcileRtcPeers(list);
          if (res.state.videoId || res.state.mediaUrl || res.state.sourceKind === 'local') {
            applyRemoteState(res.state, true);
          } else {
            setSyncBanner(list.length > 1
              ? `${list.length} watching in ${normalizedRoomId.toUpperCase()}`
              : `Room ${normalizedRoomId.toUpperCase()} ready • Paste any video link or pick Gallery`);
          }
        }
        // If Host reconnected while holding a local gallery movie, seamlessly re-bind stream without resetting playback
        const lf = localFileRef.current;
        if (lf && lf.file && lf.fileId && socket.connected) {
          socket.emit('watch_party_register_stream', {
            roomId: normalizedRoomId,
            fileId: lf.fileId,
            name: lf.name,
            mimeType: lf.mimeType,
            size: lf.size,
            preservePosition: true
          });
        }
      });
    };

    if (socket.connected) {
      joinWatchRoom();
    } else {
      setSyncBanner('Connecting sync socket...');
    }

    const onDisconnect = () => {
      setSocketConnected(false);
      setSyncBanner('Reconnecting room sync...');
    };

    const onRoomState = (state) => {
      if (!state || canonicalWatchRoomId(state.roomId) !== normalizedRoomId) return;
      if (state.participants) {
        setParticipants(state.participants);
        reconcileRtcPeers(state.participants);
      }
      applyRemoteState(state, false);
    };

    const onParticipants = (data) => {
      if (!data || canonicalWatchRoomId(data.roomId) !== normalizedRoomId) return;
      const list = data.participants || [];
      setParticipants(list);
      reconcileRtcPeers(list);
    };

    const onLocalStreamAvailable = (ls) => {
      if (!ls || !ls.fileId || !ls.streamKey || ls.ownerSocketId === socket.id || ls.actorSocketId === socket.id) return;
      localStreamOwnerRef.current = ls.ownerSocketId || ls.actorSocketId || '';
      const streamUrl = `${BACKEND_URL}/api/watch/stream/${encodeURIComponent(normalizedRoomId)}/${encodeURIComponent(ls.fileId)}?k=${encodeURIComponent(ls.streamKey)}`;
      if (mediaUrlRef.current === streamUrl) return;
      destroyHls();
      destroyYtPlayer();
      closeAllMirrorPeers();
      revokeLocalBlob();
      mirrorRequestedForUrlRef.current = '';
      setPartnerLocalNotice('');
      setUrlError('');
      setYtEmbedError('');
      setSourceKind('local');
      setVideoId('');
      setMediaTitle(ls.name || 'Partner Video');
      setMediaUrl(streamUrl);
      setIsMediaBuffering(true);
      setIsPlaying(true);
      setSyncBanner(`Streaming "${ls.name || 'video'}" from ${ls.actorName || 'Partner'}!`);
    };

    const onRangeRequest = async ({ reqId, fileId, start, end }) => {
      const local = localFileRef.current;
      if (!reqId || !local || !local.file || local.fileId !== fileId) {
        socket.compress(false).emit('watch_party_range_response', { reqId, ok: false });
        return;
      }
      try {
        const buf = await local.file.slice(start, end + 1).arrayBuffer();
        socket.compress(false).emit('watch_party_range_response', { reqId, ok: true, data: buf });
      } catch (_) {
        socket.compress(false).emit('watch_party_range_response', { reqId, ok: false });
      }
    };

    const onRtcSignal = async ({ roomId: sigRoom, fromSocketId, fromName, type, signal }) => {
      if (!sigRoom || canonicalWatchRoomId(sigRoom) !== normalizedRoomId) return;
      if (!fromSocketId || fromSocketId === socket.id || !signal) return;

      try {
        const isOfferer = String(socket.id) < String(fromSocketId);
        let pc = ensureRtcPeer(fromSocketId, fromName || 'Partner', isOfferer);
        if (!pc) return;
        const isPolite = !isOfferer;

        if (type === 'offer') {
          if (pc.signalingState !== 'stable') {
            if (!isPolite) return;
            try {
              await Promise.all([
                pc.setLocalDescription({ type: 'rollback' }),
                pc.setRemoteDescription(new RTCSessionDescription(signal))
              ]);
            } catch (_) {
              try { pc.close(); } catch (_) {}
              rtcPeersRef.current.delete(fromSocketId);
              pc = ensureRtcPeer(fromSocketId, fromName || 'Partner', false);
              await pc.setRemoteDescription(new RTCSessionDescription(signal));
            }
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(signal));
          }

          await bindLocalTracksToPeer(pc);

          const q = pendingIceRef.current.get(fromSocketId) || [];
          while (q.length > 0) {
            const cand = q.shift();
            try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('watch_party_rtc_signal', {
            roomId: normalizedRoomId,
            toSocketId: fromSocketId,
            type: 'answer',
            signal: pc.localDescription
          });
        } else if (type === 'answer') {
          if (pc.signalingState === 'have-local-offer' || pc.signalingState === 'have-remote-pranswer') {
            await pc.setRemoteDescription(new RTCSessionDescription(signal));
            const q = pendingIceRef.current.get(fromSocketId) || [];
            while (q.length > 0) {
              const cand = q.shift();
              try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
            }
          }
        } else if (type === 'candidate') {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try { await pc.addIceCandidate(new RTCIceCandidate(signal)); } catch (_) {}
          } else {
            const q = pendingIceRef.current.get(fromSocketId) || [];
            q.push(signal);
            pendingIceRef.current.set(fromSocketId, q);
          }
        }
      } catch (_) {}
    };

    const onCamFrame = ({ roomId: fRoom, fromSocketId, fromName, frameDataUrl }) => {
      if (!fRoom || canonicalWatchRoomId(fRoom) !== normalizedRoomId) return;
      if (!fromSocketId || fromSocketId === socket.id || !frameDataUrl) return;
      setRemotePeers((prev) => {
        const cur = prev[fromSocketId] || {
          socketId: fromSocketId,
          name: fromName || 'Partner',
          stream: new MediaStream(),
          hasVideoTrack: false,
          micOn: false,
          camOn: true,
          connected: false
        };
        return {
          ...prev,
          [fromSocketId]: { ...cur, name: fromName || cur.name, camOn: true, fallbackFrameUrl: frameDataUrl }
        };
      });
    };

    const onMirrorSignal = async ({ roomId: mRoom, fromSocketId, type, signal }) => {
      if (!mRoom || canonicalWatchRoomId(mRoom) !== normalizedRoomId) return;
      if (!fromSocketId || fromSocketId === socket.id) return;

      try {
        if (type === 'request_mirror') {
          const vidEl = htmlVideoRef.current;
          const lf = localFileRef.current;
          if (!vidEl || !lf?.file) return;
          const capFn = vidEl.captureStream || vidEl.mozCaptureStream;
          if (typeof capFn !== 'function') return;
          const captured = capFn.call(vidEl);
          if (!captured || captured.getTracks().length === 0) return;

          const oldPc = mirrorPeersRef.current.get(fromSocketId);
          if (oldPc) { try { oldPc.close(); } catch (_) {} }
          const pc = new RTCPeerConnection(WATCH_RTC_CONFIG);
          mirrorPeersRef.current.set(fromSocketId, pc);
          captured.getTracks().forEach((track) => {
            try { pc.addTrack(track, captured); } catch (_) {}
          });
          pc.onicecandidate = (evt) => {
            if (evt.candidate && socket.connected) {
              socket.emit('watch_party_mirror_signal', {
                roomId: normalizedRoomId,
                toSocketId: fromSocketId,
                type: 'candidate',
                signal: evt.candidate
              });
            }
          };
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('watch_party_mirror_signal', {
            roomId: normalizedRoomId,
            toSocketId: fromSocketId,
            type: 'offer',
            signal: pc.localDescription
          });
          return;
        }

        let pc = mirrorPeersRef.current.get(fromSocketId);
        if (type === 'offer' && signal) {
          if (pc) { try { pc.close(); } catch (_) {} }
          pc = new RTCPeerConnection(WATCH_RTC_CONFIG);
          mirrorPeersRef.current.set(fromSocketId, pc);
          pc.ontrack = (evt) => {
            const stream = evt.streams?.[0] || new MediaStream([evt.track]);
            setRemoteMirrorStream(stream);
            setIsMediaBuffering(false);
            setPartnerLocalNotice('');
            setSyncBanner('Live mirror stream active!');
          };
          pc.onicecandidate = (evt) => {
            if (evt.candidate && socket.connected) {
              socket.emit('watch_party_mirror_signal', {
                roomId: normalizedRoomId,
                toSocketId: fromSocketId,
                type: 'candidate',
                signal: evt.candidate
              });
            }
          };
          await pc.setRemoteDescription(new RTCSessionDescription(signal));
          const q = mirrorPendingIceRef.current.get(fromSocketId) || [];
          while (q.length > 0) {
            const cand = q.shift();
            try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
          }
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          socket.emit('watch_party_mirror_signal', {
            roomId: normalizedRoomId,
            toSocketId: fromSocketId,
            type: 'answer',
            signal: pc.localDescription
          });
        } else if (type === 'answer' && signal && pc) {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(signal));
            const q = mirrorPendingIceRef.current.get(fromSocketId) || [];
            while (q.length > 0) {
              const cand = q.shift();
              try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
            }
          }
        } else if (type === 'candidate' && signal) {
          if (pc && pc.remoteDescription && pc.remoteDescription.type) {
            try { await pc.addIceCandidate(new RTCIceCandidate(signal)); } catch (_) {}
          } else {
            const q = mirrorPendingIceRef.current.get(fromSocketId) || [];
            q.push(signal);
            mirrorPendingIceRef.current.set(fromSocketId, q);
          }
        }
      } catch (_) {}
    };

    const onReactionBurst = (evt) => {
      if (!evt || canonicalWatchRoomId(evt.roomId) !== normalizedRoomId) return;
      const item = {
        ...evt,
        xPct: 62 + Math.round(Math.random() * 28)
      };
      setReactions((prev) => [...prev.slice(-11), item]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== evt.id));
      }, 2600);

      if (evt.snapDataUrl || evt.arBadge) {
        setActiveArSnapBubble(evt);
        if (arBubbleTimerRef.current) clearTimeout(arBubbleTimerRef.current);
        arBubbleTimerRef.current = setTimeout(() => {
          setActiveArSnapBubble(null);
        }, 4500);
      }
    };

    const onChatMessage = (evt) => {
      if (!evt || canonicalWatchRoomId(evt.roomId) !== normalizedRoomId) return;
      setTheaterMessages((prev) => [...prev.slice(-49), evt]);
      if (!showTheaterChatRef.current) {
        setUnreadTheaterCount((c) => Math.min(99, c + 1));
      }
    };

    socket.on('connect', joinWatchRoom);
    socket.on('disconnect', onDisconnect);
    socket.on('watch_party_state', onRoomState);
    socket.on('watch_party_participants', onParticipants);
    socket.on('watch_party_rtc_signal', onRtcSignal);
    socket.on('watch_party_local_stream', onLocalStreamAvailable);
    socket.on('watch_party_range_request', onRangeRequest);
    socket.on('watch_party_cam_frame', onCamFrame);
    socket.on('watch_party_mirror_signal', onMirrorSignal);
    socket.on('watch_party_reaction_burst', onReactionBurst);
    socket.on('watch_party_chat_message', onChatMessage);

    return () => {
      socket.off('connect', joinWatchRoom);
      socket.off('disconnect', onDisconnect);
      socket.off('watch_party_state', onRoomState);
      socket.off('watch_party_participants', onParticipants);
      socket.off('watch_party_rtc_signal', onRtcSignal);
      socket.off('watch_party_local_stream', onLocalStreamAvailable);
      socket.off('watch_party_range_request', onRangeRequest);
      socket.off('watch_party_cam_frame', onCamFrame);
      socket.off('watch_party_mirror_signal', onMirrorSignal);
      socket.off('watch_party_reaction_burst', onReactionBurst);
      socket.off('watch_party_chat_message', onChatMessage);
      if (subtitleUrlRef.current) {
        try { URL.revokeObjectURL(subtitleUrlRef.current); } catch (_) {}
        subtitleUrlRef.current = '';
      }
      closeAllRtcPeers();
      closeAllMirrorPeers();
      clearLocalGalleryFile();
      socket.emit('watch_party_leave', { roomId: normalizedRoomId });
    };
  }, [isOpen, socket, normalizedRoomId, ensureRtcPeer, reconcileRtcPeers, closeAllRtcPeers, closeAllMirrorPeers, clearLocalGalleryFile, destroyHls, destroyYtPlayer, revokeLocalBlob]);

  // 2. Initialize YouTube IFrame Player lazily when sourceKind is YouTube
  useEffect(() => {
    if (!isOpen || !videoId || sourceKind !== 'youtube') return;

    let cancelled = false;
    setYtEmbedError('');
    lastLoadTsRef.current = Date.now();

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !playerMountRef.current) return;

        if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
          remoteSyncBlockUntilRef.current = Date.now() + 1400;
          const targetSec = lastRemoteStateRef.current?.videoId === videoId
            ? Number(lastRemoteStateRef.current.positionSec || 0)
            : 0;
          if (lastRemoteStateRef.current?.isPlaying || isPlayingRef.current) {
            playerRef.current.loadVideoById({ videoId, startSeconds: targetSec });
          } else {
            playerRef.current.cueVideoById({ videoId, startSeconds: targetSec });
          }
          if (dataSaverRef.current) {
            try { playerRef.current.setPlaybackQuality?.('small'); } catch (_) {}
          }
          return;
        }

        const mountEl = document.createElement('div');
        mountEl.style.width = '100%';
        mountEl.style.height = '100%';
        playerMountRef.current.innerHTML = '';
        playerMountRef.current.appendChild(mountEl);

        playerRef.current = new YT.Player(mountEl, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            autoplay: isPlayingRef.current ? 1 : 0,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            vq: dataSaverRef.current ? 'small' : 'auto',
            enablejsapi: 1,
            origin: window.location.origin
          },
          events: {
            onReady: (evt) => {
              if (cancelled) return;
              setYtReady(true);
              setYtUnavailable(false);
              setYtEmbedError('');
              if (dataSaverRef.current) {
                try { evt.target.setPlaybackQuality?.('small'); } catch (_) {}
              }
              try {
                const dur = evt.target.getDuration?.() || 0;
                if (dur > 0) setDurationSec(dur);
              } catch (_) {}
              if (lastRemoteStateRef.current) {
                applyRemoteState(lastRemoteStateRef.current, true);
              } else if (isPlayingRef.current) {
                remoteSyncBlockUntilRef.current = Date.now() + 1200;
                evt.target.playVideo?.();
              }
            },
            onStateChange: (evt) => {
              if (cancelled) return;
              try {
                const dur = evt.target.getDuration?.() || 0;
                if (dur > 0) setDurationSec(dur);
              } catch (_) {}

              const st = evt.data;
              const nowPos = evt.target.getCurrentTime?.() || 0;
              if (st === 1) {
                setYtEmbedError('');
                try {
                  if (!evt.target.isMuted?.()) setAutoplayMuted(false);
                } catch (_) {}
              }

              if (Date.now() < remoteSyncBlockUntilRef.current) return;
              // Ignore initial cue/load transient pause artifacts before playback actually runs
              if (st === 2 && nowPos < 0.25 && Date.now() - lastLoadTsRef.current < 2200) return;

              if (st === 1) {
                setIsPlaying(true);
                emitWatchCommand('play', { isPlaying: true, positionSec: nowPos });
              } else if (st === 2) {
                setIsPlaying(false);
                emitWatchCommand('pause', { isPlaying: false, positionSec: nowPos });
              } else if (st === 0 && watchQueueRef.current.length > 0) {
                emitWatchCommand('queue_next', { isAuto: true });
              }
            },
            onPlaybackRateChange: (evt) => {
              if (Date.now() < remoteSyncBlockUntilRef.current) return;
              const r = evt.data || 1;
              setPlaybackRate(r);
              emitWatchCommand('rate', { playbackRate: r });
            },
            onError: (evt) => {
              if (cancelled) return;
              const code = Number(evt?.data || 0);
              if (code === 101 || code === 150 || code === 153) {
                setYtEmbedError('This video owner disabled embedded playback (YouTube Error ' + code + '). Try another video link or open directly on YouTube.');
              } else if (code === 2 || code === 100) {
                setYtEmbedError('YouTube video unavailable or private (Error ' + code + '). Please check the link.');
              } else {
                setYtEmbedError('Video failed to play inside embed (Error ' + code + '). Try another link or tap Open in YouTube.');
              }
            }
          }
        });
      })
      .catch(() => {
        if (!cancelled) setYtUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, videoId, sourceKind]);

  // Apply Data Saver caps dynamically to active YouTube player & WebRTC peers
  useEffect(() => {
    try {
      if (playerRef.current && ytReady) {
        playerRef.current.setPlaybackQuality?.(dataSaver ? 'small' : 'default');
      }
    } catch (_) {}
    for (const pc of rtcPeersRef.current.values()) {
      applyRtcBitrateCaps(pc, dataSaver);
    }
  }, [dataSaver, ytReady, applyRtcBitrateCaps]);

  // Destroy YT player cleanly on close/unmount
  useEffect(() => {
    if (!isOpen) {
      destroyYtPlayer();
    }
  }, [isOpen, destroyYtPlayer]);

  // 2.5. Lazy HLS (.m3u8) attachment on non-Safari browsers
  useEffect(() => {
    destroyHls();
    if (!isOpen || sourceKind !== 'video' || !mediaUrl || !isHlsStreamUrl(mediaUrl)) return;
    const htmlEl = htmlVideoRef.current;
    if (!htmlEl) return;
    if (htmlEl.canPlayType && htmlEl.canPlayType('application/vnd.apple.mpegurl')) {
      return; // Native HLS (Safari / iOS)
    }

    let cancelled = false;
    loadHlsJs()
      .then((Hls) => {
        if (cancelled || !htmlVideoRef.current || !Hls?.isSupported?.()) return;
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hlsInstanceRef.current = hls;
        hls.loadSource(mediaUrl);
        hls.attachMedia(htmlVideoRef.current);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsMediaBuffering(false);
          if (isPlayingRef.current) {
            htmlVideoRef.current?.play()?.catch(() => {});
          }
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data?.fatal) {
            setSourceKind('iframe');
            setIsMediaBuffering(false);
          }
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      destroyHls();
    };
  }, [isOpen, sourceKind, mediaUrl, destroyHls]);

  // 3. Lightweight playback progress ticker + passive drift guard (YouTube + HTML5 Video)
  useEffect(() => {
    if (!isOpen || (!videoId && !mediaUrl && !remoteMirrorStream)) return;
    const timer = setInterval(() => {
      if (isSeeking) return;
      const player = playerRef.current;
      const htmlEl = htmlVideoRef.current;

      if (sourceKindRef.current === 'youtube' && player && typeof player.getCurrentTime === 'function' && ytReady) {
        const t = player.getCurrentTime() || 0;
        const dur = player.getDuration?.() || 0;
        setCurrentSec(t);
        if (dur > 0) setDurationSec(dur);

        const auth = lastRemoteStateRef.current;
        if (auth && auth.isPlaying && Date.now() > remoteSyncBlockUntilRef.current + 1200) {
          const expected = Number(auth.positionSec || 0) +
            (Math.max(0, (Date.now() + clockOffsetMsRef.current - auth.serverNowMs) / 1000)) * (auth.playbackRate || 1);
          if (Math.abs(t - expected) > 1.35) {
            remoteSyncBlockUntilRef.current = Date.now() + 700;
            player.seekTo?.(expected, true);
          }
        }
      } else if ((sourceKindRef.current === 'video' || sourceKindRef.current === 'local') && htmlEl && !remoteMirrorStream) {
        if (htmlEl.readyState >= 1) {
          const t = Number(htmlEl.currentTime || 0);
          const dur = Number.isFinite(htmlEl.duration) ? htmlEl.duration : 0;
          setCurrentSec(t);
          if (dur > 0) setDurationSec(dur);

          const auth = lastRemoteStateRef.current;
          // Only drift-correct once video has buffered frames; never seek while buffering or readyState < 3
          if (
            auth &&
            auth.isPlaying &&
            htmlEl.readyState >= 3 &&
            !htmlEl.paused &&
            !htmlEl.seeking &&
            Date.now() > remoteSyncBlockUntilRef.current + 1200
          ) {
            const expected = Number(auth.positionSec || 0) +
              (Math.max(0, (Date.now() + clockOffsetMsRef.current - auth.serverNowMs) / 1000)) * (auth.playbackRate || 1);
            if (Math.abs(t - expected) > 1.35 && (!dur || expected < dur - 0.5)) {
              remoteSyncBlockUntilRef.current = Date.now() + 700;
              try { htmlEl.currentTime = expected; } catch (_) {}
            }
          }
        }
      } else if (isPlayingRef.current && sourceKindRef.current === 'iframe') {
        setCurrentSec((prev) => prev + playbackRateRef.current * 0.5);
      }

      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function') {
        try {
          const curDur = sourceKindRef.current === 'youtube'
            ? Number(player?.getDuration?.() || 0)
            : ((sourceKindRef.current === 'video' || sourceKindRef.current === 'local') && htmlEl && Number.isFinite(htmlEl.duration) ? htmlEl.duration : 0);
          const curPos = sourceKindRef.current === 'youtube'
            ? Number(player?.getCurrentTime?.() || 0)
            : ((sourceKindRef.current === 'video' || sourceKindRef.current === 'local') && htmlEl ? Number(htmlEl.currentTime || 0) : 0);
          if (curDur > 0 && curPos >= 0 && curPos <= curDur) {
            navigator.mediaSession.setPositionState({
              duration: curDur,
              playbackRate: playbackRateRef.current || 1,
              position: curPos
            });
          }
        } catch (_) {}
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isOpen, videoId, mediaUrl, remoteMirrorStream, ytReady, isSeeking]);

  // 3.5. Keep mobile screen awake while actively watching in Watch Party
  useEffect(() => {
    let cancelled = false;
    const releaseWakeLock = async () => {
      if (wakeLockRef.current) {
        try { await wakeLockRef.current.release(); } catch (_) {}
        wakeLockRef.current = null;
      }
    };
    const requestWakeLock = async () => {
      if (cancelled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
      if (!isOpen || !isPlaying || (!videoId && !mediaUrl && !remoteMirrorStream)) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (wakeLockRef.current) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          sentinel.release?.().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener?.('release', () => {
          if (wakeLockRef.current === sentinel) wakeLockRef.current = null;
        });
      } catch (_) {}
    };

    if (isOpen && isPlaying && (videoId || mediaUrl || remoteMirrorStream)) {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }

    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisChange);
    }
    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisChange);
      }
      releaseWakeLock();
    };
  }, [isOpen, isPlaying, videoId, mediaUrl, remoteMirrorStream]);

  // 3.6. Lock-screen & notification MediaSession controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const hasActiveVideo = Boolean(isOpen && (videoId || mediaUrl || remoteMirrorStream));
    if (!hasActiveVideo) {
      try {
        navigator.mediaSession.playbackState = 'none';
        ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'nexttrack'].forEach((act) => {
          try { navigator.mediaSession.setActionHandler(act, null); } catch (_) {}
        });
      } catch (_) {}
      return;
    }

    try {
      if (typeof window !== 'undefined' && 'MediaMetadata' in window) {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: mediaTitle || (videoId ? 'YouTube Watch Party' : 'PulseChat Watch Party'),
          artist: 'PulseChat Theater',
          album: `Room ${normalizedRoomId.toUpperCase()}`,
          artwork: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        if (!isPlayingRef.current) mediaControlsRef.current.togglePlayPause?.();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (isPlayingRef.current) mediaControlsRef.current.togglePlayPause?.();
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        mediaControlsRef.current.seekBy?.(-(details?.seekOffset || 10));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        mediaControlsRef.current.seekBy?.(details?.seekOffset || 10);
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details?.seekTime === 'number') {
          mediaControlsRef.current.seekTo?.(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler(
        'nexttrack',
        watchQueue.length > 0 ? () => mediaControlsRef.current.playNext?.() : null
      );
    } catch (_) {}

    return () => {
      try {
        ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'nexttrack'].forEach((act) => {
          try { navigator.mediaSession.setActionHandler(act, null); } catch (_) {}
        });
      } catch (_) {}
    };
  }, [isOpen, videoId, mediaUrl, mediaTitle, remoteMirrorStream, isPlaying, normalizedRoomId, watchQueue.length]);

  const syncTracksWithAllPeers = useCallback(async () => {
    for (const [sid, pc] of rtcPeersRef.current.entries()) {
      try {
        await bindLocalTracksToPeer(pc);
        if (String(socket?.id || '') < String(sid) && pc.signalingState === 'stable') {
          await sendRtcOfferToPeer(pc, sid);
        }
      } catch (_) {}
    }
  }, [bindLocalTracksToPeer, sendRtcOfferToPeer, socket?.id]);

  // Fallback ephemeral corner camera frames (throttled in Data Saver mode to protect mobile data)
  useEffect(() => {
    if (camFrameTimerRef.current) {
      clearInterval(camFrameTimerRef.current);
      camFrameTimerRef.current = null;
    }
    if (!isOpen || !cornerCamActive || !socket?.connected || !normalizedRoomId) return;

    const mySid = socket.id;
    const hasOthers = participants.some((p) => p?.socketId && p.socketId !== mySid);
    if (!hasOthers) return;

    const canvasSize = dataSaver ? 72 : 96;
    const intervalMs = dataSaver ? 900 : 340;
    const jpegQuality = dataSaver ? 0.36 : 0.52;
    const canvas = document.createElement('canvas');
    canvas.width = canvasSize;
    canvas.height = canvasSize;
    const ctx = canvas.getContext('2d');

    camFrameTimerRef.current = setInterval(() => {
      try {
        const vidEl = cornerVideoRef.current;
        if (!vidEl || vidEl.readyState < 2 || vidEl.videoWidth === 0 || !ctx) return;
        const allConnected = Array.from(rtcPeersRef.current.values()).length > 0 &&
          Array.from(rtcPeersRef.current.values()).every((pc) => pc.connectionState === 'connected');
        if (allConnected) return;

        ctx.save();
        ctx.translate(canvasSize, 0);
        ctx.scale(-1, 1);
        const size = Math.min(vidEl.videoWidth, vidEl.videoHeight);
        const sx = (vidEl.videoWidth - size) / 2;
        const sy = (vidEl.videoHeight - size) / 2;
        ctx.drawImage(vidEl, sx, sy, size, size, 0, 0, canvasSize, canvasSize);
        ctx.restore();
        const frameDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
        if (frameDataUrl.length <= 28000) {
          socket.emit('watch_party_cam_frame', { roomId: normalizedRoomId, frameDataUrl });
        }
      } catch (_) {}
    }, intervalMs);

    return () => {
      if (camFrameTimerRef.current) {
        clearInterval(camFrameTimerRef.current);
        camFrameTimerRef.current = null;
      }
    };
  }, [isOpen, cornerCamActive, socket, normalizedRoomId, participants, dataSaver]);

  // Cleanup corner cam, mic, WebRTC peers, blob URLs & timers on unmount
  useEffect(() => {
    return () => {
      stopCornerCam();
      stopMicStream();
      closeAllRtcPeers();
      destroyYtPlayer();
      revokeLocalBlob();
      try { window.screen?.orientation?.unlock?.(); } catch (_) {}
      if (arBubbleTimerRef.current) clearTimeout(arBubbleTimerRef.current);
      if (autoplayCheckTimerRef.current) clearTimeout(autoplayCheckTimerRef.current);
      if (fsControlsTimerRef.current) clearTimeout(fsControlsTimerRef.current);
    };
  }, [stopCornerCam, stopMicStream, closeAllRtcPeers, destroyYtPlayer, revokeLocalBlob]);

  const handleLoadUrl = (rawUrl) => {
    const target = typeof rawUrl === 'string' ? rawUrl : urlInput;
    const resolved = resolveWatchVideoSource(target);
    if (!resolved) {
      setUrlError('Valid video link paste karein (YouTube, MP4/web video link, ya Gallery se chunein)');
      return;
    }
    setUrlError('');
    setYtEmbedError('');
    setYtUnavailable(false);
    setAutoplayMuted(false);
    setPartnerLocalNotice('');
    setUrlInput(target);
    lastLoadTsRef.current = Date.now();
    remoteSyncBlockUntilRef.current = Date.now() + 1400;
    clearLocalGalleryFile();
    revokeLocalBlob();

    if (resolved.kind === 'youtube') {
      if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
        try {
          playerRef.current.loadVideoById({ videoId: resolved.videoId, startSeconds: 0 });
        } catch (_) {}
      }
      setSourceKind('youtube');
      setVideoId(resolved.videoId);
      setMediaUrl('');
      setMediaTitle('');
      setDurationSec(0);
      setCurrentSec(0);
      setIsPlaying(true);
      emitWatchCommand('load', {
        sourceKind: 'youtube',
        videoId: resolved.videoId,
        mediaUrl: '',
        videoTitle: '',
        positionSec: 0,
        isPlaying: true
      });
    } else {
      destroyYtPlayer();
      destroyHls();
      closeAllMirrorPeers();
      clearLocalGalleryFile();
      revokeLocalBlob();
      setSourceKind(resolved.kind);
      setVideoId('');
      setMediaUrl(resolved.mediaUrl);
      setMediaTitle(resolved.title || 'Web Video');
      setDurationSec(0);
      setCurrentSec(0);
      setIsMediaBuffering(resolved.kind === 'video');
      setIsPlaying(true);
      emitWatchCommand('load', {
        sourceKind: resolved.kind,
        videoId: '',
        mediaUrl: resolved.mediaUrl,
        videoTitle: resolved.title || 'Web Video',
        positionSec: 0,
        isPlaying: true
      });
    }
    setSyncBanner('Loaded & synced with room!');
  };

  const requestMirrorFallback = useCallback(() => {
    const ownerSid = localStreamOwnerRef.current;
    const curUrl = mediaUrlRef.current;
    if (!socket?.connected || !normalizedRoomId || !ownerSid || localBlobUrlRef.current) return false;
    if (mirrorRequestedForUrlRef.current === curUrl) return false;
    mirrorRequestedForUrlRef.current = curUrl;
    socket.emit('watch_party_mirror_signal', {
      roomId: normalizedRoomId,
      toSocketId: ownerSid,
      type: 'request_mirror'
    });
    setSyncBanner('Switching to Live Mirror stream...');
    return true;
  }, [socket, normalizedRoomId]);

  const handlePickGalleryFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    destroyHls();
    closeAllMirrorPeers();
    clearLocalGalleryFile();
    revokeLocalBlob();
    destroyYtPlayer();
    const blobUrl = URL.createObjectURL(file);
    localBlobUrlRef.current = blobUrl;
    localStreamOwnerRef.current = '';
    pendingHtmlSyncRef.current = null;
    mirrorRequestedForUrlRef.current = '';

    const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';
    const extMimeMap = {
      mp4: 'video/mp4',
      m4v: 'video/mp4',
      webm: 'video/webm',
      mov: 'video/quicktime',
      mkv: 'video/x-matroska',
      ogv: 'video/ogg',
      avi: 'video/x-msvideo'
    };
    const inferredMime = file.type || extMimeMap[ext] || 'video/mp4';
    const fileId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    localFileRef.current = {
      file,
      fileId,
      name: file.name || 'Device Video',
      mimeType: inferredMime,
      size: Number(file.size || 0)
    };

    setUrlError('');
    setYtEmbedError('');
    setYtUnavailable(false);
    setAutoplayMuted(false);
    setPartnerLocalNotice('');
    setUrlInput('');
    setIsMediaBuffering(false);
    setSourceKind('local');
    setVideoId('');
    setMediaUrl(blobUrl);
    setMediaTitle(file.name || 'Device Video');
    setDurationSec(0);
    setCurrentSec(0);
    setIsPlaying(true);
    remoteSyncBlockUntilRef.current = Date.now() + 1400;

    if (socket?.connected && normalizedRoomId) {
      socket.emit('watch_party_register_stream', {
        roomId: normalizedRoomId,
        fileId,
        name: file.name || 'Device Video',
        mimeType: inferredMime,
        size: Number(file.size || 0),
        isPlaying: true
      }, (res) => {
        if (res?.ok) {
          setSyncBanner(`Streaming "${file.name}" live to room!`);
        } else {
          setSyncBanner(`Playing locally: ${file.name}`);
        }
      });
    } else {
      setSyncBanner(`Playing from device: ${file.name}`);
    }
  };

  const handleAddToQueue = (rawUrl) => {
    const target = typeof rawUrl === 'string' ? rawUrl : urlInput;
    const resolved = resolveWatchVideoSource(target);
    if (!resolved) {
      setUrlError('Valid video link paste karein queue mein add karne ke liye.');
      return;
    }
    setUrlError('');
    emitWatchCommand('queue_add', {
      sourceKind: resolved.kind,
      videoId: resolved.videoId || '',
      mediaUrl: resolved.mediaUrl || '',
      videoTitle: resolved.title || (resolved.kind === 'youtube' ? `YouTube (${resolved.videoId})` : 'Queued Video')
    });
    if (typeof rawUrl !== 'string') setUrlInput('');
    setShowQueueDrawer(true);
    setSyncBanner('Added video to Up-Next Queue!');
  };

  const handleTogglePip = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setIsPipActive(false);
        return;
      }
      const el = htmlVideoRef.current;
      if (el && typeof el.requestPictureInPicture === 'function') {
        await el.requestPictureInPicture();
        setIsPipActive(true);
      }
    } catch (_) {}
  };

  const handleTogglePlayPause = () => {
    const nextPlay = !isPlaying;
    const player = playerRef.current;
    const htmlEl = htmlVideoRef.current;
    const activeKind = sourceKindRef.current;
    const pos = activeKind === 'youtube'
      ? (player?.getCurrentTime?.() ?? currentSec)
      : ((activeKind === 'video' || activeKind === 'local') && htmlEl && !remoteMirrorStreamRef.current ? (htmlEl.currentTime || 0) : currentSec);

    remoteSyncBlockUntilRef.current = Date.now() + 1200;
    try {
      if (activeKind === 'youtube') {
        if (nextPlay) {
          if (player?.isMuted?.()) {
            player.unMute?.();
            setAutoplayMuted(false);
          }
          player?.playVideo?.();
        } else {
          player?.pauseVideo?.();
        }
      } else if ((activeKind === 'video' || activeKind === 'local') && htmlEl) {
        if (nextPlay) {
          if (htmlEl.muted) {
            htmlEl.muted = false;
            setAutoplayMuted(false);
          }
          htmlEl.play().catch(() => {
            htmlEl.muted = true;
            setAutoplayMuted(true);
            htmlEl.play().catch(() => {});
          });
        } else {
          htmlEl.pause();
        }
      }
    } catch (_) {}
    setIsPlaying(nextPlay);
    emitWatchCommand(nextPlay ? 'play' : 'pause', { isPlaying: nextPlay, positionSec: pos });
  };

  const handleSeekBy = (deltaSec) => {
    const player = playerRef.current;
    const htmlEl = htmlVideoRef.current;
    const activeKind = sourceKindRef.current;
    const base = activeKind === 'youtube'
      ? (player?.getCurrentTime?.() ?? currentSec)
      : ((activeKind === 'video' || activeKind === 'local') && htmlEl && !remoteMirrorStreamRef.current ? (htmlEl.currentTime || 0) : currentSec);
    const nextPos = Math.max(0, durationSec > 0 ? Math.min(durationSec, base + deltaSec) : base + deltaSec);
    remoteSyncBlockUntilRef.current = Date.now() + 1200;
    try {
      if (activeKind === 'youtube') player?.seekTo?.(nextPos, true);
      else if ((activeKind === 'video' || activeKind === 'local') && htmlEl) htmlEl.currentTime = nextPos;
    } catch (_) {}
    setCurrentSec(nextPos);
    emitWatchCommand('seek', { positionSec: nextPos, isPlaying });
  };

  mediaControlsRef.current = {
    togglePlayPause: handleTogglePlayPause,
    seekBy: handleSeekBy,
    seekTo: (val) => {
      try {
        if (sourceKindRef.current === 'youtube') {
          playerRef.current?.seekTo?.(val, true);
        } else if ((sourceKindRef.current === 'video' || sourceKindRef.current === 'local') && htmlVideoRef.current) {
          htmlVideoRef.current.currentTime = val;
        }
      } catch (_) {}
      setCurrentSec(val);
      emitWatchCommand('seek', { positionSec: val, isPlaying: isPlayingRef.current });
    },
    playNext: () => emitWatchCommand('queue_next', { isAuto: false })
  };

  const handleJoinRoomCode = (e) => {
    e?.preventDefault?.();
    const cleaned = canonicalWatchRoomId(joinCodeInput);
    if (!cleaned) return;
    if (socket?.connected && normalizedRoomId && normalizedRoomId !== cleaned) {
      socket.emit('watch_party_leave', { roomId: normalizedRoomId });
    }
    closeAllRtcPeers();
    clearLocalGalleryFile();
    destroyYtPlayer();
    revokeLocalBlob();
    lastRemoteStateRef.current = null;
    setParticipants([]);
    setSourceKind('');
    setVideoId('');
    setMediaUrl('');
    setMediaTitle('');
    setPartnerLocalNotice('');
    setUrlInput('');
    setIsPlaying(false);
    setCurrentSec(0);
    setDurationSec(0);
    setYtEmbedError('');
    setActiveRoomId(cleaned);
    setJoinCodeInput('');
    setShowJoinRoomInput(false);
    setSyncBanner(`Joining room ${cleaned.toUpperCase()}...`);
  };

  const handleToggleMic = async () => {
    setAudioBlocked(false);
    if (isMicOn) {
      stopMicStream();
      if (socket?.connected && normalizedRoomId) {
        socket.emit('watch_party_media_state', { roomId: normalizedRoomId, micOn: false });
      }
      await syncTracksWithAllPeers();
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false
        });
      } catch (_) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
      localMicStreamRef.current = stream;
      setIsMicOn(true);
      isMicOnRef.current = true;
      if (socket?.connected && normalizedRoomId) {
        socket.emit('watch_party_media_state', { roomId: normalizedRoomId, micOn: true });
      }
      await syncTracksWithAllPeers();
    } catch (_) {
      setIsMicOn(false);
      isMicOnRef.current = false;
    }
  };

  const handleToggleDeafen = () => {
    const next = !isDeafened;
    setIsDeafened(next);
    isDeafenedRef.current = next;
    setAudioBlocked(false);
  };

  const handleToggleCornerCam = async () => {
    if (cornerCamActive) {
      stopCornerCam();
      await syncTracksWithAllPeers();
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: dataSaverRef.current
            ? { facingMode: 'user', width: { ideal: 160 }, height: { ideal: 160 }, frameRate: { ideal: 10, max: 12 } }
            : { facingMode: 'user', width: { ideal: 240 }, height: { ideal: 240 }, frameRate: { ideal: 24 } },
          audio: false
        });
      } catch (_) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      cornerStreamRef.current = stream;
      setCornerCamActive(true);
      cornerCamActiveRef.current = true;
      if (socket?.connected && normalizedRoomId) {
        socket.emit('watch_party_media_state', { roomId: normalizedRoomId, camOn: true });
      }
      await syncTracksWithAllPeers();
    } catch (_) {
      setCornerCamActive(false);
      cornerCamActiveRef.current = false;
    }
  };

  const sendFloatingReaction = async (emoji, withArSnap = false) => {
    const arItem = AR_BADGES[selectedArIdx] || AR_BADGES[0];
    let snapDataUrl = '';

    if (withArSnap) {
      try {
        let vidEl = cornerVideoRef.current;
        let tempStream = null;
        if (!vidEl || !cornerStreamRef.current || vidEl.readyState < 2 || vidEl.videoWidth === 0) {
          if (navigator.mediaDevices?.getUserMedia) {
            try {
              tempStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 200 }, height: { ideal: 200 } },
                audio: false
              });
            } catch (_) {
              tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            }
            const tempVid = document.createElement('video');
            tempVid.muted = true;
            tempVid.playsInline = true;
            tempVid.srcObject = tempStream;
            await tempVid.play().catch(() => {});
            for (let i = 0; i < 16 && (tempVid.readyState < 2 || tempVid.videoWidth === 0); i++) {
              await new Promise((r) => setTimeout(r, 50));
            }
            vidEl = tempVid;
          }
        }
        if (vidEl && vidEl.videoWidth > 0) {
          const c = document.createElement('canvas');
          c.width = 160;
          c.height = 160;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.translate(160, 0);
            ctx.scale(-1, 1);
            const size = Math.min(vidEl.videoWidth, vidEl.videoHeight);
            const sx = (vidEl.videoWidth - size) / 2;
            const sy = (vidEl.videoHeight - size) / 2;
            ctx.drawImage(vidEl, sx, sy, size, size, 0, 0, 160, 160);
            ctx.restore();
            ctx.font = '44px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(arItem.badge, 126, 48);
            snapDataUrl = c.toDataURL('image/jpeg', 0.72);
          }
        }
        if (tempStream) {
          tempStream.getTracks().forEach((t) => t.stop());
        }
      } catch (_) {}
    }

    const payload = {
      roomId: normalizedRoomId,
      emoji: withArSnap ? arItem.badge : emoji,
      arBadge: withArSnap ? arItem.badge : '',
      snapDataUrl,
      senderName: user?.displayName || user?.username || 'You'
    };

    if (socket?.connected) {
      socket.emit('watch_party_reaction', payload);
    } else {
      const localEvt = { ...payload, id: `${Date.now()}`, xPct: 72 };
      setReactions((prev) => [...prev.slice(-11), localEvt]);
      setTimeout(() => setReactions((prev) => prev.filter((r) => r.id !== localEvt.id)), 2600);
      if (snapDataUrl || withArSnap) {
        setActiveArSnapBubble(localEvt);
        if (arBubbleTimerRef.current) clearTimeout(arBubbleTimerRef.current);
        arBubbleTimerRef.current = setTimeout(() => setActiveArSnapBubble(null), 4500);
      }
    }
  };

  const handleCopyInvite = () => {
    const shareUrl = `${getPublicAppOrigin()}/?watchRoom=${encodeURIComponent(normalizedRoomId)}`;
    try {
      navigator.clipboard?.writeText(shareUrl);
    } catch (_) {}
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
    if (onShareLinkToChat) {
      onShareLinkToChat(shareUrl, videoId);
    }
  };

  const handleShareWhatsAppInvite = () => {
    const shareUrl = `${getPublicAppOrigin()}/?watchRoom=${encodeURIComponent(normalizedRoomId)}`;
    const text = `🎬 Watch together with me live on PulseChat (join in 1 tap, no signup needed!): ${shareUrl}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: 'Join my PulseChat Watch Party', text, url: shareUrl }).catch(() => {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      });
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const activeArItem = AR_BADGES[selectedArIdx] || AR_BADGES[0];
  const hasMedia = Boolean(videoId || mediaUrl || remoteMirrorStream);
  const shouldCssRotateLandscape = isFullscreen && isForceLandscape && isViewportPortrait;

  const seekToVal = (val) => {
    try {
      if (sourceKindRef.current === 'youtube') {
        playerRef.current?.seekTo?.(val, true);
      } else if ((sourceKindRef.current === 'video' || sourceKindRef.current === 'local') && htmlVideoRef.current) {
        htmlVideoRef.current.currentTime = val;
      }
    } catch (_) {}
    emitWatchCommand('seek', { positionSec: val, isPlaying });
  };

  return createPortal(
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 100020,
        background: '#05070d',
        display: 'flex',
        flexDirection: 'column',
        color: '#ffffff',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        overflow: 'hidden'
      }}
    >
      {/* Hidden Gallery / File Picker Input */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="video/*,.mp4,.mkv,.webm,.mov,.m4v"
        onChange={handlePickGalleryFile}
        style={{ display: 'none' }}
      />
      <input
        ref={subtitleInputRef}
        type="file"
        accept=".srt,.vtt,text/vtt,application/x-subrip"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            const raw = await file.text();
            const vtt = convertSrtToVtt(raw);
            if (subtitleUrlRef.current) {
              try { URL.revokeObjectURL(subtitleUrlRef.current); } catch (_) {}
            }
            const blobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt;charset=utf-8' }));
            subtitleUrlRef.current = blobUrl;
            setSubtitleUrl(blobUrl);
            setSubtitleName(file.name.replace(/\.[^.]+$/, ''));
            setSubtitlesVisible(true);
            setSyncBanner(`Subtitles loaded: ${file.name}`);
          } catch (_) {
            setUrlError('Could not load subtitle file. Use .srt or .vtt format.');
          }
        }}
        style={{ display: 'none' }}
      />

      <style>{`
        .wp-topbar {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: calc(6px + env(safe-area-inset-top, 0px)) 12px 6px 12px;
          border-bottom: 1px solid rgba(255,255,255,0.07);
          background: rgba(10, 14, 24, 0.92);
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .wp-topbar-left {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          margin-right: auto;
          order: 1;
        }
        .wp-topbar-utils {
          display: flex;
          align-items: center;
          gap: 6px;
          order: 2;
        }
        .wp-topbar-corner {
          display: flex;
          align-items: center;
          gap: 6px;
          order: 3;
          flex-shrink: 0;
        }
        @media (max-width: 680px) {
          .wp-topbar {
            gap: 6px;
            padding: calc(6px + env(safe-area-inset-top, 0px)) 10px 6px 10px;
          }
          .wp-topbar-corner {
            order: 2;
          }
          .wp-topbar-utils {
            order: 3;
            flex-basis: 100%;
            padding-top: 2px;
          }
        }
      `}</style>

      {/* Clean, Responsive Theater Topbar */}
      <div className="wp-topbar">
        <div className="wp-topbar-left">
          <div style={{
            width: '26px',
            height: '26px',
            borderRadius: '8px',
            background: 'linear-gradient(135deg, #f43f5e, #a855f7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Tv size={14} color="#fff" />
          </div>
          <button
            type="button"
            onClick={() => setDataSaver((v) => !v)}
            title={dataSaver ? 'Data Saver ON (Low data usage for long movies)' : 'Data Saver OFF (Standard HD)'}
            style={{
              height: '26px',
              padding: '0 8px',
              borderRadius: '13px',
              border: dataSaver ? '1px solid rgba(34, 197, 94, 0.55)' : '1px solid rgba(255,255,255,0.15)',
              background: dataSaver ? 'rgba(34, 197, 94, 0.18)' : 'rgba(255,255,255,0.06)',
              color: dataSaver ? '#86efac' : '#cbd5e1',
              fontSize: '0.68rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <Leaf size={12} />
            <span>{dataSaver ? 'Saver' : 'HD'}</span>
          </button>
          <span style={{
            fontSize: '0.62rem',
            padding: '2px 5px',
            borderRadius: '8px',
            background: socketConnected ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
            color: socketConnected ? '#34d399' : '#fbbf24',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            flexShrink: 0
          }}>
            <Users size={10} /> {Math.max(1, participants.length)}
          </span>
          <button
            type="button"
            onClick={() => {
              try { navigator.clipboard?.writeText(normalizedRoomId.toUpperCase()); } catch (_) {}
              setCopiedRoomCode(true);
              setTimeout(() => setCopiedRoomCode(false), 1800);
            }}
            title="Tap to Copy Room Code"
            style={{
              fontSize: '0.64rem',
              fontWeight: 800,
              padding: '3px 7px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.12)',
              background: copiedRoomCode ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.06)',
              color: copiedRoomCode ? '#6ee7b7' : '#e2e8f0',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            {copiedRoomCode ? 'Copied!' : normalizedRoomId.toUpperCase()}
          </button>
        </div>

        {/* Utility Controls: Mic + Cam + AR Snap + Speaker */}
        <div className="wp-topbar-utils">
          {Object.values(remotePeers).map((peer) => (
            <RemotePeerAudio
              key={peer.socketId}
              stream={peer.stream}
              muted={isDeafened}
              onAutoplayBlocked={() => setAudioBlocked(true)}
            />
          ))}

          {audioBlocked && (
            <button
              type="button"
              onClick={() => {
                setAudioBlocked(false);
                document.querySelectorAll('audio').forEach((a) => {
                  try { a.muted = isDeafened; a.play?.().catch(() => {}); } catch (_) {}
                });
              }}
              style={{
                height: '30px',
                padding: '0 8px',
                borderRadius: '15px',
                border: '1px solid rgba(250, 204, 21, 0.5)',
                background: 'rgba(245, 158, 11, 0.25)',
                color: '#fde047',
                fontSize: '0.68rem',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              🔊 Audio
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMic}
            title={isMicOn ? 'Mute Mic' : 'Turn On Mic'}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              border: isMicOn ? '1.5px solid #22c55e' : '1px solid rgba(239, 68, 68, 0.55)',
              background: isMicOn ? 'rgba(34, 197, 94, 0.24)' : 'rgba(239, 68, 68, 0.16)',
              color: isMicOn ? '#86efac' : '#fca5a5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            {isMicOn ? <Mic size={14} /> : <MicOff size={14} />}
          </button>

          <button
            type="button"
            onClick={handleToggleCornerCam}
            title={cornerCamActive ? 'Turn Off Corner Cam' : 'Live Mini Corner Cam'}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              border: cornerCamActive ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.15)',
              background: cornerCamActive ? 'rgba(34, 197, 94, 0.22)' : 'rgba(255,255,255,0.06)',
              color: cornerCamActive ? '#86efac' : '#e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            {cornerCamActive ? <Video size={14} /> : <VideoOff size={14} />}
          </button>

          <button
            type="button"
            onClick={() => sendFloatingReaction(activeArItem.badge, true)}
            title="Flash AR Snap Reaction in Video Corner"
            style={{
              height: '30px',
              padding: '0 10px',
              borderRadius: '15px',
              border: 'none',
              background: 'linear-gradient(135deg, #facc15, #f59e0b)',
              color: '#000',
              fontSize: '0.72rem',
              fontWeight: 900,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <Camera size={12} />
            <span>AR</span>
          </button>

          <button
            type="button"
            onClick={handleToggleDeafen}
            title={isDeafened ? 'Unmute Partner Audio' : 'Mute Partner Audio'}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              border: isDeafened ? '1px solid rgba(239, 68, 68, 0.5)' : '1px solid rgba(56, 189, 248, 0.45)',
              background: isDeafened ? 'rgba(239, 68, 68, 0.16)' : 'rgba(56, 189, 248, 0.16)',
              color: isDeafened ? '#fca5a5' : '#7dd3fc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            {isDeafened ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        </div>

        {/* Top-Right Corner Controls: WhatsApp Share + Invite + Close (X) */}
        <div className="wp-topbar-corner">
          <button
            type="button"
            onClick={handleShareWhatsAppInvite}
            title="Share Guest Invite on WhatsApp"
            style={{
              height: '30px',
              padding: '0 9px',
              borderRadius: '15px',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              background: 'rgba(16, 185, 129, 0.2)',
              color: '#6ee7b7',
              fontSize: '0.68rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy Watch Room Link / Share"
            style={{
              height: '30px',
              padding: '0 9px',
              borderRadius: '15px',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              background: copiedLink ? 'rgba(16, 185, 129, 0.28)' : 'rgba(56, 189, 248, 0.16)',
              color: copiedLink ? '#6ee7b7' : '#7dd3fc',
              fontSize: '0.68rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            {copiedLink ? <Check size={12} /> : <Share2 size={12} />}
            <span>{copiedLink ? 'Copied' : 'Invite'}</span>
          </button>

          <button
            type="button"
            onClick={handleCloseModal}
            title="Close Watch Party"
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Main Streamlined Fullscreen Body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', padding: '8px 12px calc(10px + env(safe-area-inset-bottom, 0px)) 12px', maxWidth: '1020px', width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
        {showJoinRoomInput && (
          <form onSubmit={handleJoinRoomCode} style={{ display: 'flex', gap: '6px', alignItems: 'center', background: 'rgba(168, 85, 247, 0.1)', padding: '6px', borderRadius: '12px', border: '1px solid rgba(168, 85, 247, 0.35)' }}>
            <KeyRound size={14} color="#d8b4fe" style={{ marginLeft: '6px', flexShrink: 0 }} />
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Enter friend's code (e.g. WATCH-1475 or 1475)..."
              autoFocus
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: '8px',
                border: 'none',
                background: 'transparent',
                color: '#fff',
                fontSize: '0.8rem',
                outline: 'none'
              }}
            />
            <button
              type="submit"
              style={{
                padding: '7px 14px',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                color: '#fff',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              Join
            </button>
          </form>
        )}

        {/* Universal Video Link + YouTube Search + Gallery Picker Bar */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (resolveWatchVideoSource(urlInput)) {
                setShowYtSearchDropdown(false);
                handleLoadUrl();
              } else {
                handleSearchYouTube(urlInput);
              }
            }}
            style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}
          >
            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Link2 size={14} color="#64748b" style={{ position: 'absolute', left: '10px', pointerEvents: 'none' }} />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (urlError) setUrlError('');
                }}
                onFocus={() => {
                  if (ytSearchResults.length > 0 && !resolveWatchVideoSource(urlInput)) {
                    setShowYtSearchDropdown(true);
                  }
                }}
                placeholder="Search YouTube or paste video link (MP4, web)..."
                style={{
                  width: '100%',
                  padding: '8px 60px 8px 30px',
                  borderRadius: '11px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: 'rgba(255,255,255,0.05)',
                  color: '#fff',
                  fontSize: '0.8rem',
                  outline: 'none'
                }}
              />
              {urlInput && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput('');
                    setShowYtSearchDropdown(false);
                    setYtSearchResults([]);
                    setYtSearchError('');
                    if (urlError) setUrlError('');
                  }}
                  title="Clear input"
                  style={{
                    position: 'absolute',
                    right: '30px',
                    background: 'transparent',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <X size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSearchYouTube(urlInput)}
                title="Search YouTube inside Watch Party"
                style={{
                  position: 'absolute',
                  right: '6px',
                  background: 'transparent',
                  border: 'none',
                  color: '#38bdf8',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                <Search size={14} />
              </button>
            </div>
            <button
              type="submit"
              style={{
                padding: '8px 14px',
                borderRadius: '11px',
                border: 'none',
                background: 'linear-gradient(135deg, #f43f5e, #ec4899)',
                color: '#fff',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {resolveWatchVideoSource(urlInput) || !String(urlInput || '').trim() ? 'Play' : 'Search'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowYtSearchDropdown(false);
                handleAddToQueue();
              }}
              title="Add link to Up-Next Queue"
              style={{
                padding: '8px 10px',
                borderRadius: '11px',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#7dd3fc',
                fontSize: '0.74rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <ListPlus size={14} />
              <span>Queue</span>
            </button>
          </form>

          {showYtSearchDropdown && (
            <div style={{
              marginTop: '6px',
              background: 'rgba(15, 23, 42, 0.96)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: '12px',
              padding: '8px',
              maxHeight: '260px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              boxShadow: '0 12px 32px rgba(0,0,0,0.55)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#7dd3fc' }}>
                  {ytSearching ? 'Searching YouTube...' : `YouTube Results (${ytSearchResults.length})`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowYtSearchDropdown(false)}
                  style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '2px' }}
                >
                  <X size={14} />
                </button>
              </div>
              {ytSearchError && !ytSearching && ytSearchResults.length === 0 && (
                <div style={{ fontSize: '0.74rem', color: '#94a3b8', padding: '6px 4px' }}>{ytSearchError}</div>
              )}
              {ytSearchResults.map((item) => {
                const videoUrl = item.youtubeUrl || (item.youtubeId ? `https://www.youtube.com/watch?v=${item.youtubeId}` : '');
                if (!videoUrl) return null;
                return (
                  <div
                    key={item.trackId || item.youtubeId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px',
                      borderRadius: '9px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.06)'
                    }}
                  >
                    <img
                      src={item.albumArt}
                      alt={item.songTitle}
                      style={{ width: '56px', height: '36px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0, background: '#020617' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#f8fafc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.songTitle}
                      </div>
                      <div style={{ fontSize: '0.66rem', color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.artistName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowYtSearchDropdown(false);
                        handleLoadUrl(videoUrl);
                      }}
                      style={{
                        padding: '5px 9px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #f43f5e, #ec4899)',
                        color: '#fff',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleAddToQueue(videoUrl);
                      }}
                      style={{
                        padding: '5px 8px',
                        borderRadius: '8px',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        background: 'rgba(56, 189, 248, 0.14)',
                        color: '#7dd3fc',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    >
                      + Queue
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {urlError && (
          <div style={{ fontSize: '0.72rem', color: '#fca5a5', paddingLeft: '4px' }}>{urlError}</div>
        )}
        {partnerLocalNotice && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '6px 10px',
            borderRadius: '10px',
            background: 'rgba(56, 189, 248, 0.12)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            fontSize: '0.72rem',
            color: '#bae6fd'
          }}>
            <span style={{ flex: 1, minWidth: 0 }}>{partnerLocalNotice}</span>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              style={{
                padding: '4px 9px',
                borderRadius: '8px',
                border: 'none',
                background: '#0284c7',
                color: '#fff',
                fontSize: '0.7rem',
                fontWeight: 800,
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              Pick File
            </button>
          </div>
        )}

        {/* Synchronized Video Theater Stage (Supports Fullscreen & Landscape Rotation) */}
        <div
          ref={stageContainerRef}
          onClick={() => {
            if (autoplayMuted) {
              try {
                if (sourceKindRef.current === 'youtube') {
                  playerRef.current?.unMute?.();
                  playerRef.current?.playVideo?.();
                } else if (htmlVideoRef.current) {
                  htmlVideoRef.current.muted = false;
                  htmlVideoRef.current.volume = 1;
                  htmlVideoRef.current.play().catch(() => {});
                }
                setAutoplayMuted(false);
              } catch (_) {}
            }
            if (isFullscreen) {
              setShowFsControls((v) => !v);
            }
          }}
          style={shouldCssRotateLandscape ? {
            position: 'fixed',
            top: '50%',
            left: '50%',
            width: '100dvh',
            height: '100vw',
            transform: 'translate(-50%, -50%) rotate(90deg)',
            transformOrigin: 'center center',
            zIndex: 100040,
            background: '#000',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          } : isFullscreen ? {
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100dvh',
            zIndex: 100040,
            background: '#000',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          } : {
            position: 'relative',
            width: '100%',
            flex: 1,
            minHeight: '220px',
            background: '#03050c',
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 14px 40px rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {sourceKind === 'youtube' && videoId ? (
            <>
              <div ref={playerMountRef} style={{ width: '100%', height: '100%', display: ytUnavailable ? 'none' : 'block' }} />
              {ytUnavailable && !ytEmbedError && (
                <iframe
                  title="Pulse Watch Party Player"
                  src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=${isPlaying ? 1 : 0}&playsinline=1&rel=0`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ width: '100%', height: '100%', border: 'none' }}
                />
              )}
              {ytEmbedError && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(10,12,20,0.92)', padding: '18px', textAlign: 'center', gap: '10px', zIndex: 25 }}>
                  <Tv size={30} color="#f43f5e" />
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fca5a5', maxWidth: '340px' }}>{ytEmbedError}</div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <a
                      href={`https://www.youtube.com/watch?v=${videoId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '7px 14px', borderRadius: '12px', background: '#f43f5e', color: '#fff', fontSize: '0.76rem', fontWeight: 800, textDecoration: 'none' }}
                    >
                      Open on YouTube ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      style={{ padding: '7px 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Pick from Gallery
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : remoteMirrorStream ? (
            <video
              ref={(el) => {
                htmlVideoRef.current = el;
                if (el && el.srcObject !== remoteMirrorStream) {
                  el.srcObject = remoteMirrorStream;
                  el.muted = false;
                  el.volume = 1;
                  el.play().catch(() => {
                    el.muted = true;
                    setAutoplayMuted(true);
                    el.play().catch(() => {});
                  });
                }
              }}
              autoPlay
              playsInline
              controls={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                background: '#000'
              }}
            />
          ) : (sourceKind === 'video' || sourceKind === 'local') && mediaUrl ? (
            <>
              <video
                ref={htmlVideoRef}
                key={mediaUrl}
                src={
                  isHlsStreamUrl(mediaUrl) &&
                  !(typeof document !== 'undefined' && document.createElement('video').canPlayType('application/vnd.apple.mpegurl'))
                    ? undefined
                    : mediaUrl
                }
                playsInline
                autoPlay
                controls={false}
                preload="auto"
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  const dur = Number.isFinite(el.duration) ? el.duration : 0;
                  if (dur > 0) setDurationSec(dur);
                  if (typeof playbackRateRef.current === 'number') {
                    el.playbackRate = playbackRateRef.current;
                  }
                  const targetState = pendingHtmlSyncRef.current || lastRemoteStateRef.current;
                  if (targetState) {
                    applyRemoteState(targetState, true);
                  } else if (isPlayingRef.current && el.paused) {
                    el.muted = false;
                    el.volume = 1;
                    el.play().catch(() => {
                      el.muted = true;
                      setAutoplayMuted(true);
                      el.play().catch(() => {});
                    });
                  }
                }}
                onLoadedData={(e) => {
                  const el = e.currentTarget;
                  if (el.videoWidth > 0 && el.videoHeight > 0) {
                    setIsMediaBuffering(false);
                    if (codecWatchTimerRef.current) {
                      clearTimeout(codecWatchTimerRef.current);
                      codecWatchTimerRef.current = null;
                    }
                  } else if (sourceKindRef.current === 'local' && !localBlobUrlRef.current) {
                    if (codecWatchTimerRef.current) clearTimeout(codecWatchTimerRef.current);
                    codecWatchTimerRef.current = setTimeout(() => {
                      const curEl = htmlVideoRef.current;
                      if (curEl && curEl.videoWidth === 0 && curEl.videoHeight === 0) {
                        requestMirrorFallback();
                      }
                    }, 2200);
                  }
                }}
                onCanPlay={(e) => {
                  const el = e.currentTarget;
                  setIsMediaBuffering(false);
                  if (el.videoWidth > 0 && codecWatchTimerRef.current) {
                    clearTimeout(codecWatchTimerRef.current);
                    codecWatchTimerRef.current = null;
                  }
                  if (pendingHtmlSyncRef.current) {
                    applyRemoteState(pendingHtmlSyncRef.current, true);
                  }
                }}
                onWaiting={() => {
                  setIsMediaBuffering(true);
                }}
                onPlaying={() => {
                  setIsMediaBuffering(false);
                  setPartnerLocalNotice('');
                }}
                onPlay={(e) => {
                  setIsMediaBuffering(false);
                  if (Date.now() < remoteSyncBlockUntilRef.current) return;
                  setIsPlaying(true);
                  emitWatchCommand('play', { isPlaying: true, positionSec: e.currentTarget.currentTime || 0 });
                }}
                onPause={(e) => {
                  if (Date.now() < remoteSyncBlockUntilRef.current) return;
                  setIsPlaying(false);
                  emitWatchCommand('pause', { isPlaying: false, positionSec: e.currentTarget.currentTime || 0 });
                }}
                onSeeked={(e) => {
                  if (Date.now() < remoteSyncBlockUntilRef.current) return;
                  emitWatchCommand('seek', { positionSec: e.currentTarget.currentTime || 0, isPlaying: !e.currentTarget.paused });
                }}
                onEnded={() => {
                  if (watchQueueRef.current.length > 0) {
                    emitWatchCommand('queue_next', { isAuto: true });
                  }
                }}
                onEnterPictureInPicture={() => setIsPipActive(true)}
                onLeavePictureInPicture={() => setIsPipActive(false)}
                onError={() => {
                  // If an external website URL isn't a raw stream file, seamlessly switch to embedded iframe player
                  if (sourceKindRef.current === 'video' && isHlsStreamUrl(mediaUrlRef.current)) {
                    if (!hlsInstanceRef.current) {
                      setIsMediaBuffering(false);
                      setSourceKind('iframe');
                    }
                  } else if (sourceKindRef.current === 'video' && /^https?:\/\//i.test(mediaUrlRef.current)) {
                    setIsMediaBuffering(false);
                    setSourceKind('iframe');
                  } else if (sourceKindRef.current === 'local' && !localBlobUrlRef.current) {
                    const switched = requestMirrorFallback();
                    if (!switched) {
                      setIsMediaBuffering(false);
                      setPartnerLocalNotice('Stream paused or video codec unsupported — ask partner to replay or tap Pick File.');
                    }
                  } else {
                    setIsMediaBuffering(false);
                    setUrlError('Video format not supported on this browser. Try MP4/WebM or YouTube link.');
                  }
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  background: '#000'
                }}
              >
                {subtitleUrl && (
                  <track
                    kind="subtitles"
                    src={subtitleUrl}
                    srcLang="en"
                    label={subtitleName || 'Subtitles'}
                    default={subtitlesVisible}
                  />
                )}
              </video>
              {isMediaBuffering && !partnerLocalNotice && (
                <div style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  zIndex: 22,
                  padding: '8px 14px',
                  borderRadius: '14px',
                  background: 'rgba(0,0,0,0.75)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#e2e8f0',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  pointerEvents: 'none'
                }}>
                  ⏳ Buffering video...
                </div>
              )}
            </>
          ) : sourceKind === 'iframe' && mediaUrl ? (
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
              <iframe
                title={mediaTitle || 'Watch Party Web Video'}
                src={mediaUrl}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                style={{ width: '100%', height: '100%', border: 'none', background: '#000' }}
              />
              <a
                href={mediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: '10px',
                  left: '10px',
                  zIndex: 24,
                  padding: '5px 10px',
                  borderRadius: '12px',
                  background: 'rgba(0,0,0,0.72)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#e2e8f0',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <ExternalLink size={11} />
                <span>Open Link</span>
              </a>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '18px', color: '#94a3b8', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', maxWidth: '420px' }}>
              <Tv size={34} color="#f43f5e" />
              <div>
                <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#fff' }}>Theater Ready</div>
                <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#94a3b8', lineHeight: 1.4 }}>
                  Play any YouTube/web link or choose a movie directly from your Gallery (0 MB data).
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '14px',
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                    background: 'rgba(56, 189, 248, 0.16)',
                    color: '#bae6fd',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <FolderOpen size={14} />
                  <span>Video from Gallery</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinRoomInput(true)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '14px',
                    border: '1px solid rgba(168, 85, 247, 0.5)',
                    background: 'rgba(168, 85, 247, 0.16)',
                    color: '#e9d5ff',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <KeyRound size={14} />
                  <span>Enter Friend's Code</span>
                </button>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                {QUICK_STARTER_VIDEOS.slice(0, 2).map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => handleLoadUrl(item.url)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.12)',
                      background: 'rgba(255,255,255,0.05)',
                      color: '#cbd5e1',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {autoplayMuted && hasMedia && !ytEmbedError && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                try {
                  if (sourceKind === 'youtube') {
                    playerRef.current?.unMute?.();
                    playerRef.current?.playVideo?.();
                  } else if (htmlVideoRef.current) {
                    htmlVideoRef.current.muted = false;
                    htmlVideoRef.current.play().catch(() => {});
                  }
                } catch (_) {}
                setAutoplayMuted(false);
              }}
              style={{
                position: 'absolute',
                top: isFullscreen ? '54px' : '12px',
                left: '12px',
                zIndex: 28,
                padding: '6px 12px',
                borderRadius: '16px',
                border: '1px solid rgba(250, 204, 21, 0.6)',
                background: 'rgba(0,0,0,0.8)',
                color: '#fde047',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              🔇 Tap to Unmute
            </button>
          )}

          {/* Non-Fullscreen Quick Stage Expand / Landscape Corner Controls */}
          {!isFullscreen && hasMedia && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                zIndex: 25,
                display: 'flex',
                gap: '6px'
              }}
            >
              <button
                type="button"
                onClick={() => enterFullscreen(true)}
                title="Fullscreen Landscape"
                style={{
                  height: '30px',
                  padding: '0 9px',
                  borderRadius: '12px',
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(0,0,0,0.68)',
                  color: '#fff',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <Maximize2 size={13} />
                <span>Landscape</span>
              </button>
            </div>
          )}

          {/* Fullscreen Floating Top & Bottom Controls */}
          {isFullscreen && (
            <>
              {/* Subtle persistent corner toggle so user can always reveal controls/exit even over iframes */}
              {!showFsControls && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowFsControls(true);
                  }}
                  title="Show Fullscreen Controls"
                  style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    zIndex: 42,
                    padding: '6px 10px',
                    borderRadius: '14px',
                    border: '1px solid rgba(255,255,255,0.22)',
                    background: 'rgba(0,0,0,0.48)',
                    color: '#fff',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <Minimize2 size={13} />
                  <span>Controls</span>
                </button>
              )}

              {showFsControls && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    zIndex: 40,
                    padding: '10px 14px',
                    background: 'linear-gradient(to bottom, rgba(0,0,0,0.82), transparent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '220px' }}>
                      {mediaTitle || syncBanner}
                    </span>
                    {sourceKind === 'local' && (
                      <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '2px 7px', borderRadius: '8px', background: 'rgba(16,185,129,0.24)', color: '#6ee7b7' }}>
                        0 MB Data
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      title={isMicOn ? 'Mute Mic' : 'Mic On'}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        border: isMicOn ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.2)',
                        background: 'rgba(0,0,0,0.55)',
                        color: isMicOn ? '#86efac' : '#fca5a5',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      {isMicOn ? <Mic size={14} /> : <MicOff size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleCornerCam}
                      title={cornerCamActive ? 'Turn Off Corner Cam' : 'Live Mini Corner Cam'}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        border: cornerCamActive ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.2)',
                        background: cornerCamActive ? 'rgba(34, 197, 94, 0.25)' : 'rgba(0,0,0,0.55)',
                        color: cornerCamActive ? '#86efac' : '#e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      {cornerCamActive ? <Video size={14} /> : <VideoOff size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => sendFloatingReaction(activeArItem.badge, true)}
                      title="Flash AR Snap Reaction in Video Corner"
                      style={{
                        height: '32px',
                        padding: '0 9px',
                        borderRadius: '14px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #facc15, #f59e0b)',
                        color: '#000',
                        fontSize: '0.7rem',
                        fontWeight: 900,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Camera size={12} />
                      <span>AR</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleDeafen}
                      title={isDeafened ? 'Unmute Partner Audio' : 'Mute Partner Audio'}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        border: isDeafened ? '1px solid rgba(239, 68, 68, 0.55)' : '1px solid rgba(56, 189, 248, 0.45)',
                        background: isDeafened ? 'rgba(239, 68, 68, 0.2)' : 'rgba(0,0,0,0.55)',
                        color: isDeafened ? '#fca5a5' : '#7dd3fc',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      {isDeafened ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleLandscapeMode}
                      title="Rotate Portrait / Landscape"
                      style={{
                        height: '32px',
                        padding: '0 10px',
                        borderRadius: '14px',
                        border: '1px solid rgba(255,255,255,0.24)',
                        background: isForceLandscape ? 'rgba(168,85,247,0.35)' : 'rgba(0,0,0,0.55)',
                        color: '#fff',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <RotateCw size={13} />
                      <span>{isForceLandscape ? 'Landscape' : 'Portrait'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={exitFullscreen}
                      title="Exit Fullscreen"
                      style={{
                        height: '32px',
                        padding: '0 10px',
                        borderRadius: '14px',
                        border: '1px solid rgba(244,63,94,0.5)',
                        background: 'rgba(244,63,94,0.28)',
                        color: '#fff',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Minimize2 size={13} />
                      <span>Exit</span>
                    </button>
                  </div>
                </div>
              )}

              {showFsControls && sourceKind !== 'iframe' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    zIndex: 40,
                    padding: '12px 16px 14px 16px',
                    background: 'linear-gradient(to top, rgba(0,0,0,0.88), transparent)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#e2e8f0', minWidth: '38px' }}>
                      {formatClock(currentSec)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(10, Math.floor(durationSec || 300))}
                      value={Math.min(Math.floor(currentSec), Math.max(10, Math.floor(durationSec || 300)))}
                      onMouseDown={() => setIsSeeking(true)}
                      onTouchStart={() => setIsSeeking(true)}
                      onChange={(e) => setCurrentSec(Number(e.target.value))}
                      onMouseUp={(e) => {
                        setIsSeeking(false);
                        seekToVal(Number(e.target.value));
                      }}
                      onTouchEnd={(e) => {
                        setIsSeeking(false);
                        seekToVal(Number(e.target.value));
                      }}
                      style={{ flex: 1, accentColor: '#f43f5e', cursor: 'pointer', height: '5px' }}
                    />
                    <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#94a3b8', minWidth: '38px', textAlign: 'right' }}>
                      {formatClock(durationSec)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px' }}>
                    <button
                      type="button"
                      onClick={() => handleSeekBy(-10)}
                      style={{ width: '36px', height: '36px', borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <RotateCcw size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={handleTogglePlayPause}
                      style={{
                        height: '38px',
                        padding: '0 20px',
                        borderRadius: '19px',
                        border: 'none',
                        background: isPlaying ? '#f43f5e' : '#10b981',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '0.84rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer'
                      }}
                    >
                      {isPlaying ? <Pause size={15} fill="#fff" /> : <Play size={15} fill="#fff" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSeekBy(10)}
                      style={{ width: '36px', height: '36px', borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <RotateCw size={16} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* OVER VIDEO CORNER: Partner Live Corner Camera Bubble(s) */}
          {Object.values(remotePeers)
            .filter((p) => p.camOn || p.fallbackFrameUrl)
            .slice(0, 2)
            .map((peer, idx) => (
              <div
                key={peer.socketId}
                style={{
                  position: 'absolute',
                  bottom: `${(isFullscreen && showFsControls ? 90 : 12) + idx * 82}px`,
                  left: '12px',
                  width: '70px',
                  height: '70px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2.5px solid #ec4899',
                  background: '#0f172a',
                  boxShadow: '0 6px 22px rgba(236, 72, 153, 0.55)',
                  zIndex: 18,
                  pointerEvents: 'none'
                }}
              >
                {peer.hasVideoTrack ? (
                  <video
                    ref={(el) => {
                      if (el && peer.stream && el.srcObject !== peer.stream) {
                        el.srcObject = peer.stream;
                        el.play().catch(() => {});
                      }
                    }}
                    muted
                    playsInline
                    autoPlay
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : peer.fallbackFrameUrl ? (
                  <img
                    src={peer.fallbackFrameUrl}
                    alt={`${peer.name} live cam`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', color: '#cbd5e1' }}>
                    Cam...
                  </div>
                )}
                <span style={{
                  position: 'absolute',
                  bottom: '2px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  fontSize: '0.56rem',
                  fontWeight: 800,
                  background: 'rgba(0,0,0,0.72)',
                  color: '#fff',
                  padding: '1px 5px',
                  borderRadius: '6px',
                  whiteSpace: 'nowrap',
                  maxWidth: '64px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {peer.name || 'Partner'}
                </span>
              </div>
            ))}

          {/* OVER VIDEO CORNER: Local Live Corner Self-Cam Bubble */}
          {cornerCamActive && (
            <div
              style={{
                position: 'absolute',
                bottom: isFullscreen && showFsControls ? '90px' : '12px',
                right: '12px',
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                overflow: 'hidden',
                border: '2.5px solid #facc15',
                boxShadow: '0 6px 20px rgba(0,0,0,0.6)',
                zIndex: 18,
                pointerEvents: 'none'
              }}
            >
              <video
                ref={(el) => {
                  cornerVideoRef.current = el;
                  if (el && cornerStreamRef.current && el.srcObject !== cornerStreamRef.current) {
                    el.srcObject = cornerStreamRef.current;
                    el.play().catch(() => {});
                  }
                }}
                muted
                playsInline
                autoPlay
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
              />
              <span style={{ position: 'absolute', top: '2px', right: '4px', fontSize: '0.95rem', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.8))' }}>
                {activeArItem.badge}
              </span>
            </div>
          )}

          {/* OVER VIDEO CORNER: Incoming / Sent AR Snap Reaction Bubble (4.5s Ephemeral Burst) */}
          {activeArSnapBubble && (
            <div
              style={{
                position: 'absolute',
                top: isFullscreen ? '54px' : '12px',
                right: '12px',
                zIndex: 20,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                pointerEvents: 'none',
                animation: 'pulseModalPop 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              <div
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '3px solid #ec4899',
                  background: 'radial-gradient(circle, #3b0764, #0f172a)',
                  boxShadow: '0 0 22px rgba(236, 72, 153, 0.75)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative'
                }}
              >
                {activeArSnapBubble.snapDataUrl ? (
                  <img src={activeArSnapBubble.snapDataUrl} alt="AR Reaction" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={{ fontSize: '2rem' }}>{activeArSnapBubble.arBadge || activeArSnapBubble.emoji}</span>
                )}
              </div>
              <span style={{
                fontSize: '0.64rem',
                fontWeight: 800,
                background: 'rgba(0,0,0,0.72)',
                padding: '2px 8px',
                borderRadius: '10px',
                color: '#fff'
              }}>
                {activeArSnapBubble.senderName} {activeArSnapBubble.arBadge}
              </span>
            </div>
          )}

          {/* OVER VIDEO CORNER: GPU Floating Emoji Reaction Stream */}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 16 }}>
            {reactions.map((r) => (
              <div
                key={r.id}
                className="watch-party-float-reaction"
                style={{
                  position: 'absolute',
                  bottom: '18px',
                  left: `${r.xPct}%`,
                  fontSize: '1.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.7))'
                }}
              >
                <span>{r.emoji}</span>
                <span style={{ fontSize: '0.58rem', fontWeight: 700, color: '#f8fafc', background: 'rgba(0,0,0,0.55)', padding: '1px 5px', borderRadius: '8px' }}>
                  {r.senderName}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Decluttered Compact Control Dock */}
        <div
          style={{
            background: 'rgba(15, 20, 32, 0.8)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '14px',
            padding: '8px 11px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            flexShrink: 0
          }}
        >
          {/* Scrubber Slider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: '#94a3b8', minWidth: '34px' }}>
              {formatClock(currentSec)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(10, Math.floor(durationSec || 300))}
              value={Math.min(Math.floor(currentSec), Math.max(10, Math.floor(durationSec || 300)))}
              onMouseDown={() => setIsSeeking(true)}
              onTouchStart={() => setIsSeeking(true)}
              onChange={(e) => setCurrentSec(Number(e.target.value))}
              onMouseUp={(e) => {
                setIsSeeking(false);
                seekToVal(Number(e.target.value));
              }}
              onTouchEnd={(e) => {
                setIsSeeking(false);
                seekToVal(Number(e.target.value));
              }}
              style={{ flex: 1, accentColor: '#f43f5e', cursor: 'pointer', height: '4px' }}
            />
            <span style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: '#64748b', minWidth: '34px', textAlign: 'right' }}>
              {formatClock(durationSec)}
            </span>
          </div>

          {/* Transport + Speed + Resync + Fullscreen Landscape */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => handleSeekBy(-10)}
                title="Back 10s"
                style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.06)', color: '#cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <RotateCcw size={14} />
              </button>

              <button
                type="button"
                onClick={handleTogglePlayPause}
                title={isPlaying ? 'Pause for Everyone' : 'Play for Everyone'}
                style={{
                  height: '33px',
                  padding: '0 14px',
                  borderRadius: '17px',
                  border: 'none',
                  background: isPlaying ? '#f43f5e' : '#10b981',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.76rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer'
                }}
              >
                {isPlaying ? <Pause size={13} fill="#fff" /> : <Play size={13} fill="#fff" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSeekBy(10)}
                title="Forward 10s"
                style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.06)', color: '#cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <RotateCw size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {(sourceKind === 'video' || sourceKind === 'local') && mediaUrl && typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                <button
                  type="button"
                  onClick={handleTogglePip}
                  title={isPipActive ? 'Exit Picture-in-Picture' : 'Floating Picture-in-Picture'}
                  style={{
                    height: '30px',
                    padding: '0 8px',
                    borderRadius: '10px',
                    border: isPipActive ? '1px solid rgba(168,85,247,0.55)' : '1px solid rgba(255,255,255,0.1)',
                    background: isPipActive ? 'rgba(168,85,247,0.22)' : 'rgba(255,255,255,0.05)',
                    color: isPipActive ? '#e9d5ff' : '#cbd5e1',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <PictureInPicture2 size={13} />
                  <span>PiP</span>
                </button>
              )}

              {(sourceKind === 'video' || sourceKind === 'local') && mediaUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (!subtitleUrl) {
                      subtitleInputRef.current?.click();
                      return;
                    }
                    const nextVisible = !subtitlesVisible;
                    setSubtitlesVisible(nextVisible);
                    try {
                      const track = htmlVideoRef.current?.textTracks?.[0];
                      if (track) track.mode = nextVisible ? 'showing' : 'hidden';
                    } catch (_) {}
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    subtitleInputRef.current?.click();
                  }}
                  title={subtitleUrl ? (subtitlesVisible ? 'Hide Subtitles (Right-click to change .srt/.vtt)' : 'Show Subtitles (Right-click to change)') : 'Load .srt / .vtt Subtitles'}
                  style={{
                    height: '30px',
                    padding: '0 8px',
                    borderRadius: '10px',
                    border: subtitleUrl && subtitlesVisible ? '1px solid rgba(56,189,248,0.5)' : '1px solid rgba(255,255,255,0.1)',
                    background: subtitleUrl && subtitlesVisible ? 'rgba(56,189,248,0.18)' : 'rgba(255,255,255,0.05)',
                    color: subtitleUrl && subtitlesVisible ? '#7dd3fc' : '#cbd5e1',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <Captions size={13} />
                  <span>CC</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const rates = [1, 1.25, 1.5, 2];
                  const idx = rates.indexOf(playbackRate);
                  const nextRate = rates[(idx + 1) % rates.length];
                  setPlaybackRate(nextRate);
                  try {
                    if (sourceKindRef.current === 'youtube') playerRef.current?.setPlaybackRate?.(nextRate);
                    else if (htmlVideoRef.current) htmlVideoRef.current.playbackRate = nextRate;
                  } catch (_) {}
                  emitWatchCommand('rate', { playbackRate: nextRate });
                }}
                title="Playback Speed"
                style={{
                  height: '30px',
                  padding: '0 9px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: playbackRate !== 1 ? 'rgba(244, 63, 94, 0.2)' : 'rgba(255,255,255,0.05)',
                  color: playbackRate !== 1 ? '#fda4af' : '#cbd5e1',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                {playbackRate}x
              </button>

              <button
                type="button"
                onClick={() => socket?.emit('watch_party_sync_request', { roomId: normalizedRoomId }, (res) => {
                  if (res?.success && res.state) applyRemoteState(res.state, true);
                })}
                title="Re-sync timestamp with room"
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: 'rgba(255,255,255,0.05)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={13} />
              </button>

              {watchQueue.length > 0 && (
                <button
                  type="button"
                  onClick={() => emitWatchCommand('queue_next', { isAuto: false })}
                  title="Play Next in Queue"
                  style={{
                    height: '30px',
                    padding: '0 8px',
                    borderRadius: '10px',
                    border: '1px solid rgba(16,185,129,0.45)',
                    background: 'rgba(16,185,129,0.16)',
                    color: '#6ee7b7',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    cursor: 'pointer'
                  }}
                >
                  <SkipForward size={13} />
                  <span>Next</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowQueueDrawer((v) => !v)}
                title="Up-Next Playlist Queue"
                style={{
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '10px',
                  border: showQueueDrawer ? '1px solid rgba(56,189,248,0.5)' : '1px solid rgba(255,255,255,0.1)',
                  background: showQueueDrawer ? 'rgba(56,189,248,0.18)' : 'rgba(255,255,255,0.05)',
                  color: showQueueDrawer ? '#7dd3fc' : '#cbd5e1',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <ListVideo size={13} />
                <span>{watchQueue.length}</span>
              </button>

              <button
                type="button"
                onClick={() => enterFullscreen(true)}
                title="Fullscreen Landscape Mode"
                style={{
                  height: '30px',
                  padding: '0 9px',
                  borderRadius: '10px',
                  border: '1px solid rgba(168,85,247,0.4)',
                  background: 'rgba(168,85,247,0.18)',
                  color: '#e9d5ff',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <Maximize2 size={12} />
                <span>Full</span>
              </button>
            </div>
          </div>

          <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)' }} />

          {/* Single-Row Scrollable Reactions Bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflowX: 'auto', scrollbarWidth: 'none', flexWrap: 'nowrap' }}>
            {QUICK_REACTION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => sendFloatingReaction(em, false)}
                title={`Send ${em} reaction`}
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(255,255,255,0.05)',
                  fontSize: '1rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                {em}
              </button>
            ))}

            <div style={{ width: '1px', height: '18px', background: 'rgba(255,255,255,0.1)', flexShrink: 0 }} />

            <button
              type="button"
              onClick={() => setSelectedArIdx((i) => (i + 1) % AR_BADGES.length)}
              title="Cycle AR Filter Badge"
              style={{
                height: '30px',
                padding: '0 8px',
                borderRadius: '15px',
                border: '1px solid rgba(250, 204, 21, 0.35)',
                background: 'rgba(250, 204, 21, 0.1)',
                color: '#fde047',
                fontSize: '0.74rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <span>{activeArItem.badge}</span>
              <Sparkles size={11} />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showTheaterChat;
                showTheaterChatRef.current = next;
                setShowTheaterChat(next);
                if (next) setUnreadTheaterCount(0);
              }}
              title="Toggle Quick Theater Chat"
              style={{
                height: '30px',
                padding: '0 10px',
                borderRadius: '15px',
                border: showTheaterChat ? '1px solid rgba(56, 189, 248, 0.55)' : '1px solid rgba(255,255,255,0.12)',
                background: showTheaterChat ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255,255,255,0.06)',
                color: showTheaterChat ? '#7dd3fc' : '#e2e8f0',
                fontSize: '0.72rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                flexShrink: 0,
                position: 'relative'
              }}
            >
              <MessageCircle size={13} />
              <span>Chat</span>
              {unreadTheaterCount > 0 && !showTheaterChat && (
                <span style={{
                  minWidth: '15px',
                  height: '15px',
                  padding: '0 4px',
                  borderRadius: '8px',
                  background: '#f43f5e',
                  color: '#fff',
                  fontSize: '0.62rem',
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {unreadTheaterCount}
                </span>
              )}
            </button>
          </div>

          {showQueueDrawer && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              padding: '8px',
              borderRadius: '12px',
              background: 'rgba(15, 23, 42, 0.94)',
              border: '1px solid rgba(56, 189, 248, 0.25)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 800, color: '#7dd3fc' }}>
                <span>Up-Next Queue ({watchQueue.length})</span>
                {watchQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => emitWatchCommand('queue_clear')}
                    style={{ background: 'transparent', border: 'none', color: '#fca5a5', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Clear All
                  </button>
                )}
              </div>
              {watchQueue.length === 0 ? (
                <div style={{ fontSize: '0.72rem', color: '#64748b', padding: '4px 0' }}>
                  Paste any YouTube or video URL above and tap <strong>+ Queue</strong> to auto-play next.
                </div>
              ) : (
                <div style={{ maxHeight: '110px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {watchQueue.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '5px 8px',
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.05)',
                        fontSize: '0.74rem'
                      }}
                    >
                      <span style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e2e8f0' }}>
                        {idx + 1}. {item.title || item.videoId || item.mediaUrl} <span style={{ color: '#64748b' }}>• {item.addedBy}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => emitWatchCommand('queue_remove', { itemId: item.id })}
                        title="Remove from queue"
                        style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {showTheaterChat && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              padding: '8px',
              borderRadius: '12px',
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(255,255,255,0.1)'
            }}>
              <div style={{
                maxHeight: '115px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                fontSize: '0.76rem'
              }}>
                {theaterMessages.length === 0 ? (
                  <div style={{ color: '#64748b', textAlign: 'center', padding: '6px 0', fontSize: '0.72rem' }}>
                    Say hi while watching (ephemeral — not saved to DB)
                  </div>
                ) : (
                  theaterMessages.map((m) => (
                    <div key={m.id} style={{ lineHeight: 1.3, color: '#e2e8f0' }}>
                      <strong style={{ color: '#38bdf8', marginRight: '5px' }}>{m.senderName}:</strong>
                      <span>{m.text}</span>
                    </div>
                  ))
                )}
                <div ref={theaterChatEndRef} />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = theaterChatInput.trim();
                  if (!clean || !socket?.connected) return;
                  socket.emit('watch_party_chat', {
                    roomId: normalizedRoomId,
                    text: clean,
                    senderName: user?.displayName || user?.name || user?.username || 'Viewer'
                  });
                  setTheaterChatInput('');
                  setTimeout(() => theaterChatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);
                }}
                style={{ display: 'flex', gap: '6px', alignItems: 'center' }}
              >
                <input
                  type="text"
                  value={theaterChatInput}
                  onChange={(e) => setTheaterChatInput(e.target.value)}
                  maxLength={240}
                  placeholder="Type a quick watch party message..."
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: '30px',
                    padding: '0 10px',
                    borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#fff',
                    fontSize: '0.75rem',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  style={{
                    height: '30px',
                    padding: '0 10px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#38bdf8',
                    color: '#082f49',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                >
                  <Send size={12} />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
