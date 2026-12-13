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
  ExternalLink
} from 'lucide-react';
import { SocketContext } from '../../context/SocketContext';
import { AuthContext } from '../../context/AuthContext';
import { useBackHandler } from '../../utils/backNavigation';

const WATCH_RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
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
  ],
  iceCandidatePoolSize: 8
};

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
  return {
    kind: 'video',
    videoId: '',
    mediaUrl: parsed.toString(),
    title: fileName.slice(0, 80)
  };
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
  const { user } = useContext(AuthContext);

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
  const [remotePeers, setRemotePeers] = useState({}); // { [socketId]: { socketId, name, stream, hasVideoTrack, fallbackFrameUrl, micOn, camOn, connected } }
  const [remoteTheaterStream, setRemoteTheaterStream] = useState(null);

  const playerMountRef = useRef(null);
  const playerRef = useRef(null);
  const htmlVideoRef = useRef(null);
  const galleryInputRef = useRef(null);
  const stageContainerRef = useRef(null);
  const localBlobUrlRef = useRef('');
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
  const theaterPeersRef = useRef(new Map());
  const theaterIceRef = useRef(new Map());
  const localFileRef = useRef(null);
  const sentTheaterPeersRef = useRef(new Set());
  const participantsRef = useRef([]);
  const transferSeqRef = useRef(0);
  const theaterReceiveStateRef = useRef(null);
  const lastTheaterReqAtRef = useRef(0);
  const remoteTheaterStreamRef = useRef(null);
  const isLiveMseStreamRef = useRef(false);
  const theaterRecordersRef = useRef(new Set());
  const theaterPumpStopsRef = useRef(new Set());
  const mseStateRef = useRef(null);
  const camFrameTimerRef = useRef(null);
  const arBubbleTimerRef = useRef(null);
  const autoplayCheckTimerRef = useRef(null);
  const isPlayingRef = useRef(false);
  const currentSecRef = useRef(0);
  const playbackRateRef = useRef(1);
  const sourceKindRef = useRef(sourceKind);
  const mediaUrlRef = useRef(mediaUrl);
  const videoIdRef = useRef(videoId);
  const dataSaverRef = useRef(dataSaver);

  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { currentSecRef.current = currentSec; }, [currentSec]);
  useEffect(() => { playbackRateRef.current = playbackRate; }, [playbackRate]);
  useEffect(() => { isMicOnRef.current = isMicOn; }, [isMicOn]);
  useEffect(() => { cornerCamActiveRef.current = cornerCamActive; }, [cornerCamActive]);
  useEffect(() => { isDeafenedRef.current = isDeafened; }, [isDeafened]);
  useEffect(() => { sourceKindRef.current = sourceKind; }, [sourceKind]);
  useEffect(() => { mediaUrlRef.current = mediaUrl; }, [mediaUrl]);
  useEffect(() => { videoIdRef.current = videoId; }, [videoId]);
  useEffect(() => { dataSaverRef.current = dataSaver; }, [dataSaver]);
  useEffect(() => { participantsRef.current = participants; }, [participants]);
  useEffect(() => { remoteTheaterStreamRef.current = remoteTheaterStream; }, [remoteTheaterStream]);

  // Attach live captureStream MediaStream onto <video> when streaming huge movies (>150MB)
  useEffect(() => {
    const el = htmlVideoRef.current;
    if (!el) return;
    if (remoteTheaterStream) {
      if (el.srcObject !== remoteTheaterStream) {
        el.srcObject = remoteTheaterStream;
        el.play?.().catch(() => {
          el.muted = true;
          setAutoplayMuted(true);
          el.play?.().catch(() => {});
        });
      }
    } else if (el.srcObject) {
      el.srcObject = null;
    }
  }, [remoteTheaterStream, mediaUrl, sourceKind]);

  const cleanupMseStream = useCallback(() => {
    isLiveMseStreamRef.current = false;
    const ms = mseStateRef.current;
    if (ms) {
      try {
        if (ms.mediaSource && ms.mediaSource.readyState === 'open') {
          ms.mediaSource.endOfStream();
        }
      } catch (_) {}
      if (ms.objectUrl) {
        try { URL.revokeObjectURL(ms.objectUrl); } catch (_) {}
      }
      mseStateRef.current = null;
    }
  }, []);

  const closeAllTheaterPeers = useCallback((clearLocalFile = false) => {
    transferSeqRef.current += 1;
    for (const stopPump of theaterPumpStopsRef.current.values()) {
      try { stopPump(); } catch (_) {}
    }
    theaterPumpStopsRef.current.clear();
    for (const rec of theaterRecordersRef.current.values()) {
      try {
        if (rec.state !== 'inactive') rec.stop();
      } catch (_) {}
    }
    theaterRecordersRef.current.clear();
    for (const pc of theaterPeersRef.current.values()) {
      try { pc.close(); } catch (_) {}
    }
    theaterPeersRef.current.clear();
    theaterIceRef.current.clear();
    sentTheaterPeersRef.current.clear();
    theaterReceiveStateRef.current = null;
    cleanupMseStream();
    setRemoteTheaterStream(null);
    if (clearLocalFile) {
      localFileRef.current = null;
    }
  }, [cleanupMseStream]);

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
    closeAllTheaterPeers(true);
    destroyYtPlayer();
    revokeLocalBlob();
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
  }, [exitFullscreen, stopCornerCam, stopMicStream, closeAllRtcPeers, closeAllTheaterPeers, destroyYtPlayer, revokeLocalBlob, socket, normalizedRoomId, onClose]);

  useBackHandler(isFullscreen ? exitFullscreen : handleCloseModal, isOpen);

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
    lastRemoteStateRef.current = state;

    const mySocketId = socket?.id;
    const isSelfOrigin = !allowOwnEcho && mySocketId && state.actorSocketId === mySocketId && state.action !== 'join' && state.action !== 'sync_poll';

    const nextKind = state.sourceKind || (state.videoId ? 'youtube' : (state.mediaUrl ? 'video' : sourceKindRef.current));
    if (nextKind === 'youtube' && state.videoId) {
      if (sourceKindRef.current !== 'youtube') {
        revokeLocalBlob();
        setSourceKind('youtube');
      }
      if (state.videoId !== videoIdRef.current) {
        setVideoId(state.videoId);
        setMediaUrl('');
        setMediaTitle(state.videoTitle || '');
        setPartnerLocalNotice('');
      }
    } else if ((nextKind === 'video' || nextKind === 'iframe') && state.mediaUrl) {
      if (sourceKindRef.current === 'youtube') destroyYtPlayer();
      if (mediaUrlRef.current !== state.mediaUrl || sourceKindRef.current !== nextKind) {
        revokeLocalBlob();
        setSourceKind(nextKind);
        setVideoId('');
        setMediaUrl(state.mediaUrl);
        setMediaTitle(state.videoTitle || '');
        setPartnerLocalNotice('');
      }
    } else if (nextKind === 'local') {
      if (state.action === 'load' && !isSelfOrigin) {
        if (!mediaUrlRef.current && !remoteTheaterStreamRef.current && !theaterReceiveStateRef.current) {
          setPartnerLocalNotice(
            `Loading partner's video "${state.videoTitle || 'video'}"... (or Pick same file for 0 MB data)`
          );
          if (socket?.connected && Date.now() - lastTheaterReqAtRef.current > 2000) {
            lastTheaterReqAtRef.current = Date.now();
            socket.emit('watch_party_rtc_signal', {
              roomId: normalizedRoomId,
              toSocketId: state.actorSocketId || '',
              type: 'theater_request',
              signal: { want: true }
            });
          }
        }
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
    setCurrentSec(expectedSec);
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

    if (isSelfOrigin) return;

    remoteSyncBlockUntilRef.current = Date.now() + 1500;

    // Sync HTML5 Video element (direct link or local gallery movie)
    const htmlEl = htmlVideoRef.current;
    if ((nextKind === 'video' || nextKind === 'local' || sourceKindRef.current === 'local') && htmlEl) {
      try {
        if (typeof state.playbackRate === 'number' && htmlEl.playbackRate !== state.playbackRate) {
          htmlEl.playbackRate = state.playbackRate;
        }
        const dur = Number.isFinite(htmlEl.duration) ? htmlEl.duration : 0;
        if (!remoteTheaterStreamRef.current && !isLiveMseStreamRef.current) {
          const clampedTarget = dur > 1 && expectedSec >= dur - 0.5 ? 0 : expectedSec;
          const localTime = Number(htmlEl.currentTime || 0);
          if (Math.abs(localTime - clampedTarget) > 0.75) {
            htmlEl.currentTime = clampedTarget;
          }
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
  }, [socket?.id, revokeLocalBlob, destroyYtPlayer]);

  const emitWatchCommand = useCallback((action, overrides = {}) => {
    if (!normalizedRoomId) return;
    const activeKind = overrides.sourceKind ?? sourceKindRef.current;
    const player = playerRef.current;
    const htmlEl = htmlVideoRef.current;
    let livePos = currentSecRef.current;
    if (activeKind === 'youtube' && player && typeof player.getCurrentTime === 'function') {
      livePos = Number(player.getCurrentTime() || 0);
    } else if ((activeKind === 'video' || activeKind === 'local') && htmlEl) {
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

  const sendTheaterFileToPeer = useCallback(async (remoteSocketId) => {
    const fileInfo = localFileRef.current;
    if (!fileInfo || !fileInfo.file || !remoteSocketId || !socket?.connected || !normalizedRoomId) return;
    if (remoteSocketId === socket.id) return;

    const peerKey = `${remoteSocketId}:${fileInfo.fileId}`;
    if (sentTheaterPeersRef.current.has(peerKey) && theaterPeersRef.current.has(remoteSocketId)) return;

    const prevPc = theaterPeersRef.current.get(remoteSocketId);
    if (prevPc) {
      try { prevPc.close(); } catch (_) {}
      theaterPeersRef.current.delete(remoteSocketId);
    }

    const pc = new RTCPeerConnection(WATCH_RTC_CONFIG);
    theaterPeersRef.current.set(remoteSocketId, pc);
    theaterIceRef.current.set(remoteSocketId, []);
    sentTheaterPeersRef.current.add(peerKey);

    pc.onicecandidate = (evt) => {
      if (evt.candidate && socket?.connected && normalizedRoomId) {
        socket.emit('watch_party_rtc_signal', {
          roomId: normalizedRoomId,
          toSocketId: remoteSocketId,
          type: 'theater_candidate',
          signal: evt.candidate
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        try { pc.restartIce?.(); } catch (_) {}
      }
    };

    const FAST_FILE_BYTES = 18 * 1024 * 1024; // <= 18 MB sends native MP4 chunks fast (0 lag, original audio); > 18 MB (up to multi-GB) streams live!
    const MAX_RELAY_FILE_BYTES = 100 * 1024 * 1024;
    const mySeq = transferSeqRef.current;

    const emitRelayAck = (payload) => new Promise((resolve) => {
      if (!socket?.connected) return resolve(false);
      const timer = setTimeout(() => resolve(true), 4000);
      socket.emit('watch_party_file_relay', payload, (res) => {
        clearTimeout(timer);
        resolve(Boolean(res?.ok !== false));
      });
    });

    const videoElReady = () => Boolean(
      htmlVideoRef.current &&
      htmlVideoRef.current.readyState >= 3 &&
      (htmlVideoRef.current.captureStream || htmlVideoRef.current.mozCaptureStream)
    );

    // Wait until <video> has buffered decoded frames AND audio tracks before capturing stream
    if (fileInfo.size > FAST_FILE_BYTES) {
      let tries = 0;
      while (!videoElReady() && tries < 30) {
        if (transferSeqRef.current !== mySeq) return;
        await new Promise((r) => setTimeout(r, 120));
        tries += 1;
      }
      // Extra brief settle so audio decoder attaches audio track cleanly
      if (htmlVideoRef.current && !htmlVideoRef.current.paused) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }

    const canCaptureLive = fileInfo.size > FAST_FILE_BYTES && Boolean(
      htmlVideoRef.current &&
      htmlVideoRef.current.readyState >= 2 &&
      (htmlVideoRef.current.captureStream || htmlVideoRef.current.mozCaptureStream)
    );

    if (canCaptureLive) {
      // INSTANT LIVE STREAMING FOR MOVIES (18 MB to multi-GB)
      let liveTransport = '';
      let recorderFallbackTimer = null;
      const isMob = typeof window !== 'undefined' && window.innerWidth < 900;
      const fps = dataSaverRef.current ? 18 : 24;
      const videoEl = htmlVideoRef.current;
      let capStream = null;
      try {
        capStream = videoEl.captureStream ? videoEl.captureStream(fps) : videoEl.mozCaptureStream(fps);
      } catch (_) {}

      const startRecorderRelay = () => {
        if (liveTransport === 'webrtc' || liveTransport === 'recorder') return;
        if (!capStream || typeof MediaRecorder === 'undefined') return;
        liveTransport = 'recorder';
        if (recorderFallbackTimer) {
          clearTimeout(recorderFallbackTimer);
          recorderFallbackTimer = null;
        }

        // Re-read fresh captureStream right before starting MediaRecorder so audio track is guaranteed if present
        let freshAudioTracks = [];
        try {
          const fresh = videoEl.captureStream ? videoEl.captureStream(fps) : videoEl.mozCaptureStream(fps);
          freshAudioTracks = fresh?.getAudioTracks?.() || [];
          if (freshAudioTracks.length === 0) {
            freshAudioTracks = capStream.getAudioTracks?.() || [];
          }
        } catch (_) {
          freshAudioTracks = capStream.getAudioTracks?.() || [];
        }

        // Downscale 1080p/4K videos cleanly to <=480p on canvas so mobile CPU encodes smoothly without stutter
        let recordStream = capStream;
        let stopCanvasPump = null;
        const vw = videoEl.videoWidth || 640;
        const vh = videoEl.videoHeight || 360;
        const maxSide = dataSaverRef.current ? 640 : 854;
        if (vw > 0 && vh > 0 && (vw > maxSide || vh > 480)) {
          try {
            const scale = Math.min(maxSide / vw, 480 / vh, 1);
            const tw = Math.max(2, Math.round((vw * scale) / 2) * 2);
            const th = Math.max(2, Math.round((vh * scale) / 2) * 2);
            const c = document.createElement('canvas');
            c.width = tw;
            c.height = th;
            const ctx = c.getContext('2d', { alpha: false });
            let pumpActive = true;
            const frameInterval = 1000 / fps;
            let lastDraw = 0;
            let rafId = null;

            const drawLoop = (now) => {
              if (!pumpActive || transferSeqRef.current !== mySeq) return;
              if (now - lastDraw >= frameInterval && !videoEl.paused && videoEl.readyState >= 2) {
                lastDraw = now;
                try { ctx.drawImage(videoEl, 0, 0, tw, th); } catch (_) {}
              }
              rafId = requestAnimationFrame(drawLoop);
            };
            rafId = requestAnimationFrame(drawLoop);

            stopCanvasPump = () => {
              pumpActive = false;
              if (rafId) cancelAnimationFrame(rafId);
            };
            theaterPumpStopsRef.current.add(stopCanvasPump);

            const canvasStream = c.captureStream(fps);
            const vTracks = canvasStream.getVideoTracks();
            recordStream = new MediaStream([...vTracks, ...freshAudioTracks]);
          } catch (_) {}
        } else if (freshAudioTracks.length > 0 && capStream.getAudioTracks().length === 0) {
          recordStream = new MediaStream([...capStream.getVideoTracks(), ...freshAudioTracks]);
        }

        const hasAudio = recordStream.getAudioTracks().length > 0;
        const candidateMimes = hasAudio
          ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']
          : ['video/webm;codecs=vp8', 'video/webm'];
        const mimeType = candidateMimes.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
        if (!mimeType) {
          if (stopCanvasPump) stopCanvasPump();
          return;
        }

        try {
          const recorder = new MediaRecorder(recordStream, {
            mimeType,
            videoBitsPerSecond: dataSaverRef.current ? 360000 : 800000,
            ...(hasAudio ? { audioBitsPerSecond: 96000 } : {})
          });
          theaterRecordersRef.current.add(recorder);
          let chunkSeq = 0;

          socket.emit('watch_party_file_relay', {
            roomId: normalizedRoomId,
            toSocketId: remoteSocketId,
            kind: 'stream_meta',
            fileId: fileInfo.fileId,
            name: fileInfo.name,
            mimeType
          });
          setSyncBanner(`Live streaming "${fileInfo.name}" to partner!`);

          recorder.ondataavailable = async (evt) => {
            if (transferSeqRef.current !== mySeq || !socket?.connected) {
              try { if (recorder.state !== 'inactive') recorder.stop(); } catch (_) {}
              return;
            }
            if (!evt.data || evt.data.size === 0) return;
            try {
              const buf = await evt.data.arrayBuffer();
              if (transferSeqRef.current !== mySeq || !socket?.connected) return;
              socket.emit('watch_party_file_relay', {
                roomId: normalizedRoomId,
                toSocketId: remoteSocketId,
                kind: 'stream_chunk',
                fileId: fileInfo.fileId,
                seq: chunkSeq++,
                chunk: buf
              });
            } catch (_) {}
          };

          recorder.onstop = () => {
            theaterRecordersRef.current.delete(recorder);
            if (stopCanvasPump) {
              stopCanvasPump();
              theaterPumpStopsRef.current.delete(stopCanvasPump);
            }
          };

          recorder.start(800);
        } catch (_) {
          if (stopCanvasPump) stopCanvasPump();
        }
      };

      if (capStream) {
        try {
          capStream.getTracks().forEach((track) => {
            const sender = pc.addTrack(track, capStream);
            try {
              if (track.kind === 'video' && typeof sender?.getParameters === 'function') {
                const params = sender.getParameters() || {};
                if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
                params.encodings[0].scaleResolutionDownBy = isMob ? 1.5 : 1.0;
                params.encodings[0].maxBitrate = dataSaverRef.current ? 450000 : 1200000;
                params.encodings[0].maxFramerate = fps;
                sender.setParameters(params).catch(() => {});
              }
            } catch (_) {}
          });
        } catch (_) {}
      }

      recorderFallbackTimer = setTimeout(() => {
        if (!liveTransport && pc.connectionState !== 'connected' && transferSeqRef.current === mySeq) {
          startRecorderRelay();
        }
      }, 2200);

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected' && !liveTransport) {
          liveTransport = 'webrtc';
          if (recorderFallbackTimer) {
            clearTimeout(recorderFallbackTimer);
            recorderFallbackTimer = null;
          }
          setSyncBanner(`Live P2P streaming "${fileInfo.name}" to partner!`);
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          if (!liveTransport && transferSeqRef.current === mySeq) {
            startRecorderRelay();
          }
        }
      };
    } else if (fileInfo.size <= MAX_RELAY_FILE_BYTES) {
      // PIPELINED FAST FILE TRANSFER (for clips <= 10 MB, or fallback if browser lacks captureStream)
      let transportChosen = false;
      let dcOpened = false;
      let relayTimer = null;

      const startSocketRelayTransfer = async () => {
        if (transportChosen || dcOpened) return;
        transportChosen = true;
        if (relayTimer) {
          clearTimeout(relayTimer);
          relayTimer = null;
        }
        try {
          const RELAY_CHUNK = 192 * 1024;
          const totalChunks = Math.max(1, Math.ceil(fileInfo.file.size / RELAY_CHUNK));
          const okMeta = await emitRelayAck({
            roomId: normalizedRoomId,
            toSocketId: remoteSocketId,
            kind: 'meta',
            fileId: fileInfo.fileId,
            name: fileInfo.name,
            mimeType: fileInfo.mimeType || 'video/mp4',
            size: fileInfo.size,
            totalChunks
          });
          if (!okMeta || transferSeqRef.current !== mySeq) return;
          setSyncBanner(`Sending "${fileInfo.name}" (0%)...`);

          const CONCURRENCY = 4;
          let nextOffset = 0;
          let nextSeq = 0;
          let sentBytes = 0;
          let lastPct = -1;
          let failed = false;

          const worker = async () => {
            while (!failed && transferSeqRef.current === mySeq && socket?.connected) {
              const offset = nextOffset;
              if (offset >= fileInfo.file.size) return;
              const seq = nextSeq++;
              const end = Math.min(offset + RELAY_CHUNK, fileInfo.file.size);
              nextOffset = end;

              const buf = await fileInfo.file.slice(offset, end).arrayBuffer();
              if (transferSeqRef.current !== mySeq || failed) return;
              const ok = await emitRelayAck({
                roomId: normalizedRoomId,
                toSocketId: remoteSocketId,
                kind: 'chunk',
                fileId: fileInfo.fileId,
                seq,
                chunk: buf
              });
              if (!ok) {
                failed = true;
                return;
              }
              sentBytes += buf.byteLength;
              const pct = Math.min(99, Math.round((sentBytes / Math.max(1, fileInfo.file.size)) * 100));
              if (pct !== lastPct && (pct % 15 === 0 || pct === 99)) {
                lastPct = pct;
                setSyncBanner(`Sending "${fileInfo.name}" (${pct}%)...`);
              }
            }
          };

          await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

          if (!failed && transferSeqRef.current === mySeq) {
            await emitRelayAck({
              roomId: normalizedRoomId,
              toSocketId: remoteSocketId,
              kind: 'eof',
              fileId: fileInfo.fileId
            });
            setSyncBanner(`Video "${fileInfo.name}" synced to partner!`);
          }
        } catch (_) {}
      };

      relayTimer = setTimeout(() => {
        if (!dcOpened && !transportChosen && transferSeqRef.current === mySeq) {
          startSocketRelayTransfer();
        }
      }, 750);

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          if (!dcOpened && !transportChosen && transferSeqRef.current === mySeq) {
            startSocketRelayTransfer();
          }
        }
      };

      try {
        const dc = pc.createDataChannel('watch_theater_file', { ordered: true });
        dc.binaryType = 'arraybuffer';
        dc.bufferedAmountLowThreshold = 256 * 1024;

        dc.onopen = async () => {
          if (transportChosen) return;
          dcOpened = true;
          transportChosen = true;
          if (relayTimer) {
            clearTimeout(relayTimer);
            relayTimer = null;
          }
          try {
            const CHUNK_SIZE = 64 * 1024;
            const totalChunks = Math.max(1, Math.ceil(fileInfo.file.size / CHUNK_SIZE));
            dc.send(JSON.stringify({
              kind: 'meta',
              fileId: fileInfo.fileId,
              name: fileInfo.name,
              mimeType: fileInfo.mimeType || 'video/mp4',
              size: fileInfo.size,
              totalChunks
            }));
            setSyncBanner(`Sharing "${fileInfo.name}" with partner (0%)...`);

            let offset = 0;
            let lastPct = -1;
            while (offset < fileInfo.file.size) {
              if (transferSeqRef.current !== mySeq || dc.readyState !== 'open') return;
              if (dc.bufferedAmount > 1024 * 1024) {
                await new Promise((resolve) => {
                  const done = () => {
                    dc.removeEventListener('bufferedamountlow', done);
                    dc.removeEventListener('close', done);
                    resolve();
                  };
                  dc.addEventListener('bufferedamountlow', done, { once: true });
                  dc.addEventListener('close', done, { once: true });
                  setTimeout(done, 1500);
                });
              }
              if (transferSeqRef.current !== mySeq || dc.readyState !== 'open') return;
              const end = Math.min(offset + CHUNK_SIZE, fileInfo.file.size);
              const buf = await fileInfo.file.slice(offset, end).arrayBuffer();
              if (transferSeqRef.current !== mySeq || dc.readyState !== 'open') return;
              dc.send(buf);
              offset = end;

              const pct = Math.min(99, Math.round((offset / Math.max(1, fileInfo.file.size)) * 100));
              if (pct !== lastPct && (pct % 15 === 0 || pct === 99)) {
                lastPct = pct;
                setSyncBanner(`Sharing "${fileInfo.name}" with partner (${pct}%)...`);
              }
            }

            if (transferSeqRef.current === mySeq && dc.readyState === 'open') {
              dc.send(JSON.stringify({ kind: 'eof', fileId: fileInfo.fileId }));
              setSyncBanner(`Video "${fileInfo.name}" synced to partner!`);
            }
          } catch (_) {}
        };
      } catch (_) {
        startSocketRelayTransfer();
      }
    }

    try {
      const offer = await pc.createOffer();
      if (transferSeqRef.current !== mySeq) return;
      await pc.setLocalDescription(offer);
      socket.emit('watch_party_rtc_signal', {
        roomId: normalizedRoomId,
        toSocketId: remoteSocketId,
        type: 'theater_offer',
        signal: pc.localDescription
      });
    } catch (_) {}
  }, [socket, normalizedRoomId]);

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
      if (localFileRef.current) {
        sendTheaterFileToPeer(p.socketId);
      }
    }
  }, [socket?.id, ensureRtcPeer, sendRtcOfferToPeer, sendTheaterFileToPeer]);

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

    const drainMseQueue = () => {
      const st = mseStateRef.current;
      if (!st || !st.sourceBuffer || st.updating || st.queue.length === 0) return;
      if (st.mediaSource?.readyState !== 'open') return;
      const buf = st.queue.shift();
      st.updating = true;
      try {
        st.sourceBuffer.appendBuffer(buf);
      } catch (err) {
        st.updating = false;
        if (err?.name === 'QuotaExceededError' && st.sourceBuffer.buffered?.length > 0) {
          try {
            const vidTime = htmlVideoRef.current?.currentTime || 0;
            if (vidTime > 20) {
              st.updating = true;
              st.queue.unshift(buf);
              st.sourceBuffer.remove(0, vidTime - 15);
            }
          } catch (_) {
            st.updating = false;
          }
        }
      }
    };

    const handleTheaterControl = (ctrl, rawChunk = null) => {
      if (!ctrl || !ctrl.kind) return;
      if (ctrl.kind === 'stream_meta') {
        if (mseStateRef.current?.fileId === ctrl.fileId) return;
        const mimeType = ctrl.mimeType || 'video/webm;codecs=vp8,opus';
        const MediaSrc = typeof window !== 'undefined' ? window.MediaSource : null;
        if (!MediaSrc || !MediaSrc.isTypeSupported?.(mimeType)) {
          setPartnerLocalNotice(`Streaming not supported for "${ctrl.name || 'movie'}" on this browser.`);
          return;
        }
        cleanupMseStream();
        destroyYtPlayer();
        revokeLocalBlob();
        const ms = new MediaSrc();
        const msUrl = URL.createObjectURL(ms);
        localBlobUrlRef.current = msUrl;
        isLiveMseStreamRef.current = true;
        const nextMse = {
          fileId: ctrl.fileId,
          name: ctrl.name || 'Partner Movie',
          mimeType,
          mediaSource: ms,
          sourceBuffer: null,
          queue: [],
          updating: false,
          objectUrl: msUrl
        };
        mseStateRef.current = nextMse;
        ms.addEventListener('sourceopen', () => {
          if (mseStateRef.current !== nextMse) return;
          try {
            const sb = ms.addSourceBuffer(mimeType);
            nextMse.sourceBuffer = sb;
            sb.addEventListener('updateend', () => {
              nextMse.updating = false;
              const el = htmlVideoRef.current;
              if (el && el.paused && isPlayingRef.current) {
                el.play().catch(() => {
                  el.muted = true;
                  setAutoplayMuted(true);
                  el.play().catch(() => {});
                });
              }
              drainMseQueue();
            });
            drainMseQueue();
          } catch (_) {}
        }, { once: true });

        setRemoteTheaterStream(null);
        setPartnerLocalNotice('');
        setUrlError('');
        setYtEmbedError('');
        setSourceKind('local');
        setVideoId('');
        setMediaTitle(ctrl.name || 'Partner Movie');
        setMediaUrl(msUrl);
        setIsPlaying(true);
        setSyncBanner(`Live streaming "${ctrl.name || 'movie'}"!`);
      } else if (ctrl.kind === 'stream_chunk' && rawChunk) {
        const st = mseStateRef.current;
        if (!st || (ctrl.fileId && st.fileId !== ctrl.fileId)) return;
        st.queue.push(rawChunk);
        drainMseQueue();
      } else if (ctrl.kind === 'meta') {
        if (theaterReceiveStateRef.current?.fileId === ctrl.fileId) return;
        cleanupMseStream();
        theaterReceiveStateRef.current = {
          fileId: ctrl.fileId,
          name: ctrl.name || 'Partner Video',
          mimeType: ctrl.mimeType || 'video/mp4',
          size: Number(ctrl.size || 0),
          totalChunks: Number(ctrl.totalChunks || 1),
          receivedBytes: 0,
          lastPct: 0,
          chunks: [],
          orderedChunks: new Map()
        };
        setPartnerLocalNotice(`Receiving "${ctrl.name || 'video'}" from partner... 0%`);
      } else if (ctrl.kind === 'chunk' && rawChunk) {
        const st = theaterReceiveStateRef.current;
        if (!st || (ctrl.fileId && st.fileId !== ctrl.fileId)) return;
        if (typeof ctrl.seq === 'number') {
          if (st.orderedChunks.has(ctrl.seq)) return;
          st.orderedChunks.set(ctrl.seq, rawChunk);
        } else {
          st.chunks.push(rawChunk);
        }
        const len = rawChunk.byteLength ?? rawChunk.size ?? 0;
        st.receivedBytes += len;
        if (st.size > 0) {
          const pct = Math.min(99, Math.round((st.receivedBytes / st.size) * 100));
          if (pct !== st.lastPct && pct % 10 === 0) {
            st.lastPct = pct;
            setPartnerLocalNotice(`Receiving "${st.name}" from partner... ${pct}%`);
          }
        }
      } else if (ctrl.kind === 'eof') {
        const st = theaterReceiveStateRef.current;
        if (!st || st.fileId !== ctrl.fileId) return;
        let parts = st.chunks;
        if (st.orderedChunks && st.orderedChunks.size > 0) {
          parts = Array.from(st.orderedChunks.entries())
            .sort((a, b) => a[0] - b[0])
            .map((entry) => entry[1]);
        }
        const blob = new Blob(parts, { type: st.mimeType || 'video/mp4' });
        theaterReceiveStateRef.current = null;
        cleanupMseStream();
        destroyYtPlayer();
        revokeLocalBlob();
        const partnerBlobUrl = URL.createObjectURL(blob);
        localBlobUrlRef.current = partnerBlobUrl;
        setRemoteTheaterStream(null);
        setPartnerLocalNotice('');
        setUrlError('');
        setYtEmbedError('');
        setSourceKind('local');
        setVideoId('');
        setMediaTitle(st.name || 'Partner Video');
        setMediaUrl(partnerBlobUrl);
        setIsPlaying(true);
        setSyncBanner(`Partner video "${st.name}" ready!`);
      }
    };

    const onFileRelay = async (msg) => {
      if (!msg || canonicalWatchRoomId(msg.roomId) !== normalizedRoomId) return;
      if (msg.fromSocketId === socket.id) return;
      try {
        if (msg.kind === 'meta' || msg.kind === 'eof' || msg.kind === 'stream_meta') {
          handleTheaterControl(msg);
        } else if ((msg.kind === 'chunk' || msg.kind === 'stream_chunk') && msg.chunk) {
          let buf = msg.chunk;
          if (buf instanceof Blob) {
            buf = await buf.arrayBuffer();
          } else if (ArrayBuffer.isView(buf)) {
            buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
          }
          handleTheaterControl({ kind: msg.kind, fileId: msg.fileId, seq: msg.seq }, buf);
        }
      } catch (_) {}
    };

    const onRtcSignal = async ({ roomId: sigRoom, fromSocketId, fromName, type, signal }) => {
      if (!sigRoom || canonicalWatchRoomId(sigRoom) !== normalizedRoomId) return;
      if (!fromSocketId || fromSocketId === socket.id || !signal) return;

      // Dedicated P2P Gallery Theater Streaming signaling (isolated from Mic/AR Cam WebRTC)
      if (typeof type === 'string' && type.startsWith('theater_')) {
        try {
          if (type === 'theater_request') {
            if (localFileRef.current) {
              sentTheaterPeersRef.current.delete(`${fromSocketId}:${localFileRef.current.fileId}`);
              sendTheaterFileToPeer(fromSocketId);
            }
            return;
          }

          if (type === 'theater_offer') {
            const oldPc = theaterPeersRef.current.get(fromSocketId);
            if (oldPc) {
              try { oldPc.close(); } catch (_) {}
              theaterPeersRef.current.delete(fromSocketId);
            }
            const pc = new RTCPeerConnection(WATCH_RTC_CONFIG);
            theaterPeersRef.current.set(fromSocketId, pc);
            theaterIceRef.current.set(fromSocketId, []);

            pc.onicecandidate = (evt) => {
              if (evt.candidate && socket?.connected && normalizedRoomId) {
                socket.emit('watch_party_rtc_signal', {
                  roomId: normalizedRoomId,
                  toSocketId: fromSocketId,
                  type: 'theater_candidate',
                  signal: evt.candidate
                });
              }
            };

            pc.ontrack = (evt) => {
              const existingTracks = remoteTheaterStreamRef.current ? remoteTheaterStreamRef.current.getTracks() : [];
              const incomingTracks = evt.streams?.[0]?.getTracks?.() || [evt.track];
              const merged = [...existingTracks];
              for (const t of incomingTracks) {
                if (t && !merged.some((x) => x.id === t.id)) {
                  merged.push(t);
                }
              }
              const liveStream = new MediaStream(merged);
              destroyYtPlayer();
              revokeLocalBlob();
              setPartnerLocalNotice('');
              setSourceKind('local');
              setVideoId('');
              setMediaUrl('');
              setRemoteTheaterStream(liveStream);
              setIsPlaying(true);
              setSyncBanner('Streaming partner movie live!');
            };

            pc.ondatachannel = (evt) => {
              const dc = evt.channel;
              if (!dc || dc.label !== 'watch_theater_file') return;
              dc.binaryType = 'arraybuffer';

              dc.onmessage = async (msg) => {
                try {
                  if (typeof msg.data === 'string') {
                    handleTheaterControl(JSON.parse(msg.data));
                  } else if (msg.data instanceof ArrayBuffer) {
                    handleTheaterControl({ kind: 'chunk' }, msg.data);
                  } else if (msg.data instanceof Blob) {
                    const ab = await msg.data.arrayBuffer();
                    handleTheaterControl({ kind: 'chunk' }, ab);
                  }
                } catch (_) {}
              };
            };

            await pc.setRemoteDescription(new RTCSessionDescription(signal));
            const q = theaterIceRef.current.get(fromSocketId) || [];
            while (q.length > 0) {
              const cand = q.shift();
              try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit('watch_party_rtc_signal', {
              roomId: normalizedRoomId,
              toSocketId: fromSocketId,
              type: 'theater_answer',
              signal: pc.localDescription
            });
            return;
          }

          if (type === 'theater_answer') {
            const pc = theaterPeersRef.current.get(fromSocketId);
            if (pc && (pc.signalingState === 'have-local-offer' || pc.signalingState === 'have-remote-pranswer')) {
              await pc.setRemoteDescription(new RTCSessionDescription(signal));
              const q = theaterIceRef.current.get(fromSocketId) || [];
              while (q.length > 0) {
                const cand = q.shift();
                try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
              }
            }
            return;
          }

          if (type === 'theater_candidate') {
            const pc = theaterPeersRef.current.get(fromSocketId);
            if (pc && pc.remoteDescription && pc.remoteDescription.type) {
              try { await pc.addIceCandidate(new RTCIceCandidate(signal)); } catch (_) {}
            } else {
              const q = theaterIceRef.current.get(fromSocketId) || [];
              q.push(signal);
              theaterIceRef.current.set(fromSocketId, q);
            }
            return;
          }
        } catch (_) {}
        return;
      }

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

    socket.on('connect', joinWatchRoom);
    socket.on('disconnect', onDisconnect);
    socket.on('watch_party_state', onRoomState);
    socket.on('watch_party_participants', onParticipants);
    socket.on('watch_party_rtc_signal', onRtcSignal);
    socket.on('watch_party_file_relay', onFileRelay);
    socket.on('watch_party_cam_frame', onCamFrame);
    socket.on('watch_party_reaction_burst', onReactionBurst);

    return () => {
      socket.off('connect', joinWatchRoom);
      socket.off('disconnect', onDisconnect);
      socket.off('watch_party_state', onRoomState);
      socket.off('watch_party_participants', onParticipants);
      socket.off('watch_party_rtc_signal', onRtcSignal);
      socket.off('watch_party_file_relay', onFileRelay);
      socket.off('watch_party_cam_frame', onCamFrame);
      socket.off('watch_party_reaction_burst', onReactionBurst);
      closeAllRtcPeers();
      closeAllTheaterPeers(true);
      socket.emit('watch_party_leave', { roomId: normalizedRoomId });
    };
  }, [isOpen, socket, normalizedRoomId, ensureRtcPeer, reconcileRtcPeers, closeAllRtcPeers, closeAllTheaterPeers, sendTheaterFileToPeer, destroyYtPlayer, revokeLocalBlob]);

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

  // 3. Lightweight playback progress ticker + passive drift guard (YouTube + HTML5 Video)
  useEffect(() => {
    if (!isOpen || (!videoId && !mediaUrl)) return;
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
      } else if ((sourceKindRef.current === 'video' || sourceKindRef.current === 'local') && htmlEl) {
        const t = Number(htmlEl.currentTime || 0);
        const dur = Number.isFinite(htmlEl.duration) ? htmlEl.duration : 0;
        setCurrentSec(t);
        if (dur > 0) setDurationSec(dur);

        if (isLiveMseStreamRef.current) {
          if (htmlEl.buffered && htmlEl.buffered.length > 0) {
            const liveEnd = htmlEl.buffered.end(htmlEl.buffered.length - 1);
            if (liveEnd - t > 5.0) {
              try { htmlEl.currentTime = liveEnd - 0.8; } catch (_) {}
            }
          }
        } else if (!remoteTheaterStreamRef.current) {
          const auth = lastRemoteStateRef.current;
          if (auth && auth.isPlaying && Date.now() > remoteSyncBlockUntilRef.current + 1200) {
            const expected = Number(auth.positionSec || 0) +
              (Math.max(0, (Date.now() + clockOffsetMsRef.current - auth.serverNowMs) / 1000)) * (auth.playbackRate || 1);
            if (Math.abs(t - expected) > 1.35) {
              remoteSyncBlockUntilRef.current = Date.now() + 700;
              try { htmlEl.currentTime = expected; } catch (_) {}
            }
          }
        }
      } else if (isPlayingRef.current) {
        setCurrentSec((prev) => prev + playbackRateRef.current * 0.5);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isOpen, videoId, mediaUrl, ytReady, isSeeking]);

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
    closeAllTheaterPeers(true);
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
      setSourceKind(resolved.kind);
      setVideoId('');
      setMediaUrl(resolved.mediaUrl);
      setMediaTitle(resolved.title || 'Web Video');
      setDurationSec(0);
      setCurrentSec(0);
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

  const handlePickGalleryFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    closeAllTheaterPeers(true);
    revokeLocalBlob();
    destroyYtPlayer();
    const blobUrl = URL.createObjectURL(file);
    localBlobUrlRef.current = blobUrl;

    const fileId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    localFileRef.current = {
      file,
      fileId,
      name: file.name || 'Device Video',
      mimeType: file.type || 'video/mp4',
      size: Number(file.size || 0)
    };

    setUrlError('');
    setYtEmbedError('');
    setYtUnavailable(false);
    setAutoplayMuted(false);
    setPartnerLocalNotice('');
    setUrlInput('');
    setSourceKind('local');
    setVideoId('');
    setMediaUrl(blobUrl);
    setMediaTitle(file.name || 'Device Video');
    setDurationSec(0);
    setCurrentSec(0);
    setIsPlaying(true);
    remoteSyncBlockUntilRef.current = Date.now() + 1400;
    emitWatchCommand('load', {
      sourceKind: 'local',
      videoId: '',
      mediaUrl: '',
      videoTitle: file.name || 'Device Video',
      positionSec: 0,
      isPlaying: true
    });

    const others = (participantsRef.current || []).filter((p) => p?.socketId && p.socketId !== socket?.id);
    if (others.length > 0) {
      setSyncBanner(`Sharing "${file.name}" with partner...`);
      others.forEach((p) => sendTheaterFileToPeer(p.socketId));
    } else {
      setSyncBanner(`Ready: "${file.name}" (auto-streams when partner joins)`);
    }
  };

  const handleTogglePlayPause = () => {
    const nextPlay = !isPlaying;
    const player = playerRef.current;
    const htmlEl = htmlVideoRef.current;
    const activeKind = sourceKindRef.current;
    const pos = activeKind === 'youtube'
      ? (player?.getCurrentTime?.() ?? currentSec)
      : ((activeKind === 'video' || activeKind === 'local') && htmlEl ? (htmlEl.currentTime || 0) : currentSec);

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
      : ((activeKind === 'video' || activeKind === 'local') && htmlEl ? (htmlEl.currentTime || 0) : currentSec);
    const nextPos = Math.max(0, durationSec > 0 ? Math.min(durationSec, base + deltaSec) : base + deltaSec);
    remoteSyncBlockUntilRef.current = Date.now() + 1200;
    try {
      if (activeKind === 'youtube') player?.seekTo?.(nextPos, true);
      else if ((activeKind === 'video' || activeKind === 'local') && htmlEl) htmlEl.currentTime = nextPos;
    } catch (_) {}
    setCurrentSec(nextPos);
    emitWatchCommand('seek', { positionSec: nextPos, isPlaying });
  };

  const handleJoinRoomCode = (e) => {
    e?.preventDefault?.();
    const cleaned = canonicalWatchRoomId(joinCodeInput);
    if (!cleaned) return;
    if (socket?.connected && normalizedRoomId && normalizedRoomId !== cleaned) {
      socket.emit('watch_party_leave', { roomId: normalizedRoomId });
    }
    closeAllRtcPeers();
    closeAllTheaterPeers(true);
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
    const shareUrl = `${window.location.origin}/?watchRoom=${encodeURIComponent(normalizedRoomId)}`;
    try {
      navigator.clipboard?.writeText(shareUrl);
    } catch (_) {}
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
    if (onShareLinkToChat) {
      onShareLinkToChat(shareUrl, videoId);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const activeArItem = AR_BADGES[selectedArIdx] || AR_BADGES[0];
  const hasMedia = Boolean(videoId || mediaUrl || remoteTheaterStream);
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
          <span style={{ fontSize: '0.8rem', fontWeight: 800, whiteSpace: 'nowrap' }}>Watch Party</span>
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

        {/* Utility Controls: Data Saver + Mic + Speaker */}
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
            onClick={() => setDataSaver((v) => !v)}
            title={dataSaver ? 'Data Saver ON (Low data usage for long movies)' : 'Data Saver OFF (Standard HD)'}
            style={{
              height: '30px',
              padding: '0 9px',
              borderRadius: '15px',
              border: dataSaver ? '1px solid rgba(34, 197, 94, 0.55)' : '1px solid rgba(255,255,255,0.15)',
              background: dataSaver ? 'rgba(34, 197, 94, 0.18)' : 'rgba(255,255,255,0.06)',
              color: dataSaver ? '#86efac' : '#cbd5e1',
              fontSize: '0.68rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            <Leaf size={12} />
            <span>{dataSaver ? 'Saver' : 'HD'}</span>
          </button>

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
              cursor: 'pointer'
            }}
          >
            {isMicOn ? <Mic size={14} /> : <MicOff size={14} />}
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

        {/* Top-Right Corner Controls: Invite + Close (X) */}
        <div className="wp-topbar-corner">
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

        {/* Universal Video Link + Gallery / Device Picker Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLoadUrl();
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
              placeholder="Paste any video link (YouTube, web, MP4)..."
              style={{
                width: '100%',
                padding: '8px 10px 8px 30px',
                borderRadius: '11px',
                border: '1px solid rgba(255,255,255,0.1)',
                background: 'rgba(255,255,255,0.05)',
                color: '#fff',
                fontSize: '0.8rem',
                outline: 'none'
              }}
            />
          </div>
          <button
            type="submit"
            style={{
              padding: '8px 16px',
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
            Play
          </button>
        </form>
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
          ) : (sourceKind === 'video' || sourceKind === 'local') && (mediaUrl || remoteTheaterStream) ? (
            <video
              ref={htmlVideoRef}
              key={remoteTheaterStream ? 'live-stream' : mediaUrl}
              src={remoteTheaterStream ? undefined : mediaUrl}
              playsInline
              autoPlay
              controls={false}
              preload={dataSaver ? 'metadata' : 'auto'}
              onLoadedMetadata={(e) => {
                const dur = Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0;
                if (dur > 0) setDurationSec(dur);
                if (typeof playbackRateRef.current === 'number') {
                  e.currentTarget.playbackRate = playbackRateRef.current;
                }
                if (lastRemoteStateRef.current) {
                  applyRemoteState(lastRemoteStateRef.current, true);
                }
              }}
              onPlay={(e) => {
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
              onError={() => {
                // If an external website URL isn't a raw stream file, seamlessly switch to embedded iframe player
                if (sourceKindRef.current === 'video' && /^https?:\/\//i.test(mediaUrlRef.current)) {
                  setSourceKind('iframe');
                } else {
                  setUrlError('Video format not supported on this browser. Try MP4/WebM or YouTube link.');
                }
              }}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                background: '#000'
              }}
            />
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

          {/* Single-Row Scrollable Reactions + Cam Bar */}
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
              onClick={handleToggleCornerCam}
              title={cornerCamActive ? 'Turn Off Corner Cam' : 'Live Mini Corner Cam'}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                border: cornerCamActive ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.12)',
                background: cornerCamActive ? 'rgba(34, 197, 94, 0.22)' : 'rgba(255,255,255,0.05)',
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
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
