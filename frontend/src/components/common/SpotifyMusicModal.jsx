import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Plus,
  ListPlus,
  ListMusic,
  FolderPlus,
  Trash2,
  ArrowLeft,
  Disc,
  Music,
  Check,
  Shuffle,
  Headphones
} from 'lucide-react';
import { useAppMusic } from '../../context/AppMusicContext';
import { useBackHandler } from '../../utils/backNavigation';
import {
  PRESET_MUSIC_CATEGORIES,
  searchMusicCatalog,
  fetchMusicSuggestions,
  createLocalAudioTrack,
  getTrackBadgeLabel
} from '../../utils/musicApi';

const DEFAULT_ARTWORK = 'https://api.dicebear.com/7.x/shapes/png?seed=pulsemusic';

export default function SpotifyMusicModal() {
  const {
    currentTrack,
    isPlaying,
    isDucked,
    queue,
    currentIndex,
    likedTracks,
    playlists,
    isPickerOpen,
    pickerInitialTab,
    closeMusicPicker,
    openFullPlayer,
    playTrack,
    togglePlayPause,
    playNext,
    playPrevious,
    playFromQueueIndex,
    addToQueue,
    removeFromQueue,
    clearQueue,
    isTrackLiked,
    toggleLikeTrack,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    playPlaylist
  } = useAppMusic();

  const [activeTab, setActiveTab] = useState(pickerInitialTab || 'discover');
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Playlist management state
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null); // null | 'liked' | playlist.id
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [playlistAddQuery, setPlaylistAddQuery] = useState('');
  const [playlistAddResults, setPlaylistAddResults] = useState([]);
  const [playlistAddLoading, setPlaylistAddLoading] = useState(false);

  // Add-to-Playlist bottom sheet for any chosen track
  const [trackForPlaylistPicker, setTrackForPlaylistPicker] = useState(null);
  const [inlineNewPlName, setInlineNewPlName] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const searchAbortRef = useRef(null);
  const suggestAbortRef = useRef(null);
  const skipNextQueryEffectRef = useRef(false);
  const toastTimerRef = useRef(null);
  const localAudioInputRef = useRef(null);

  const handlePickLocalAudio = async (e) => {
    const file = e?.target?.files?.[0];
    if (e?.target) e.target.value = '';
    if (!file) return;
    try {
      const localTrack = await createLocalAudioTrack(file);
      if (localTrack) {
        setSongs(prev => [localTrack, ...prev.filter(s => s.trackId !== localTrack.trackId)]);
        playTrack(localTrack, '', [localTrack, ...songs]);
        showToast(`Playing "${localTrack.songTitle}"`);
      }
    } catch {
      showToast('Could not read audio file');
    }
  };

  useBackHandler(() => {
    if (trackForPlaylistPicker) {
      setTrackForPlaylistPicker(null);
      return;
    }
    if (activeTab === 'playlists' && selectedPlaylistId) {
      setSelectedPlaylistId(null);
      return;
    }
    closeMusicPicker();
  }, isPickerOpen);

  useEffect(() => {
    if (isPickerOpen) {
      setActiveTab(pickerInitialTab || 'discover');
    } else {
      setTrackForPlaylistPicker(null);
    }
  }, [isPickerOpen, pickerInitialTab]);

  const showToast = (msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2200);
  };

  const runSearch = async (term) => {
    const clean = String(term || '').trim();
    if (!clean) return;
    if (searchAbortRef.current) {
      try { searchAbortRef.current.abort(); } catch {}
    }
    const ctrl = new AbortController();
    searchAbortRef.current = ctrl;
    setLoading(true);
    setError('');
    try {
      const results = await searchMusicCatalog(clean, { signal: ctrl.signal, fullOnly: true });
      if (!ctrl.signal.aborted) {
        setSongs(results);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError('Could not load songs right now.');
      }
    } finally {
      if (searchAbortRef.current === ctrl) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (isPickerOpen && songs.length === 0) {
      runSearch('Bollywood trending 2026');
    }
  }, [isPickerOpen]);

  useEffect(() => {
    if (!isPickerOpen || !query.trim()) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    if (skipNextQueryEffectRef.current) {
      skipNextQueryEffectRef.current = false;
      return;
    }
    const cleanQ = query.trim();
    const suggestTimer = cleanQ.length >= 2 ? setTimeout(async () => {
      if (suggestAbortRef.current) {
        try { suggestAbortRef.current.abort(); } catch {}
      }
      const ctrl = new AbortController();
      suggestAbortRef.current = ctrl;
      try {
        const list = await fetchMusicSuggestions(cleanQ, { signal: ctrl.signal });
        if (!ctrl.signal.aborted) {
          setSuggestions(list);
          setShowSuggestions(list.length > 0);
        }
      } catch {}
    }, 180) : null;

    const searchTimer = setTimeout(() => runSearch(cleanQ), 360);
    return () => {
      if (suggestTimer) clearTimeout(suggestTimer);
      clearTimeout(searchTimer);
    };
  }, [query, isPickerOpen]);

  useEffect(() => {
    if (!selectedPlaylistId || selectedPlaylistId === 'liked' || !playlistAddQuery.trim()) {
      setPlaylistAddResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setPlaylistAddLoading(true);
      try {
        const res = await searchMusicCatalog(playlistAddQuery, { fullOnly: true });
        setPlaylistAddResults(res.slice(0, 6));
      } catch {
        setPlaylistAddResults([]);
      } finally {
        setPlaylistAddLoading(false);
      }
    }, 360);
    return () => clearTimeout(t);
  }, [playlistAddQuery, selectedPlaylistId]);

  if (!isPickerOpen) return null;

  const isCurrentSong = (song) => Boolean(
    currentTrack && song && (
      currentTrack.trackId === song.trackId ||
      (song.audioUrl && currentTrack.audioUrl === song.audioUrl)
    )
  );

  const formatDuration = (secVal) => {
    const s = Math.floor(Number(secVal) || 0);
    if (!s) return '';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const handleCreatePlaylistSubmit = (e) => {
    e?.preventDefault();
    const created = createPlaylist(newPlaylistName);
    if (created) {
      setNewPlaylistName('');
      setShowCreatePlaylist(false);
      setSelectedPlaylistId(created.id);
      showToast(`Created "${created.name}"`);
    }
  };

  const handleAddTrackAndToast = (playlistId, playlistName, track) => {
    addTrackToPlaylist(playlistId, track);
    showToast(`Added to ${playlistName}`);
    setTrackForPlaylistPicker(null);
  };

  const handleInlineCreateAndAdd = (e) => {
    e?.preventDefault();
    if (!trackForPlaylistPicker) return;
    const created = createPlaylist(inlineNewPlName);
    if (created) {
      addTrackToPlaylist(created.id, trackForPlaylistPicker);
      setInlineNewPlName('');
      setTrackForPlaylistPicker(null);
      showToast(`Added to "${created.name}"`);
    }
  };

  const activePlaylistObj = selectedPlaylistId === 'liked'
    ? { id: 'liked', name: 'Liked Songs', tracks: likedTracks, isSystem: true }
    : playlists.find(pl => pl.id === selectedPlaylistId) || null;

  const renderTrackRow = (song, listContext, options = {}) => {
    const active = isCurrentSong(song);
    const liked = isTrackLiked(song);
    return (
      <div
        key={`${song.trackId}_${options.keySuffix || song.audioUrl}`}
        onClick={() => {
          if (active) {
            togglePlayPause();
          } else {
            playTrack(song, '', listContext, { preferFullSong: true });
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '8px 10px',
          borderRadius: '14px',
          background: active ? 'rgba(29, 185, 84, 0.14)' : 'rgba(255, 255, 255, 0.04)',
          border: active ? '1px solid rgba(29, 185, 84, 0.55)' : '1px solid rgba(255, 255, 255, 0.06)',
          cursor: 'pointer',
          transition: 'all 0.15s ease'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '10px',
            overflow: 'hidden',
            flexShrink: 0,
            position: 'relative',
            background: '#18181b',
            border: active ? '1.5px solid #1db954' : '1px solid rgba(255,255,255,0.1)'
          }}>
            <img
              src={song.artworkUrl || song.albumArt || DEFAULT_ARTWORK}
              alt={song.songTitle}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            <div style={{
              position: 'absolute',
              inset: 0,
              background: active ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {active && isPlaying && !isDucked ? (
                <Pause size={16} color="#1db954" />
              ) : (
                <Play size={16} fill="#fff" color="#fff" style={{ marginLeft: '2px' }} />
              )}
            </div>
          </div>

          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{
              fontSize: '0.86rem',
              fontWeight: 700,
              color: active ? '#1db954' : '#ffffff',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {song.songTitle}
            </div>
            <div style={{
              fontSize: '0.73rem',
              color: 'rgba(255, 255, 255, 0.62)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginTop: '2px'
            }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {song.artistName}
              </span>
              {song.duration > 0 && (
                <span style={{ opacity: 0.75, flexShrink: 0 }}>
                  · {formatDuration(song.duration)}
                </span>
              )}
              <span style={{
                flexShrink: 0,
                fontSize: '0.62rem',
                fontWeight: 800,
                padding: '1px 5px',
                borderRadius: '5px',
                background: song.isFullSong === false ? 'rgba(245, 158, 11, 0.16)' : 'rgba(29, 185, 84, 0.15)',
                color: song.isFullSong === false ? '#fbbf24' : '#4ade80'
              }}>
                {getTrackBadgeLabel(song)}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              const nowLiked = toggleLikeTrack(song);
              showToast(nowLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
            }}
            title={liked ? 'Unlike' : 'Like song'}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              border: 'none',
              background: 'transparent',
              color: liked ? '#1db954' : 'rgba(255,255,255,0.55)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <Heart size={15} fill={liked ? '#1db954' : 'none'} />
          </button>

          {!options.hideQueueBtn && (
            <button
              type="button"
              onClick={() => {
                addToQueue(song);
                showToast('Added to Up Next Queue');
              }}
              title="Add to Queue"
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255,255,255,0.06)',
                color: '#cbd5e1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <ListPlus size={15} />
            </button>
          )}

          {options.onRemove ? (
            <button
              type="button"
              onClick={options.onRemove}
              title={options.removeTitle || 'Remove'}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(239, 68, 68, 0.14)',
                color: '#f87171',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <Trash2 size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTrackForPlaylistPicker(song)}
              title="Add to Playlist"
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(29, 185, 84, 0.14)',
                color: '#1db954',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <FolderPlus size={15} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 768;

  return (
    <div
      className="modal-overlay"
      onClick={closeMusicPicker}
      style={{
        position: 'fixed',
        inset: 0,
        background: isDesktopViewport ? 'rgba(0, 0, 0, 0.84)' : '#0b0c10',
        backdropFilter: isDesktopViewport ? 'blur(14px)' : 'none',
        WebkitBackdropFilter: isDesktopViewport ? 'blur(14px)' : 'none',
        zIndex: 1220,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isDesktopViewport ? '16px' : '0px',
        animation: 'pulseFadeIn 0.18s ease-out'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: isDesktopViewport ? '540px' : '100%',
          height: isDesktopViewport ? '90vh' : '100%',
          maxHeight: isDesktopViewport ? '820px' : '100%',
          background: 'linear-gradient(180deg, #161822 0%, #0b0c10 100%)',
          border: isDesktopViewport ? '1px solid rgba(255, 255, 255, 0.12)' : 'none',
          borderRadius: isDesktopViewport ? '24px' : '0px',
          boxShadow: isDesktopViewport ? '0 24px 60px rgba(0, 0, 0, 0.85)' : 'none',
          paddingBottom: isDesktopViewport ? '0px' : 'env(safe-area-inset-bottom, 0px)',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative'
        }}
      >
        {/* Header */}
        <div style={{
          padding: isDesktopViewport
            ? '14px 16px 10px 16px'
            : 'calc(14px + env(safe-area-inset-top, 0px)) 16px 10px 16px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          background: 'rgba(255,255,255,0.02)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #1db954, #10b981)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(29, 185, 84, 0.4)'
            }}>
              <Headphones size={20} color="#052e16" strokeWidth={2.5} />
            </div>
            <div>
              <div style={{ fontSize: '1.08rem', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.01em' }}>
                Pulse Music
              </div>
              <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.58)' }}>
                Full Songs, Playlists & Queue
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMusicPicker}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '6px',
          padding: '8px 14px',
          background: 'rgba(0,0,0,0.22)',
          borderBottom: '1px solid rgba(255,255,255,0.06)'
        }}>
          {[
            { id: 'discover', label: 'Search', icon: Search },
            { id: 'playlists', label: `Playlists (${playlists.length + 1})`, icon: FolderPlus },
            { id: 'queue', label: `Queue (${queue.length})`, icon: ListMusic }
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'playlists') setSelectedPlaylistId(null);
                }}
                style={{
                  padding: '8px 6px',
                  borderRadius: '12px',
                  border: active ? '1px solid rgba(29, 185, 84, 0.5)' : '1px solid transparent',
                  background: active ? 'rgba(29, 185, 84, 0.16)' : 'rgba(255,255,255,0.04)',
                  color: active ? '#1db954' : 'rgba(255,255,255,0.72)',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  cursor: 'pointer'
                }}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Toast feedback pill */}
        {toastMsg && (
          <div style={{
            position: 'absolute',
            top: '64px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 30,
            background: '#1db954',
            color: '#052e16',
            fontWeight: 800,
            fontSize: '0.76rem',
            padding: '6px 14px',
            borderRadius: '999px',
            boxShadow: '0 6px 20px rgba(0,0,0,0.5)'
          }}>
            {toastMsg}
          </div>
        )}

        {/* Body */}
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* TAB 1: DISCOVER / SEARCH */}
          {activeTab === 'discover' && (
            <>
              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.5)' }} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0 && query.trim().length >= 2) {
                      setShowSuggestions(true);
                    }
                  }}
                  placeholder="What do you want to listen to?"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 36px 10px 36px',
                    borderRadius: '999px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#fff',
                    fontSize: '0.86rem',
                    outline: 'none'
                  }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSuggestions([]);
                      setShowSuggestions(false);
                      runSearch('Bollywood trending 2026');
                    }}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'rgba(255,255,255,0.15)',
                      color: '#fff',
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={12} />
                  </button>
                )}

                {showSuggestions && suggestions.length > 0 && (
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    right: 0,
                    zIndex: 25,
                    background: '#181a24',
                    border: '1px solid rgba(29, 185, 84, 0.35)',
                    borderRadius: '14px',
                    padding: '6px',
                    maxHeight: '220px',
                    overflowY: 'auto',
                    boxShadow: '0 14px 32px rgba(0,0,0,0.65)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 6px 4px 6px' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1db954', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Suggested Songs
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowSuggestions(false)}
                        style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.55)', cursor: 'pointer', padding: '2px', display: 'flex' }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    {suggestions.map((sug, sIdx) => (
                      <button
                        key={`${sug.title}_${sIdx}`}
                        type="button"
                        onClick={() => {
                          skipNextQueryEffectRef.current = true;
                          setShowSuggestions(false);
                          setQuery(sug.query);
                          runSearch(sug.query);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '9px',
                          width: '100%',
                          padding: '6px 8px',
                          borderRadius: '10px',
                          border: 'none',
                          background: 'rgba(255,255,255,0.03)',
                          color: '#fff',
                          textAlign: 'left',
                          cursor: 'pointer'
                        }}
                      >
                        <img
                          src={sug.image || DEFAULT_ARTWORK}
                          alt=""
                          style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {sug.title}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.58)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {sug.subtitle}
                          </div>
                        </div>
                        <Search size={13} color="#1db954" style={{ flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Genre Chips + Local Phone MP3 Picker */}
              <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none', flexShrink: 0 }}>
                <input
                  ref={localAudioInputRef}
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={handlePickLocalAudio}
                />
                <button
                  type="button"
                  onClick={() => localAudioInputRef.current?.click()}
                  style={{
                    whiteSpace: 'nowrap',
                    padding: '6px 12px',
                    borderRadius: '999px',
                    border: '1px solid rgba(56, 189, 248, 0.45)',
                    background: 'rgba(56, 189, 248, 0.14)',
                    color: '#7dd3fc',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  📱 Phone MP3
                </button>
                {PRESET_MUSIC_CATEGORIES.map(cat => {
                  const active = query === cat.query;
                  return (
                    <button
                      key={cat.label}
                      type="button"
                      onClick={() => {
                        skipNextQueryEffectRef.current = true;
                        setShowSuggestions(false);
                        setQuery(cat.query);
                        runSearch(cat.query);
                      }}
                      style={{
                        whiteSpace: 'nowrap',
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: active ? '1px solid #1db954' : '1px solid rgba(255,255,255,0.08)',
                        background: active ? '#1db954' : 'rgba(255,255,255,0.06)',
                        color: active ? '#052e16' : 'rgba(255,255,255,0.82)',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'rgba(255,255,255,0.65)' }}>
                  <Disc size={36} className="vinyl-spin" style={{ color: '#1db954', marginBottom: '8px' }} />
                  <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>Loading tracks...</div>
                </div>
              ) : error ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#f87171', fontSize: '0.84rem' }}>{error}</div>
              ) : songs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.8rem 1rem', color: 'rgba(255,255,255,0.6)' }}>
                  <Music size={34} style={{ opacity: 0.35, marginBottom: '8px' }} />
                  <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                    {query.trim() ? `No songs found for "${query.trim()}"` : 'Search any song or artist'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setShowSuggestions(false);
                      runSearch('Bollywood trending 2026');
                    }}
                    style={{
                      marginTop: '12px',
                      padding: '7px 16px',
                      borderRadius: '999px',
                      border: 'none',
                      background: '#1db954',
                      color: '#052e16',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Load Trending Songs
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {songs.map((song, idx) => renderTrackRow(song, songs, { keySuffix: `disc_${idx}` }))}
                </div>
              )}
            </>
          )}

          {/* TAB 2: PLAYLISTS */}
          {activeTab === 'playlists' && !activePlaylistObj && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff' }}>Your Library</div>
                <button
                  type="button"
                  onClick={() => setShowCreatePlaylist(p => !p)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    border: 'none',
                    background: '#1db954',
                    color: '#052e16',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={14} /> New Playlist
                </button>
              </div>

              {showCreatePlaylist && (
                <form onSubmit={handleCreatePlaylistSubmit} style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Playlist name (e.g. Night Drive, Gym)..."
                    autoFocus
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: '12px',
                      border: '1px solid rgba(29,185,84,0.4)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#fff',
                      fontSize: '0.82rem',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      padding: '8px 14px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#1db954',
                      color: '#052e16',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      cursor: 'pointer'
                    }}
                  >
                    Create
                  </button>
                </form>
              )}

              {/* Liked Songs Card */}
              <div
                onClick={() => setSelectedPlaylistId('liked')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '10px 12px',
                  borderRadius: '16px',
                  background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.22), rgba(29, 185, 84, 0.16))',
                  border: '1px solid rgba(255,255,255,0.12)',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #4f46e5, #06b6d4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Heart size={22} fill="#fff" color="#fff" />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff' }}>Liked Songs</div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.68)' }}>
                      {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'}
                    </div>
                  </div>
                </div>
                {likedTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playPlaylist(likedTracks, 0);
                    }}
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      border: 'none',
                      background: '#1db954',
                      color: '#052e16',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                    title="Play Liked Songs"
                  >
                    <Play size={16} fill="#052e16" style={{ marginLeft: '2px' }} />
                  </button>
                )}
              </div>

              {/* User Custom Playlists */}
              {playlists.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '2rem 1rem',
                  color: 'rgba(255,255,255,0.5)',
                  fontSize: '0.8rem',
                  background: 'rgba(255,255,255,0.02)',
                  borderRadius: '16px',
                  border: '1px dashed rgba(255,255,255,0.12)'
                }}>
                  No custom playlists yet. Tap <strong>+ New Playlist</strong> or tap <FolderPlus size={13} style={{ verticalAlign: 'middle' }} /> on any song!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {playlists.map(pl => {
                    const coverArt = pl.tracks?.[0]?.artworkUrl || pl.tracks?.[0]?.albumArt;
                    return (
                      <div
                        key={pl.id}
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 12px',
                          borderRadius: '14px',
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                          <div style={{
                            width: '46px',
                            height: '46px',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            background: 'linear-gradient(135deg, #27272a, #18181b)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}>
                            {coverArt ? (
                              <img src={coverArt} alt={pl.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <Music size={20} color="#1db954" />
                            )}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {pl.name}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.6)' }}>
                              Playlist · {(pl.tracks || []).length} {(pl.tracks || []).length === 1 ? 'song' : 'songs'}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
                          {(pl.tracks || []).length > 0 && (
                            <button
                              type="button"
                              onClick={() => playPlaylist(pl.tracks, 0)}
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '50%',
                                border: 'none',
                                background: '#1db954',
                                color: '#052e16',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                              }}
                              title="Play Playlist"
                            >
                              <Play size={15} fill="#052e16" style={{ marginLeft: '2px' }} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              deletePlaylist(pl.id);
                              showToast(`Deleted "${pl.name}"`);
                            }}
                            style={{
                              width: '30px',
                              height: '30px',
                              borderRadius: '50%',
                              border: 'none',
                              background: 'rgba(239,68,68,0.14)',
                              color: '#f87171',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer'
                            }}
                            title="Delete Playlist"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2B: PLAYLIST DETAIL VIEW */}
          {activeTab === 'playlists' && activePlaylistObj && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(null);
                    setPlaylistAddQuery('');
                    setPlaylistAddResults([]);
                  }}
                  style={{
                    border: 'none',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#fff',
                    borderRadius: '999px',
                    padding: '5px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {(activePlaylistObj.tracks || []).length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const shuffled = [...activePlaylistObj.tracks].sort(() => Math.random() - 0.5);
                          playPlaylist(shuffled, 0);
                        }}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '999px',
                          border: '1px solid rgba(255,255,255,0.15)',
                          background: 'rgba(255,255,255,0.08)',
                          color: '#fff',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          cursor: 'pointer'
                        }}
                      >
                        <Shuffle size={13} /> Shuffle
                      </button>
                      <button
                        type="button"
                        onClick={() => playPlaylist(activePlaylistObj.tracks, 0)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '999px',
                          border: 'none',
                          background: '#1db954',
                          color: '#052e16',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          cursor: 'pointer'
                        }}
                      >
                        <Play size={13} fill="#052e16" /> Play All
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div style={{ padding: '4px 2px' }}>
                <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff' }}>{activePlaylistObj.name}</div>
                <div style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.6)' }}>
                  {(activePlaylistObj.tracks || []).length} songs
                </div>
              </div>

              {/* Add songs directly into custom playlist */}
              {!activePlaylistObj.isSystem && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ position: 'relative' }}>
                    <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.45)' }} />
                    <input
                      type="text"
                      value={playlistAddQuery}
                      onChange={(e) => setPlaylistAddQuery(e.target.value)}
                      placeholder={`Search & add songs to "${activePlaylistObj.name}"...`}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '8px 12px 8px 32px',
                        borderRadius: '12px',
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: 'rgba(255,255,255,0.06)',
                        color: '#fff',
                        fontSize: '0.8rem',
                        outline: 'none'
                      }}
                    />
                  </div>
                  {playlistAddLoading && (
                    <div style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.6)', paddingLeft: '4px' }}>Searching...</div>
                  )}
                  {playlistAddResults.length > 0 && (
                    <div style={{
                      background: 'rgba(0,0,0,0.35)',
                      border: '1px solid rgba(29,185,84,0.3)',
                      borderRadius: '12px',
                      padding: '6px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px'
                    }}>
                      {playlistAddResults.map(res => {
                        const already = (activePlaylistObj.tracks || []).some(t => t.trackId === res.trackId || t.audioUrl === res.audioUrl);
                        return (
                          <div key={res.trackId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '4px 6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                              <img src={res.artworkUrl || DEFAULT_ARTWORK} alt="" style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover' }} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{res.songTitle}</div>
                                <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.55)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{res.artistName}</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={already}
                              onClick={() => {
                                addTrackToPlaylist(activePlaylistObj.id, res);
                                showToast(`Added "${res.songTitle}"`);
                              }}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '999px',
                                border: 'none',
                                background: already ? 'rgba(255,255,255,0.12)' : '#1db954',
                                color: already ? '#94a3b8' : '#052e16',
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                cursor: already ? 'default' : 'pointer',
                                flexShrink: 0
                              }}
                            >
                              {already ? 'Added' : '+ Add'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {(activePlaylistObj.tracks || []).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'rgba(255,255,255,0.5)', fontSize: '0.8rem' }}>
                  No songs here yet. Search above to add tracks!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {activePlaylistObj.tracks.map((song, idx) =>
                    renderTrackRow(song, activePlaylistObj.tracks, {
                      keySuffix: `pl_${idx}`,
                      onRemove: activePlaylistObj.isSystem
                        ? () => toggleLikeTrack(song)
                        : () => removeTrackFromPlaylist(activePlaylistObj.id, song.trackId || song.audioUrl),
                      removeTitle: activePlaylistObj.isSystem ? 'Remove from Liked Songs' : 'Remove from Playlist'
                    })
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 3: UP-NEXT QUEUE */}
          {activeTab === 'queue' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff' }}>
                  Up Next Queue ({queue.length})
                </div>
                {queue.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearQueue();
                      showToast('Queue cleared');
                    }}
                    style={{
                      border: '1px solid rgba(255,255,255,0.14)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#fca5a5',
                      borderRadius: '999px',
                      padding: '4px 10px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Clear Queue
                  </button>
                )}
              </div>

              {queue.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'rgba(255,255,255,0.5)', fontSize: '0.82rem' }}>
                  Queue is empty. Play or add songs from Search / Playlists!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {queue.map((song, idx) => {
                    const isCurr = idx === currentIndex && isCurrentSong(song);
                    return (
                      <div
                        key={`${song.trackId}_q_${idx}`}
                        onClick={() => playFromQueueIndex(idx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '14px',
                          background: isCurr ? 'rgba(29, 185, 84, 0.16)' : 'rgba(255,255,255,0.04)',
                          border: isCurr ? '1px solid rgba(29, 185, 84, 0.55)' : '1px solid rgba(255,255,255,0.06)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                          <span style={{ width: '18px', fontSize: '0.72rem', fontWeight: 800, color: isCurr ? '#1db954' : 'rgba(255,255,255,0.45)', textAlign: 'center', flexShrink: 0 }}>
                            {isCurr ? '▶' : idx + 1}
                          </span>
                          <img src={song.artworkUrl || song.albumArt || DEFAULT_ARTWORK} alt="" style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: isCurr ? '#1db954' : '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {song.songTitle}
                            </div>
                            <div style={{ fontSize: '0.71rem', color: 'rgba(255,255,255,0.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {song.artistName}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFromQueue(idx);
                          }}
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '50%',
                            border: 'none',
                            background: 'rgba(255,255,255,0.07)',
                            color: '#94a3b8',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                          title="Remove from Queue"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Persistent Spotify Now-Playing Bar inside Modal */}
        {currentTrack && (
          <div
            onClick={() => {
              closeMusicPicker();
              openFullPlayer();
            }}
            style={{
              margin: '0 10px 10px 10px',
              padding: '9px 12px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, #1b2230 0%, #12151e 100%)',
              border: '1px solid rgba(29, 185, 84, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              cursor: 'pointer',
              boxShadow: '0 8px 24px rgba(0,0,0,0.55)'
            }}
            title="Tap to open Full Now Playing Card"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
              <img
                src={currentTrack.artworkUrl || DEFAULT_ARTWORK}
                alt={currentTrack.songTitle}
                style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {currentTrack.songTitle}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#1db954', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {isDucked ? 'Paused for chat audio' : `${currentTrack.artistName} · Tap for Full Card`}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={playPrevious}
                style={{ width: '30px', height: '30px', borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                title="Previous"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                onClick={togglePlayPause}
                style={{ width: '34px', height: '34px', borderRadius: '50%', border: 'none', background: '#1db954', color: '#052e16', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying && !isDucked ? <Pause size={15} /> : <Play size={15} fill="#052e16" style={{ marginLeft: '1.5px' }} />}
              </button>
              <button
                type="button"
                onClick={() => playNext(false)}
                style={{ width: '30px', height: '30px', borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                title="Next"
              >
                <SkipForward size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Inline Add-to-Playlist Picker Overlay */}
        {trackForPlaylistPicker && (
          <div
            onClick={() => setTrackForPlaylistPicker(null)}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.72)',
              zIndex: 40,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                background: '#161822',
                borderTop: '1px solid rgba(255,255,255,0.14)',
                borderRadius: '22px 22px 0 0',
                padding: '14px 16px 18px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                maxHeight: '65%'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff' }}>Add to Playlist</div>
                  <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {trackForPlaylistPicker.songTitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTrackForPlaylistPicker(null)}
                  style={{ border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleInlineCreateAndAdd} style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  value={inlineNewPlName}
                  onChange={(e) => setInlineNewPlName(e.target.value)}
                  placeholder="Create new playlist & add..."
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid rgba(29,185,84,0.35)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#fff',
                    fontSize: '0.8rem',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#1db954',
                    color: '#052e16',
                    fontWeight: 800,
                    fontSize: '0.76rem',
                    cursor: 'pointer'
                  }}
                >
                  Create & Add
                </button>
              </form>

              <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {playlists.map(pl => {
                  const already = (pl.tracks || []).some(t => t.trackId === trackForPlaylistPicker.trackId || t.audioUrl === trackForPlaylistPicker.audioUrl);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => handleAddTrackAndToast(pl.id, pl.name, trackForPlaylistPicker)}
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
    </div>
  );
}
