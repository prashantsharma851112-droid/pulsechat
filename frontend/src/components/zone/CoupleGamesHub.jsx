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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Quick 1-Tap Gender Selector for existing users without saved Male/Female */}
      {(!user?.gender || (user.gender !== 'male' && user.gender !== 'female')) && (
        <GenderQuickPrompt
          variant="inline"
          onSaved={() => {
            try { playSound('pop'); } catch {}
          }}
        />
      )}

      {/* Romantic Couples Zone Pairing Banner */}
      <div style={{
        background: pairedPartner
          ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(244, 63, 94, 0.18) 60%, rgba(168, 85, 247, 0.16) 100%)'
          : 'linear-gradient(135deg, rgba(244, 63, 94, 0.22) 0%, rgba(168, 85, 247, 0.18) 50%, rgba(56, 189, 248, 0.15) 100%)',
        border: highlightPairBox
          ? '2px solid #f43f5e'
          : pairedPartner
            ? '1.5px solid rgba(16, 185, 129, 0.55)'
            : '1.5px solid rgba(244, 63, 94, 0.45)',
        borderRadius: '20px',
        padding: '15px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: highlightPairBox ? '0 0 24px rgba(244, 63, 94, 0.45)' : '0 8px 25px rgba(244, 63, 94, 0.18)',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: pairedPartner
                ? 'linear-gradient(135deg, #10b981, #ec4899)'
                : 'linear-gradient(135deg, #f43f5e, #ec4899)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 15px rgba(244, 63, 94, 0.45)',
              flexShrink: 0
            }}>
              <Heart size={20} color="#fff" fill="#fff" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '1rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Couples Zone <span>💖</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: pairedPartner ? '#a7f3d0' : '#fbcfe8', fontWeight: 600 }}>
                {pairedPartner
                  ? `Paired with ${pairedPartner.name} — tap any game to launch together!`
                  : 'Step 1: Pair with your partner to unlock live games'}
              </div>
            </div>
          </div>
          <span style={{
            fontSize: '0.66rem',
            fontWeight: 900,
            color: pairedPartner ? '#34d399' : '#10b981',
            background: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            padding: '4px 8px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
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
            border: '1px solid rgba(16, 185, 129, 0.4)',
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
                <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>
                  Room: <span style={{ color: '#38bdf8' }}>{lobbyCode}</span> • Auto-joins both devices
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleUnpair}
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
                flexShrink: 0
              }}
            >
              <LogOut size={12} /> Leave
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Your Own Live Couple Code */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              background: 'rgba(0, 0, 0, 0.35)',
              padding: '9px 12px',
              borderRadius: '14px',
              border: '1px solid rgba(56, 189, 248, 0.35)'
            }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.66rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Your Couple Code (Share with Partner)
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#38bdf8', letterSpacing: '1.2px', marginTop: '1px' }}>
                  {lobbyCode || 'Generating...'}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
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
                  style={{
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    border: 'none',
                    color: '#ffffff',
                    borderRadius: '10px',
                    padding: '7px 11px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: lobbyCode ? 'pointer' : 'default',
                    flexShrink: 0
                  }}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={handleCopyOwnCode}
                  disabled={!lobbyCode}
                  style={{
                    background: copiedCode ? 'rgba(16, 185, 129, 0.25)' : 'rgba(56, 189, 248, 0.2)',
                    border: copiedCode ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid rgba(56, 189, 248, 0.45)',
                    color: copiedCode ? '#6ee7b7' : '#7dd3fc',
                    borderRadius: '10px',
                    padding: '7px 12px',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: lobbyCode ? 'pointer' : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    flexShrink: 0
                  }}
                >
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Enter Partner's Code */}
            <div style={{
              display: 'flex',
              gap: '8px',
              background: 'rgba(0,0,0,0.35)',
              padding: '6px',
              borderRadius: '14px',
              border: '1px solid rgba(255, 255, 255, 0.14)'
            }}>
              <input
                ref={inputRef}
                type="text"
                placeholder="Enter Partner Code (LOVE-1234 or 1234)"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') handleJoinWithCode(); }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  padding: '6px 10px',
                  color: '#fff',
                  fontSize: '0.82rem',
                  fontWeight: 700
                }}
              />
              <button
                type="button"
                onClick={handleJoinWithCode}
                disabled={!inputCode.trim() || isJoining}
                style={{
                  background: inputCode.trim() ? 'linear-gradient(135deg, #f43f5e, #be185d)' : 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '10px',
                  padding: '7px 14px',
                  fontWeight: 900,
                  fontSize: '0.78rem',
                  cursor: inputCode.trim() && !isJoining ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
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
            padding: '7px 11px',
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

      {/* Couple Game Launcher Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', opacity: pairedPartner ? 1 : 0.78, transition: 'opacity 0.2s ease' }}>
        {/* Game 1: 3D Couple Island Adventure */}
        <div
          onClick={() => launchGame('island')}
          className="interactive-tap cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.18) 0%, rgba(244, 63, 94, 0.15) 100%)',
            border: '1.5px solid rgba(56, 189, 248, 0.5)',
            borderRadius: '18px',
            padding: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 6px 20px rgba(56, 189, 248, 0.15)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.8rem',
              boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)',
              flexShrink: 0
            }}>
              🏝️
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Couple Island Adventure 3D
                <span style={{ fontSize: '0.62rem', background: '#38bdf8', color: '#0f172a', padding: '1px 6px', borderRadius: '6px', fontWeight: 900 }}>REAL 3D</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.3 }}>
                Realistic 3D adventure island! Explore Waterfall Gorge, Rope Bridge, Campfire & Sun Sanctuary with live mic & 7 Heart Relics.
              </div>
            </div>
          </div>
          <button
            type="button"
            style={{
              background: pairedPartner ? 'linear-gradient(135deg, #0284c7, #38bdf8)' : 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '12px',
              padding: '8px 14px',
              color: '#fff',
              fontWeight: 900,
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
              boxShadow: pairedPartner ? '0 4px 12px rgba(2, 132, 199, 0.4)' : 'none'
            }}
          >
            {pairedPartner ? <Play size={14} fill="#fff" /> : <Lock size={13} />} PLAY
          </button>
        </div>

        {/* Game 2: Mystic Maze Quest */}
        <div
          onClick={() => launchGame('maze')}
          className="interactive-tap cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.18) 0%, rgba(236, 72, 153, 0.15) 100%)',
            border: '1.5px solid rgba(99, 102, 241, 0.5)',
            borderRadius: '18px',
            padding: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 6px 20px rgba(99, 102, 241, 0.15)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.8rem',
              boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)',
              flexShrink: 0
            }}>
              🏰
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Escape the Mystic Maze
                <span style={{ fontSize: '0.62rem', background: '#a855f7', color: '#fff', padding: '1px 6px', borderRadius: '6px', fontWeight: 900 }}>CO-OP</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.3 }}>
                You start separated! Find each other in the mystical labyrinth, collect golden keys & meet at the Sanctuary.
              </div>
            </div>
          </div>
          <button
            type="button"
            style={{
              background: pairedPartner ? 'linear-gradient(135deg, #6366f1, #a855f7)' : 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '12px',
              padding: '8px 14px',
              color: '#fff',
              fontWeight: 900,
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
              boxShadow: pairedPartner ? '0 4px 12px rgba(99, 102, 241, 0.4)' : 'none'
            }}
          >
            {pairedPartner ? <Play size={14} fill="#fff" /> : <Lock size={13} />} PLAY
          </button>
        </div>

        {/* Game 3: Deep Hearts Journey */}
        <div
          onClick={() => launchGame('hearts')}
          className="interactive-tap cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.18) 0%, rgba(251, 191, 36, 0.12) 100%)',
            border: '1.5px solid rgba(244, 63, 94, 0.5)',
            borderRadius: '18px',
            padding: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 6px 20px rgba(244, 63, 94, 0.15)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #f43f5e, #fbbf24)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.8rem',
              boxShadow: '0 4px 14px rgba(244, 63, 94, 0.4)',
              flexShrink: 0
            }}>
              💌
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Deep Hearts: Romantic Cards
                <span style={{ fontSize: '0.62rem', background: '#f43f5e', color: '#fff', padding: '1px 6px', borderRadius: '6px', fontWeight: 900 }}>INTIMACY</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.3 }}>
                4 interactive romantic card decks: First Spark, Deep Soul, Wild Adventure & Spicy Secrets.
              </div>
            </div>
          </div>
          <button
            type="button"
            style={{
              background: pairedPartner ? 'linear-gradient(135deg, #f43f5e, #fbbf24)' : 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '12px',
              padding: '8px 14px',
              color: '#fff',
              fontWeight: 900,
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
              boxShadow: pairedPartner ? '0 4px 12px rgba(244, 63, 94, 0.4)' : 'none'
            }}
          >
            {pairedPartner ? <Play size={14} fill="#fff" /> : <Lock size={13} />} PLAY
          </button>
        </div>

        {/* Theater Mode: Pulse Watch Party (YouTube Synced Mini-Theater + Voice + AR Reactions) */}
        <div
          onClick={() => launchGame('watch')}
          className="interactive-tap cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.2) 0%, rgba(244, 63, 94, 0.16) 100%)',
            border: '1.5px solid rgba(168, 85, 247, 0.5)',
            borderRadius: '18px',
            padding: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 6px 20px rgba(168, 85, 247, 0.16)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #a855f7, #f43f5e)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.65rem',
              boxShadow: '0 4px 14px rgba(168, 85, 247, 0.4)',
              flexShrink: 0
            }}>
              🍿
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                Pulse Watch Party
                <span style={{ fontSize: '0.62rem', background: '#a855f7', color: '#fff', padding: '1px 6px', borderRadius: '6px', fontWeight: 900 }}>SYNCED TV</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.3 }}>
                Watch videos together in real-time sync with live voice audio & AR reaction snaps.
              </div>
            </div>
          </div>
          <button
            type="button"
            style={{
              background: pairedPartner ? 'linear-gradient(135deg, #a855f7, #f43f5e)' : 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '12px',
              padding: '8px 14px',
              color: '#fff',
              fontWeight: 900,
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
              boxShadow: pairedPartner ? '0 4px 12px rgba(168, 85, 247, 0.4)' : 'none'
            }}
          >
            {pairedPartner ? <Tv size={14} /> : <Lock size={13} />} WATCH
          </button>
        </div>
      </div>

      {/* Safety Guarantee Footnote */}
      <div style={{
        marginTop: '6px',
        padding: '10px 14px',
        borderRadius: '14px',
        background: 'rgba(0,0,0,0.25)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        fontSize: '0.7rem',
        color: '#94a3b8'
      }}>
        <ShieldCheck size={16} color="#10b981" style={{ flexShrink: 0 }} />
        <span>
          <b>Zero Permanent Database Footprint:</b> All couple rooms, voice chats, and quest interactions run strictly in ephemeral memory and are never saved to MongoDB.
        </span>
      </div>
    </div>
  );
}
