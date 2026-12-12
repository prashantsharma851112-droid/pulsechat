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
  Sparkles
} from 'lucide-react';
import { SocketContext } from '../../context/SocketContext';
import { AuthContext } from '../../context/AuthContext';
import { useBackHandler } from '../../utils/backNavigation';
import GameVoiceChat from './GameVoiceChat';

/**
 * Canonicalize Watch Party room IDs so chat_<id1>_<id2> and WATCH-xxxx match regardless of casing or ID order.
 */
export function canonicalWatchRoomId(raw) {
  const clean = String(raw || '').trim().replace(/[^A-Za-z0-9_:-]/g, '');
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower.startsWith('chat_')) {
    const body = lower.slice(5);
    if (!body.startsWith('group_')) {
      const parts = body.split('_').filter(Boolean);
      if (parts.length === 2) {
        return `chat_${parts.sort().join('_')}`;
      }
    }
  }
  return lower;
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
  const [videoId, setVideoId] = useState(() => extractYouTubeId(initialUrl));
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

  // Floating AR Snap Reaction States (100% Ephemeral over video corner)
  const [reactions, setReactions] = useState([]); // { id, emoji, arBadge, snapDataUrl, senderName, xPct }
  const [activeArSnapBubble, setActiveArSnapBubble] = useState(null);
  const [selectedArIdx, setSelectedArIdx] = useState(0);
  const [cornerCamActive, setCornerCamActive] = useState(false);

  const playerMountRef = useRef(null);
  const playerRef = useRef(null);
  const clockOffsetMsRef = useRef(0);
  const remoteSyncBlockUntilRef = useRef(0);
  const lastLoadTsRef = useRef(0);
  const lastRemoteStateRef = useRef(null);
  const cornerVideoRef = useRef(null);
  const cornerStreamRef = useRef(null);
  const arBubbleTimerRef = useRef(null);
  const autoplayCheckTimerRef = useRef(null);
  const isPlayingRef = useRef(false);
  const currentSecRef = useRef(0);
  const playbackRateRef = useRef(1);

  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { currentSecRef.current = currentSec; }, [currentSec]);
  useEffect(() => { playbackRateRef.current = playbackRate; }, [playbackRate]);

  const stopCornerCam = useCallback(() => {
    if (cornerStreamRef.current) {
      try {
        cornerStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      cornerStreamRef.current = null;
    }
    if (cornerVideoRef.current) {
      try { cornerVideoRef.current.srcObject = null; } catch (_) {}
    }
    setCornerCamActive(false);
  }, []);

  const handleCloseModal = useCallback(() => {
    stopCornerCam();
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
  }, [stopCornerCam, socket, normalizedRoomId, onClose]);

  useBackHandler(handleCloseModal, isOpen);

  // Sync incoming initialUrl if modal opened with a link
  useEffect(() => {
    if (initialUrl) {
      setUrlInput(initialUrl);
      const vid = extractYouTubeId(initialUrl);
      if (vid) {
        setVideoId(vid);
        setIsPlaying(true);
      }
    }
  }, [initialUrl]);

  // Apply authoritative remote playback state onto YT player without feedback loop
  const applyRemoteState = useCallback((state, allowOwnEcho = false) => {
    if (!state) return;
    lastRemoteStateRef.current = state;

    const mySocketId = socket?.id;
    const isSelfOrigin = !allowOwnEcho && mySocketId && state.actorSocketId === mySocketId && state.action !== 'join' && state.action !== 'sync_poll';

    if (state.videoId && state.videoId !== videoId) {
      setVideoId(state.videoId);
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
        ? 'loaded video'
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

    const player = playerRef.current;
    if (!player || typeof player.getPlayerState !== 'function') return;

    remoteSyncBlockUntilRef.current = Date.now() + 1500;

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
  }, [socket?.id, videoId]);

  const emitWatchCommand = useCallback((action, overrides = {}) => {
    if (!normalizedRoomId) return;
    const player = playerRef.current;
    const livePos = (player && typeof player.getCurrentTime === 'function')
      ? Number(player.getCurrentTime() || 0)
      : currentSecRef.current;

    const payload = {
      roomId: normalizedRoomId,
      action,
      videoId: overrides.videoId ?? videoId,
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
  }, [socket, normalizedRoomId, videoId]);

  // 1. Join Ephemeral Socket.IO Watch Room + Clock Calibration + Auto Rejoin on Reconnect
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

      socket.emit('watch_party_join', {
        roomId: normalizedRoomId,
        initialVideoId: extractYouTubeId(initialUrl),
        autoPlay: Boolean(extractYouTubeId(initialUrl)),
        chatId,
        partnerId,
        notifyChat: Boolean(notifyChat),
        user: {
          id: user?.id || user?._id,
          displayName: user?.displayName || user?.username || 'Viewer',
          avatar: user?.avatar || ''
        }
      }, (res) => {
        if (res?.success && res.state) {
          setParticipants(res.state.participants || []);
          if (res.state.videoId) {
            applyRemoteState(res.state, true);
          } else {
            setSyncBanner('Paste any YouTube link to start watching together');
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
      if (state.participants) setParticipants(state.participants);
      applyRemoteState(state, false);
    };

    const onParticipants = (data) => {
      if (!data || canonicalWatchRoomId(data.roomId) !== normalizedRoomId) return;
      setParticipants(data.participants || []);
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
    socket.on('watch_party_reaction_burst', onReactionBurst);

    return () => {
      socket.off('connect', joinWatchRoom);
      socket.off('disconnect', onDisconnect);
      socket.off('watch_party_state', onRoomState);
      socket.off('watch_party_participants', onParticipants);
      socket.off('watch_party_reaction_burst', onReactionBurst);
      socket.emit('watch_party_leave', { roomId: normalizedRoomId });
    };
  }, [isOpen, socket, normalizedRoomId]);

  // 2. Initialize YouTube IFrame Player lazily when a videoId is set
  useEffect(() => {
    if (!isOpen || !videoId) return;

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
            enablejsapi: 1,
            origin: window.location.origin
          },
          events: {
            onReady: (evt) => {
              if (cancelled) return;
              setYtReady(true);
              setYtUnavailable(false);
              setYtEmbedError('');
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
  }, [isOpen, videoId]);

  // Destroy YT player cleanly on close/unmount
  useEffect(() => {
    if (!isOpen && playerRef.current) {
      try { playerRef.current.destroy?.(); } catch (_) {}
      playerRef.current = null;
      setYtReady(false);
    }
  }, [isOpen]);

  // 3. Lightweight playback progress ticker + passive drift guard
  useEffect(() => {
    if (!isOpen || !videoId) return;
    const timer = setInterval(() => {
      if (isSeeking) return;
      const player = playerRef.current;
      if (player && typeof player.getCurrentTime === 'function' && ytReady) {
        const t = player.getCurrentTime() || 0;
        const dur = player.getDuration?.() || 0;
        setCurrentSec(t);
        if (dur > 0) setDurationSec(dur);

        // Drift guard if server thinks we're playing
        const auth = lastRemoteStateRef.current;
        if (auth && auth.isPlaying && Date.now() > remoteSyncBlockUntilRef.current + 1200) {
          const expected = Number(auth.positionSec || 0) +
            (Math.max(0, (Date.now() + clockOffsetMsRef.current - auth.serverNowMs) / 1000)) * (auth.playbackRate || 1);
          if (Math.abs(t - expected) > 1.35) {
            remoteSyncBlockUntilRef.current = Date.now() + 700;
            player.seekTo?.(expected, true);
          }
        }
      } else if (isPlayingRef.current) {
        setCurrentSec((prev) => prev + playbackRateRef.current * 0.5);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isOpen, videoId, ytReady, isSeeking]);

  // Cleanup corner cam & timers on unmount
  useEffect(() => {
    return () => {
      stopCornerCam();
      if (arBubbleTimerRef.current) clearTimeout(arBubbleTimerRef.current);
      if (autoplayCheckTimerRef.current) clearTimeout(autoplayCheckTimerRef.current);
      if (playerRef.current) {
        try { playerRef.current.destroy?.(); } catch (_) {}
        playerRef.current = null;
      }
    };
  }, [stopCornerCam]);

  const handleLoadUrl = (rawUrl) => {
    const target = typeof rawUrl === 'string' ? rawUrl : urlInput;
    const vid = extractYouTubeId(target);
    if (!vid) {
      setUrlError('Valid YouTube link paste karein (youtube.com / youtu.be / shorts)');
      return;
    }
    setUrlError('');
    setYtEmbedError('');
    setYtUnavailable(false);
    setAutoplayMuted(false);
    setUrlInput(target);
    lastLoadTsRef.current = Date.now();
    remoteSyncBlockUntilRef.current = Date.now() + 1400;

    if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
      try {
        playerRef.current.loadVideoById({ videoId: vid, startSeconds: 0 });
      } catch (_) {}
    }

    setVideoId(vid);
    setCurrentSec(0);
    setIsPlaying(true);
    emitWatchCommand('load', { videoId: vid, positionSec: 0, isPlaying: true });
    setSyncBanner('Loaded & synced with room!');
  };

  const handleTogglePlayPause = () => {
    const nextPlay = !isPlaying;
    const player = playerRef.current;
    const pos = player?.getCurrentTime?.() ?? currentSec;
    remoteSyncBlockUntilRef.current = Date.now() + 1200;
    try {
      if (nextPlay) {
        if (player?.isMuted?.()) {
          player.unMute?.();
          setAutoplayMuted(false);
        }
        player?.playVideo?.();
      } else {
        player?.pauseVideo?.();
      }
    } catch (_) {}
    setIsPlaying(nextPlay);
    emitWatchCommand(nextPlay ? 'play' : 'pause', { isPlaying: nextPlay, positionSec: pos });
  };

  const handleSeekBy = (deltaSec) => {
    const player = playerRef.current;
    const base = player?.getCurrentTime?.() ?? currentSec;
    const nextPos = Math.max(0, durationSec > 0 ? Math.min(durationSec, base + deltaSec) : base + deltaSec);
    remoteSyncBlockUntilRef.current = Date.now() + 1200;
    try { player?.seekTo?.(nextPos, true); } catch (_) {}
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
    setActiveRoomId(cleaned);
    setJoinCodeInput('');
    setShowJoinRoomInput(false);
    setSyncBanner(`Joining room ${cleaned.toUpperCase()}...`);
  };

  const handleToggleCornerCam = async () => {
    if (cornerCamActive) {
      stopCornerCam();
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 240 }, height: { ideal: 240 }, frameRate: { ideal: 24 } },
          audio: false
        });
      } catch (_) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      cornerStreamRef.current = stream;
      setCornerCamActive(true);
    } catch (_) {
      setCornerCamActive(false);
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

  return createPortal(
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100020,
        background: 'rgba(5, 7, 13, 0.96)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        display: 'flex',
        flexDirection: 'column',
        color: '#ffffff',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        overflow: 'hidden'
      }}
    >
      {/* Top Theater HUD with Floating Live Voice Audio (GameVoiceChat) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.09)',
          background: 'rgba(12, 16, 28, 0.9)',
          flexShrink: 0,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '11px',
            background: 'linear-gradient(135deg, #f43f5e, #a855f7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(244, 63, 94, 0.4)',
            flexShrink: 0
          }}>
            <Tv size={18} color="#fff" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span>Watch Party</span>
              <span style={{
                fontSize: '0.66rem',
                padding: '2px 7px',
                borderRadius: '10px',
                background: socketConnected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                color: socketConnected ? '#34d399' : '#fbbf24',
                border: socketConnected ? '1px solid rgba(52, 211, 153, 0.35)' : '1px solid rgba(251, 191, 36, 0.35)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px'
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
                title="Copy Room Code"
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: copiedRoomCode ? 'rgba(16,185,129,0.24)' : 'rgba(255,255,255,0.08)',
                  color: copiedRoomCode ? '#6ee7b7' : '#cbd5e1',
                  cursor: 'pointer'
                }}
              >
                {copiedRoomCode ? 'Code Copied' : normalizedRoomId.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setShowJoinRoomInput((v) => !v)}
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: '8px',
                  border: '1px solid rgba(168,85,247,0.4)',
                  background: showJoinRoomInput ? 'rgba(168,85,247,0.28)' : 'rgba(168,85,247,0.14)',
                  color: '#d8b4fe',
                  cursor: 'pointer'
                }}
              >
                {showJoinRoomInput ? 'Hide' : 'Join Code'}
              </button>
            </div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '220px' }}>
              {syncBanner}
            </div>
          </div>
        </div>

        {/* Right Controls: Live GameVoiceChat + Invite + Close */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GameVoiceChat
            chatId={`couple_watch_${normalizedRoomId}`}
            partnerName={partnerName}
            partnerId={partnerId}
            compact
            iconOnly
          />

          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy Watch Room Link / Share"
            style={{
              height: '36px',
              padding: '0 11px',
              borderRadius: '18px',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              background: copiedLink ? 'rgba(16, 185, 129, 0.28)' : 'rgba(56, 189, 248, 0.16)',
              color: copiedLink ? '#6ee7b7' : '#7dd3fc',
              fontSize: '0.74rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer'
            }}
          >
            {copiedLink ? <Check size={14} /> : <Share2 size={14} />}
            <span>{copiedLink ? 'Copied' : 'Invite'}</span>
          </button>

          <button
            type="button"
            onClick={handleCloseModal}
            title="Close Watch Party"
            style={{
              width: '36px',
              height: '36px',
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
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main Scrollable Body (Video Stage + URL Bar + Sync Controls + AR Reactions) */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px 14px calc(14px + env(safe-area-inset-bottom, 0px)) 14px', maxWidth: '960px', width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
        {showJoinRoomInput && (
          <form onSubmit={handleJoinRoomCode} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Enter partner Watch Room code (e.g. WATCH-1234)..."
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '12px',
                border: '1px solid rgba(168, 85, 247, 0.45)',
                background: 'rgba(168, 85, 247, 0.12)',
                color: '#fff',
                fontSize: '0.8rem',
                outline: 'none'
              }}
            />
            <button
              type="submit"
              style={{
                padding: '8px 14px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                color: '#fff',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Join Room
            </button>
          </form>
        )}

        {/* Paste YouTube Link Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLoadUrl();
          }}
          style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
        >
          <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Link2 size={15} color="#94a3b8" style={{ position: 'absolute', left: '11px', pointerEvents: 'none' }} />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (urlError) setUrlError('');
              }}
              placeholder="Paste any YouTube link (watch, shorts, youtu.be)..."
              style={{
                width: '100%',
                padding: '9px 12px 9px 32px',
                borderRadius: '14px',
                border: '1px solid rgba(255,255,255,0.15)',
                background: 'rgba(255,255,255,0.07)',
                color: '#fff',
                fontSize: '0.82rem',
                outline: 'none'
              }}
            />
          </div>
          <button
            type="submit"
            style={{
              padding: '9px 14px',
              borderRadius: '14px',
              border: 'none',
              background: 'linear-gradient(135deg, #f43f5e, #ec4899)',
              color: '#fff',
              fontSize: '0.8rem',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(244, 63, 94, 0.35)'
            }}
          >
            Load & Sync
          </button>
        </form>
        {urlError && (
          <div style={{ fontSize: '0.74rem', color: '#fca5a5', paddingLeft: '4px' }}>{urlError}</div>
        )}

        {/* Quick Picks Row (shown when no video loaded or easily switchable) */}
        {!videoId && (
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', scrollbarWidth: 'none' }}>
            {QUICK_STARTER_VIDEOS.map((item) => (
              <button
                key={item.url}
                type="button"
                onClick={() => handleLoadUrl(item.url)}
                style={{
                  flexShrink: 0,
                  padding: '6px 12px',
                  borderRadius: '14px',
                  border: '1px solid rgba(255,255,255,0.15)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#e2e8f0',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Synchronized Video Theater Stage + Floating Corner Overlays */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '16 / 9',
            maxHeight: '56vh',
            background: '#02040a',
            borderRadius: '18px',
            overflow: 'hidden',
            border: '1px solid rgba(255,255,255,0.12)',
            boxShadow: '0 14px 40px rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {videoId ? (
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
                      onClick={() => handleLoadUrl(QUICK_STARTER_VIDEOS[0].url)}
                      style={{ padding: '7px 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Try Lofi Stream
                    </button>
                  </div>
                </div>
              )}
              {autoplayMuted && !ytEmbedError && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      playerRef.current?.unMute?.();
                      playerRef.current?.playVideo?.();
                    } catch (_) {}
                    setAutoplayMuted(false);
                  }}
                  style={{
                    position: 'absolute',
                    top: '12px',
                    left: '12px',
                    zIndex: 22,
                    padding: '6px 12px',
                    borderRadius: '16px',
                    border: '1px solid rgba(250, 204, 21, 0.6)',
                    background: 'rgba(0,0,0,0.78)',
                    color: '#fde047',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.45)'
                  }}
                >
                  🔇 Tap to Unmute Video
                </button>
              )}
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '20px', color: '#94a3b8' }}>
              <Tv size={38} color="#f43f5e" style={{ margin: '0 auto 8px' }} />
              <div style={{ fontSize: '0.94rem', fontWeight: 800, color: '#fff' }}>Mini-Theater Ready</div>
              <div style={{ fontSize: '0.76rem', marginTop: '4px' }}>
                Paste any YouTube link above or pick a quick stream to watch in real-time sync with voice & AR reactions.
              </div>
            </div>
          )}

          {/* OVER VIDEO CORNER: Local Live Corner Self-Cam Bubble */}
          {cornerCamActive && (
            <div
              style={{
                position: 'absolute',
                bottom: '12px',
                right: '12px',
                width: '74px',
                height: '74px',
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
              <span style={{ position: 'absolute', top: '2px', right: '4px', fontSize: '1rem', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.8))' }}>
                {activeArItem.badge}
              </span>
            </div>
          )}

          {/* OVER VIDEO CORNER: Incoming / Sent AR Snap Reaction Bubble (4.5s Ephemeral Burst) */}
          {activeArSnapBubble && (
            <div
              style={{
                position: 'absolute',
                top: '12px',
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
                  width: '72px',
                  height: '72px',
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
                  <span style={{ fontSize: '2.2rem' }}>{activeArSnapBubble.arBadge || activeArSnapBubble.emoji}</span>
                )}
              </div>
              <span style={{
                fontSize: '0.66rem',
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

        {/* Synchronized Playback Controls Bar */}
        <div
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.09)',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          {/* Scrubber Slider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#cbd5e1', minWidth: '38px' }}>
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
                const val = Number(e.target.value);
                try { playerRef.current?.seekTo?.(val, true); } catch (_) {}
                emitWatchCommand('seek', { positionSec: val, isPlaying });
              }}
              onTouchEnd={(e) => {
                setIsSeeking(false);
                const val = Number(e.target.value);
                try { playerRef.current?.seekTo?.(val, true); } catch (_) {}
                emitWatchCommand('seek', { positionSec: val, isPlaying });
              }}
              style={{ flex: 1, accentColor: '#f43f5e', cursor: 'pointer' }}
            />
            <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#94a3b8', minWidth: '38px', textAlign: 'right' }}>
              {formatClock(durationSec)}
            </span>
          </div>

          {/* Transport + Speed + Resync */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleSeekBy(-10)}
                title="Back 10s"
                style={{ width: '36px', height: '36px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.07)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <RotateCcw size={15} />
              </button>

              <button
                type="button"
                onClick={handleTogglePlayPause}
                title={isPlaying ? 'Pause for Everyone' : 'Play for Everyone'}
                style={{
                  height: '38px',
                  padding: '0 16px',
                  borderRadius: '19px',
                  border: 'none',
                  background: isPlaying ? '#f43f5e' : '#10b981',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.8rem',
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
                title="Forward 10s"
                style={{ width: '36px', height: '36px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.07)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <RotateCw size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {[1, 1.25, 1.5, 2].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => {
                    setPlaybackRate(rate);
                    try { playerRef.current?.setPlaybackRate?.(rate); } catch (_) {}
                    emitWatchCommand('rate', { playbackRate: rate });
                  }}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '10px',
                    border: playbackRate === rate ? '1px solid #f43f5e' : '1px solid rgba(255,255,255,0.12)',
                    background: playbackRate === rate ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255,255,255,0.05)',
                    color: playbackRate === rate ? '#fda4af' : '#cbd5e1',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {rate}x
                </button>
              ))}

              <button
                type="button"
                onClick={() => socket?.emit('watch_party_sync_request', { roomId: normalizedRoomId }, (res) => {
                  if (res?.success && res.state) applyRemoteState(res.state, true);
                })}
                title="Re-sync timestamp with room"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Live Floating Emoji & AR Snap Reaction Controls */}
        <div
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.09)',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap'
          }}
        >
          {/* Quick Floating Reaction Emojis */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflowX: 'auto', scrollbarWidth: 'none' }}>
            {QUICK_REACTION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => sendFloatingReaction(em, false)}
                title={`Send ${em} reaction`}
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(255,255,255,0.07)',
                  fontSize: '1.15rem',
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
          </div>

          {/* Live AR Snap Corner Reaction Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setSelectedArIdx((i) => (i + 1) % AR_BADGES.length)}
              title="Cycle AR Filter Badge"
              style={{
                height: '36px',
                padding: '0 10px',
                borderRadius: '18px',
                border: '1px solid rgba(250, 204, 21, 0.45)',
                background: 'rgba(250, 204, 21, 0.14)',
                color: '#fde047',
                fontSize: '0.78rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer'
              }}
            >
              <span>{activeArItem.badge}</span>
              <Sparkles size={12} />
            </button>

            <button
              type="button"
              onClick={handleToggleCornerCam}
              title={cornerCamActive ? 'Turn Off Corner Cam' : 'Live Mini Corner Cam'}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                border: cornerCamActive ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.16)',
                background: cornerCamActive ? 'rgba(34, 197, 94, 0.22)' : 'rgba(255,255,255,0.07)',
                color: cornerCamActive ? '#86efac' : '#e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              {cornerCamActive ? <Video size={16} /> : <VideoOff size={16} />}
            </button>

            <button
              type="button"
              onClick={() => sendFloatingReaction(activeArItem.badge, true)}
              title="Flash AR Snap Reaction in Video Corner"
              style={{
                height: '36px',
                padding: '0 12px',
                borderRadius: '18px',
                border: 'none',
                background: 'linear-gradient(135deg, #facc15, #f59e0b)',
                color: '#000',
                fontSize: '0.76rem',
                fontWeight: 900,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer'
              }}
            >
              <Camera size={14} />
              <span>AR Snap</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
