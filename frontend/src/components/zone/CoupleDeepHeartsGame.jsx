import React, { useState, useEffect, useRef, useContext } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { playSound } from '../../utils/audio';
import GameVoiceChat from '../chat/GameVoiceChat';
import {
  ArrowLeft,
  Heart,
  Sparkles,
  Flame,
  ShieldCheck,
  RotateCw,
  Copy,
  Check,
  Smile,
  Compass,
  Award,
  Share2,
  MessageSquare,
  Maximize2,
  Minimize2
} from 'lucide-react';

const DECKS = {
  spark: {
    title: 'First Spark',
    icon: '✨',
    color: '#38bdf8',
    gradient: 'linear-gradient(135deg, #0284c7, #38bdf8)',
    cards: [
      "What was your very first thought when you saw me?",
      "What is your favorite memory of us from our early days?",
      "If we could relive one single day together, which one would it be?",
      "What small quirk of mine secretly makes you smile the most?",
      "What was the moment you realized I was truly special to you?"
    ]
  },
  deep: {
    title: 'Deep Soul',
    icon: '💖',
    color: '#ec4899',
    gradient: 'linear-gradient(135deg, #be185d, #ec4899)',
    cards: [
      "What is something you've never told anyone else, but feel safe telling me?",
      "When do you feel most loved and appreciated by me?",
      "What is a dream for our future that excites you the most?",
      "How have I helped you grow into a better person?",
      "What does true happiness look like for us five years from now?"
    ]
  },
  adventure: {
    title: 'Wild Adventure',
    icon: '🌴',
    color: '#10b981',
    gradient: 'linear-gradient(135deg, #059669, #10b981)',
    cards: [
      "If we packed our bags right now with no budget limit, where are we flying?",
      "Dare: Imitate how I act when I'm hungry or excited for 30 seconds!",
      "What is the wildest or most adventurous thing we should do together?",
      "If we were trapped on a deserted island together, who survives longer?",
      "Dare: Whisper your favorite romantic nickname for me over the mic!"
    ]
  },
  spicy: {
    title: 'Spicy Secrets',
    icon: '🔥',
    color: '#f43f5e',
    gradient: 'linear-gradient(135deg, #e11d48, #f43f5e)',
    cards: [
      "What is your favorite romantic physical gesture I do to you?",
      "What was our most unforgettable kiss, and why?",
      "What is one romantic fantasy you want us to experience together?",
      "What song instantly puts you in a romantic mood with me?",
      "Dare: Give your partner a sweet compliment that makes them blush!"
    ]
  }
};

