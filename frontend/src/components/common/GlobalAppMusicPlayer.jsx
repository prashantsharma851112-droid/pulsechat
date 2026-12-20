import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppMusic, useAppMusicProgress } from '../../context/AppMusicContext';
import { useBackHandler } from '../../utils/backNavigation';
import { lazyWithRetry } from '../../utils/lazyRetry';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  FolderPlus,
  ListMusic,
  Volume2,
  VolumeX,
  X,
  Music,
  Disc,
  Maximize2,
  Minimize2,
  ChevronDown,
  Expand,
  Plus,
  Check
} from 'lucide-react';

const SpotifyMusicModal = lazyWithRetry(() => import('./SpotifyMusicModal'));

const GlobalAppMusicPlayer = React.memo(function GlobalAppMusicPlayer() {
  const {
    currentTrack,
    musicNoteText,
    isPlaying,
    isDucked,
    isMuted,
    shuffle,
    repeatMode,
    playlists,
    isPickerOpen,
    isFullPlayerOpen,
    openFullPlayer,
    closeFullPlayer,
    togglePlayPause,
    playNext,
    playPrevious,
    toggleShuffle,
    cycleRepeatMode,
    isTrackLiked,
    toggleLikeTrack,
    createPlaylist,
    addTrackToPlaylist,
    toggleMute,
    clearTrack,
    openMusicPicker,
    seek
  } = useAppMusic();
  const { progress, duration } = useAppMusicProgress();
  const [showAddToPlSheet, setShowAddToPlSheet] = useState(false);
  const [quickPlName, setQuickPlName] = useState('');

  useBackHandler(() => {
    if (showAddToPlSheet) {
      setShowAddToPlSheet(false);
      return;
    }
    closeFullPlayer();
  }, isFullPlayerOpen);

  // Hide / Minimize State
  const [isMinimized, setIsMinimized] = useState(() => {
    try {
      return localStorage.getItem('pulsechat_music_player_minimized') === 'true';
    } catch (e) {
      return false;
    }
  });

  // Width / Size State (Resizable from 240px to 520px)
  const [cardWidth, setCardWidth] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_music_player_width');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 240 && val <= 520) return val;
      }
    } catch (e) {}
    return 360;
  });

  // Drag Position State
  const [position, setPosition] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_music_player_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return parsed;
        }
      }
    } catch (e) {}
    return null; // Will calculate viewport bottom-center on mount
  });

  const cardRef = useRef(null);
  const miniRef = useRef(null);
  const dragStartRef = useRef(null);
  const resizeStartRef = useRef(null);
  const hasMovedRef = useRef(false);

  // Sync minimize state
  const handleToggleMinimize = (e) => {
    e && e.stopPropagation();
    setIsMinimized(prev => {
      const next = !prev;
      try {
        localStorage.setItem('pulsechat_music_player_minimized', String(next));
      } catch (err) {}
      return next;
    });
  };

  // Quick cycle sizes: 260px (Compact) -> 360px (Standard) -> 450px (Wide)
  const handleCycleSize = (e) => {
    e && e.stopPropagation();
    setCardWidth(prev => {
      let next;
      if (prev < 300) next = 360;
      else if (prev < 400) next = 460;
      else next = 260;

      const maxAllowed = Math.min(window.innerWidth - 24, 520);
      next = Math.min(next, maxAllowed);
      try {
        localStorage.setItem('pulsechat_music_player_width', String(next));
      } catch (err) {}
      return next;
    });
  };

  // Clamped position calculation
  const getClampedPos = useCallback((x, y, w, h) => {
    const maxX = Math.max(10, window.innerWidth - w - 10);
    const maxY = Math.max(10, window.innerHeight - h - 10);
    return {
      x: Math.min(Math.max(10, x), maxX),
      y: Math.min(Math.max(10, y), maxY)
    };
  }, []);

  // Initialize or readjust position on window resize
  useEffect(() => {
    const handleResize = () => {
      setPosition(prev => {
        const curWidth = isMinimized ? 52 : cardWidth;
        const curHeight = isMinimized ? 52 : 78;
        if (!prev) {
          const initX = Math.max(10, (window.innerWidth - curWidth) / 2);
          const initY = Math.max(10, window.innerHeight - curHeight - 20);
          return { x: initX, y: initY };
        }
        return getClampedPos(prev.x, prev.y, curWidth, curHeight);
      });
    };

    if (!position) {
      handleResize();
    }

    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, [cardWidth, isMinimized, getClampedPos, position]);

  // Hand Drag Handling (Touch and Mouse)
  const handleStartDrag = (e) => {
    // Don't drag if tapping interactive controls
    if (e.target.closest('button, input, [data-no-drag="true"], .progress-bar-seek')) {
      return;
    }

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const currentX = position ? position.x : (window.innerWidth - cardWidth) / 2;
    const currentY = position ? position.y : window.innerHeight - 80;

    hasMovedRef.current = false;
    dragStartRef.current = {
      startX: clientX,
      startY: clientY,
      posX: currentX,
      posY: currentY,
      hasMoved: false
    };

    const handlePointerMove = (moveEvt) => {
      if (!dragStartRef.current) return;
      const moveX = moveEvt.touches ? moveEvt.touches[0].clientX : moveEvt.clientX;
      const moveY = moveEvt.touches ? moveEvt.touches[0].clientY : moveEvt.clientY;

      const dx = moveX - dragStartRef.current.startX;
      const dy = moveY - dragStartRef.current.startY;

      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragStartRef.current.hasMoved = true;
        hasMovedRef.current = true;
      }

      const curWidth = isMinimized ? 52 : cardWidth;
      const curHeight = isMinimized ? 52 : 78;

      const targetX = dragStartRef.current.posX + dx;
      const targetY = dragStartRef.current.posY + dy;

      const clamped = getClampedPos(targetX, targetY, curWidth, curHeight);
      setPosition(clamped);
    };

    const handlePointerEnd = () => {
      const didMove = dragStartRef.current?.hasMoved;
      if (didMove) {
        setPosition(prev => {
          if (prev) {
            try {
              localStorage.setItem('pulsechat_music_player_pos', JSON.stringify(prev));
            } catch (err) {}
          }
          return prev;
        });
        setTimeout(() => {
          hasMovedRef.current = false;
        }, 120);
      } else {
        hasMovedRef.current = false;
      }
      dragStartRef.current = null;
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerEnd);
      window.removeEventListener('touchmove', handlePointerMove);
      window.removeEventListener('touchend', handlePointerEnd);
    };

    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerEnd);
    window.addEventListener('touchmove', handlePointerMove, { passive: false });
    window.addEventListener('touchend', handlePointerEnd);
  };

  // Hand Resize Handling (Dragging corner handle to make card smaller or larger)
  const handleStartResize = (e) => {
    e.stopPropagation();
    e.preventDefault();

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    resizeStartRef.current = {
      startX: clientX,
      startWidth: cardWidth
    };

    const handleResizeMove = (moveEvt) => {
      if (!resizeStartRef.current) return;
      const moveX = moveEvt.touches ? moveEvt.touches[0].clientX : moveEvt.clientX;
      const dx = moveX - resizeStartRef.current.startX;

      const maxW = Math.min(window.innerWidth - 24, 520);
      const newWidth = Math.max(240, Math.min(maxW, resizeStartRef.current.startWidth + dx));

      setCardWidth(newWidth);

      // Re-clamp position so resize doesn't push offscreen
      setPosition(prev => {
        if (!prev) return prev;
        return getClampedPos(prev.x, prev.y, newWidth, 78);
      });
    };

    const handleResizeEnd = () => {
      setCardWidth(prev => {
        try {
          localStorage.setItem('pulsechat_music_player_width', String(prev));
        } catch (err) {}
        return prev;
      });
      resizeStartRef.current = null;
      window.removeEventListener('mousemove', handleResizeMove);
      window.removeEventListener('mouseup', handleResizeEnd);
      window.removeEventListener('touchmove', handleResizeMove);
      window.removeEventListener('touchend', handleResizeEnd);
    };

    window.addEventListener('mousemove', handleResizeMove);
    window.addEventListener('mouseup', handleResizeEnd);
    window.addEventListener('touchmove', handleResizeMove, { passive: false });
    window.addEventListener('touchend', handleResizeEnd);
  };

  if (!currentTrack) {
    return (
      <React.Suspense fallback={null}>
        {isPickerOpen && <SpotifyMusicModal />}
      </React.Suspense>
    );
  }

  const percent = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  const formatSecs = (s) => {
    const sec = Math.floor(s || 0);
    const m = Math.floor(sec / 60);
    const r = sec % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const currentLiked = isTrackLiked(currentTrack);

  // Full-Screen Spotify "Now Playing" Card View
  if (isFullPlayerOpen) {
    return (
      <>
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1210,
            background: '#090b10',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            animation: 'pulseFadeIn 0.18s ease-out'
          }}
        >
          {/* Ambient Blurred Artwork Backdrop */}
          {currentTrack.artworkUrl && (
            <div style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${currentTrack.artworkUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(48px) saturate(1.5)',
              opacity: 0.36,
              transform: 'scale(1.15)',
              pointerEvents: 'none'
            }} />
          )}
          <div style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(9,11,16,0.55) 0%, rgba(9,11,16,0.88) 60%, #090b10 100%)',
            pointerEvents: 'none'
          }} />

          <div style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            maxWidth: '480px',
            width: '100%',
            margin: '0 auto',
            padding: 'calc(14px + env(safe-area-inset-top, 0px)) 20px calc(20px + env(safe-area-inset-bottom, 0px)) 20px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}>
            {/* Top Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={closeFullPlayer}
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Minimize Now Playing"
              >
                <ChevronDown size={20} />
              </button>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.64rem', fontWeight: 800, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.68)' }}>
                  NOW PLAYING
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fff' }}>
                  Pulse Music
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeFullPlayer();
                  openMusicPicker('queue');
                }}
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Open Queue & Playlists"
              >
                <ListMusic size={18} />
              </button>
            </div>

            {/* Large Album Artwork */}
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '12px 0' }}>
              <div style={{
                width: 'min(290px, 72vw)',
                height: 'min(290px, 72vw)',
                borderRadius: '22px',
                overflow: 'hidden',
                boxShadow: '0 24px 60px rgba(0,0,0,0.75)',
                border: '1px solid rgba(255,255,255,0.15)',
                background: '#18181b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {currentTrack.artworkUrl ? (
                  <img src={currentTrack.artworkUrl} alt={currentTrack.songTitle} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Disc size={92} color="#1db954" className={isPlaying && !isDucked ? 'vinyl-spin' : ''} />
                )}
              </div>
            </div>

            {/* Title, Artist, Like & Add-to-Playlist */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '1.22rem', fontWeight: 900, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {currentTrack.songTitle}
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'rgba(255,255,255,0.7)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {isDucked ? 'Paused while chat music plays' : (currentTrack.artistName || 'PulseChat Music')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => setShowAddToPlSheet(true)}
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      border: '1px solid rgba(255,255,255,0.15)',
                      background: 'rgba(255,255,255,0.08)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                    title="Add to Playlist"
                  >
                    <FolderPlus size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLikeTrack(currentTrack)}
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      border: 'none',
                      background: 'rgba(255,255,255,0.08)',
                      color: currentLiked ? '#1db954' : '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                    title={currentLiked ? 'Unlike' : 'Like'}
                  >
                    <Heart size={20} fill={currentLiked ? '#1db954' : 'none'} />
                  </button>
                </div>
              </div>

              {/* Scrubbable Progress Bar */}
              <div>
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    if (duration > 0) seek(ratio * duration);
                  }}
                  style={{
                    width: '100%',
                    height: '6px',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.18)',
                    cursor: 'pointer',
                    overflow: 'hidden'
                  }}
                >
                  <div style={{
                    height: '100%',
                    width: `${percent}%`,
                    background: '#1db954',
                    borderRadius: '999px'
                  }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'rgba(255,255,255,0.65)', marginTop: '6px', fontWeight: 600 }}>
                  <span>{formatSecs(progress)}</span>
                  <span>{formatSecs(duration)}</span>
                </div>
              </div>

              {/* Main Spotify Transport Controls */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' }}>
                <button
                  type="button"
                  onClick={toggleShuffle}
                  style={{ background: 'transparent', border: 'none', color: shuffle ? '#1db954' : 'rgba(255,255,255,0.65)', cursor: 'pointer', padding: '8px' }}
                  title={shuffle ? 'Shuffle On' : 'Shuffle Off'}
                >
                  <Shuffle size={20} />
                </button>
                <button
                  type="button"
                  onClick={playPrevious}
                  style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: '8px' }}
                  title="Previous Track"
                >
                  <SkipBack size={28} fill="#fff" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    border: 'none',
                    background: '#ffffff',
                    color: '#090b10',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 8px 26px rgba(0,0,0,0.5)'
                  }}
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying && !isDucked ? (
                    <Pause size={28} fill="#090b10" />
                  ) : (
                    <Play size={28} fill="#090b10" style={{ marginLeft: '3px' }} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => playNext(false)}
                  style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: '8px' }}
                  title="Next Track"
                >
                  <SkipForward size={28} fill="#fff" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeatMode}
                  style={{ background: 'transparent', border: 'none', color: repeatMode === 'off' ? 'rgba(255,255,255,0.65)' : '#1db954', cursor: 'pointer', padding: '8px' }}
                  title={`Repeat: ${repeatMode}`}
                >
                  {repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
                </button>
              </div>

              {/* Bottom Utility Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '4px' }}>
                <button
                  type="button"
                  onClick={toggleMute}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: '999px', padding: '7px 12px', color: isMuted ? '#f87171' : '#e2e8f0', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  <span>{isMuted ? 'Muted' : 'Sound'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeFullPlayer();
                    openMusicPicker('playlists');
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(29,185,84,0.16)', border: '1px solid rgba(29,185,84,0.35)', borderRadius: '999px', padding: '7px 14px', color: '#1db954', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer' }}
                >
                  <Music size={14} />
                  <span>Playlists & Browse</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quick Add-to-Playlist Sheet inside Full Card */}
          {showAddToPlSheet && (
            <div
              onClick={() => setShowAddToPlSheet(false)}
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0,0,0,0.72)',
                zIndex: 10,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center'
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: '100%',
                  maxWidth: '480px',
                  background: '#161822',
                  borderTop: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '22px 22px 0 0',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  maxHeight: '60vh'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: 800, color: '#fff' }}>Add to Playlist</span>
                  <button
                    type="button"
                    onClick={() => setShowAddToPlSheet(false)}
                    style={{ border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  >
                    <X size={15} />
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const pl = createPlaylist(quickPlName);
                    if (pl) {
                      addTrackToPlaylist(pl.id, currentTrack);
                      setQuickPlName('');
                      setShowAddToPlSheet(false);
                    }
                  }}
                  style={{ display: 'flex', gap: '6px' }}
                >
                  <input
                    type="text"
                    value={quickPlName}
                    onChange={(e) => setQuickPlName(e.target.value)}
                    placeholder="New playlist name..."
                    style={{ flex: 1, padding: '8px 12px', borderRadius: '10px', border: '1px solid rgba(29,185,84,0.35)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: '0.82rem', outline: 'none' }}
                  />
                  <button type="submit" style={{ padding: '8px 12px', borderRadius: '10px', border: 'none', background: '#1db954', color: '#052e16', fontWeight: 800, fontSize: '0.76rem', cursor: 'pointer' }}>
                    Create
                  </button>
                </form>
                <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {playlists.map(pl => {
                    const already = (pl.tracks || []).some(t => t.trackId === currentTrack.trackId || t.audioUrl === currentTrack.audioUrl);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          addTrackToPlaylist(pl.id, currentTrack);
                          setShowAddToPlSheet(false);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          border: '1px solid rgba(255,255,255,0.08)',
                          background: 'rgba(255,255,255,0.04)',
                          color: '#fff',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        <span>{pl.name} ({(pl.tracks || []).length})</span>
                        {already ? <Check size={15} color="#1db954" /> : <Plus size={15} color="#1db954" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
        <React.Suspense fallback={null}>
          {isPickerOpen && <SpotifyMusicModal />}
        </React.Suspense>
      </>
    );
  }

  // Effective dimensions
  const posX = position?.x ?? Math.max(10, (window.innerWidth - (isMinimized ? 52 : cardWidth)) / 2);
  const posY = position?.y ?? Math.max(10, window.innerHeight - (isMinimized ? 52 : 78) - 20);
  const isCompactMode = cardWidth < 300;

  // -------------------------------------------------------------
  // RENDER: MINIMIZED / HIDDEN STATE (Floating Mini Vinyl Disc)
  // -------------------------------------------------------------
  if (isMinimized) {
    return (
      <>
      <div
        ref={miniRef}
        onMouseDown={handleStartDrag}
        onTouchStart={handleStartDrag}
        onClick={(e) => {
          if (!dragStartRef.current?.hasMoved) {
            handleToggleMinimize(e);
          }
        }}
        style={{
          position: 'fixed',
          left: `${posX}px`,
          top: `${posY}px`,
          zIndex: 1150,
          width: '52px',
          height: '52px',
          borderRadius: '50%',
          cursor: 'grab',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          touchAction: 'none',
          background: 'rgba(15, 15, 22, 0.94)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: isDucked ? '2px solid #f59e0b' : '2px solid #a855f7',
          boxShadow: isPlaying && !isDucked
            ? '0 0 20px rgba(168, 85, 247, 0.6), 0 8px 24px rgba(0,0,0,0.6)'
            : '0 4px 16px rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'transform 0.15s ease, box-shadow 0.2s ease',
          animation: 'fadeIn 0.2s ease-out'
        }}
        title="Pulse Music Playing · Tap to Unhide / Restore Player"
      >
        {/* Spinning Vinyl Record Artwork */}
        <div style={{
          width: '42px',
          height: '42px',
          borderRadius: '50%',
          overflow: 'hidden',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#12121c',
          border: '1px solid rgba(255,255,255,0.15)'
        }}>
          {currentTrack.artworkUrl ? (
            <img
              src={currentTrack.artworkUrl}
              alt={currentTrack.songTitle}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                animation: isPlaying && !isDucked ? 'spin 6s linear infinite' : 'none'
              }}
            />
          ) : (
            <Disc
              size={24}
              color={isDucked ? '#f59e0b' : '#c084fc'}
              style={{
                animation: isPlaying && !isDucked ? 'spin 4s linear infinite' : 'none'
              }}
            />
          )}

          {/* Equalizer Wave / Playing Dot */}
          <div style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            {isPlaying && !isDucked ? (
              <span style={{ fontSize: '0.75rem', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.8))' }}>🎵</span>
            ) : (
              <Play size={15} color="#ffffff" style={{ marginLeft: '2px' }} />
            )}
          </div>
        </div>

        {/* Mini Unhide Badge */}
        <div
          data-no-drag="true"
          onClick={handleToggleMinimize}
          style={{
            position: 'absolute',
            top: '-5px',
            right: '-5px',
            width: '18px',
            height: '18px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #6366f1, #a855f7)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0,0,0,0.5)',
            border: '1.5px solid #0f0f16',
            cursor: 'pointer'
          }}
          title="Unhide player"
        >
          <Expand size={9} />
        </div>
      </div>
      <React.Suspense fallback={null}>
        {isPickerOpen && <SpotifyMusicModal />}
      </React.Suspense>
      </>
    );
  }

  // -------------------------------------------------------------
  // RENDER: EXPANDED / NORMAL STATE (Draggable & Resizable Spotify Card)
  // -------------------------------------------------------------
  return (
    <>
    <div
      ref={cardRef}
      onMouseDown={handleStartDrag}
      onTouchStart={handleStartDrag}
      onClick={(e) => {
        // If clicking on controls, inputs, seekbar, or resize handle, do nothing
        if (e.target.closest('button, input, [data-no-drag="true"], .progress-bar-seek, [data-resize-handle="true"]')) {
          return;
        }
        // If user was actively dragging/moving the card, don't expand
        if (hasMovedRef.current) {
          return;
        }
        openFullPlayer();
      }}
      title="Tap card to open Full Spotify Now Playing Card · Drag anywhere to move"
      style={{
        position: 'fixed',
        left: `${posX}px`,
        top: `${posY}px`,
        zIndex: 1150,
        width: `${cardWidth}px`,
        maxWidth: 'calc(100vw - 20px)',
        cursor: 'pointer',
        background: 'rgba(15, 15, 22, 0.94)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: isDucked ? '1.5px solid rgba(245, 158, 11, 0.7)' : '1px solid rgba(99, 102, 241, 0.4)',
        borderRadius: '20px',
        boxShadow: isDucked
          ? '0 10px 30px rgba(245, 158, 11, 0.25), 0 4px 16px rgba(0,0,0,0.7)'
          : '0 12px 34px rgba(99, 102, 241, 0.28), 0 4px 16px rgba(0,0,0,0.7)',
        overflow: 'hidden',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        touchAction: 'none',
        transition: dragStartRef.current?.hasMoved ? 'none' : 'box-shadow 0.2s ease',
        animation: 'slideUpMiniPlayer 0.2s ease-out'
      }}
    >
      {/* Top Drag Grip Bar */}
      <div
        style={{
          width: '100%',
          padding: '4px 0 2px 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'grab',
          opacity: 0.6,
          background: 'rgba(255, 255, 255, 0.03)'
        }}
        title="Tap to minimize · Drag to move"
      >
        <div style={{
          width: '32px',
          height: '3.5px',
          borderRadius: '3px',
          background: 'rgba(255, 255, 255, 0.35)'
        }} />
      </div>

      {/* Thin Progress Bar (Clickable / Scrubbable) */}
      <div
        className="progress-bar-seek"
        data-no-drag="true"
        style={{
          width: '100%',
          height: '3px',
          background: 'rgba(255, 255, 255, 0.1)',
          position: 'relative',
          cursor: 'pointer'
        }}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const clickX = e.clientX - rect.left;
          const ratio = Math.max(0, Math.min(1, clickX / rect.width));
          if (duration > 0) seek(ratio * duration);
        }}
        title={`Scrub ${formatSecs(progress)} / ${formatSecs(duration)}`}
      >
        <div
          style={{
            height: '100%',
            width: `${percent}%`,
            background: isDucked
              ? '#f59e0b'
              : 'linear-gradient(90deg, #6366f1, #a855f7, #ec4899)',
            borderRadius: '2px',
            transition: 'width 0.15s linear'
          }}
        />
      </div>

      {/* Main Controls Row */}
      <div style={{
        padding: '7px 10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: isCompactMode ? '6px' : '8px'
      }}>
        {/* Track Artwork / Disc Icon (Tap to Open Full Now Playing Card) */}
        <div
          data-no-drag="true"
          onClick={(e) => {
            e.stopPropagation();
            openFullPlayer();
          }}
          style={{
            position: 'relative',
            width: isCompactMode ? '34px' : '38px',
            height: isCompactMode ? '34px' : '38px',
            borderRadius: '10px',
            flexShrink: 0,
            overflow: 'hidden',
            cursor: 'pointer',
            boxShadow: '0 3px 8px rgba(0,0,0,0.4)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            background: '#181824',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title="Change Music Track"
        >
          {currentTrack.artworkUrl ? (
            <img
              src={currentTrack.artworkUrl}
              alt={currentTrack.songTitle}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                animation: isPlaying && !isDucked ? 'spin 6s linear infinite' : 'none'
              }}
            />
          ) : (
            <Disc
              size={isCompactMode ? 20 : 22}
              color={isDucked ? '#f59e0b' : '#a855f7'}
              style={{
                animation: isPlaying && !isDucked ? 'spin 4s linear infinite' : 'none'
              }}
            />
          )}

          {isPlaying && !isDucked && (
            <div style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <span style={{ fontSize: '0.68rem' }}>🎵</span>
            </div>
          )}
        </div>

        {/* Track Information & Thought / Note */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column'
          }}
          title="Tap to minimize into floating vinyl disc"
        >
          {isDucked ? (
            <div style={{
              fontSize: '0.70rem',
              fontWeight: 800,
              color: '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <span>⏸️ Paused for chat music</span>
            </div>
          ) : musicNoteText ? (
            <div style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: 'var(--accent)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              💭 {musicNoteText}
            </div>
          ) : null}

          <div style={{
            fontSize: isCompactMode ? '0.78rem' : '0.84rem',
            fontWeight: 700,
            color: '#ffffff',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '5px'
          }}>
            <span>{currentTrack.songTitle}</span>
          </div>

          <div style={{
            fontSize: '0.68rem',
            color: 'var(--text-muted)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '5px'
          }}>
            <span>{currentTrack.artistName || 'PulseChat Audio'}</span>
            {!isCompactMode && (
              <>
                <span>·</span>
                <span>{formatSecs(progress)} / {formatSecs(duration)}</span>
              </>
            )}
          </div>
        </div>

        {/* Action Buttons Group (Spotify Mini Card Controls) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: isCompactMode ? '2px' : '4px', flexShrink: 0 }}>
          {/* Like Toggle (Hidden in ultra-compact mode) */}
          {!isCompactMode && (
            <button
              type="button"
              data-no-drag="true"
              onClick={(e) => {
                e.stopPropagation();
                toggleLikeTrack(currentTrack);
              }}
              className="icon-btn-ghost"
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: currentLiked ? '#1db954' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title={currentLiked ? 'Liked' : 'Like Song'}
            >
              <Heart size={14} fill={currentLiked ? '#1db954' : 'none'} />
            </button>
          )}

          {/* Previous Track */}
          <button
            type="button"
            data-no-drag="true"
            onClick={(e) => {
              e.stopPropagation();
              playPrevious();
            }}
            className="icon-btn-ghost"
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#e2e8f0',
              cursor: 'pointer'
            }}
            title="Previous Track"
          >
            <SkipBack size={14} />
          </button>

          {/* Play / Pause Toggle Button */}
          <button
            type="button"
            data-no-drag="true"
            onClick={(e) => {
              e.stopPropagation();
              togglePlayPause();
            }}
            style={{
              width: isCompactMode ? '30px' : '32px',
              height: isCompactMode ? '30px' : '32px',
              borderRadius: '50%',
              background: isDucked ? '#f59e0b' : '#1db954',
              border: 'none',
              color: '#052e16',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 3px 12px rgba(29, 185, 84, 0.4)',
              flexShrink: 0
            }}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying && !isDucked ? (
              <Pause size={15} />
            ) : (
              <Play size={15} fill="#052e16" style={{ marginLeft: '1.5px' }} />
            )}
          </button>

          {/* Next Track */}
          <button
            type="button"
            data-no-drag="true"
            onClick={(e) => {
              e.stopPropagation();
              playNext(false);
            }}
            className="icon-btn-ghost"
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#e2e8f0',
              cursor: 'pointer'
            }}
            title="Next Track"
          >
            <SkipForward size={14} />
          </button>

          {/* Quick Size / Hub Button */}
          {!isCompactMode && (
            <button
              type="button"
              data-no-drag="true"
              onClick={(e) => {
                e.stopPropagation();
                openMusicPicker('playlists');
              }}
              className="icon-btn-ghost"
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Open Playlists & Queue"
            >
              <ListMusic size={14} />
            </button>
          )}

          {/* Hide / Minimize Button (Tucks into floating mini vinyl disc) */}
          <button
            type="button"
            data-no-drag="true"
            onClick={handleToggleMinimize}
            className="icon-btn-ghost"
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer'
            }}
            title="Minimize to floating disc"
          >
            <ChevronDown size={14} />
          </button>

          {/* Close / Stop Track Button */}
          <button
            type="button"
            data-no-drag="true"
            onClick={(e) => {
              e.stopPropagation();
              clearTrack();
            }}
            className="icon-btn-ghost"
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer'
            }}
            title="Stop Music Track"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Hand Resize Handle Corner (Bottom-Right grabber) */}
      <div
        data-resize-handle="true"
        onMouseDown={handleStartResize}
        onTouchStart={handleStartResize}
        style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: '18px',
          height: '18px',
          cursor: 'nwse-resize',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'flex-end',
          padding: '2px',
          opacity: 0.45,
          touchAction: 'none'
        }}
        title="Drag corner with hand/mouse to resize smaller or larger"
      >
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
          <line x1="7" y1="1" x2="1" y2="7" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="7" y1="4" x2="4" y2="7" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
    <React.Suspense fallback={null}>
      {isPickerOpen && <SpotifyMusicModal />}
    </React.Suspense>
    </>
  );
});

export default GlobalAppMusicPlayer;
