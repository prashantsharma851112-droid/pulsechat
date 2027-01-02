import React, { useState, useEffect, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Heart, ShieldCheck, Play, Tv, Copy, Check, Link2, Lock, Unlock, LogOut } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { playSound } from '../../utils/audio';
import { useBackHandler } from '../../utils/backNavigation';
import { getPublicAppOrigin } from '../../utils/config';
import GenderQuickPrompt from '../common/GenderQuickPrompt';
import CoupleIsland3DGame from './CoupleIsland3DGame';
import CoupleMazeQuestGame from './CoupleMazeQuestGame';
import CoupleDeepHeartsGame from './CoupleDeepHeartsGame';
import WatchPartyModal from '../chat/WatchPartyModal';

const normalizeCoupleInput = (raw) => {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^\d{4,6}$/.test(clean)) return `LOVE-${clean}`;
  if (/^LOVE[\s_-]*(\d{4,6})$/.test(clean)) return clean.replace(/^LOVE[\s_-]*/, 'LOVE-');
  return clean;
};

export default function CoupleGamesHub({ onGameActiveChange }) {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const [selectedGame, setSelectedGame] = useState(null); // 'island' | 'maze' | 'hearts' | 'watch'
  const [lobbyCode, setLobbyCode] = useState('');
  const [activeGameRoomCode, setActiveGameRoomCode] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [role, setRole] = useState('host');
  const [pairedPartner, setPairedPartner] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'error' | 'success' | 'info', text }
  const [highlightPairBox, setHighlightPairBox] = useState(false);

  const lobbyCodeRef = useRef(lobbyCode);
  const roleRef = useRef(role);
  const userRef = useRef(user);
  const selectedGameRef = useRef(selectedGame);
  const activeGameRoomCodeRef = useRef(activeGameRoomCode);
  const inputRef = useRef(null);

  useEffect(() => {
    lobbyCodeRef.current = lobbyCode;
  }, [lobbyCode]);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    selectedGameRef.current = selectedGame;
  }, [selectedGame]);

  useEffect(() => {
    activeGameRoomCodeRef.current = activeGameRoomCode;
  }, [activeGameRoomCode]);

  const showStatus = (type, text) => {
    setStatusMessage({ type, text });
    if (type !== 'error') {
      setTimeout(() => {
        setStatusMessage((prev) => (prev?.text === text ? null : prev));
      }, 3500);
    }
  };

  // Notify parent modal of active fullscreen 3D game status (Watch Party manages its own top-level portal)
  useEffect(() => {
    if (onGameActiveChange) {
      onGameActiveChange(Boolean(selectedGame && selectedGame !== 'watch'));
    }
  }, [selectedGame, onGameActiveChange]);

  const openGameView = (gameId, asRole, gameRoomCode) => {
    setRole(asRole);
    setActiveGameRoomCode(gameRoomCode);
    setSelectedGame(gameId);
  };

  // Auto-create persistent ephemeral Couple Lobby on open & listen for pairing / live game launches
  useEffect(() => {
    if (!socket) return;

    const getMyUser = () => {
      const curUser = userRef.current;
      return {
        id: curUser?.id || curUser?._id || `u_${socket.id || Math.random().toString(36).slice(2, 8)}`,
        name: curUser?.displayName || curUser?.username || 'You',
        avatar: curUser?.avatar || '',
        gender: curUser?.gender || '',
        color: '#38bdf8'
      };
    };

    const ensureHostLobby = (preferredCode = '') => {
      socket.emit('couple_lobby_create', { roomCode: preferredCode, user: getMyUser() }, (res) => {
        if (res && res.success) {
          setLobbyCode(res.roomCode);
          setRole('host');
          if (res.lobby?.partner) {
            setPairedPartner(res.lobby.partner);
          }
        }
      });
    };

    // Deep-link handling (?coupleRoom=...)
    let pending = '';
    if (typeof window !== 'undefined' && window.__pendingCoupleRoomCode) {
      pending = String(window.__pendingCoupleRoomCode).trim().toUpperCase();
      window.__pendingCoupleRoomCode = null;
    }

    if (pending) {
      if (pending.startsWith('WATCH') || pending.startsWith('CHAT_')) {
        openGameView('watch', 'partner', pending);
        ensureHostLobby();
      } else if (pending.startsWith('MAZE')) {
        openGameView('maze', 'partner', pending);
        ensureHostLobby();
      } else if (pending.startsWith('HEART')) {
        openGameView('hearts', 'partner', pending);
        ensureHostLobby();
      } else {
        // Join shared Couple Lobby via LOVE code
        socket.emit('couple_lobby_join', { roomCode: pending, user: getMyUser() }, (res) => {
          if (res && res.success) {
            setLobbyCode(res.roomCode);
            setRole('partner');
            setPairedPartner(res.lobby?.host || null);
            showStatus('success', `Paired with ${res.lobby?.host?.name || 'Partner'}!`);
            if (res.lobby?.activeGame && !selectedGameRef.current) {
              openGameView(res.lobby.activeGame.gameId, 'partner', res.lobby.activeGame.gameRoomCode);
            }
          } else {
            ensureHostLobby();
          }
        });
      }
    } else if (!lobbyCodeRef.current) {
      ensureHostLobby();
    } else if (roleRef.current === 'host') {
      ensureHostLobby(lobbyCodeRef.current);
    }

    const handlePaired = (data) => {
      const amHost = data.partner?.socketId === socket.id ? false : (data.host?.socketId === socket.id);
      const other = amHost ? data.partner : data.host;
      setLobbyCode(data.roomCode);
      setRole(amHost ? 'host' : 'partner');
      setPairedPartner(other || null);
      setStatusMessage(null);
      setHighlightPairBox(false);
      playSound('success');
      showStatus('success', `Paired with ${other?.name || 'Partner'}! Pick any game below.`);

      if (data.activeGame?.gameId && data.activeGame?.gameRoomCode && !selectedGameRef.current) {
        openGameView(data.activeGame.gameId, amHost ? 'host' : 'partner', data.activeGame.gameRoomCode);
      }
    };

    const handleGameStarted = ({ roomCode: lCode, gameId, gameRoomCode, host, partner }) => {
      const amHost = partner?.socketId === socket.id ? false : (host?.socketId === socket.id);
      const other = amHost ? partner : host;
      if (other) setPairedPartner(other);
      if (lCode) setLobbyCode(lCode);
      if (selectedGameRef.current === gameId && activeGameRoomCodeRef.current === gameRoomCode) {
        return;
      }
      playSound('pop');
      openGameView(gameId, amHost ? 'host' : 'partner', gameRoomCode);
    };

    const handlePartnerDisconnected = () => {
      // NEVER auto-exit a currently running game! Only exit when user explicitly taps Exit/Back.
      setPairedPartner(null);
      showStatus('error', 'Partner left the couple room. Share your code or re-pair.');
      if (roleRef.current === 'partner' && !selectedGameRef.current) {
        ensureHostLobby();
      }
    };

    const handleSocketReconnect = () => {
      if (roleRef.current === 'host') {
        ensureHostLobby(lobbyCodeRef.current);
      } else if (lobbyCodeRef.current) {
        socket.emit('couple_lobby_join', { roomCode: lobbyCodeRef.current, user: getMyUser() }, (res) => {
          if (res && res.success) {
            setPairedPartner(res.lobby?.host || null);
          } else {
            setPairedPartner(null);
            if (!selectedGameRef.current) ensureHostLobby();
          }
        });
      }
    };

    socket.on('couple_lobby_paired', handlePaired);
    socket.on('couple_lobby_game_started', handleGameStarted);
    socket.on('couple_lobby_partner_disconnected', handlePartnerDisconnected);
    socket.on('connect', handleSocketReconnect);

    return () => {
      socket.off('couple_lobby_paired', handlePaired);
      socket.off('couple_lobby_game_started', handleGameStarted);
      socket.off('couple_lobby_partner_disconnected', handlePartnerDisconnected);
      socket.off('connect', handleSocketReconnect);
    };
  }, [socket]);

  // Clean up couple lobby ONLY when leaving the Couples tab itself
  useEffect(() => {
    return () => {
      if (socket && lobbyCodeRef.current) {
        socket.emit('couple_lobby_leave', { roomCode: lobbyCodeRef.current });
      }
    };
  }, [socket]);

  const handleCopyOwnCode = () => {
    if (!lobbyCode) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(lobbyCode).catch(() => {});
    }
    setCopiedCode(true);
    playSound('pop');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleJoinWithCode = () => {
    const raw = inputCode.trim();
    if (!raw || !socket) return;

    // Allow direct deep Watch Party links/codes if user specifically pastes WATCH-XXXX
    const watchParam = raw.match(/[?&]watchRoom=([^&#\s]+)/i);
    if (watchParam && watchParam[1]) {
      try {
        const wCode = decodeURIComponent(watchParam[1]).trim().toUpperCase();
        openGameView('watch', 'partner', wCode);
        return;
      } catch (_) {}
    }

    const upper = raw.toUpperCase().replace(/\s+/g, '-');
    if (/^WATCH[\s_-]*[A-Z0-9]+$/.test(upper) || upper.startsWith('CHAT_')) {
      openGameView('watch', 'partner', upper.replace(/^WATCH[\s_-]*/, 'WATCH-'));
      return;
    }

    const normalized = normalizeCoupleInput(raw);
    if (!normalized) {
      showStatus('error', 'Enter a valid Couple Code (e.g. LOVE-1234 or 1234).');
      return;
    }

    setIsJoining(true);
    setStatusMessage(null);

    const myUser = {
      id: user?.id || user?._id || `u_${socket.id || Math.random().toString(36).slice(2, 8)}`,
      name: user?.displayName || user?.username || 'Partner',
      avatar: user?.avatar || '',
      gender: user?.gender || '',
      color: '#ec4899'
    };

    socket.emit('couple_lobby_join', { roomCode: normalized, user: myUser }, (res) => {
      setIsJoining(false);
      if (res && res.success) {
        setLobbyCode(res.roomCode);
        setRole('partner');
        setPairedPartner(res.lobby?.host || null);
        setInputCode('');
        setHighlightPairBox(false);
        playSound('success');
        showStatus('success', `Paired with ${res.lobby?.host?.name || 'Partner'}!`);
        if (res.lobby?.activeGame?.gameId && res.lobby?.activeGame?.gameRoomCode) {
          openGameView(res.lobby.activeGame.gameId, 'partner', res.lobby.activeGame.gameRoomCode);
        }
      } else {
        showStatus('error', res?.message || 'Could not pair with that code. Check and try again.');
      }
    });
  };

  const handleUnpair = () => {
    if (!socket) return;
    if (lobbyCode) {
      socket.emit('couple_lobby_leave', { roomCode: lobbyCode });
    }
    setPairedPartner(null);
    setSelectedGame(null);
    setActiveGameRoomCode('');
    setStatusMessage(null);

    const myUser = {
      id: user?.id || user?._id || `u_${socket.id || Math.random().toString(36).slice(2, 8)}`,
      name: user?.displayName || user?.username || 'You',
      avatar: user?.avatar || '',
      color: '#38bdf8'
    };
    socket.emit('couple_lobby_create', { roomCode: '', user: myUser }, (res) => {
      if (res && res.success) {
        setLobbyCode(res.roomCode);
        setRole('host');
      }
    });
  };

  const launchGame = (gameId) => {
    if (!pairedPartner) {
      setHighlightPairBox(true);
      showStatus('error', 'First pair with your partner! Share your code or enter theirs above.');
      inputRef.current?.focus();
      setTimeout(() => setHighlightPairBox(false), 1800);
      return;
    }

    if (!socket || !lobbyCode) {
      showStatus('error', 'Connecting to server... please wait a moment.');
      return;
    }

    socket.emit('couple_lobby_launch_game', { roomCode: lobbyCode, gameId }, (res) => {
      if (!res || !res.success) {
        showStatus('error', res?.message || 'Could not launch game. Re-check partner connection.');
      } else {
        openGameView(res.gameId, role, res.gameRoomCode);
      }
    });
  };

  const handleExitGame = () => {
    try {
      if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      }
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (_) {}
    if (socket && lobbyCode) {
      socket.emit('couple_lobby_end_game', { roomCode: lobbyCode });
    }
    setSelectedGame(null);
    setActiveGameRoomCode('');
  };

  useBackHandler(handleExitGame, Boolean(selectedGame) && selectedGame !== 'watch');

  const renderFullViewportGame = (gameEl) => {
    const wrapper = (
      <div
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100vw',
          height: '100dvh',
          zIndex: 99999,
          background: '#090d16',
          overflow: 'hidden',
          boxSizing: 'border-box',
          padding: 0
        }}
      >
        {gameEl}
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(wrapper, document.body) : wrapper;
  };

  if (selectedGame === 'island') {
    return renderFullViewportGame(
      <CoupleIsland3DGame
        key={`island-${activeGameRoomCode}`}
        roomCode={activeGameRoomCode}
        role={role}
        partnerData={pairedPartner}
        onBack={handleExitGame}
      />
    );
  }

  if (selectedGame === 'maze') {
    return renderFullViewportGame(
      <CoupleMazeQuestGame
        key={`maze-${activeGameRoomCode}`}
        roomCode={activeGameRoomCode}
        role={role}
        partnerData={pairedPartner}
        onBack={handleExitGame}
      />
    );
  }

  if (selectedGame === 'hearts') {
    return renderFullViewportGame(
      <CoupleDeepHeartsGame
        key={`hearts-${activeGameRoomCode}`}
        roomCode={activeGameRoomCode}
        role={role}
        partnerData={pairedPartner}
        onBack={handleExitGame}
      />
    );
  }

  if (selectedGame === 'watch') {
    return (
      <WatchPartyModal
        key={`watch-${activeGameRoomCode}`}
        isOpen={true}
        roomId={activeGameRoomCode}
        onClose={handleExitGame}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '96px' }}>
      {/* Quick 1-Tap Gender Selector for existing users without saved Male/Female */}
      {(!user?.gender || (user.gender !== 'male' && user.gender !== 'female')) && (
        <GenderQuickPrompt
          variant="inline"
          onSaved={() => {
            try { playSound('pop'); } catch {}
          }}
        />
      )}

      {/* Clean Modern Couples Zone Pairing Card */}
      <div style={{
        background: pairedPartner
          ? 'linear-gradient(145deg, rgba(15, 23, 42, 0.92) 0%, rgba(6, 78, 59, 0.42) 100%)'
          : 'linear-gradient(145deg, rgba(15, 23, 42, 0.92) 0%, rgba(76, 29, 61, 0.45) 100%)',
        border: highlightPairBox
          ? '1.5px solid #f43f5e'
          : pairedPartner
            ? '1px solid rgba(16, 185, 129, 0.45)'
            : '1px solid rgba(244, 63, 94, 0.35)',
        borderRadius: '20px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: highlightPairBox
          ? '0 0 24px rgba(244, 63, 94, 0.45)'
          : '0 10px 28px rgba(0, 0, 0, 0.28)',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
      }}>
        {/* Header Row — single line title, crisp status pill */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: pairedPartner
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : 'linear-gradient(135deg, #f43f5e, #ec4899)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: pairedPartner
                ? '0 4px 14px rgba(16, 185, 129, 0.35)'
                : '0 4px 14px rgba(244, 63, 94, 0.38)',
              flexShrink: 0
            }}>
              <Heart size={18} color="#fff" fill="#fff" />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{
                fontSize: '0.98rem',
                fontWeight: 800,
                color: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap'
              }}>
                <span>Couples Zone</span>
                <span aria-hidden="true">💖</span>
              </div>
              <div style={{
                fontSize: '0.72rem',
                color: pairedPartner ? '#a7f3d0' : '#cbd5e1',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: '1px'
              }}>
                {pairedPartner
                  ? `Connected with ${pairedPartner.name}`
                  : 'Pair with your partner to play'}
              </div>
            </div>
          </div>
          <span style={{
            fontSize: '0.62rem',
            fontWeight: 800,
            letterSpacing: '0.4px',
            color: pairedPartner ? '#34d399' : '#6ee7b7',
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            padding: '4px 8px',
            borderRadius: '999px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}>
            {pairedPartner ? <Unlock size={11} /> : <ShieldCheck size={11} />}
            {pairedPartner ? 'LIVE PAIRED' : 'EPHEMERAL'}
          </span>
        </div>

        {pairedPartner ? (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            background: 'rgba(0, 0, 0, 0.35)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            borderRadius: '14px',
            padding: '10px 12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontWeight: 900,
                fontSize: '0.85rem',
                flexShrink: 0,
                overflow: 'hidden'
              }}>
                {pairedPartner.avatar
                  ? <img src={pairedPartner.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : (pairedPartner.name || 'P')[0]?.toUpperCase()}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {pairedPartner.name || 'Partner'} connected
                </div>
                <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Room: <span style={{ color: '#38bdf8', fontWeight: 800 }}>{lobbyCode}</span> • Live sync active
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleUnpair}
              className="interactive-tap"
              style={{
                background: 'rgba(239, 68, 68, 0.16)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#fca5a5',
                borderRadius: '10px',
                padding: '6px 10px',
                fontSize: '0.72rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              <LogOut size={12} /> Leave
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Spacious 2-Row Live Couple Code Card — never wraps LOVE-XXXX */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: 'rgba(2, 6, 23, 0.55)',
              padding: '12px',
              borderRadius: '14px',
              border: '1px solid rgba(56, 189, 248, 0.25)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{
                  fontSize: '0.64rem',
                  color: '#94a3b8',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                  whiteSpace: 'nowrap'
                }}>
                  Your Couple Code
                </span>
                <span style={{
                  fontSize: '1.08rem',
                  fontWeight: 900,
                  color: '#38bdf8',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  letterSpacing: '1.4px',
                  background: 'rgba(56, 189, 248, 0.12)',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  padding: '4px 10px',
                  borderRadius: '9px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}>
                  {lobbyCode || 'Generating...'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleCopyOwnCode}
                  disabled={!lobbyCode}
                  className="interactive-tap"
                  style={{
                    background: copiedCode ? 'rgba(16, 185, 129, 0.22)' : 'rgba(56, 189, 248, 0.14)',
                    border: copiedCode ? '1px solid rgba(16, 185, 129, 0.48)' : '1px solid rgba(56, 189, 248, 0.35)',
                    color: copiedCode ? '#6ee7b7' : '#7dd3fc',
                    borderRadius: '10px',
                    padding: '8px 10px',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: lobbyCode ? 'pointer' : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!lobbyCode) return;
                    const shareUrl = `${getPublicAppOrigin()}/?coupleRoom=${encodeURIComponent(lobbyCode)}`;
                    const text = `🎮 Come play & hang out with me on PulseChat (join in 1 tap as Guest!): ${shareUrl}`;
                    if (typeof navigator !== 'undefined' && navigator.share) {
                      navigator.share({ title: 'Join my PulseChat Room', text, url: shareUrl }).catch(() => {
                        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
                      });
                    } else {
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
                    }
                  }}
                  disabled={!lobbyCode}
                  className="interactive-tap"
                  style={{
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    border: 'none',
                    color: '#ffffff',
                    borderRadius: '10px',
                    padding: '8px 10px',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: lobbyCode ? 'pointer' : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 3px 10px rgba(16, 185, 129, 0.25)'
                  }}
                >
                  WhatsApp
                </button>
              </div>
            </div>

            {/* Enter Partner's Code */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(2, 6, 23, 0.55)',
              padding: '5px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.12)'
            }}>
              <input
                ref={inputRef}
                type="text"
                placeholder="Enter Partner Code (e.g. 1234)"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') handleJoinWithCode(); }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  padding: '7px 10px',
                  color: '#fff',
                  fontSize: '0.8rem',
                  fontWeight: 600
                }}
              />
              <button
                type="button"
                onClick={handleJoinWithCode}
                disabled={!inputCode.trim() || isJoining}
                className="interactive-tap"
                style={{
                  background: inputCode.trim() ? 'linear-gradient(135deg, #f43f5e, #db2777)' : 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '9px',
                  padding: '8px 14px',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: inputCode.trim() && !isJoining ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <Link2 size={14} /> {isJoining ? 'Pairing...' : 'Join'}
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div style={{
            fontSize: '0.74rem',
            fontWeight: 700,
            padding: '8px 11px',
            borderRadius: '10px',
            background: statusMessage.type === 'error'
              ? 'rgba(239, 68, 68, 0.18)'
              : 'rgba(16, 185, 129, 0.18)',
            border: statusMessage.type === 'error'
              ? '1px solid rgba(239, 68, 68, 0.45)'
              : '1px solid rgba(16, 185, 129, 0.45)',
            color: statusMessage.type === 'error' ? '#fca5a5' : '#6ee7b7'
          }}>
            {statusMessage.text}
          </div>
        )}
      </div>

      {/* Interactive Experiences Grid Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 2px'
      }}>
        <span style={{
          fontSize: '0.7rem',
          fontWeight: 800,
          letterSpacing: '0.8px',
          textTransform: 'uppercase',
          color: '#94a3b8',
          whiteSpace: 'nowrap'
        }}>
          Co-Op Worlds
        </span>
        <span style={{ fontSize: '0.68rem', color: pairedPartner ? '#34d399' : '#94a3b8', fontWeight: 600 }}>
          {pairedPartner ? 'Unlocked' : 'Tap to preview / pair'}
        </span>
      </div>

      {/* Featured Hero + Clean 2-Column Bento Experiences */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        opacity: pairedPartner ? 1 : 0.88,
        transition: 'opacity 0.2s ease'
      }}>
        {/* Featured Hero: Couple Island Adventure 3D */}
        <div
          onClick={() => launchGame('island')}
          className="interactive-tap cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, rgba(14, 116, 144, 0.34) 0%, rgba(15, 23, 42, 0.92) 58%, rgba(190, 24, 93, 0.28) 100%)',
            border: '1px solid rgba(56, 189, 248, 0.42)',
            borderRadius: '18px',
            padding: '15px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: '0 10px 24px rgba(2, 132, 199, 0.16)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '13px',
                background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.55rem',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)',
                flexShrink: 0
              }}>
                🏝️
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.98rem', fontWeight: 900, color: '#fff', lineHeight: 1.2 }}>
                  Couple Island Adventure 3D
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                  <span style={{ fontSize: '0.6rem', background: 'rgba(56, 189, 248, 0.22)', color: '#7dd3fc', border: '1px solid rgba(56, 189, 248, 0.4)', padding: '1px 7px', borderRadius: '999px', fontWeight: 800 }}>REAL 3D</span>
                  <span style={{ fontSize: '0.66rem', color: '#94a3b8', fontWeight: 600 }}>Live Mic • 7 Relics</span>
                </div>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.75rem', color: '#cbd5e1', lineHeight: 1.4 }}>
            Explore Waterfall Gorge, Rope Bridge, Boat Ride &amp; Sun Sanctuary together in real-time 3D.
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '2px' }}>
            <span style={{ fontSize: '0.68rem', color: '#7dd3fc', fontWeight: 700 }}>
              {pairedPartner ? 'Ready to launch together' : 'Pair first to unlock world'}
            </span>
            <button
              type="button"
              style={{
                background: pairedPartner ? 'linear-gradient(135deg, #0284c7, #38bdf8)' : 'rgba(255,255,255,0.12)',
                border: 'none',
                borderRadius: '10px',
                padding: '7px 14px',
                color: '#fff',
                fontWeight: 900,
                fontSize: '0.76rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                boxShadow: pairedPartner ? '0 4px 12px rgba(2, 132, 199, 0.35)' : 'none'
              }}
            >
              {pairedPartner ? <Play size={13} fill="#fff" /> : <Lock size={12} />} PLAY
            </button>
          </div>
        </div>

        {/* 2-Column Bento Cards: Mystic Maze + Deep Hearts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
          {/* Mystic Maze Quest */}
          <div
            onClick={() => launchGame('maze')}
            className="interactive-tap cursor-pointer"
            style={{
              background: 'linear-gradient(160deg, rgba(67, 56, 202, 0.25) 0%, rgba(15, 23, 42, 0.92) 100%)',
              border: '1px solid rgba(129, 140, 248, 0.38)',
              borderRadius: '18px',
              padding: '13px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '10px',
              minHeight: '148px',
              cursor: 'pointer'
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.4rem',
                  boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)'
                }}>
                  🏰
                </div>
                <span style={{ fontSize: '0.58rem', background: 'rgba(168, 85, 247, 0.22)', color: '#d8b4fe', border: '1px solid rgba(168, 85, 247, 0.4)', padding: '2px 6px', borderRadius: '999px', fontWeight: 800 }}>CO-OP</span>
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#fff', marginTop: '10px', lineHeight: 1.25 }}>
                Mystic Maze
              </div>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '3px', lineHeight: 1.35 }}>
                Find each other &amp; golden keys
              </div>
            </div>

            <button
              type="button"
              style={{
                width: '100%',
                background: pairedPartner ? 'linear-gradient(135deg, #6366f1, #a855f7)' : 'rgba(255,255,255,0.1)',
                border: 'none',
                borderRadius: '10px',
                padding: '7px 10px',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.74rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px'
              }}
            >
              {pairedPartner ? <Play size={12} fill="#fff" /> : <Lock size={12} />} PLAY
            </button>
          </div>

          {/* Deep Hearts Journey */}
          <div
            onClick={() => launchGame('hearts')}
            className="interactive-tap cursor-pointer"
            style={{
              background: 'linear-gradient(160deg, rgba(190, 18, 60, 0.25) 0%, rgba(15, 23, 42, 0.92) 100%)',
              border: '1px solid rgba(244, 63, 94, 0.38)',
              borderRadius: '18px',
              padding: '13px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '10px',
              minHeight: '148px',
              cursor: 'pointer'
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #f43f5e, #fbbf24)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.4rem',
                  boxShadow: '0 4px 12px rgba(244, 63, 94, 0.35)'
                }}>
                  💌
                </div>
                <span style={{ fontSize: '0.58rem', background: 'rgba(244, 63, 94, 0.22)', color: '#fda4af', border: '1px solid rgba(244, 63, 94, 0.4)', padding: '2px 6px', borderRadius: '999px', fontWeight: 800 }}>CARDS</span>
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#fff', marginTop: '10px', lineHeight: 1.25 }}>
                Deep Hearts
              </div>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '3px', lineHeight: 1.35 }}>
                4 romantic prompt card decks
              </div>
            </div>

            <button
              type="button"
              style={{
                width: '100%',
                background: pairedPartner ? 'linear-gradient(135deg, #f43f5e, #fbbf24)' : 'rgba(255,255,255,0.1)',
                border: 'none',
                borderRadius: '10px',
                padding: '7px 10px',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.74rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px'
              }}
            >
              {pairedPartner ? <Play size={12} fill="#fff" /> : <Lock size={12} />} PLAY
            </button>
          </div>
        </div>

        {/* Sleek Full-Width Watch Together Bar */}
        <div
          onClick={() => launchGame('watch')}
          className="interactive-tap cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, rgba(126, 34, 206, 0.24) 0%, rgba(15, 23, 42, 0.92) 100%)',
            border: '1px solid rgba(168, 85, 247, 0.38)',
            borderRadius: '18px',
            padding: '13px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #a855f7, #f43f5e)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.4rem',
              boxShadow: '0 4px 12px rgba(168, 85, 247, 0.35)',
              flexShrink: 0
            }}>
              🍿
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>
                Pulse Watch Party
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                <span style={{ fontSize: '0.58rem', background: 'rgba(168, 85, 247, 0.24)', color: '#e9d5ff', border: '1px solid rgba(168, 85, 247, 0.4)', padding: '1px 6px', borderRadius: '999px', fontWeight: 800, flexShrink: 0 }}>SYNC TV</span>
                <span style={{ fontSize: '0.68rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Live voice &amp; AR snaps
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            style={{
              background: pairedPartner ? 'linear-gradient(135deg, #a855f7, #f43f5e)' : 'rgba(255,255,255,0.1)',
              border: 'none',
              borderRadius: '10px',
              padding: '7px 12px',
              color: '#fff',
              fontWeight: 800,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            {pairedPartner ? <Tv size={13} /> : <Lock size={12} />} WATCH
          </button>
        </div>
      </div>

      {/* Safety Guarantee Footnote */}
      <div style={{
        padding: '10px 12px',
        borderRadius: '14px',
        background: 'rgba(2, 6, 23, 0.42)',
        border: '1px solid rgba(255, 255, 255, 0.07)',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        fontSize: '0.68rem',
        color: '#94a3b8',
        lineHeight: 1.35
      }}>
        <ShieldCheck size={15} color="#10b981" style={{ flexShrink: 0 }} />
        <span>
          <b style={{ color: '#cbd5e1' }}>Zero Database Footprint:</b> Rooms, mic &amp; quests stay in temporary memory only.
        </span>
      </div>
    </div>
  );
}