export default function CoupleDeepHeartsGame({
  roomCode: initialRoomCode = null,
  role: initialRole = 'host',
  partnerData: initialPartner = null,
  onBack
}) {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const [roomCode, setRoomCode] = useState(initialRoomCode || '');
  const [role, setRole] = useState(initialRole || 'host');
  const [partner, setPartner] = useState(initialPartner || null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscape, setIsLandscape] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : false
  ));
  const [manualLayout, setManualLayout] = useState(null);
  const effectiveLandscape = manualLayout ? manualLayout === 'landscape' : isLandscape;

  useEffect(() => {
    const updateOrient = () => {
      if (typeof window === 'undefined') return;
      setIsLandscape(window.innerWidth > window.innerHeight);
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', updateOrient, { passive: true });
    window.addEventListener('orientationchange', updateOrient, { passive: true });
    return () => {
      window.removeEventListener('resize', updateOrient);
      window.removeEventListener('orientationchange', updateOrient);
      try {
        if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.unlock) {
          screen.orientation.unlock();
        }
      } catch (_) {}
    };
  }, []);

  const toggleOrientationMode = async () => {
    const nextLandscape = !effectiveLandscape;
    setManualLayout(nextLandscape ? 'landscape' : 'portrait');
    try {
      if (typeof document !== 'undefined' && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
      }
      if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock(nextLandscape ? 'landscape' : 'portrait');
        setManualLayout(null);
        showToast(nextLandscape ? 'Landscape Mode' : 'Vertical Mode');
        return;
      }
    } catch (_) {}
    showToast(nextLandscape ? 'Landscape Layout' : 'Vertical Layout');
  };

  const [activeCategory, setActiveCategory] = useState('spark');
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [syncCount, setSyncCount] = useState(0);

  const roomCodeRef = useRef(roomCode);
  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const getShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}?coupleRoom=${roomCode}`;
  };

  const handleShareLink = async () => {
    if (!roomCode) return;
    const url = getShareUrl();
    const text = `🎮 Join my Deep Hearts Game on PulseChat!\nRoom Code: ${roomCode}\n👉 ${url}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'PulseChat Deep Hearts', text, url });
        showToast('Shared successfully!');
      } catch (e) {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url);
          showToast('Direct link copied to clipboard!');
        }
      }
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url);
      showToast('Direct link copied to clipboard!');
    }
  };

  const handleShareInChat = () => {
    if (!roomCode) return;
    const url = getShareUrl();
    const inviteMsg = `🎮 Join my Deep Hearts Game in PulseChat!\nRoom Code: ${roomCode}\n👉 ${url}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(inviteMsg);
      showToast('Chat invitation copied! Paste in any chat 💬');
    }
  };

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Lifecycle
  useEffect(() => {
    if (!socket) return;

    const myUser = {
      id: user?.id || user?._id || (initialRole === 'host' ? 'host' : 'partner'),
      name: user?.displayName || user?.username || (initialRole === 'host' ? 'Partner 1' : 'Partner 2'),
      avatar: user?.avatar || '',
      color: '#ec4899'
    };

    const targetCode = roomCode || initialRoomCode || ('HEART-' + Math.floor(1000 + Math.random() * 9000));
    setRoomCode(targetCode);

    if (initialRole === 'host') {
      socket.emit('couple_room_create', {
        roomCode: targetCode,
        gameType: 'deep_hearts',
        user: myUser
      }, (res) => {
        if (res && res.success) {
          setRoomCode(res.roomCode);
          setRole('host');
          if (res.roomData?.partner) setPartner(res.roomData.partner);
        }
      });
    } else {
      socket.emit('couple_room_join', {
        roomCode: targetCode,
        user: myUser
      }, (res) => {
        if (res && res.success) {
          setRoomCode(res.roomCode);
          setRole('partner');
          if (res.roomData?.host) setPartner(res.roomData.host);
          playSound('success');
        }
      });
    }

    const handleRoomReady = (data) => {
      if (data.host && data.partner) {
        if (initialRole === 'host') setPartner(data.partner);
        else setPartner(data.host);
        playSound('success');
      }
    };

    const handleActionReceived = ({ actionType, payload }) => {
      if (actionType === 'card_change') {
        setActiveCategory(payload.category);
        setCardIndex(payload.index);
        setIsFlipped(payload.flipped);
        playSound('pop');
      } else if (actionType === 'card_flip') {
        setIsFlipped(payload.flipped);
        playSound('pop');
      }
    };

    const handlePartnerLeft = () => setPartner(null);

    socket.on('couple_room_ready', handleRoomReady);
    socket.on('couple_action_received', handleActionReceived);
    socket.on('couple_partner_left', handlePartnerLeft);

    return () => {
      socket.off('couple_room_ready', handleRoomReady);
      socket.off('couple_action_received', handleActionReceived);
      socket.off('couple_partner_left', handlePartnerLeft);
    };
  }, [socket, initialRole]);

  // Clean unmount-only room leave
  useEffect(() => {
    return () => {
      if (socket && roomCodeRef.current) {
        socket.emit('couple_room_leave', { roomCode: roomCodeRef.current });
      }
    };
  }, [socket]);

  const selectDeck = (deckKey) => {
    setActiveCategory(deckKey);
    setCardIndex(0);
    setIsFlipped(false);
    playSound('pop');
    if (socket && roomCode) {
      socket.emit('couple_action_sync', {
        roomCode,
        actionType: 'card_change',
        payload: { category: deckKey, index: 0, flipped: false }
      });
    }
  };

  const nextCard = () => {
    const deck = DECKS[activeCategory].cards;
    const nextIdx = (cardIndex + 1) % deck.length;
    setCardIndex(nextIdx);
    setIsFlipped(false);
    playSound('pop');
    if (socket && roomCode) {
      socket.emit('couple_action_sync', {
        roomCode,
        actionType: 'card_change',
        payload: { category: activeCategory, index: nextIdx, flipped: false }
      });
    }
  };

  const toggleFlip = () => {
    const next = !isFlipped;
    setIsFlipped(next);
    playSound('pop');
    if (socket && roomCode) {
      socket.emit('couple_action_sync', {
        roomCode,
        actionType: 'card_flip',
        payload: { flipped: next }
      });
    }
  };

  const copyRoomCode = () => {
    if (!roomCode) return;
    navigator.clipboard.writeText(roomCode);
    setCopiedCode(true);
    playSound('pop');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const currentDeck = DECKS[activeCategory];
  const currentQuestion = currentDeck.cards[cardIndex];

  return (
    <div style={{
      width: '100%',
      height: '100%',
      minHeight: 0,
      position: 'relative',
      background: 'linear-gradient(135deg, #090d16 0%, #1e112a 100%)',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      userSelect: 'none',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      {/* Top Header */}
      <div style={{
        padding: '8px 10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '6px',
        borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
        background: 'rgba(15, 23, 42, 0.92)',
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              color: '#fff',
              borderRadius: '10px',
              padding: '6px 10px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.76rem',
              fontWeight: 800
            }}
          >
            <ArrowLeft size={15} /> Exit
          </button>
          {roomCode && (
            <button
              type="button"
              onClick={copyRoomCode}
              title="Tap to copy Room Code"
              style={{
                background: 'rgba(244, 63, 94, 0.2)',
                border: '1px solid rgba(244, 63, 94, 0.5)',
                color: '#fbcfe8',
                borderRadius: '10px',
                padding: '5px 9px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.72rem',
                fontWeight: 900
              }}
            >
              <Heart size={12} color="#f43f5e" fill="#f43f5e" />
              {roomCode.replace(/-(ISLAND|MAZE|HEARTS)$/, '')}
              {copiedCode ? <Check size={12} color="#34d399" /> : <Copy size={11} />}
            </button>
          )}

          <button
            type="button"
            onClick={toggleOrientationMode}
            title={effectiveLandscape ? 'Switch to Vertical Mode' : 'Switch to Landscape Mode'}
            style={{
              background: 'rgba(56, 189, 248, 0.18)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              color: '#38bdf8',
              borderRadius: '10px',
              padding: '5px 9px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.72rem',
              fontWeight: 800
            }}
          >
            <RotateCw size={13} />
            <span>{effectiveLandscape ? 'Vertical' : 'Landscape'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              color: '#fff',
              borderRadius: '10px',
              padding: '6px 8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>

        {/* Free Fire Style Voice Chat HUD */}
        <div style={{ flexShrink: 0 }}>
          {roomCode && (
            <GameVoiceChat
              chatId={`couple_${roomCode}`}
              partnerName={partner?.name || (role === 'host' ? 'Partner 2' : 'Partner 1')}
              partnerId={partner?.id || null}
              iconOnly={true}
            />
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'absolute',
          top: '50px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'linear-gradient(135deg, #059669, #10b981)',
          color: '#fff',
          padding: '6px 16px',
          borderRadius: '20px',
          fontWeight: 800,
          fontSize: '0.78rem',
          zIndex: 100,
          boxShadow: '0 8px 20px rgba(16, 185, 129, 0.5)',
          pointerEvents: 'none',
          whiteSpace: 'nowrap'
        }}>
          {toastMessage}
        </div>
      )}

      {/* 4 Deck Category Tabs */}
      <div style={{
        padding: effectiveLandscape ? '6px 12px' : '10px 12px',
        display: 'flex',
        gap: '6px',
        overflowX: 'auto',
        background: 'rgba(0,0,0,0.2)',
        flexShrink: 0
      }}>
        {Object.entries(DECKS).map(([k, d]) => (
          <button
            key={k}
            onClick={() => selectDeck(k)}
            style={{
              flex: 1,
              minWidth: '88px',
              padding: effectiveLandscape ? '6px 8px' : '8px 10px',
              borderRadius: '12px',
              border: activeCategory === k ? `1.5px solid ${d.color}` : '1px solid rgba(255, 255, 255, 0.1)',
              background: activeCategory === k ? d.gradient : 'rgba(255, 255, 255, 0.05)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              boxShadow: activeCategory === k ? `0 4px 14px ${d.color}40` : 'none',
              transition: 'all 0.2s ease'
            }}
          >
            <span>{d.icon}</span>
            <span>{d.title}</span>
          </button>
        ))}
      </div>

      {/* Main Interactive Card (Fits cleanly in Vertical & Landscape without cropping) */}
      <div style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: effectiveLandscape ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: effectiveLandscape ? '18px' : '14px',
        padding: effectiveLandscape ? '10px 16px' : '14px'
      }}>
        <div
          onClick={toggleFlip}
          style={{
            width: '100%',
            maxWidth: effectiveLandscape ? '420px' : '360px',
            minHeight: effectiveLandscape ? '160px' : '210px',
            borderRadius: '22px',
            background: isFlipped
              ? currentDeck.gradient
              : 'linear-gradient(145deg, rgba(30, 27, 75, 0.95), rgba(15, 23, 42, 0.95))',
            border: `2px solid ${isFlipped ? '#fff' : currentDeck.color}`,
            boxShadow: `0 15px 40px rgba(0,0,0,0.7), 0 0 25px ${currentDeck.color}35`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: effectiveLandscape ? '18px 20px' : '22px',
            cursor: 'pointer',
            textAlign: 'center',
            position: 'relative',
            transform: 'translateZ(0)',
            transition: 'transform 0.25s ease, background 0.3s ease'
          }}
        >
          <div style={{ position: 'absolute', top: '12px', left: '14px', fontSize: '0.7rem', fontWeight: 800, color: '#fbcfe8' }}>
            Card {cardIndex + 1}/{currentDeck.cards.length}
          </div>
          <div style={{ position: 'absolute', top: '12px', right: '14px', fontSize: '1.1rem' }}>
            {currentDeck.icon}
          </div>

          {!isFlipped ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
              <div style={{ fontSize: effectiveLandscape ? '2rem' : '2.4rem' }}>💌</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff' }}>
                Tap to Reveal
              </div>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                Ask your partner over mic
              </div>
            </div>
          ) : (
            <div style={{ fontSize: effectiveLandscape ? '1rem' : '1.08rem', fontWeight: 800, color: '#fff', lineHeight: 1.45, marginTop: '12px' }}>
              "{currentQuestion}"
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            onClick={nextCard}
            style={{
              background: 'linear-gradient(135deg, #f43f5e, #be185d)',
              border: 'none',
              color: '#fff',
              borderRadius: '14px',
              padding: effectiveLandscape ? '10px 22px' : '12px 28px',
              fontWeight: 900,
              fontSize: '0.86rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 18px rgba(244, 63, 94, 0.4)'
            }}
          >
            <RotateCw size={16} /> Next Question
          </button>

          <div style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', textAlign: 'center' }}>
            <ShieldCheck size={12} color="#10b981" /> 100% Ephemeral & Private
          </div>
        </div>
      </div>
    </div>
  );
}
