import React, { createContext, useState, useEffect, useRef, useContext, useCallback } from 'react';
import { AuthContext } from './AuthContext';
import { SocketContext } from './SocketContext';
import { BACKEND_URL } from '../utils/config';
import { getOrCacheAudioBlobUrl, getSyncCachedAudioUrl } from '../utils/mediaCache';
import { normalizeMusicTrack, isPlayableAudioUrl, upgradeTrackToFullAudio } from '../utils/musicApi';
import { loadYouTubeIframeApi } from '../utils/youtubeApi';
import SparksFeaturePromptModal from '../components/common/SparksFeaturePromptModal';
import { lazyWithRetry, ModalLoadingFallback } from '../utils/lazyRetry';
const PulseProModal = lazyWithRetry(() => import('../components/chat/PulseProModal'));

export const AppMusicContext = createContext(null);
export const AppMusicProgressContext = createContext({ progress: 0, duration: 0, dailyListenedSec: 0 });

export function AppMusicProvider({ children }) {
  const { user, token, updateUserProfile } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const getTodayDateStr = () => new Date().toISOString().slice(0, 10);

  // Daily music listening seconds (Free tier limit = 30 mins = 1800s)
  const [dailyListenedSec, setDailyListenedSec] = useState(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      return Number(localStorage.getItem(`pulsechat_music_listened_sec_${today}`)) || 0;
    } catch {
      return 0;
    }
  });

  const [bonusListeningSec, setBonusListeningSec] = useState(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      return Number(localStorage.getItem(`pulsechat_music_bonus_sec_${today}`)) || 0;
    } catch {
      return 0;
    }
  });

  const [showMusicLimitModal, setShowMusicLimitModal] = useState(false);
  const [showPulseProModal, setShowPulseProModal] = useState(false);

  // Active App Music Track & Spotify-style Queue / Playlists
  const [currentTrack, setCurrentTrack] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_app_music');
      return saved ? normalizeMusicTrack(JSON.parse(saved)) : null;
    } catch (e) {
      return null;
    }
  });

  const [queue, setQueue] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_music_queue');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.map(normalizeMusicTrack).filter(Boolean) : [];
    } catch {
      return [];
    }
  });

  const [currentIndex, setCurrentIndex] = useState(() => {
    try {
      const idx = Number(localStorage.getItem('pulsechat_music_queue_index'));
      return Number.isFinite(idx) && idx >= 0 ? idx : 0;
    } catch {
      return 0;
    }
  });

  const [shuffle, setShuffle] = useState(() => {
    try {
      return localStorage.getItem('pulsechat_music_shuffle') === 'true';
    } catch {
      return false;
    }
  });

  const [repeatMode, setRepeatMode] = useState(() => {
    try {
      const mode = localStorage.getItem('pulsechat_music_repeat');
      return mode === 'one' || mode === 'off' ? mode : 'all';
    } catch {
      return 'all';
    }
  });

  const [likedTracks, setLikedTracks] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_music_liked');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.map(normalizeMusicTrack).filter(Boolean) : [];
    } catch {
      return [];
    }
  });

  const [playlists, setPlaylists] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_music_playlists');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // User's Instagram-style Note text
  const [musicNoteText, setMusicNoteText] = useState(() => {
    return localStorage.getItem('pulsechat_app_music_note_text') || '';
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [isDucked, setIsDucked] = useState(false); // Paused temporarily because chat music is active
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(() => localStorage.getItem('pulsechat_app_music_muted') === 'true');
  const [volume, setVolumeState] = useState(() => {
    const v = localStorage.getItem('pulsechat_app_music_volume');
    return v !== null ? parseFloat(v) : 0.85;
  });

  // Modal & Full Now-Playing Card state
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerInitialTab, setPickerInitialTab] = useState('discover');
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState(false);

  // Live audio element & Official YouTube IFrame Player API references
  const audioRef = useRef(null);
  const ytHostRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytReadyRef = useRef(false);
  const ytActiveIdRef = useRef(null);
  const ytPlayingRef = useRef(false);
  const ytProgressTimerRef = useRef(null);
  const failedYtIdsRef = useRef(new Set());
  const ytRetryCountRef = useRef(0);
  const upgradeSeqRef = useRef(0);
  const currentTrackRef = useRef(currentTrack);
  const isMutedRef = useRef(isMuted);
  const volumeRef = useRef(volume);
  const shouldAutoPlayRef = useRef(false);
  const wasPlayingBeforeInterruptionRef = useRef(false);
  const userRef = useRef(user);
  const queueRef = useRef(queue);
  const currentIndexRef = useRef(currentIndex);
  const shuffleRef = useRef(shuffle);
  const repeatModeRef = useRef(repeatMode);
  const playNextRef = useRef(null);
  const playPreviousRef = useRef(null);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    queueRef.current = queue;
    try { localStorage.setItem('pulsechat_music_queue', JSON.stringify(queue.slice(0, 100))); } catch {}
  }, [queue]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
    try { localStorage.setItem('pulsechat_music_queue_index', String(currentIndex)); } catch {}
  }, [currentIndex]);

  useEffect(() => {
    shuffleRef.current = shuffle;
    try { localStorage.setItem('pulsechat_music_shuffle', String(shuffle)); } catch {}
  }, [shuffle]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
    try { localStorage.setItem('pulsechat_music_repeat', repeatMode); } catch {}
  }, [repeatMode]);

  useEffect(() => {
    try { localStorage.setItem('pulsechat_music_liked', JSON.stringify(likedTracks)); } catch {}
  }, [likedTracks]);

  useEffect(() => {
    try { localStorage.setItem('pulsechat_music_playlists', JSON.stringify(playlists)); } catch {}
  }, [playlists]);

  // Sync user's Instagram-style music note text when profile updates
  useEffect(() => {
    if (user?.musicNote?.noteText !== undefined) {
      setMusicNoteText(user.musicNote.noteText);
      localStorage.setItem('pulsechat_app_music_note_text', user.musicNote.noteText);
    }
  }, [user?.musicNote?.noteText]);

  const sendYtCommand = useCallback((func, args = []) => {
    try {
      const player = ytPlayerRef.current;
      if (player && ytReadyRef.current && typeof player[func] === 'function') {
        player[func](...args);
      }
    } catch {}
  }, []);

  const destroyYtPlayer = useCallback(() => {
    if (ytProgressTimerRef.current) {
      clearInterval(ytProgressTimerRef.current);
      ytProgressTimerRef.current = null;
    }
    ytReadyRef.current = false;
    ytActiveIdRef.current = null;
    ytPlayingRef.current = false;
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.stopVideo?.();
        ytPlayerRef.current.destroy?.();
      } catch {}
      ytPlayerRef.current = null;
    }
    if (ytHostRef.current) {
      ytHostRef.current.innerHTML = '';
    }
  }, []);

  // Cleanup YouTube player on provider unmount
  useEffect(() => destroyYtPlayer, [destroyYtPlayer]);

  // Audio element & Official YouTube IFrame Player setup and tracking
  useEffect(() => {
    const ytTrackId = currentTrack?.youtubeId && !isPlayableAudioUrl(currentTrack?.audioUrl)
      ? currentTrack.youtubeId
      : null;

    if (ytProgressTimerRef.current) {
      clearInterval(ytProgressTimerRef.current);
      ytProgressTimerRef.current = null;
    }

    if (!currentTrack?.audioUrl && !ytTrackId) {
      destroyYtPlayer();
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
          audioRef.current.src = '';
        } catch (e) {}
        audioRef.current = null;
      }
      setIsPlaying(false);
      setProgress(0);
      setDuration(0);
      return;
    }

    // Legal Official YouTube Embed playback path via YT.Player (no iframe src reload on pause/resume)
    if (ytTrackId) {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
          audioRef.current.src = '';
        } catch (e) {}
        audioRef.current = null;
      }
      ytActiveIdRef.current = ytTrackId;
      const trackDur = Number(currentTrack.duration) > 0 ? Number(currentTrack.duration) : 180;
      setDuration(trackDur);
      setProgress(0);

      const wantAuto = Boolean(shouldAutoPlayRef.current);
      shouldAutoPlayRef.current = false;
      ytPlayingRef.current = wantAuto;
      setIsPlaying(wantAuto);

      let cancelled = false;
      let lastSecondStamp = -1;

      const startYtProgressPolling = () => {
        if (ytProgressTimerRef.current) clearInterval(ytProgressTimerRef.current);
        ytProgressTimerRef.current = setInterval(() => {
          if (cancelled || ytActiveIdRef.current !== ytTrackId) return;
          const player = ytPlayerRef.current;
          if (!player || !ytReadyRef.current) return;
          let state = -1;
          try { state = player.getPlayerState?.() ?? -1; } catch {}
          if (state !== 1) return; // Sync ONLY from real playing state, never fake advancing on error/pause

          let curSec = 0;
          let realDur = trackDur;
          try {
            curSec = Math.floor(Number(player.getCurrentTime?.() || 0));
            const ytDur = Number(player.getDuration?.() || 0);
            if (ytDur > 0 && isFinite(ytDur)) realDur = Math.floor(ytDur);
          } catch {}

          if (realDur > 0) setDuration(realDur);
          if (curSec !== lastSecondStamp) {
            lastSecondStamp = curSec;
            setProgress(curSec);

            const isUserPro = Boolean(userRef.current?.isPro && (!userRef.current?.proExpiresAt || new Date(userRef.current.proExpiresAt) > new Date()));
            if (!isUserPro) {
              const today = new Date().toISOString().slice(0, 10);
              const bonus = Number(localStorage.getItem(`pulsechat_music_bonus_sec_${today}`)) || 0;
              const currentListened = (Number(localStorage.getItem(`pulsechat_music_listened_sec_${today}`)) || 0) + 1;
              localStorage.setItem(`pulsechat_music_listened_sec_${today}`, currentListened);
              setDailyListenedSec(currentListened);
              const maxAllowed = 1800 + bonus;
              if (currentListened >= maxAllowed) {
                ytPlayingRef.current = false;
                try { player.pauseVideo?.(); } catch {}
                setIsPlaying(false);
                setShowMusicLimitModal(true);
              }
            }
          }
        }, 500);
      };

      const handleYtErrorFallback = async () => {
        if (cancelled) return;
        ytPlayingRef.current = false;
        setIsPlaying(false);
        failedYtIdsRef.current.add(ytTrackId);
        const failedTrack = currentTrackRef.current;

        if (ytRetryCountRef.current < 2 && failedTrack?.songTitle) {
          ytRetryCountRef.current += 1;
          try {
            const alt = await upgradeTrackToFullAudio(
              { ...failedTrack, isFullSong: false, audioUrl: '', youtubeId: null },
              { excludeYoutubeIds: Array.from(failedYtIdsRef.current) }
            );
            if (!cancelled && alt && (alt.youtubeId || isPlayableAudioUrl(alt.audioUrl))) {
              shouldAutoPlayRef.current = true;
              const swapped = { ...alt, songTitle: failedTrack.songTitle, artistName: failedTrack.artistName || alt.artistName, artworkUrl: failedTrack.artworkUrl || alt.artworkUrl, albumArt: failedTrack.albumArt || alt.albumArt };
              setCurrentTrack(swapped);
              try { localStorage.setItem('pulsechat_app_music', JSON.stringify(swapped)); } catch {}
              return;
            }
          } catch {}
        }

        if (!cancelled && typeof playNextRef.current === 'function' && queueRef.current.length > 1) {
          playNextRef.current(true);
        }
      };

      const initOrLoadYt = async () => {
        try {
          const YT = await loadYouTubeIframeApi();
          if (cancelled || ytActiveIdRef.current !== ytTrackId) return;

          if (ytPlayerRef.current && ytReadyRef.current && typeof ytPlayerRef.current.loadVideoById === 'function') {
            ytPlayerRef.current.setVolume?.(isMutedRef.current ? 0 : Math.round(volumeRef.current * 100));
            if (wantAuto) {
              ytPlayerRef.current.loadVideoById(ytTrackId);
            } else {
              ytPlayerRef.current.cueVideoById(ytTrackId);
            }
            startYtProgressPolling();
            return;
          }

          if (!ytHostRef.current) return;
          ytHostRef.current.innerHTML = '';
          const mountNode = document.createElement('div');
          ytHostRef.current.appendChild(mountNode);
          ytReadyRef.current = false;

          ytPlayerRef.current = new YT.Player(mountNode, {
            width: '240',
            height: '135',
            videoId: ytTrackId,
            host: 'https://www.youtube-nocookie.com',
            playerVars: {
              autoplay: wantAuto ? 1 : 0,
              controls: 0,
              playsinline: 1,
              rel: 0,
              modestbranding: 1,
              origin: typeof window !== 'undefined' ? window.location.origin : undefined
            },
            events: {
              onReady: (ev) => {
                if (cancelled) return;
                ytReadyRef.current = true;
                try {
                  ev.target.setVolume(isMutedRef.current ? 0 : Math.round(volumeRef.current * 100));
                  const ytDur = Number(ev.target.getDuration?.() || 0);
                  if (ytDur > 0 && isFinite(ytDur)) setDuration(Math.floor(ytDur));
                  if (ytPlayingRef.current) ev.target.playVideo();
                } catch {}
                startYtProgressPolling();
              },
              onStateChange: (ev) => {
                if (cancelled) return;
                const state = ev.data;
                if (state === 1) {
                  ytRetryCountRef.current = 0;
                  ytPlayingRef.current = true;
                  setIsPlaying(true);
                  setIsDucked(false);
                  try {
                    const ytDur = Number(ev.target.getDuration?.() || 0);
                    if (ytDur > 0 && isFinite(ytDur)) setDuration(Math.floor(ytDur));
                  } catch {}
                } else if (state === 2) {
                  ytPlayingRef.current = false;
                  setIsPlaying(false);
                } else if (state === 0) {
                  ytPlayingRef.current = false;
                  setIsPlaying(false);
                  if (typeof playNextRef.current === 'function') {
                    playNextRef.current(true);
                  }
                }
              },
              onError: () => {
                handleYtErrorFallback();
              }
            }
          });
        } catch {
          if (!cancelled) {
            ytPlayingRef.current = false;
            setIsPlaying(false);
          }
        }
      };

      initOrLoadYt();

      return () => {
        cancelled = true;
        ytActiveIdRef.current = null;
        ytPlayingRef.current = false;
        if (ytProgressTimerRef.current) {
          clearInterval(ytProgressTimerRef.current);
          ytProgressTimerRef.current = null;
        }
      };
    }

    // Switching from YouTube track to native <audio> track: stop YouTube cleanly
    if (ytPlayerRef.current && ytReadyRef.current) {
      try { ytPlayerRef.current.stopVideo?.(); } catch {}
    }
    ytActiveIdRef.current = null;
    ytPlayingRef.current = false;

    // Resolve legacy non-playable stream if track lacks youtubeId
    if (!isPlayableAudioUrl(currentTrack.audioUrl)) {
      let cancelled = false;
      upgradeTrackToFullAudio(currentTrack).then(upgraded => {
        if (!cancelled && upgraded && (isPlayableAudioUrl(upgraded.audioUrl) || upgraded.youtubeId)) {
          const merged = { ...currentTrack, ...upgraded };
          setCurrentTrack(merged);
          try { localStorage.setItem('pulsechat_app_music', JSON.stringify(merged)); } catch {}
        }
      }).catch(() => {});
      setIsPlaying(false);
      return;
    }

    if (currentTrack.duration && Number(currentTrack.duration) > 0) {
      setDuration(Number(currentTrack.duration));
    }

    // Audio Disk Cache: Check if already cached in memory or device storage
    const cachedImmediate = currentTrack.audioUrl.startsWith('blob:')
      ? currentTrack.audioUrl
      : getSyncCachedAudioUrl(currentTrack.audioUrl);
    const audio = new Audio(cachedImmediate || currentTrack.audioUrl);
    audio.preload = 'metadata';
    audio.volume = isMuted ? 0 : volume;
    audio.loop = false;

    // Async cache check for remote HTTPS audio
    if (!cachedImmediate && !currentTrack.audioUrl.startsWith('blob:')) {
      getOrCacheAudioBlobUrl(currentTrack.audioUrl).then(blobUrl => {
        if (blobUrl && blobUrl !== currentTrack.audioUrl && audioRef.current === audio && audio.paused) {
          audio.src = blobUrl;
        }
      }).catch(() => {});
    }

    audio.addEventListener('loadedmetadata', () => {
      if (audio.duration && !isNaN(audio.duration)) {
        setDuration(audio.duration);
      }
    });

    let lastSecondStamp = -1;
    const handleTimeUpdate = () => {
      const curSec = Math.floor(audio.currentTime);
      if (curSec !== lastSecondStamp && !audio.paused) {
        lastSecondStamp = curSec;
        setProgress(curSec);
        if (audio.duration && !isNaN(audio.duration)) {
          setDuration(audio.duration);
        }

        const isUserPro = Boolean(userRef.current?.isPro && (!userRef.current?.proExpiresAt || new Date(userRef.current.proExpiresAt) > new Date()));
        if (!isUserPro) {
          const today = new Date().toISOString().slice(0, 10);
          const bonus = Number(localStorage.getItem(`pulsechat_music_bonus_sec_${today}`)) || 0;
          const currentListened = (Number(localStorage.getItem(`pulsechat_music_listened_sec_${today}`)) || 0) + 1;
          localStorage.setItem(`pulsechat_music_listened_sec_${today}`, currentListened);
          setDailyListenedSec(currentListened);

          const maxAllowed = 1800 + bonus;
          if (currentListened >= maxAllowed) {
            audio.pause();
            setIsPlaying(false);
            setShowMusicLimitModal(true);
          }
        }
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);

    audio.addEventListener('play', () => {
      setIsPlaying(true);
      setIsDucked(false);
    });

    audio.addEventListener('pause', () => {
      setIsPlaying(false);
    });

    audio.addEventListener('ended', () => {
      setIsPlaying(false);
      if (typeof playNextRef.current === 'function') {
        playNextRef.current(true);
      }
    });

    audioRef.current = audio;

    if (shouldAutoPlayRef.current) {
      shouldAutoPlayRef.current = false;
      audio.play().catch(e => {
        console.warn('App music autoplay prevented:', e);
      });
    }

    return () => {
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
      } catch (e) {}
    };
  }, [currentTrack?.audioUrl, currentTrack?.youtubeId, sendYtCommand]);

  // Check if daily listening limit is reached
  const checkDailyLimit = useCallback(() => {
    const isUserPro = Boolean(userRef.current?.isPro && (!userRef.current?.proExpiresAt || new Date(userRef.current.proExpiresAt) > new Date()));
    if (isUserPro) return true;
    const today = new Date().toISOString().slice(0, 10);
    const bonus = Number(localStorage.getItem(`pulsechat_music_bonus_sec_${today}`)) || 0;
    const currentListened = Number(localStorage.getItem(`pulsechat_music_listened_sec_${today}`)) || 0;
    const maxAllowed = 1800 + bonus;
    if (currentListened >= maxAllowed) {
      setShowMusicLimitModal(true);
      return false;
    }
    return true;
  }, []);

  const handleExtendMusicListening = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    const prevBonus = Number(localStorage.getItem(`pulsechat_music_bonus_sec_${today}`)) || 0;
    const newBonus = prevBonus + 300; // +5 minutes (300 seconds)
    localStorage.setItem(`pulsechat_music_bonus_sec_${today}`, newBonus);
    setBonusListeningSec(newBonus);
    setShowMusicLimitModal(false);
    setTimeout(() => {
      if (ytActiveIdRef.current) {
        ytPlayingRef.current = true;
        sendYtCommand('playVideo');
        setIsPlaying(true);
      } else if (audioRef.current) {
        audioRef.current.play().catch(() => {});
      }
    }, 150);
  }, [sendYtCommand]);

  // Sync volume & mute
  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
    if (ytActiveIdRef.current) {
      sendYtCommand('setVolume', [isMuted ? 0 : Math.round(volume * 100)]);
    }
  }, [volume, isMuted, sendYtCommand]);

  // Helper to commit a normalized track to player & start playback
  const commitActiveTrack = useCallback((normalizedTrack, noteText = '', { preferFullSong = false } = {}) => {
    if (!normalizedTrack) return;
    if (!checkDailyLimit()) return;

    failedYtIdsRef.current.clear();
    ytRetryCountRef.current = 0;

    const mySeq = ++upgradeSeqRef.current;

    const finalizeCommit = (targetTrack) => {
      const isSameTrack = Boolean(
        (currentTrack?.audioUrl && targetTrack.audioUrl && currentTrack.audioUrl === targetTrack.audioUrl) ||
        (currentTrack?.youtubeId && targetTrack.youtubeId && currentTrack.youtubeId === targetTrack.youtubeId)
      );
      shouldAutoPlayRef.current = !isSameTrack;

      setCurrentTrack(targetTrack);
      setMusicNoteText(noteText);
      setProgress(0);
      try {
        localStorage.setItem('pulsechat_app_music', JSON.stringify(targetTrack));
        localStorage.setItem('pulsechat_app_music_note_text', noteText);
      } catch {}

      if (isSameTrack) {
        if (ytActiveIdRef.current) {
          ytPlayingRef.current = true;
          sendYtCommand('seekTo', [0, true]);
          sendYtCommand('playVideo');
          setIsPlaying(true);
        } else if (audioRef.current) {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(e => console.warn('App music replay failed:', e));
        }
      }
    };

    // If Pulse Music is asked to play a 30s preview track, automatically resolve its full-length version first
    if (preferFullSong && normalizedTrack.isFullSong === false && normalizedTrack.sourceType !== 'local') {
      upgradeTrackToFullAudio(normalizedTrack)
        .then((upgraded) => {
          if (mySeq !== upgradeSeqRef.current) return;
          if (upgraded && (upgraded.youtubeId || isPlayableAudioUrl(upgraded.audioUrl))) {
            finalizeCommit({
              ...upgraded,
              songTitle: normalizedTrack.songTitle || upgraded.songTitle,
              artistName: normalizedTrack.artistName || upgraded.artistName,
              artworkUrl: normalizedTrack.artworkUrl || upgraded.artworkUrl,
              albumArt: normalizedTrack.albumArt || upgraded.albumArt
            });
          } else {
            finalizeCommit(normalizedTrack);
          }
        })
        .catch(() => {
          if (mySeq === upgradeSeqRef.current) finalizeCommit(normalizedTrack);
        });
      return;
    }

    finalizeCommit(normalizedTrack);
  }, [checkDailyLimit, currentTrack?.audioUrl, currentTrack?.youtubeId, sendYtCommand]);

  // Play track (optionally loading an entire list into the queue so Next/Prev work immediately)
  const playTrack = useCallback((track, noteText = '', queueTracks = null, options = {}) => {
    const normalized = normalizeMusicTrack(track);
    if (!normalized) return;
    if (!checkDailyLimit()) return;

    if (Array.isArray(queueTracks) && queueTracks.length > 0) {
      const cleanList = queueTracks.map(normalizeMusicTrack).filter(Boolean);
      const matchIdx = cleanList.findIndex(
        t => (normalized.trackId && t.trackId === normalized.trackId) ||
             (normalized.youtubeId && t.youtubeId === normalized.youtubeId) ||
             (normalized.audioUrl && t.audioUrl === normalized.audioUrl)
      );
      const finalList = matchIdx >= 0 ? cleanList : [normalized, ...cleanList];
      const targetIdx = matchIdx >= 0 ? matchIdx : 0;
      setQueue(finalList);
      setCurrentIndex(targetIdx);
      queueRef.current = finalList;
      currentIndexRef.current = targetIdx;
    } else {
      const existing = queueRef.current;
      const foundIdx = existing.findIndex(
        t => t.trackId === normalized.trackId || t.audioUrl === normalized.audioUrl
      );
      if (foundIdx >= 0) {
        setCurrentIndex(foundIdx);
        currentIndexRef.current = foundIdx;
      } else {
        const nextList = [...existing, normalized];
        const nextIdx = nextList.length - 1;
        setQueue(nextList);
        setCurrentIndex(nextIdx);
        queueRef.current = nextList;
        currentIndexRef.current = nextIdx;
      }
    }

    commitActiveTrack(normalized, noteText, options);
  }, [checkDailyLimit, commitActiveTrack]);

  const restartActivePlayback = useCallback(() => {
    if (ytActiveIdRef.current) {
      ytPlayingRef.current = true;
      sendYtCommand('seekTo', [0, true]);
      sendYtCommand('playVideo');
      setProgress(0);
      setIsPlaying(true);
      return true;
    }
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      setProgress(0);
      audioRef.current.play().catch(() => {});
      return true;
    }
    return false;
  }, [sendYtCommand]);

  const playNext = useCallback((fromAutoEnd = false) => {
    if (!checkDailyLimit()) return;
    const list = queueRef.current;
    const mode = repeatModeRef.current;

    if (fromAutoEnd && mode === 'one') {
      restartActivePlayback();
      return;
    }

    if (!Array.isArray(list) || list.length === 0) {
      if (fromAutoEnd && mode === 'all') {
        restartActivePlayback();
      }
      return;
    }

    if (list.length === 1) {
      if (!fromAutoEnd || mode !== 'off') {
        restartActivePlayback();
      }
      return;
    }

    let nextIdx;
    if (shuffleRef.current) {
      const candidates = list.map((_, i) => i).filter(i => i !== currentIndexRef.current);
      nextIdx = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
    } else {
      nextIdx = currentIndexRef.current + 1;
      if (nextIdx >= list.length) {
        if (fromAutoEnd && mode === 'off') return;
        nextIdx = 0;
      }
    }

    const nextTrack = list[nextIdx];
    if (!nextTrack) return;
    setCurrentIndex(nextIdx);
    currentIndexRef.current = nextIdx;
    commitActiveTrack(nextTrack, '', { preferFullSong: true });
  }, [checkDailyLimit, commitActiveTrack, restartActivePlayback]);

  const playPrevious = useCallback(() => {
    if (!checkDailyLimit()) return;
    if (ytActiveIdRef.current) {
      const curTime = Number(ytPlayerRef.current?.getCurrentTime?.() || 0);
      if (curTime > 3) {
        restartActivePlayback();
        return;
      }
    } else if (audioRef.current && audioRef.current.currentTime > 3) {
      restartActivePlayback();
      return;
    }

    const list = queueRef.current;
    if (!Array.isArray(list) || list.length === 0) {
      restartActivePlayback();
      return;
    }

    let prevIdx = currentIndexRef.current - 1;
    if (prevIdx < 0) prevIdx = list.length - 1;
    const prevTrack = list[prevIdx];
    if (!prevTrack) return;
    setCurrentIndex(prevIdx);
    currentIndexRef.current = prevIdx;
    commitActiveTrack(prevTrack, '', { preferFullSong: true });
  }, [checkDailyLimit, commitActiveTrack, restartActivePlayback]);

  useEffect(() => {
    playNextRef.current = playNext;
    playPreviousRef.current = playPrevious;
  }, [playNext, playPrevious]);

  const playFromQueueIndex = useCallback((idx) => {
    const list = queueRef.current;
    if (!Array.isArray(list) || idx < 0 || idx >= list.length) return;
    const target = list[idx];
    setCurrentIndex(idx);
    currentIndexRef.current = idx;
    commitActiveTrack(target, '', { preferFullSong: true });
  }, [commitActiveTrack]);

  const addToQueue = useCallback((track) => {
    const normalized = normalizeMusicTrack(track);
    if (!normalized) return;
    setQueue(prev => {
      const exists = prev.some(t => t.trackId === normalized.trackId || t.audioUrl === normalized.audioUrl);
      if (exists) return prev;
      const next = [...prev, normalized];
      queueRef.current = next;
      return next;
    });
    if (!currentTrack) {
      commitActiveTrack(normalized, '');
    }
  }, [currentTrack, commitActiveTrack]);

  const playNextInQueue = useCallback((track) => {
    const normalized = normalizeMusicTrack(track);
    if (!normalized) return;
    setQueue(prev => {
      const filtered = prev.filter(t => t.trackId !== normalized.trackId && t.audioUrl !== normalized.audioUrl);
      const insertAt = Math.min(filtered.length, Math.max(0, currentIndexRef.current + 1));
      const next = [
        ...filtered.slice(0, insertAt),
        normalized,
        ...filtered.slice(insertAt)
      ];
      queueRef.current = next;
      return next;
    });
  }, []);

  const removeFromQueue = useCallback((indexToRemove) => {
    setQueue(prev => {
      if (indexToRemove < 0 || indexToRemove >= prev.length) return prev;
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      queueRef.current = next;
      if (indexToRemove < currentIndexRef.current) {
        const nextIdx = Math.max(0, currentIndexRef.current - 1);
        setCurrentIndex(nextIdx);
        currentIndexRef.current = nextIdx;
      } else if (indexToRemove === currentIndexRef.current && next.length > 0) {
        const nextIdx = Math.min(indexToRemove, next.length - 1);
        setCurrentIndex(nextIdx);
        currentIndexRef.current = nextIdx;
      }
      return next;
    });
  }, []);

  const clearQueue = useCallback(() => {
    const keepCurrent = currentTrack ? [currentTrack] : [];
    setQueue(keepCurrent);
    queueRef.current = keepCurrent;
    setCurrentIndex(0);
    currentIndexRef.current = 0;
  }, [currentTrack]);

  const toggleShuffle = useCallback(() => {
    setShuffle(prev => !prev);
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode(prev => (prev === 'all' ? 'one' : prev === 'one' ? 'off' : 'all'));
  }, []);

  const isTrackLiked = useCallback((track) => {
    if (!track) return false;
    return likedTracks.some(t => t.trackId === track.trackId || (track.audioUrl && t.audioUrl === track.audioUrl));
  }, [likedTracks]);

  const toggleLikeTrack = useCallback((track) => {
    const normalized = normalizeMusicTrack(track);
    if (!normalized) return false;
    let nowLiked = false;
    setLikedTracks(prev => {
      const exists = prev.some(t => t.trackId === normalized.trackId || t.audioUrl === normalized.audioUrl);
      if (exists) {
        nowLiked = false;
        return prev.filter(t => t.trackId !== normalized.trackId && t.audioUrl !== normalized.audioUrl);
      }
      nowLiked = true;
      return [normalized, ...prev];
    });
    return nowLiked;
  }, []);

  const createPlaylist = useCallback((rawName) => {
    const cleanName = String(rawName || '').trim();
    if (!cleanName) return null;
    const newPl = {
      id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 48),
      tracks: [],
      createdAt: new Date().toISOString()
    };
    setPlaylists(prev => [newPl, ...prev]);
    return newPl;
  }, []);

  const renamePlaylist = useCallback((playlistId, rawName) => {
    const cleanName = String(rawName || '').trim();
    if (!cleanName || !playlistId) return;
    setPlaylists(prev => prev.map(pl => pl.id === playlistId ? { ...pl, name: cleanName.slice(0, 48) } : pl));
  }, []);

  const deletePlaylist = useCallback((playlistId) => {
    if (!playlistId) return;
    setPlaylists(prev => prev.filter(pl => pl.id !== playlistId));
  }, []);

  const addTrackToPlaylist = useCallback((playlistId, track) => {
    const normalized = normalizeMusicTrack(track);
    if (!playlistId || !normalized) return false;
    let added = false;
    setPlaylists(prev => prev.map(pl => {
      if (pl.id !== playlistId) return pl;
      const tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
      const exists = tracks.some(t => t.trackId === normalized.trackId || t.audioUrl === normalized.audioUrl);
      if (exists) return pl;
      added = true;
      return { ...pl, tracks: [...tracks, normalized] };
    }));
    return added;
  }, []);

  const removeTrackFromPlaylist = useCallback((playlistId, trackIdOrUrl) => {
    if (!playlistId || !trackIdOrUrl) return;
    setPlaylists(prev => prev.map(pl => {
      if (pl.id !== playlistId) return pl;
      return {
        ...pl,
        tracks: (pl.tracks || []).filter(t => t.trackId !== trackIdOrUrl && t.audioUrl !== trackIdOrUrl)
      };
    }));
  }, []);

  const playPlaylist = useCallback((tracks, startIndex = 0) => {
    const cleanList = Array.isArray(tracks) ? tracks.map(normalizeMusicTrack).filter(Boolean) : [];
    if (cleanList.length === 0) return;
    const safeIdx = Math.max(0, Math.min(startIndex, cleanList.length - 1));
    playTrack(cleanList[safeIdx], '', cleanList, { preferFullSong: true });
  }, [playTrack]);

  const pauseTrack = useCallback(() => {
    wasPlayingBeforeInterruptionRef.current = false;
    if (ytActiveIdRef.current) {
      ytPlayingRef.current = false;
      sendYtCommand('pauseVideo');
      setIsPlaying(false);
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }, [sendYtCommand]);

  const resumeTrack = useCallback(() => {
    if (!checkDailyLimit()) return;
    if (ytActiveIdRef.current) {
      ytPlayingRef.current = true;
      sendYtCommand('playVideo');
      setIsPlaying(true);
      setIsDucked(false);
      return;
    }
    if (audioRef.current) {
      audioRef.current.play().catch(e => {
        console.warn('App music resume failed:', e);
      });
    }
  }, [checkDailyLimit, sendYtCommand]);

  const togglePlayPause = useCallback(() => {
    if (!audioRef.current && !ytActiveIdRef.current) return;
    if (isPlaying) {
      pauseTrack();
    } else {
      resumeTrack();
    }
  }, [isPlaying, pauseTrack, resumeTrack]);

  const seek = useCallback((timeInSeconds) => {
    if (isNaN(timeInSeconds)) return;
    if (ytActiveIdRef.current) {
      sendYtCommand('seekTo', [Math.max(0, Number(timeInSeconds)), true]);
      setProgress(Math.max(0, Number(timeInSeconds)));
      return;
    }
    if (audioRef.current) {
      audioRef.current.currentTime = timeInSeconds;
      setProgress(timeInSeconds);
    }
  }, [sendYtCommand]);

  const setVolume = useCallback((newVol) => {
    const clamped = Math.max(0, Math.min(1, newVol));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    localStorage.setItem('pulsechat_app_music_volume', clamped.toString());
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : clamped;
    }
    if (ytActiveIdRef.current) {
      sendYtCommand('setVolume', [isMuted ? 0 : Math.round(clamped * 100)]);
    }
  }, [isMuted, sendYtCommand]);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev;
      isMutedRef.current = next;
      localStorage.setItem('pulsechat_app_music_muted', String(next));
      if (audioRef.current) {
        audioRef.current.volume = next ? 0 : volume;
      }
      if (ytActiveIdRef.current) {
        sendYtCommand('setVolume', [next ? 0 : Math.round(volume * 100)]);
      }
      return next;
    });
  }, [volume, sendYtCommand]);

  const clearTrack = useCallback(() => {
    destroyYtPlayer();
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current.src = '';
        audioRef.current = null;
      } catch (e) {}
    }
    setCurrentTrack(null);
    setMusicNoteText('');
    setIsPlaying(false);
    setIsDucked(false);
    setIsFullPlayerOpen(false);
    wasPlayingBeforeInterruptionRef.current = false;
    localStorage.removeItem('pulsechat_app_music');
    localStorage.removeItem('pulsechat_app_music_note_text');
  }, [destroyYtPlayer]);

  // Lock-screen & system MediaSession controls when App Music is active
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!currentTrack) {
      try {
        navigator.mediaSession.playbackState = 'none';
        ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto'].forEach((act) => {
          try { navigator.mediaSession.setActionHandler(act, null); } catch (_) {}
        });
      } catch (_) {}
      return;
    }

    try {
      if (typeof window !== 'undefined' && 'MediaMetadata' in window) {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: currentTrack.songTitle || 'PulseChat Music',
          artist: currentTrack.artistName || 'PulseChat Audio',
          album: 'Pulse Music',
          artwork: currentTrack.artworkUrl
            ? [{ src: currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
            : [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }]
        });
      }
      navigator.mediaSession.playbackState = isPlaying && !isDucked ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => resumeTrack());
      navigator.mediaSession.setActionHandler('pause', () => pauseTrack());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPreviousRef.current?.());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current?.(false));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details?.seekTime === 'number') seek(details.seekTime);
      });
    } catch (_) {}

    return () => {
      try {
        ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto'].forEach((act) => {
          try { navigator.mediaSession.setActionHandler(act, null); } catch (_) {}
        });
      } catch (_) {}
    };
  }, [currentTrack, isPlaying, isDucked, resumeTrack, pauseTrack, seek]);

  // Save as User's Instagram-style Music Note (Sync to backend profile, NO background autoplay)
  const saveMusicNote = useCallback(async (song, noteText = '', noteTheme = 'default') => {
    const trimmedText = (noteText || '').trim();
    const chosenTheme = noteTheme || song?.theme || 'default';
    setMusicNoteText(trimmedText);
    localStorage.setItem('pulsechat_app_music_note_text', trimmedText);

    // Optimistically update local profile and trigger immediate UI sync
    const optimisticNote = (song || trimmedText) ? {
      songTitle: song?.songTitle || '',
      artistName: song?.artistName || '',
      audioUrl: song?.audioUrl || '',
      artworkUrl: song?.artworkUrl || song?.albumArt || '',
      duration: Number(song?.duration) || 0,
      startTime: Number(song?.startTime) || 0,
      snippetDuration: Number(song?.snippetDuration) || 30,
      noteText: trimmedText,
      theme: chosenTheme,
      likes: [], // Reset likes to empty array so users can like the new vibe note freshly
      updatedAt: new Date().toISOString()
    } : null;

    if (updateUserProfile) {
      updateUserProfile(current => ({ ...current, musicNote: optimisticNote }));
    }
    const myTargetId = user?.id || user?._id;
    window.dispatchEvent(new CustomEvent('pulsechat_music_note_updated', { detail: { musicNote: optimisticNote } }));
    window.dispatchEvent(new CustomEvent('pulsechat_music_note_liked', { detail: { targetUserId: myTargetId, likes: [] } }));
    window.dispatchEvent(new CustomEvent('pulsechat_vibes_updated'));

    if (token) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/users/music-note`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ song, noteText: trimmedText, theme: chosenTheme })
        });
        const data = await res.json();
        if (data.success) {
          const finalNote = data.musicNote !== undefined ? data.musicNote : optimisticNote;
          if (updateUserProfile) {
            updateUserProfile(current => ({ ...current, musicNote: finalNote }));
          }
          window.dispatchEvent(new CustomEvent('pulsechat_music_note_updated', { detail: { musicNote: finalNote } }));
          window.dispatchEvent(new CustomEvent('pulsechat_music_note_liked', { detail: { targetUserId: myTargetId, likes: [] } }));
          window.dispatchEvent(new CustomEvent('pulsechat_vibes_updated'));
        }
      } catch (e) {
        console.warn('Failed to sync music note to server:', e);
      }
    }
  }, [token, updateUserProfile, user?.id, user?._id]);

  const deleteMusicNote = useCallback(async () => {
    setMusicNoteText('');
    localStorage.removeItem('pulsechat_app_music_note_text');

    // Optimistically clear local profile and trigger immediate UI sync
    if (updateUserProfile) {
      updateUserProfile(current => ({ ...current, musicNote: null }));
    }
    const myTargetId = user?.id || user?._id;
    window.dispatchEvent(new CustomEvent('pulsechat_music_note_updated', { detail: { musicNote: null } }));
    window.dispatchEvent(new CustomEvent('pulsechat_music_note_liked', { detail: { targetUserId: myTargetId, likes: [] } }));
    window.dispatchEvent(new CustomEvent('pulsechat_vibes_updated'));

    if (token) {
      try {
        await fetch(`${BACKEND_URL}/api/users/music-note`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ song: null, noteText: '' })
        });
      } catch (e) {
        console.warn('Failed to delete music note on server:', e);
      }
    }
  }, [token, updateUserProfile, user?.id, user?._id]);

  // Audio Priority & Coordination:
  // Auto-pause App music when chat music plays, and auto-resume right when chat music stops!
  useEffect(() => {
    const handleChatMusicEvent = (e) => {
      const isChatPlaying = Boolean(e?.detail?.isPlaying);

      if (isChatPlaying) {
        // Chat music started playing
        if (ytActiveIdRef.current && ytPlayingRef.current) {
          wasPlayingBeforeInterruptionRef.current = true;
          ytPlayingRef.current = false;
          sendYtCommand('pauseVideo');
          setIsPlaying(false);
          setIsDucked(true);
        } else if (audioRef.current && !audioRef.current.paused) {
          wasPlayingBeforeInterruptionRef.current = true;
          audioRef.current.pause();
          setIsDucked(true);
        }
      } else {
        // Chat music stopped or finished
        if (wasPlayingBeforeInterruptionRef.current) {
          wasPlayingBeforeInterruptionRef.current = false;
          setIsDucked(false);
          if (ytActiveIdRef.current) {
            ytPlayingRef.current = true;
            sendYtCommand('playVideo');
            setIsPlaying(true);
          } else if (audioRef.current) {
            audioRef.current.play().catch(err => {
              console.warn('Auto-resuming app music after chat:', err);
            });
          }
        } else {
          setIsDucked(false);
        }
      }
    };

    window.addEventListener('pulsechat_chat_music_playing', handleChatMusicEvent);
    return () => {
      window.removeEventListener('pulsechat_chat_music_playing', handleChatMusicEvent);
    };
  }, []);

  // Listen to live socket update if someone changes their music note
  useEffect(() => {
    if (!socket) return;
    const handleSocketNote = (data) => {
      const isMe = data?.userId === user?.id ||
        (user?._id && String(data?.userId) === String(user._id)) ||
        (data?.username && data?.username === user?.username);

      if (isMe) {
        const updatedNote = data.musicNote || null;
        if (updateUserProfile) {
          updateUserProfile(current => ({ ...current, musicNote: updatedNote }));
        }
        setMusicNoteText(updatedNote?.noteText || '');
        window.dispatchEvent(new CustomEvent('pulsechat_music_note_updated', { detail: { musicNote: updatedNote } }));
        window.dispatchEvent(new CustomEvent('pulsechat_vibes_updated'));
      }
    };
    socket.on('user_music_note_updated', handleSocketNote);
    return () => {
      socket.off('user_music_note_updated', handleSocketNote);
    };
  }, [socket, user?.id, user?._id, user?.username, updateUserProfile]);

  const openMusicPicker = useCallback((initialTab = 'discover') => {
    setPickerInitialTab(initialTab || 'discover');
    setIsPickerOpen(true);
  }, []);

  const closeMusicPicker = useCallback(() => {
    setIsPickerOpen(false);
  }, []);

  const stableValue = React.useMemo(() => ({
    currentTrack,
    musicNoteText,
    isPlaying,
    isDucked,
    isMuted,
    volume,
    queue,
    currentIndex,
    shuffle,
    repeatMode,
    likedTracks,
    playlists,
    bonusListeningSec,
    dailyLimitSec: 1800 + bonusListeningSec,
    isDailyLimitReached: !user?.isPro && dailyListenedSec >= (1800 + bonusListeningSec),
    isPickerOpen,
    pickerInitialTab,
    isFullPlayerOpen,
    openMusicPicker,
    closeMusicPicker,
    openFullPlayer: () => setIsFullPlayerOpen(true),
    closeFullPlayer: () => setIsFullPlayerOpen(false),
    playTrack,
    pauseTrack,
    resumeTrack,
    togglePlayPause,
    playNext,
    playPrevious,
    playFromQueueIndex,
    addToQueue,
    playNextInQueue,
    removeFromQueue,
    clearQueue,
    toggleShuffle,
    cycleRepeatMode,
    isTrackLiked,
    toggleLikeTrack,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    playPlaylist,
    seek,
    setVolume,
    toggleMute,
    clearTrack,
    saveMusicNote,
    deleteMusicNote,
    openMusicLimitModal: () => setShowMusicLimitModal(true)
  }), [
    currentTrack,
    musicNoteText,
    isPlaying,
    isDucked,
    isMuted,
    volume,
    queue,
    currentIndex,
    shuffle,
    repeatMode,
    likedTracks,
    playlists,
    bonusListeningSec,
    user?.isPro,
    dailyListenedSec >= (1800 + bonusListeningSec),
    isPickerOpen,
    pickerInitialTab,
    isFullPlayerOpen,
    openMusicPicker,
    closeMusicPicker,
    playTrack,
    pauseTrack,
    resumeTrack,
    togglePlayPause,
    playNext,
    playPrevious,
    playFromQueueIndex,
    addToQueue,
    playNextInQueue,
    removeFromQueue,
    clearQueue,
    toggleShuffle,
    cycleRepeatMode,
    isTrackLiked,
    toggleLikeTrack,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    playPlaylist,
    seek,
    setVolume,
    toggleMute,
    clearTrack,
    saveMusicNote,
    deleteMusicNote
  ]);

  const progressValue = React.useMemo(() => ({
    progress,
    duration,
    dailyListenedSec
  }), [progress, duration, dailyListenedSec]);

  return (
    <AppMusicContext.Provider value={stableValue}>
      <AppMusicProgressContext.Provider value={progressValue}>
        {children}
        {/* Persistent YT.Player host kept inside viewport (>200px) so Chrome/Android WebView never suspends background embeds */}
        <div
          ref={ytHostRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            right: '0',
            bottom: '0',
            width: '240px',
            height: '135px',
            opacity: 0.001,
            pointerEvents: 'none',
            zIndex: -1,
            overflow: 'hidden'
          }}
        />
        {showMusicLimitModal && (
          <SparksFeaturePromptModal
            isOpen={showMusicLimitModal}
            onClose={() => setShowMusicLimitModal(false)}
            featureKey="music_boost_5m"
            featureName="5-Min Music Listening Boost"
            sparksCost={10}
            icon="🎵"
            description="Free users get 30 minutes of music daily. Unlock 5 more minutes with 10 Sparks ⚡, or upgrade to Pulse Pro for unlimited listening!"
            onSuccess={handleExtendMusicListening}
            onOpenProModal={() => {
              setShowMusicLimitModal(false);
              setShowPulseProModal(true);
            }}
          />
        )}
        {showPulseProModal && (
          <React.Suspense fallback={<ModalLoadingFallback />}><PulseProModal onClose={() => setShowPulseProModal(false)} initialTab="pro" /></React.Suspense>
        )}
      </AppMusicProgressContext.Provider>
    </AppMusicContext.Provider>
  );
}

export function useAppMusic() {
  const context = useContext(AppMusicContext);
  if (!context) {
    throw new Error('useAppMusic must be used within an AppMusicProvider');
  }
  return context;
}

export function useAppMusicProgress() {
  return useContext(AppMusicProgressContext);
}
