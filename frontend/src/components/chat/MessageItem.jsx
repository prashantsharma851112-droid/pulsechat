import React, { useState, useEffect, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SocketContext } from '../../context/SocketContext';
import { AuthContext } from '../../context/AuthContext';
import { Check, CheckCheck, Clock, Play, Pause, BarChart2, CheckCircle2, XCircle, Trash2, GitBranch, Sparkles, Phone, PhoneOff, Video, VideoOff, Eye, CornerUpLeft, Pencil, Download, Maximize2, FileText, X, Star, Plus, SlidersHorizontal, Forward, Edit3, ExternalLink, Globe, Ghost, Share2, ArrowLeft, MoreVertical, Loader2, Lock } from 'lucide-react';
import { lazyWithRetry, ModalLoadingFallback } from '../../utils/lazyRetry';
const ThreadModal = lazyWithRetry(() => import('./ThreadModal'));
const ForwardModal = lazyWithRetry(() => import('./ForwardModal'));
const ViewOnceModal = lazyWithRetry(() => import('./ViewOnceModal'));
const FogSnapModal = lazyWithRetry(() => import('./FogSnapModal'));
const EditPollModal = lazyWithRetry(() => import('./EditPollModal'));
const MultiPhotoGalleryModal = lazyWithRetry(() => import('./MultiPhotoGalleryModal'));
import { getPollTheme, getPollAura } from './pollThemes';
import PulseVipBadge from '../common/PulseVipBadge';
import Sticker3D from '../common/Sticker3D';
import Animated3DText from '../common/Animated3DText';
const GiftUnboxModal = lazyWithRetry(() => import('./GiftUnboxModal'));
const AnonymousStoryReplyModal = lazyWithRetry(() => import('./AnonymousStoryReplyModal'));
import { getSavedQuickReactions, recordRecentReaction } from '../../utils/quickReactions';
import { BACKEND_URL } from '../../utils/config';
import { getCachedMediaUrl, getSyncCachedMediaUrl, getOrCacheAudioBlobUrl, getSyncCachedAudioUrl, getOrCacheDecryptedMediaUrl, evictCachedMediaUrl } from '../../utils/mediaCache';
import CachedImage from '../common/CachedImage';

// In-memory set of loaded media URLs so images never flash or reload when scrolling
const loadedMediaUrlsGlobal = new Set();

function formatLightboxDateTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  if (isToday) {
    return `Today, ${time}`;
  }
  const day = date.getDate();
  const month = date.toLocaleDateString([], { month: 'long' });
  return `${day} ${month}, ${time}`;
}

function AnonymousPulseCard({ message, currentUser }) {
  const [showReplyModal, setShowReplyModal] = useState(false);
  const prompt = message?.pollData?.prompt || 'Ask me anything anonymously 🤫';
  const text = message?.content || '';

  return (
    <>
      <div style={{
        background: 'linear-gradient(145deg, #181528, #110f1e)',
        border: '1.5px solid rgba(244, 63, 94, 0.45)',
        borderRadius: '16px',
        padding: '12px 14px',
        maxWidth: '310px',
        color: '#ffffff',
        boxShadow: '0 8px 24px rgba(0,0,0,0.5), 0 0 16px rgba(244, 63, 94, 0.2)'
      }}>
        {/* Top Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          paddingBottom: '6px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ fontSize: '1rem' }}>🤫</span>
            <span style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              background: 'linear-gradient(90deg, #f43f5e, #ec4899)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '0.04em'
            }}>
              SECRET MESSAGE
            </span>
          </div>
          <span style={{ fontSize: '0.62rem', color: '#94a3b8', fontWeight: 600 }}>
            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>

        {/* Prompt Question */}
        {prompt && (
          <div style={{
            fontSize: '0.74rem',
            fontWeight: 700,
            color: '#cbd5e1',
            background: 'rgba(255, 255, 255, 0.06)',
            padding: '4px 8px',
            borderRadius: '8px',
            marginBottom: '8px'
          }}>
            💬 {prompt}
          </div>
        )}

        {/* Secret Message Content */}
        <div style={{
          fontSize: '0.94rem',
          fontWeight: 700,
          color: '#ffffff',
          lineHeight: 1.45,
          wordBreak: 'break-word',
          marginBottom: '10px'
        }}>
          "{text}"
        </div>

        {/* Share to Instagram Story Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowReplyModal(true);
          }}
          style={{
            width: '100%',
            background: 'linear-gradient(135deg, #833ab4 0%, #fd1d1d 50%, #fcb045 100%)',
            border: 'none',
            borderRadius: '10px',
            padding: '7px 10px',
            color: '#ffffff',
            fontSize: '0.75rem',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            boxShadow: '0 4px 12px rgba(253, 29, 29, 0.35)'
          }}
        >
          <Share2 size={13} /> Share to Instagram Story 📸
        </button>
      </div>

      {showReplyModal && (
        <AnonymousStoryReplyModal
          message={message}
          currentUser={currentUser}
          onClose={() => setShowReplyModal(false)}
        />
      )}
    </>
  );
}

function StealthDustCard({ message, chatId, isMine, socket }) {
  const [isRevealing, setIsRevealing] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [isDissolving, setIsDissolving] = useState(false);
  const timerRef = useRef(null);
  const isRevealingRef = useRef(false);
  const isDissolvingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startReveal = (e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (isDissolvingRef.current || isRevealingRef.current) return;
    isRevealingRef.current = true;
    setIsRevealing(true);
    setCountdown(5);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          dissolve();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const dissolve = () => {
    if (isDissolvingRef.current) return;
    isDissolvingRef.current = true;
    setIsDissolving(true);
    if (timerRef.current) clearInterval(timerRef.current);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_trigger_emoji_burst', {
        detail: { emoji: '⚡', count: 25 }
      }));
    }

    const payload = {
      chatId,
      messageId: message.id,
      messageMongoId: message._id,
      clientTempId: message.clientTempId
    };

    // Direct local event dispatch for 0ms disappearance
    window.dispatchEvent(new CustomEvent('pulsechat_stealth_dust_dissolved', {
      detail: payload
    }));

    if (socket) {
      socket.emit('dissolve_stealth_dust', payload);
    }

    // Permanent REST endpoint fallback for DB deletion
    try {
      const rawToken = localStorage.getItem('pulsechat_token');
      const targetId = message.id || message._id || message.clientTempId;
      fetch(`${BACKEND_URL}/api/messages/dissolve-dust/${targetId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(rawToken ? { Authorization: `Bearer ${rawToken}` } : {})
        },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (e) {}
  };

  if (isDissolving) {
    return (
      <div style={{ opacity: 0.4, filter: 'blur(8px)', transition: 'all 0.5s ease', padding: '12px 16px', fontStyle: 'italic', fontSize: '0.8rem', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
        ⚡ Dissolved into digital dust...
      </div>
    );
  }

  return (
    <div
      onClick={!isRevealing ? startReveal : undefined}
      style={{
        background: isRevealing ? 'rgba(15, 23, 42, 0.98)' : 'rgba(15, 23, 42, 0.92)',
        border: isRevealing ? '1px solid rgba(245, 158, 11, 0.8)' : '1px solid rgba(245, 158, 11, 0.4)',
        boxShadow: isRevealing ? '0 0 20px rgba(245, 158, 11, 0.5), inset 0 0 12px rgba(245, 158, 11, 0.1)' : '0 2px 10px rgba(0,0,0,0.3)',
        borderRadius: '14px',
        padding: '12px 14px',
        color: '#fff',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        cursor: isRevealing ? 'default' : 'pointer',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        minWidth: '220px',
        maxWidth: '320px',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '5px', letterSpacing: '0.5px' }}>
          ⚡ DUST TEXT
        </span>
        <span style={{
          fontSize: '0.68rem',
          fontWeight: 700,
          color: isRevealing ? '#ef4444' : '#fbbf24',
          background: isRevealing ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)',
          border: isRevealing ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
          padding: '2px 8px',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '4px'
        }}>
          {isRevealing ? `💥 ${countdown}s` : '🔒 TAP TO REVEAL'}
        </span>
      </div>

      {/* Progress Bar when revealing */}
      {isRevealing && (
        <div style={{ height: '3px', width: '100%', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden', marginBottom: '8px' }}>
          <div style={{
            height: '100%',
            width: `${(countdown / 5) * 100}%`,
            background: 'linear-gradient(90deg, #f59e0b, #ef4444)',
            transition: 'width 1s linear'
          }} />
        </div>
      )}

      {/* Secret Message Content */}
      <div style={{
        filter: isRevealing ? 'none' : 'blur(7px)',
        transition: 'filter 0.3s ease',
        fontSize: '0.92rem',
        lineHeight: 1.4,
        wordBreak: 'break-word',
        fontFamily: isRevealing ? 'inherit' : 'monospace',
        padding: '2px 0',
        minHeight: '22px'
      }}>
        {message.content}
      </div>

      {/* Bottom Hint */}
      {!isRevealing ? (
        <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '8px', textAlign: 'center', fontStyle: 'italic', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
          👁️ Tap to read (Self-destructs in 5s once opened)
        </div>
      ) : (
        <div style={{ fontSize: '0.65rem', color: '#ef4444', marginTop: '6px', textAlign: 'right', fontWeight: 600 }}>
          Self-destructing in {countdown}s...
        </div>
      )}
    </div>
  );
}


function StoryReplyCard({ message, isMine, onOpenStory, onOpenSparksWallet }) {
  const sr = message.storyReply;
  const isReaction = Boolean(sr?.reactionEmoji || (!sr && message.content && message.content.startsWith('Reacted ') && message.content.includes('story')));
  const isSparks = Boolean(sr?.tipSparks || (!sr && message.content && message.content.startsWith('Tipped ') && message.content.includes('story')));
  const isSharedStory = Boolean(message.content && (message.content.startsWith('Shared ') || message.content.includes("'s story")));

  let reactionEmoji = sr?.reactionEmoji;
  if (!reactionEmoji && message.content) {
    const m = message.content.match(/Reacted\s+([^\s]+)\s+to/);
    if (m) reactionEmoji = m[1];
  }

  let replyText = sr?.replyText;
  if (!replyText && !isReaction && !isSparks && message.content) {
    replyText = message.content.replace(/^(Replied to your story:|You replied:)\s*"?/, '').replace(/"?$/, '').trim();
  }

  let tipSparks = sr?.tipSparks;
  if (!tipSparks && isSparks && message.content) {
    const m = message.content.match(/Tipped\s*(?:⚡)?\s*(\d+)/);
    if (m) tipSparks = m[1];
  }

  const storyAuthorId = sr?.authorId || (isMine ? message.receiverId : message.senderId);
  const storyAuthorName = sr?.authorName || (isMine ? 'User' : (message.senderName || 'User'));
  const isMyStory = !isMine; // If message was received by me, it's a reaction to my story

  const handleCardClick = (e) => {
    e.stopPropagation();
    const storyPayload = sr || {
      storyId: 'story_' + (message.id || Date.now()),
      mediaUrl: null,
      caption: '',
      authorId: storyAuthorId,
      authorName: storyAuthorName
    };
    if (onOpenStory) {
      onOpenStory(storyPayload);
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_open_story', { detail: storyPayload }));
    }
  };

  const hasMedia = Boolean(sr?.mediaUrl);
  const isVideo = sr?.mediaType === 'video' || (sr?.mediaUrl && sr.mediaUrl.match(/\.(mp4|webm|mov)$/i));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '220px', maxWidth: '280px' }}>
      {/* 1. Instagram-Style Story Thumbnail Preview Box */}
      <div
        onClick={handleCardClick}
        style={{
          position: 'relative',
          borderRadius: '16px',
          overflow: 'hidden',
          cursor: 'pointer',
          border: '1.5px solid rgba(255, 255, 255, 0.18)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
          background: sr?.bgGradient || 'linear-gradient(135deg, #1e1b4b 0%, #311042 100%)',
          height: hasMedia || sr?.caption ? '150px' : '110px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          transition: 'transform 0.18s ease, box-shadow 0.18s ease',
          userSelect: 'none'
        }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
        title="Tap to view story"
      >
        {/* Media (Image or Video) with Dark Gradient Blend */}
        {hasMedia && (
          <>
            {isVideo ? (
              <video
                src={sr.mediaUrl}
                muted
                playsInline
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover'
                }}
              />
            ) : (
              <img
                src={sr.mediaUrl}
                alt="Story preview"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover'
                }}
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            )}
            {/* Blend Gradient Overlay */}
            <div style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.2) 50%, rgba(0,0,0,0.65) 100%)',
              pointerEvents: 'none'
            }} />
          </>
        )}

        {/* Top Header Tag: Story Pill */}
        <div style={{
          position: 'relative',
          zIndex: 2,
          padding: '8px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span style={{
            fontSize: '0.7rem',
            fontWeight: 800,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            color: '#fff',
            padding: '3px 8px',
            borderRadius: '20px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            letterSpacing: '0.4px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.4)'
          }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: 'linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)',
              display: 'inline-block'
            }} />
            {isSharedStory ? 'Shared Story' : (isMyStory ? 'Your Story' : 'Story')}
          </span>

          <span style={{
            fontSize: '0.65rem',
            color: 'rgba(255,255,255,0.9)',
            background: 'rgba(0,0,0,0.5)',
            padding: '2px 7px',
            borderRadius: '10px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '3px'
          }}>
            <Eye size={11} /> View
          </span>
        </div>

        {/* Text Story Caption or Media Caption */}
        <div style={{
          position: 'relative',
          zIndex: 2,
          padding: '10px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          flex: 1
        }}>
          {sr?.caption ? (
            <p style={{
              margin: 0,
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#ffffff',
              textShadow: '0 2px 6px rgba(0,0,0,0.9)',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              lineHeight: 1.3
            }}>
              {sr.caption}
            </p>
          ) : !hasMedia && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              textAlign: 'center',
              color: 'rgba(255,255,255,0.9)',
              fontSize: '0.85rem',
              fontWeight: 700
            }}>
              ✨ Story
            </div>
          )}
        </div>
      </div>

      {/* 2. Reaction or Reply Bubble Content */}
      {isReaction ? (
        /* Instagram Style Story Reaction */
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '4px 6px',
          background: 'rgba(0,0,0,0.18)',
          borderRadius: '12px'
        }}>
          <span style={{
            fontSize: '2rem',
            lineHeight: 1,
            filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.4))',
            animation: 'pulseModalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
          }}>
            {reactionEmoji || '❤️'}
          </span>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>
              {isMyStory ? 'Reacted to your story' : 'You reacted to story'}
            </span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              Quick reaction
            </span>
          </div>
        </div>
      ) : isSparks ? (
        /* Sparks Tip on Story - Interactive tap to open Sparks Wallet & History */
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenSparksWallet) {
              onOpenSparksWallet();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('pulsechat_open_sparks_wallet'));
            }
          }}
          title="Click to view your Sparks Wallet & Balance"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '8px 12px',
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(217, 119, 6, 0.14))',
            border: '1.5px solid rgba(245, 158, 11, 0.45)',
            borderRadius: '14px',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, background 0.15s ease',
            boxShadow: '0 4px 14px rgba(245, 158, 11, 0.15)'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.3rem', filter: 'drop-shadow(0 2px 6px rgba(245, 158, 11, 0.6))' }}>⚡</span>
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#f59e0b' }}>
                {isMyStory ? `Tipped ⚡ ${tipSparks || 10} Sparks on your story!` : `Tipped ⚡ ${tipSparks || 10} Sparks on story!`}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'rgba(255, 255, 255, 0.75)', fontWeight: 600 }}>
                Tap to view Sparks Wallet & History
              </div>
            </div>
          </div>
          <span style={{
            fontSize: '0.72rem',
            padding: '3px 8px',
            borderRadius: '10px',
            background: 'rgba(245, 158, 11, 0.3)',
            color: '#fff',
            fontWeight: 700,
            whiteSpace: 'nowrap'
          }}>
            Wallet →
          </span>
        </div>
      ) : isSharedStory ? (
        /* Shared Story Card Footer */
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 8px',
          borderRadius: '12px',
          background: 'rgba(0,0,0,0.18)'
        }}>
          <span style={{ fontSize: '1.25rem' }}>⚡</span>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {isMine ? (message.content || 'Shared story') : `${message.senderName || 'Friend'} shared a story`}
            </span>
            {sr?.songTitle ? (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                🎵 {sr.songTitle} {sr.artistName ? `• ${sr.artistName}` : ''}
              </span>
            ) : (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Tap to view story
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Instagram Style Story Reply Message Text */
        <div style={{
          padding: '2px 4px'
        }}>
          <p style={{
            fontSize: '0.98rem',
            wordBreak: 'break-word',
            margin: 0,
            lineHeight: 1.45,
            fontWeight: 500,
            color: 'var(--text-main)'
          }}>
            {replyText || message.content}
          </p>
        </div>
      )}
    </div>
  );
}

function RichLinkPreview({ url, isMine }) {
  let hostname = '';
  try {
    hostname = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch (e) {
    return null;
  }
  if (!hostname) return null;

  const isYouTubeLink = hostname === 'youtube.com' || hostname === 'm.youtube.com' || hostname === 'youtu.be' || hostname === 'music.youtube.com';
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '6px', maxWidth: '100%' }}>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={e => e.stopPropagation()}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '8px 12px',
          borderRadius: '12px',
          background: isMine ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.08)',
          border: `1px solid ${isMine ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.12)'}`,
          textDecoration: 'none',
          color: 'inherit',
          maxWidth: '100%',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          transition: 'background 0.15s ease'
        }}
      >
        <img
          src={faviconUrl}
          alt=""
          onError={(e) => { e.target.style.display = 'none'; }}
          style={{ width: '22px', height: '22px', borderRadius: '6px', flexShrink: 0 }}
        />
        <div style={{ overflow: 'hidden', flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {hostname}
          </div>
          <div style={{ fontSize: '0.72rem', color: isMine ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {url}
          </div>
        </div>
        <ExternalLink size={14} style={{ opacity: 0.7, flexShrink: 0 }} />
      </a>
      {isYouTubeLink && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('pulsechat_open_watch_party', { detail: { url } }));
            }
          }}
          style={{
            alignSelf: 'flex-start',
            padding: '5px 11px',
            borderRadius: '12px',
            border: '1px solid rgba(244, 63, 94, 0.55)',
            background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.28), rgba(168, 85, 247, 0.25))',
            color: '#fff',
            fontSize: '0.74rem',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px'
          }}
        >
          <span>🍿</span>
          <span>Watch Together</span>
        </button>
      )}
    </div>
  );
}

function VoiceNotePlayer({ audioUrl, isMine, voiceFilter }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef(null);

  const bars = React.useMemo(() => {
    let hash = 0;
    const s = audioUrl || 'pulse_voice_audio';
    for (let i = 0; i < s.length; i++) hash = (hash << 5) - hash + s.charCodeAt(i);
    const res = [];
    for (let i = 0; i < 28; i++) {
      const v = Math.abs(Math.sin((hash + i * 27) * 0.38));
      res.push(Math.max(0.2, Math.min(1.0, v)));
    }
    return res;
  }, [audioUrl]);

  useEffect(() => {
    const initialSrc = getSyncCachedAudioUrl(audioUrl) || audioUrl;
    const audio = new Audio(initialSrc);
    audioRef.current = audio;

    if (!getSyncCachedAudioUrl(audioUrl)) {
      getOrCacheAudioBlobUrl(audioUrl).then(blobSrc => {
        if (blobSrc && blobSrc !== audioUrl && audioRef.current === audio && audio.paused) {
          audio.src = blobSrc;
        }
      }).catch(() => {});
    }

    audio.onloadedmetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime);
      if (!duration && audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    audio.onpause = () => setIsPlaying(false);

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, [audioUrl]);

  const togglePlay = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.playbackRate = playbackRate;
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handleSpeedToggle = (e) => {
    e.stopPropagation();
    const speeds = [1, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setPlaybackRate(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const handleSeek = (e, barIdx) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const progress = (barIdx + 1) / bars.length;
    audio.currentTime = progress * duration;
    setCurrentTime(audio.currentTime);
  };

  const formatTime = (secs) => {
    if (!secs || isNaN(secs) || !isFinite(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progressPct = duration > 0 ? (currentTime / duration) : 0;
  const filterBadgeMap = {
    deep: { name: 'Deep Voice', icon: '🤖', color: '#60a5fa' },
    helium: { name: 'Helium', icon: '🎈', color: '#f43f5e' },
    lofi: { name: 'Lofi Echo', icon: '📻', color: '#fbbf24' }
  };
  const filterBadge = voiceFilter ? filterBadgeMap[voiceFilter] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '220px', maxWidth: '280px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <button
          type="button"
          onClick={togglePlay}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: isMine ? '#ffffff' : 'linear-gradient(135deg, #6366f1, #a855f7)',
            color: isMine ? '#4f46e5' : '#ffffff',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: isPlaying
              ? (isMine ? '0 0 16px rgba(255,255,255,0.7)' : '0 0 16px rgba(99, 102, 241, 0.7)')
              : '0 3px 10px rgba(0,0,0,0.25)',
            transition: 'all 0.2s ease',
            transform: isPlaying ? 'scale(1.04)' : 'scale(1.0)'
          }}
          title={isPlaying ? 'Pause' : 'Play voice note'}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: '2px' }} />}
        </button>

        {/* Waveform Bars */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: 1, height: '34px', cursor: 'pointer', position: 'relative' }}>
          {bars.map((barHeight, idx) => {
            const barProgress = idx / bars.length;
            const isPlayed = barProgress <= progressPct;

            const barPixelHeight = Math.max(4, Math.round(barHeight * 28));

            return (
              <div
                key={idx}
                className={`pulse-audio-wave-bar ${isPlaying && isPlayed ? 'playing' : ''}`}
                onClick={(e) => handleSeek(e, idx)}
                style={{
                  flex: 1,
                  height: `${barPixelHeight}px`,
                  minHeight: '4px',
                  borderRadius: '3px',
                  background: isPlayed
                    ? (isMine ? '#ffffff' : 'linear-gradient(to top, #38bdf8, #818cf8)')
                    : (isMine ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)'),
                  boxShadow: (isPlaying && isPlayed)
                    ? (isMine ? '0 0 6px rgba(255,255,255,0.8)' : '0 0 8px rgba(56, 189, 248, 0.8)')
                    : 'none',
                  animationDelay: `${(idx % 8) * 0.08}s`,
                  transition: 'background 0.15s ease'
                }}
              />
            );
          })}
        </div>

        {/* Playback Speed Toggle (1x -> 1.5x -> 2x) */}
        <button
          type="button"
          onClick={handleSpeedToggle}
          style={{
            padding: '2px 7px',
            borderRadius: '10px',
            background: isMine ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.25)',
            border: `1px solid ${isMine ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.15)'}`,
            color: '#fff',
            fontSize: '0.68rem',
            fontWeight: 800,
            cursor: 'pointer',
            flexShrink: 0,
            letterSpacing: '0.2px'
          }}
          title="Change playback speed"
        >
          {playbackRate}x
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.68rem', opacity: 0.85, padding: '0 4px' }}>
        <span>{isPlaying ? formatTime(currentTime) : (duration > 0 ? formatTime(duration) : 'Voice note')}</span>
        {filterBadge ? (
          <span style={{ fontSize: '0.65rem', fontWeight: 700, color: filterBadge.color, background: 'rgba(0,0,0,0.25)', padding: '1px 6px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '3px' }}>
            <span>{filterBadge.icon}</span> {filterBadge.name}
          </span>
        ) : (
          <span>{duration > 0 ? formatTime(duration) : ''}</span>
        )}
      </div>
    </div>
  );
}

function MessageItem({
  message,
  isMine,
  chatId,
  senderName,
  onDeleteLocal,
  onDeleteTrigger,
  onRetryMessage,
  isMultiSelectMode,
  isSelected,
  onToggleSelect,
  onJoinGroupCall,
  onReply,
  senderIsPro,
  isSelectedForAction,
  onSelectForAction,
  isInActionSelectionMode = false,
  actionSelectedCount = 0,
  onToggleActionSelect,
  isStarred,
  onOpenUnlimitedEmoji,
  onOpenCustomizeReactions,
  onDismissAction,
  onOpenStory,
  onOpenSparksWallet,
  onEditDrawing,
  highlightSearchTerm = '',
  translationData,
  onTranslateMessage,
  onToggleTranslation,
  targetLang,
  socket,
  currentUser
}) {
  const [isPlaying, setIsPlaying] = useState(false);

  // Stable direct media handling without re-rendering blob swaps
  const isMediaImage = Boolean(message.mediaUrl && (message.type === 'image' || message.mediaType === 'image'));

  const [decryptedMediaUrl, setDecryptedMediaUrl] = useState('');
  const [decryptedMediaUrls, setDecryptedMediaUrls] = useState(null);

  useEffect(() => {
    let active = true;
    if (message.mediaUrl && message.mediaKey && message.mediaIv) {
      const mime = message.type === 'video'
        ? 'video/mp4'
        : ((message.type === 'voice' || message.type === 'audio')
          ? 'audio/webm'
          : (message.type === 'document' ? 'application/octet-stream' : 'image/jpeg'));
      getOrCacheDecryptedMediaUrl(message.mediaUrl, message.mediaKey, message.mediaIv, mime)
        .then(url => {
          if (active && url) setDecryptedMediaUrl(url);
        })
        .catch(() => {});
    } else if (message.audioUrl && message.mediaKey && message.mediaIv) {
      getOrCacheDecryptedMediaUrl(message.audioUrl, message.mediaKey, message.mediaIv, 'audio/webm')
        .then(url => {
          if (active && url) setDecryptedMediaUrl(url);
        })
        .catch(() => {});
    }

    if (Array.isArray(message.mediaUrls) && message.mediaUrls.length > 0 && Array.isArray(message.mediaItems) && message.mediaItems.length > 0) {
      const itemByUrl = new Map(message.mediaItems.filter(it => it?.url).map(it => [it.url, it]));
      Promise.all(message.mediaUrls.map((u) => {
        const enc = itemByUrl.get(u);
        if (enc?.mediaKey && enc?.mediaIv) {
          return getOrCacheDecryptedMediaUrl(u, enc.mediaKey, enc.mediaIv, 'image/jpeg').catch(() => u);
        }
        return Promise.resolve(u);
      })).then((resolved) => {
        if (active && Array.isArray(resolved)) setDecryptedMediaUrls(resolved);
      }).catch(() => {});
    } else {
      setDecryptedMediaUrls(null);
    }
    return () => { active = false; };
  }, [message.mediaUrl, message.audioUrl, message.mediaKey, message.mediaIv, message.type, message.mediaUrls, message.mediaItems]);

  const activeMediaUrl = decryptedMediaUrl || message.mediaUrl;
  const activeMediaUrls = decryptedMediaUrls || message.mediaUrls;
  const activeAudioUrl = decryptedMediaUrl || message.audioUrl;

  const [audioObj, setAudioObj] = useState(null);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [showThread, setShowThread] = useState(false);
  const [showViewOnceModal, setShowViewOnceModal] = useState(false);
  const [showFogSnapModal, setShowFogSnapModal] = useState(false);
  const [showMultiGallery, setShowMultiGallery] = useState(false);

  // Swipe-down to dismiss physics on fullscreen media lightbox
  const [imageDragY, setImageDragY] = useState(0);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const imageTouchStartRef = useRef({ y: 0, time: 0 });

  const handleImageTouchStart = (e) => {
    if (!e.touches || e.touches.length === 0) return;
    imageTouchStartRef.current = { y: e.touches[0].clientY, time: Date.now() };
    setIsDraggingImage(true);
  };

  const handleImageTouchMove = (e) => {
    if (!isDraggingImage || !e.touches || e.touches.length === 0) return;
    const diff = e.touches[0].clientY - imageTouchStartRef.current.y;
    if (diff > 0) {
      setImageDragY(diff);
    }
  };

  const handleImageTouchEnd = () => {
    if (!isDraggingImage) return;
    setIsDraggingImage(false);
    const elapsed = Date.now() - imageTouchStartRef.current.time;
    if (imageDragY > 80 || (imageDragY > 35 && elapsed < 250)) {
      setShowImagePreview(false);
      setImageDragY(0);
    } else {
      setImageDragY(0);
    }
  };
  const fogStorageKey = message?.id ? `pulse_fog_burned_${message.id}` : (message?._id ? `pulse_fog_burned_${message._id}` : null);
  const isFogBurnedLocally = (() => {
    if (!fogStorageKey) return false;
    try {
      return localStorage.getItem(fogStorageKey) === 'true';
    } catch {
      return false;
    }
  })();
  const [fogStatus, setFogStatus] = useState(() => {
    if (isFogBurnedLocally || message.fogSnapStatus === 'burned' || message.content === '🌫️ Fog Snap Evaporated' || (message.isFogSnap && !message.mediaUrl)) {
      return 'burned';
    }
    return message.fogSnapStatus || 'unrevealed';
  });
  const [showEditPoll, setShowEditPoll] = useState(false);
  const [viewedByState, setViewedByState] = useState(message.viewedBy || []);
  const [viewCountsState, setViewCountsState] = useState(message.viewCounts || {});

  useEffect(() => {
    if (message.viewedBy) setViewedByState(message.viewedBy);
    if (message.viewCounts) setViewCountsState(message.viewCounts);
  }, [message.viewedBy, message.viewCounts]);
  const [downloadState, setDownloadState] = useState(''); // '' | 'Saving...' | 'Saved!'
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [showLightboxControls, setShowLightboxControls] = useState(true);
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [isStarredLocally, setIsStarredLocally] = useState(() => isStarred);

  useEffect(() => {
    setIsStarredLocally(isStarred);
  }, [isStarred]);

  const handleToggleStar = () => {
    const targetId = message.id || message._id;
    if (!targetId) return;
    const nextState = !isStarredLocally;
    setIsStarredLocally(nextState);
    try {
      const storageKey = `pulsechat_starred_${chatId}`;
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const next = saved.includes(targetId) ? saved.filter(id => id !== targetId) : [...saved, targetId];
      localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('pulsechat_star_updated', { detail: { chatId, messageId: targetId } }));
    } catch {}
  };

  const handleForwardToTargets = async (targets, msgToFwd) => {
    if (!targets || !targets.length) return;
    const targetMsg = msgToFwd || message;
    for (const t of targets) {
      const targetIsGroup = !!t.isGroup;
      const targetChatId = targetIsGroup ? t.id : [currentUser.id, t.id].sort().join('_');
      const fwdTempId = 'fwd_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
      const fwdPayload = {
        chatId: targetChatId,
        senderId: currentUser.id,
        senderName: currentUser.displayName || currentUser.username || 'You',
        receiverId: targetIsGroup ? '' : t.id,
        isGroup: targetIsGroup,
        isForwarded: true,
        content: targetMsg.content || '',
        type: targetMsg.type || 'image',
        mediaUrl: targetMsg.mediaUrl || null,
        fileName: targetMsg.fileName || null,
        clientTempId: fwdTempId,
        timestamp: new Date().toISOString()
      };
      if (socket) {
        socket.emit('send_message', fwdPayload);
      }
    }
    setShowForwardModal(false);
  };
  const [showGiftUnboxModal, setShowGiftUnboxModal] = useState(false);
  const giftStorageKey = (message.type === 'gift' && message.id) ? `pulse_gift_unboxed_${message.id}` : null;
  const [isGiftUnboxed, setIsGiftUnboxed] = useState(() => {
    if (!giftStorageKey) return false;
    try {
      return localStorage.getItem(giftStorageKey) === 'true';
    } catch {
      return false;
    }
  });

  // Quick Reaction emojis sequence state
  const [quickReactions, setQuickReactions] = useState(() => getSavedQuickReactions());

  useEffect(() => {
    const handleQuickReactionsUpdate = (e) => {
      if (e.detail?.reactions) {
        setQuickReactions(e.detail.reactions);
      }
    };
    window.addEventListener('pulsechat_quick_reactions_updated', handleQuickReactionsUpdate);
    return () => window.removeEventListener('pulsechat_quick_reactions_updated', handleQuickReactionsUpdate);
  }, []);

  // Swipe-to-reply & Double-tap states
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [showHeartBurst, setShowHeartBurst] = useState(false);

  const touchStartXRef = useRef(0);
  const touchStartYRef = useRef(0);
  const isSwipingRef = useRef(false);
  const lastTouchTapRef = useRef(0);
  const lastMouseTapRef = useRef(0);
  const lastTouchTimeRef = useRef(0);
  const isMouseDownRef = useRef(false);
  const mouseStartXRef = useRef(0);
  const mouseStartYRef = useRef(0);
  const longPressTimerRef = useRef(null);
  const mouseLongPressTimerRef = useRef(null);
  const isLongPressRef = useRef(false);
  const justLongPressedRef = useRef(false);
  const lastDoubleTapTimeRef = useRef(0);

  useEffect(() => {
    if (!socket || (!message.isViewOnce && message.type !== 'viewOnce')) return;
    const handleViewOnceUpdate = ({ messageId, messageMongoId, viewedBy, viewCounts }) => {
      const isMatch = (
        messageId === message.id ||
        messageId === message._id ||
        messageId === message.clientTempId ||
        (messageMongoId && (messageMongoId === message._id || messageMongoId === message.id))
      );
      if (isMatch) {
        if (viewedBy) setViewedByState(viewedBy);
        if (viewCounts) setViewCountsState(viewCounts);
      }
    };
    socket.on('view_once_updated', handleViewOnceUpdate);
    return () => socket.off('view_once_updated', handleViewOnceUpdate);
  }, [socket, message.id, message._id, message.clientTempId]);

  useEffect(() => {
    if (!message.isFogSnap && !message.isDustImage) return;
    const handleFogBurned = ({ messageId }) => {
      if (messageId === message.id || messageId === message._id || messageId === message.clientTempId) {
        const origUrl = message.mediaUrl;
        setFogStatus('burned');
        message.fogSnapStatus = 'burned';
        message.mediaUrl = null;
        message.content = message.isDustImage ? 'Dust Image Evaporated' : '🌫️ Fog Snap Evaporated';
        if (origUrl) evictCachedMediaUrl(origUrl).catch(() => {});
        try {
          if (message.id) localStorage.setItem(`pulse_fog_burned_${message.id}`, 'true');
          if (message._id) localStorage.setItem(`pulse_fog_burned_${message._id}`, 'true');
        } catch (e) {}
        if (onDeleteLocal) {
          onDeleteLocal(message.id || message._id || message.clientTempId);
        }
      }
    };
    const handleFogRevealed = ({ messageId }) => {
      if (messageId === message.id || messageId === message._id || messageId === message.clientTempId) {
        setFogStatus('revealed');
      }
    };
    const handleDustDissolved = (data) => {
      const targetId = data?.messageId || data?.messageMongoId || data?.clientTempId;
      if (targetId && (targetId === message.id || targetId === message._id || targetId === message.clientTempId)) {
        const origUrl = message.mediaUrl;
        setFogStatus('burned');
        message.fogSnapStatus = 'burned';
        message.mediaUrl = null;
        message.content = 'Dust Image Evaporated';
        if (origUrl) evictCachedMediaUrl(origUrl).catch(() => {});
        try {
          if (message.id) localStorage.setItem(`pulse_fog_burned_${message.id}`, 'true');
          if (message._id) localStorage.setItem(`pulse_fog_burned_${message._id}`, 'true');
        } catch (e) {}
        if (onDeleteLocal) {
          onDeleteLocal(message.id || message._id || message.clientTempId);
        }
      }
    };
    if (socket) {
      socket.on('fog_snap_burned', handleFogBurned);
      socket.on('fog_snap_revealed', handleFogRevealed);
      socket.on('stealth_dust_dissolved', handleDustDissolved);
    }
    const handleWindowFogBurned = (e) => {
      if (e.detail?.messageId === message.id || e.detail?.messageId === message._id || e.detail?.messageId === message.clientTempId) {
        handleFogBurned({ messageId: e.detail.messageId });
      }
    };
    window.addEventListener('pulsechat_fog_snap_burned', handleWindowFogBurned);
    window.addEventListener('pulsechat_stealth_dust_dissolved', handleDustDissolved);

    return () => {
      if (socket) {
        socket.off('fog_snap_burned', handleFogBurned);
        socket.off('fog_snap_revealed', handleFogRevealed);
        socket.off('stealth_dust_dissolved', handleDustDissolved);
      }
      window.removeEventListener('pulsechat_fog_snap_burned', handleWindowFogBurned);
      window.removeEventListener('pulsechat_stealth_dust_dissolved', handleDustDissolved);
    };
  }, [socket, message.id, message._id, message.clientTempId, message.isFogSnap, message.isDustImage]);

  const isFogBurned = Boolean(
    fogStatus === 'burned' ||
    message.fogSnapStatus === 'burned' ||
    message.content === '🌫️ Fog Snap Evaporated' ||
    message.content === 'Dust Image Evaporated' ||
    isFogBurnedLocally
  );

  const viewLimit = message.viewLimit || (message.isViewTwice ? 2 : 1);
  const myUserId = String(currentUser?.id || currentUser?._id || '');
  const myLocalViewCount = isMine ? 0 : parseInt(localStorage.getItem(`pulse_view_count_${message.id || message._id}`) || '0', 10);
  const serverViewCount = isMine ? 0 : (viewCountsState?.[myUserId] || message.viewCounts?.[myUserId] || 0);
  const currentViewCount = Math.max(myLocalViewCount, serverViewCount);

  // Filter out sender ID from viewedByState so sender viewing never marks it opened for recipient
  const recipientViews = (viewedByState || []).filter(uid => String(uid) !== String(message.senderId) && uid !== 'sender').map(String);
  const recipientViewCountsTotal = Object.entries(viewCountsState || message.viewCounts || {}).reduce((acc, [uid, count]) => {
    return (String(uid) !== String(message.senderId) && uid !== 'sender') ? acc + (Number(count) || 0) : acc;
  }, 0);
  const hasRecipientOpened = Boolean(
    (message.isViewOnce || message.isViewTwice || message.viewLimit) && (
      recipientViews.length > 0 ||
      recipientViewCountsTotal >= viewLimit
    )
  );
  const isConsumedByMe = !isMine && (
    currentViewCount >= viewLimit ||
    recipientViews.includes(myUserId)
  );
  const isAlreadyViewed = isMine ? hasRecipientOpened : isConsumedByMe;

  const handleOpenViewOnce = (e) => {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    if (isConsumedByMe) return;
    setShowViewOnceModal(true);
  };

  const handleMarkViewed = () => {
    if (isMine) return; // Sender previewing their own message must never consume view count or mark viewed!
    const nextCount = currentViewCount + 1;
    try {
      localStorage.setItem(`pulse_view_count_${message.id || message._id}`, String(nextCount));
    } catch {}
    setViewCountsState(prev => ({ ...prev, [myUserId]: nextCount }));
    if (nextCount >= viewLimit) {
      setViewedByState(prev => [...prev, myUserId]);
      if (message.mediaUrl) evictCachedMediaUrl(message.mediaUrl).catch(() => {});
    }
    if (socket && myUserId) {
      socket.emit('view_once_opened', { messageId: message.id || message._id, userId: myUserId, chatId });
    }
  };

  const handleDownloadMedia = async (e, customUrl, customFileName) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const targetUrl = customUrl || activeMediaUrl || message.mediaUrl;
    if (!targetUrl || message.isViewOnce || message.isFogSnap) return;

    setDownloadState('Saving...');

    try {
      let fileName = customFileName || message.fileName;
      if (!fileName) {
        const isDrawing = message.content?.includes('drawing') || (message.type === 'image' && !message.fileName);
        const ext = message.type === 'video' ? 'mp4' : (message.type === 'document' ? 'bin' : 'png');
        fileName = `${isDrawing ? 'pulsechat_drawing' : (message.type === 'video' ? 'pulsechat_video' : 'pulsechat_image')}_${Date.now()}.${ext}`;
      }

      if (targetUrl.startsWith('data:') || targetUrl.startsWith('blob:')) {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        try {
          const res = await fetch(targetUrl, { mode: 'cors' });
          if (!res.ok) throw new Error('Fetch failed');
          const blob = await res.blob();
          const objectUrl = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => window.URL.revokeObjectURL(objectUrl), 2000);
        } catch (fetchErr) {
          const link = document.createElement('a');
          link.href = targetUrl;
          link.download = fileName;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      }

      setDownloadState('Saved!');
      setTimeout(() => setDownloadState(''), 2000);
    } catch (err) {
      console.error('Failed to download media:', err);
      setDownloadState('Error');
      setTimeout(() => setDownloadState(''), 2000);
    }
  };

  const toggleAudio = () => {
    if (!message.audioUrl) return;
    if (isPlaying && audioObj) {
      audioObj.pause();
      setIsPlaying(false);
    } else {
      const initialSrc = getSyncCachedAudioUrl(message.audioUrl) || message.audioUrl;
      const audio = audioObj || new Audio(initialSrc);
      if (!audioObj) setAudioObj(audio);
      getOrCacheAudioBlobUrl(message.audioUrl).catch(() => {});

      audio.play().then(() => {
        setIsPlaying(true);
      }).catch(err => {
        console.error("Audio playback error:", err);
        setIsPlaying(false);
      });

      audio.onended = () => setIsPlaying(false);
      audio.onpause = () => setIsPlaying(false);
    }
  };

  const handleReact = (emoji, forceAdd = false) => {
    recordRecentReaction(emoji);
    const targetMsgId = message.id || message._id || message.clientTempId;
    const myId = currentUser?.id || currentUser?._id;
    if (!targetMsgId || !myId) return;

    // 1. Optimistic update: Update reactions map immediately
    const existingReactions = { ...(message.reactions || {}) };
    const currentList = Array.isArray(existingReactions[emoji]) ? [...existingReactions[emoji]] : [];
    const isAlreadyReacted = currentList.includes(myId);

    if (isAlreadyReacted && !forceAdd) {
      existingReactions[emoji] = currentList.filter(id => id !== myId);
      if (existingReactions[emoji].length === 0) {
        delete existingReactions[emoji];
      }
    } else if (!isAlreadyReacted) {
      existingReactions[emoji] = [...currentList, myId];
    } else {
      // Already reacted and forceAdd is true: keep reaction, trigger animation burst
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pulsechat_trigger_emoji_burst', {
          detail: { emoji: emoji || '❤️', mode: 'reaction', duration: 2 }
        }));
      }
      setShowContextMenu(false);
      if (onDismissAction) onDismissAction();
      return;
    }

    message.reactions = existingReactions;

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_optimistic_reaction', {
        detail: { messageId: targetMsgId, reactions: existingReactions }
      }));
    }

    // 2. Emit to socket for DB persistence & sync
    if (socket) {
      socket.emit('add_reaction', { messageId: targetMsgId, chatId, emoji, userId: myId, reactions: existingReactions });
      if (!isMine) {
        const isCurGhost = (typeof window !== 'undefined' && localStorage.getItem('pulsechat_ghost_global') === 'true') || Boolean(currentUser?.hideReadReceipts);
        if (!isCurGhost) {
          socket.emit('mark_read', { messageId: targetMsgId, chatId, senderId: message.senderId });
          socket.emit('mark_chat_read', { chatId, userId: myId });
        }
      }
    }

    if (!isAlreadyReacted && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_trigger_emoji_burst', {
        detail: { emoji: emoji || '❤️', mode: 'reaction', duration: 3 }
      }));
    }
    setShowContextMenu(false);
    if (onDismissAction) onDismissAction();
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastDoubleTapTimeRef.current < 450) {
      return; // Ignore duplicate synthetic events within 450ms
    }
    lastDoubleTapTimeRef.current = now;

    // Cancel any pending long press so action menu does NOT pop up
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (mouseLongPressTimerRef.current) {
      clearTimeout(mouseLongPressTimerRef.current);
      mouseLongPressTimerRef.current = null;
    }
    isLongPressRef.current = false;
    justLongPressedRef.current = true;
    setTimeout(() => { justLongPressedRef.current = false; }, 400);

    // Dismiss any open action sheet so it doesn't show up on double tap
    if (onDismissAction) onDismissAction();
    setShowContextMenu(false);

    // Always add heart reaction on double tap (triggers single Instagram Story popup)
    handleReact('❤️', true);
  };

  // Touch Long-Press Selection & Swipe-to-Reply Detection
  const handleTouchStart = (e) => {
    lastTouchTimeRef.current = Date.now();
    if (isMultiSelectMode || isInActionSelectionMode) return;
    // Tapping on button, pill, or interactive controls must never trigger message selection or swipe
    if (e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, [role="button"], .interactive-action')) {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      return;
    }
    const touch = e.touches[0];
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
    isSwipingRef.current = false;
    isLongPressRef.current = false;

    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    // Deliberate hold threshold (1.8s) so scrolling NEVER accidentally selects
    longPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      justLongPressedRef.current = true;
      setTimeout(() => {
        justLongPressedRef.current = false;
      }, 500);
      // Tactile haptic vibration feel on selection
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate([70, 40, 70]); } catch (err) {}
      }
      if (onSelectForAction) {
        onSelectForAction(message);
      }
    }, 1800);
  };

  const handleTouchMove = (e) => {
    lastTouchTimeRef.current = Date.now();
    if (isMultiSelectMode) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartXRef.current;
    const deltaY = Math.abs(touch.clientY - touchStartYRef.current);

    // Cancel long press immediately if finger moved even slightly (scrolling started)
    if (Math.abs(deltaX) > 6 || deltaY > 6) {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }

    if (isLongPressRef.current) return;

    // Swipe right to reply (WhatsApp style)
    if (deltaX > 8 && deltaX > deltaY) {
      isSwipingRef.current = true;
      setIsDragging(true);
      const swipeDistance = Math.min(deltaX * 0.55, 65);
      setDragX(swipeDistance);
    }
  };

  const handleTouchEnd = (e) => {
    lastTouchTimeRef.current = Date.now();
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      justLongPressedRef.current = true;
      setTimeout(() => {
        justLongPressedRef.current = false;
      }, 500);
      return;
    }
    if (isMultiSelectMode) return;
    if (isSwipingRef.current) {
      if (dragX >= 35 && onReply) {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(35); } catch (err) {}
        }
        onReply(message);
      }
    } else {
      // Don't treat taps on buttons or pills as double-tap reactions
      const isInteractiveTarget = e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, [role="button"], .interactive-action');
      if (!isInteractiveTarget) {
        // Strict Double Tap check: ONLY two separate physical taps between 70ms and 320ms
        const now = Date.now();
        const diff = now - lastTouchTapRef.current;
        if (diff > 70 && diff < 320) {
          handleDoubleTap();
          lastTouchTapRef.current = 0;
        } else {
          lastTouchTapRef.current = now;
        }
      }
    }

    isSwipingRef.current = false;
    setIsDragging(false);
    setDragX(0);
  };

  // Desktop Mouse Drag to Swipe & Long-Press Select
  const handleMouseDown = (e) => {
    // Ignore synthetic mouse events dispatched by touch devices
    if (Date.now() - lastTouchTimeRef.current < 900) return;
    if (isMultiSelectMode || isInActionSelectionMode || e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, [role="button"], .interactive-action')) {
      return;
    }
    isMouseDownRef.current = true;
    mouseStartXRef.current = e.clientX;
    mouseStartYRef.current = e.clientY;
    isLongPressRef.current = false;

    if (mouseLongPressTimerRef.current) clearTimeout(mouseLongPressTimerRef.current);
    mouseLongPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      justLongPressedRef.current = true;
      setTimeout(() => {
        justLongPressedRef.current = false;
      }, 500);
      if (onSelectForAction) {
        onSelectForAction(message);
      }
    }, 1800);
  };

  const handleMouseMove = (e) => {
    if (Date.now() - lastTouchTimeRef.current < 900) return;
    if (!isMouseDownRef.current || isMultiSelectMode) return;
    const deltaX = e.clientX - mouseStartXRef.current;
    const deltaY = Math.abs(e.clientY - mouseStartYRef.current);
    if (Math.abs(deltaX) > 6 || deltaY > 6) {
      if (mouseLongPressTimerRef.current) {
        clearTimeout(mouseLongPressTimerRef.current);
        mouseLongPressTimerRef.current = null;
      }
    }
    if (isLongPressRef.current) return;
    if (deltaX > 6) {
      setIsDragging(true);
      const swipeDistance = Math.min(deltaX * 0.55, 65);
      setDragX(swipeDistance);
    }
  };

  const handleMouseUp = (e) => {
    if (Date.now() - lastTouchTimeRef.current < 900) return;
    if (mouseLongPressTimerRef.current) {
      clearTimeout(mouseLongPressTimerRef.current);
      mouseLongPressTimerRef.current = null;
    }
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      justLongPressedRef.current = true;
      setTimeout(() => {
        justLongPressedRef.current = false;
      }, 500);
    }
    if (isMouseDownRef.current) {
      if (dragX >= 35 && onReply && !justLongPressedRef.current) {
        onReply(message);
      } else if (!isLongPressRef.current && !justLongPressedRef.current && dragX < 6) {
        const isInteractiveTarget = e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, [role="button"], .interactive-action');
        if (!isInteractiveTarget) {
          const now = Date.now();
          const diff = now - lastMouseTapRef.current;
          if (diff > 70 && diff < 320) {
            handleDoubleTap();
            lastMouseTapRef.current = 0;
          } else {
            lastMouseTapRef.current = now;
          }
        }
      }
      isMouseDownRef.current = false;
      setIsDragging(false);
      setDragX(0);
    }
  };

  const handleVotePoll = (optionId) => {
    if (socket && message.pollData) {
      socket.emit('vote_poll', {
        messageId: message.id,
        optionId,
        userId: currentUser.id,
        chatId
      });
    }
  };

  const handleEditPoll = (updatedPollData) => {
    if (socket) {
      socket.emit('edit_poll', {
        messageId: message.id,
        chatId,
        pollData: updatedPollData
      });
    }
  };

  const handleUnsendForEveryone = () => {
    if (socket) {
      socket.emit('delete_message', { messageId: message.id, chatId });
    }
    if (onDeleteTrigger) onDeleteTrigger(message.id);
    setShowContextMenu(false);
  };

  const handleDeleteForMe = () => {
    if (onDeleteLocal) onDeleteLocal(message.id);
    if (onDeleteTrigger) onDeleteTrigger(message.id);
    setShowContextMenu(false);
  };

  const timeStr = new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isPureMedia = (message.type === 'image' || message.type === 'video') && !message.isViewOnce && !message.isFogSnap && Boolean(message.mediaUrl) && !message.content?.trim();

  // Calculate total votes for poll (safely check options is an array)
  const pollData = message.pollData;
  const totalVotes = (pollData && Array.isArray(pollData.options))
    ? pollData.options.reduce((acc, opt) => acc + (opt.votes?.length || 0), 0)
    : 0;

  // Emotion Tag helper for Voice Notes
  const getEmotionTag = (msgId) => {
    const emotions = [
      { label: 'Calm', emoji: '😌', color: '#10b981' },
      { label: 'Excited', emoji: '🔥', color: '#f59e0b' },
      { label: 'Casual', emoji: '💬', color: '#6366f1' }
    ];
    const safeStr = typeof msgId === 'string' ? msgId : String(msgId || 'msg');
    const index = Math.abs(safeStr.split('').reduce((a, b) => a + b.charCodeAt(0), 0)) % emotions.length;
    return emotions[index];
  };

  if (isFogBurned && (message.isFogSnap || message.isDustImage)) {
    return null;
  }

  if (message.type === 'deleted') {
    return (
      <div style={{
        alignSelf: isMine ? 'flex-end' : 'flex-start',
        maxWidth: '78%',
        fontStyle: 'italic',
        fontSize: '0.82rem',
        padding: '6px 14px',
        background: 'rgba(24, 24, 27, 0.92)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '14px',
        color: '#9ca3af',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px'
      }}>
        <span style={{ opacity: 0.8 }}>🚫</span>
        <span>This message was deleted</span>
      </div>
    );
  }

  if (message.type === 'system') {
    return (
      <div style={{
        alignSelf: 'center',
        margin: '10px auto',
        maxWidth: '85%',
        textAlign: 'center',
        background: 'rgba(99, 102, 241, 0.12)',
        border: '1px solid rgba(99, 102, 241, 0.25)',
        borderRadius: '16px',
        padding: '6px 14px',
        fontSize: '0.78rem',
        color: 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        boxShadow: '0 1px 4px rgba(0,0,0,0.1)'
      }}>
        <span>{message.content}</span>
      </div>
    );
  }

  const hasMessageReactions = Boolean(
    message.reactions && Object.values(message.reactions).some(u => Array.isArray(u) && u.length > 0)
  );

  return (
    <div
      id={`msg-${message.id || message._id || message.clientTempId}`}
      className={`message-item-contain ${isSelectedForAction ? 'selected-for-action' : ''} ${hasMessageReactions ? 'has-reactions' : ''}`}
      onClick={(e) => {
        if (isInActionSelectionMode) {
          e.stopPropagation();
          if (onToggleActionSelect) onToggleActionSelect(message);
          else if (onSelectForAction) onSelectForAction(message);
          return;
        }
        if (isMultiSelectMode) {
          if (onToggleSelect) onToggleSelect(message.id);
        } else if (!isSelectedForAction && onDismissAction) {
          onDismissAction();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onDoubleClick={(e) => {
        if (!isMultiSelectMode && !isInActionSelectionMode) {
          e.stopPropagation();
          handleDoubleTap();
        }
      }}
      style={{
        alignSelf: isMine ? 'flex-end' : 'flex-start',
        maxWidth: '78%',
        minWidth: message.pollData ? '230px' : '68px',
        paddingBottom: hasMessageReactions ? '14px' : undefined,
        position: 'relative',
        cursor: (isMultiSelectMode || isInActionSelectionMode) ? 'pointer' : 'default',
        touchAction: isInActionSelectionMode ? 'auto' : 'pan-y',
        zIndex: isSelectedForAction ? 55 : (isInActionSelectionMode ? 45 : (isMultiSelectMode ? 10 : 1))
      }}
    >
      {/* Action Multi-Select Checkmark badge */}
      {isSelectedForAction && (
        <div
          style={{
            position: 'absolute',
            top: '-6px',
            [isMine ? 'left' : 'right']: '-6px',
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            background: 'var(--accent)',
            boxShadow: '0 2px 8px rgba(99, 102, 241, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            pointerEvents: 'none'
          }}
        >
          <Check size={12} color="#fff" strokeWidth={3} />
        </div>
      )}

      {/* Swipe to Reply Indicator */}
      {dragX > 6 && (
        <div
          className="swipe-reply-indicator"
          style={{
            opacity: Math.min(dragX / 35, 1),
            transform: `translateY(-50%) scale(${Math.min(0.5 + (dragX / 70), 1)})`
          }}
        >
          <CornerUpLeft size={16} />
        </div>
      )}

      {/* Selection Checkbox indicator when in Multi-Select Mode */}
      {isMultiSelectMode && (
        <div style={{
          position: 'absolute',
          top: '50%',
          transform: 'translateY(-50%)',
          [isMine ? 'left' : 'right']: '-34px',
          width: '22px',
          height: '22px',
          borderRadius: '6px',
          border: isSelected ? 'none' : '2px solid var(--text-muted)',
          background: isSelected ? 'var(--accent)' : 'rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'all 0.15s ease',
          zIndex: 10
        }}>
          {isSelected && <Check size={14} color="#fff" className="check-pop-icon" />}
        </div>
      )}

      {/* Group Chat Sender Name */}
      {!isMine && message.isGroup && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: '600', color: 'var(--accent)', marginBottom: '3px', marginLeft: '6px' }}>
          <span>{senderName || 'Group Member'}</span>
          {senderIsPro && (
            <PulseVipBadge size={14} showLabel={false} />
          )}
        </div>
      )}

      <div
        className={(message.type !== 'gift' && message.type !== '3d_text' && !isPureMedia)
          ? `pulse-cloud-bubble ${isMine ? 'pulse-cloud-mine' : 'pulse-cloud-theirs'}`
          : undefined}
        onClick={(e) => {
          if (justLongPressedRef.current) {
            e.stopPropagation();
            e.preventDefault();
            return;
          }
          if (isInActionSelectionMode) {
            e.stopPropagation();
            if (onToggleActionSelect) onToggleActionSelect(message);
            else if (onSelectForAction) onSelectForAction(message);
            return;
          }
          if (isSelectedForAction) {
            e.stopPropagation();
          }
        }}
        onContextMenu={(e) => {
          if (!isMultiSelectMode) {
            e.preventDefault();
            if (isInActionSelectionMode && onToggleActionSelect) {
              onToggleActionSelect(message);
            } else if (onSelectForAction) {
              onSelectForAction(message);
            }
          }
        }}
        style={{
          background: (message.type === 'gift' || message.type === '3d_text')
            ? ((isSelected || isSelectedForAction) ? 'rgba(99, 102, 241, 0.25)' : 'transparent')
            : message.status === 'pending'
              ? (isMine ? 'linear-gradient(155deg, rgba(107, 114, 128, 0.85), rgba(55, 65, 81, 0.88))' : 'rgba(55, 65, 81, 0.78)')
              : ((isSelected || isSelectedForAction)
                ? 'rgba(99, 102, 241, 0.32)'
                : (isPureMedia ? 'transparent' : undefined)),
          color: isMine ? '#ffffff' : 'var(--text-main)',
          padding: isPureMedia ? '3px' : ((message.type === 'gift' || message.type === '3d_text') ? '2px 4px' : '8px 13px'),
          borderRadius: isPureMedia
            ? '16px'
            : (isMine ? '20px 5px 18px 16px' : '5px 20px 16px 18px'),
          boxShadow: isSelectedForAction
            ? '0 0 22px rgba(99, 102, 241, 0.55), 0 6px 16px rgba(0,0,0,0.32)'
            : ((message.type === 'gift' || message.type === '3d_text' || isPureMedia)
              ? '0 2px 8px rgba(0,0,0,0.18)'
              : undefined),
          border: isSelectedForAction
            ? '1.5px solid var(--accent)'
            : (isSelected
              ? '1.5px solid var(--accent)'
              : (message.status === 'pending'
                ? '1px dashed rgba(156, 163, 175, 0.45)'
                : ((message.type === 'gift' || message.type === '3d_text' || isPureMedia)
                  ? 'none'
                  : (isMine ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid rgba(255, 255, 255, 0.08)')))),
          transform: dragX !== 0 ? `translateX(${dragX}px)` : undefined,
          transition: isDragging ? 'none' : (dragX !== 0 ? 'transform 0.25s cubic-bezier(0.2, 0.9, 0.3, 1)' : undefined),
          userSelect: isDragging ? 'none' : 'auto',
          position: 'relative',
          filter: 'none',
          opacity: 1
        }}
      >
        {/* Forwarded Message Header (WhatsApp Style) */}
        {message.isForwarded && (
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '0.72rem',
            fontStyle: 'italic',
            color: isMine ? 'rgba(255, 255, 255, 0.72)' : 'var(--text-muted)',
            marginBottom: '4px',
            userSelect: 'none'
          }}>
            <Forward size={13} style={{ flexShrink: 0 }} />
            <span>Forwarded</span>
          </div>
        )}

        {/* Quoted Reply Preview (WhatsApp Style) */}
        {message.replyTo && (
          <div style={{
            background: 'rgba(0,0,0,0.18)',
            borderLeft: '3px solid var(--accent)',
            borderRadius: '8px',
            padding: '6px 10px',
            marginBottom: '8px',
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
            maxWidth: '100%',
            overflow: 'hidden'
          }}>
            <div style={{ fontWeight: 700, color: 'var(--accent)', marginBottom: '2px', fontSize: '0.75rem' }}>
              {message.replyTo.senderName || 'Someone'}
            </div>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: 0.9 }}>
              {message.replyTo.type === 'text'
                ? (message.replyTo.content || '')
                : message.replyTo.type === 'voice'
                  ? '🎤 Voice note'
                  : message.replyTo.type === 'image'
                    ? '🖼️ Photo'
                    : message.replyTo.type === 'video'
                      ? '🎥 Video'
                      : `${message.replyTo.type || 'Message'}`}
            </div>
          </div>
        )}

        {/* Anonymous Pulse Secret Message */}
        {message.type === 'anonymous_pulse' && (
          <AnonymousPulseCard message={message} currentUser={currentUser} />
        )}

        {/* Stealth Dust Note Message */}
        {message.type === 'stealth_dust' && (
          <StealthDustCard message={message} chatId={chatId} isMine={isMine} socket={socket} />
        )}

        {/* Voice Note Message */}
        {message.type === 'voice' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <VoiceNotePlayer audioUrl={activeAudioUrl} isMine={isMine} voiceFilter={message.voiceFilter} />

            {/* AI Voice Emotion Tag */}
            {(() => {
              const emotion = getEmotionTag(message.id);
              return (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', background: 'rgba(0,0,0,0.2)', padding: '2px 8px', borderRadius: '10px', width: 'fit-content', color: emotion.color }}>
                  <Sparkles size={11} /> Tone: {emotion.emoji} {emotion.label}
                </div>
              );
            })()}
          </div>
        )}

        {/* Instagram-Style Story Reply / Reaction / Shared Story Message */}
        {(message.type === 'story_reply' || Boolean(message.storyReply) || (
          message.content && (
            message.content.startsWith('Replied to your story:') ||
            message.content.startsWith('You replied: ') ||
            (message.content.startsWith('Reacted ') && message.content.includes('story')) ||
            (message.content.startsWith('Tipped ') && message.content.includes('story')) ||
            message.content.startsWith('Shared ') ||
            message.content.includes("'s story")
          )
        )) ? (
          <StoryReplyCard
            message={message}
            isMine={isMine}
            onOpenStory={onOpenStory}
            onOpenSparksWallet={onOpenSparksWallet}
          />
        ) : ((!message.type || message.type === 'text') && (() => {
          const urlMatch = message.content && message.content.match(/(https?:\/\/[^\s]+)/);
          const renderTextWithHighlight = (content) => {
            if (!highlightSearchTerm || !content) return content;
            const term = highlightSearchTerm.trim().toLowerCase();
            if (!term) return content;
            const parts = content.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
            return parts.map((part, i) =>
              part.toLowerCase() === term ? (
                <mark
                  key={i}
                  style={{
                    background: '#f59e0b',
                    color: '#000',
                    borderRadius: '4px',
                    padding: '0 3px',
                    fontWeight: 800,
                    boxShadow: '0 0 8px rgba(245, 158, 11, 0.6)'
                  }}
                >
                  {part}
                </mark>
              ) : (
                part
              )
            );
          };
          return (
            <div>
              {message.isEncrypted && !message.content && !message._decrypted ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted, #94a3b8)', fontStyle: 'italic', fontSize: '0.88rem', padding: '2px 0' }}>
                  <Lock size={13} style={{ flexShrink: 0, opacity: 0.8 }} />
                  <span>Decrypting message...</span>
                </div>
              ) : (
                <p style={{ fontSize: '0.98rem', wordBreak: 'break-word', margin: 0, lineHeight: 1.45 }}>
                  {renderTextWithHighlight(message.content)}
                </p>
              )}
              {urlMatch && urlMatch[0] && (
                <RichLinkPreview url={urlMatch[0]} isMine={isMine} />
              )}
              {/* Live In-Line Translation */}
              {translationData ? (
                <div style={{
                  marginTop: '6px',
                  paddingTop: '6px',
                  borderTop: isMine ? '1px solid rgba(255,255,255,0.2)' : '1px solid rgba(255,255,255,0.1)',
                  fontSize: '0.86rem',
                  lineHeight: 1.4
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '3px' }}>
                    <span style={{ fontSize: '0.66rem', fontWeight: 800, color: isMine ? '#fde047' : '#38bdf8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Globe size={11} /> {translationData.isLoading ? 'Translating...' : `Translated (${translationData.sourceLang?.toUpperCase() || 'AUTO'} ➔ ${translationData.targetLang?.toUpperCase() || targetLang?.toUpperCase()}):`}
                    </span>
                    {!translationData.isLoading && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTranslation && onToggleTranslation(message.id);
                        }}
                        style={{ background: 'none', border: 'none', color: isMine ? '#e0e7ff' : '#94a3b8', fontSize: '0.66rem', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                      >
                        {translationData.showTranslated !== false ? 'Hide' : 'Show'}
                      </button>
                    )}
                  </div>
                  {translationData.isLoading ? (
                    <div style={{ fontSize: '0.74rem', color: isMine ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.6)', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span>Translating text...</span>
                    </div>
                  ) : (translationData.showTranslated !== false && translationData.translatedText) ? (
                    <div style={{ color: isMine ? '#fff' : '#f1f5f9', fontWeight: 500 }}>
                      {translationData.translatedText}
                    </div>
                  ) : null}
                </div>
              ) : onTranslateMessage ? (
                <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTranslateMessage(message.id, message.content);
                    }}
                    title="Translate message to your language"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '2px 0',
                      color: 'var(--text-muted)',
                      fontSize: '0.68rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      cursor: 'pointer',
                      opacity: 0.85
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
                    onMouseLeave={(e) => e.currentTarget.style.opacity = '0.85'}
                  >
                    <Globe size={11} color="#38bdf8" />
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>Translate</span>
                  </button>
                </div>
              ) : null}
            </div>
          );
        })())}

        {/* WhatsApp-Style Minimalist View Once / Twice View Media Message */}
        {(message.type === 'image' || message.type === 'video') && message.isViewOnce && !message.isFogSnap && (
          <div style={{ padding: '2px 0' }}>
            {isAlreadyViewed ? (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                borderRadius: '16px',
                background: 'rgba(255, 255, 255, 0.05)',
                color: 'var(--text-muted, #94a3b8)',
                fontSize: '0.9rem',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, opacity: 0.65 }}>
                  <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3" />
                  <path d="M8.5 12.5l2.5 2.5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span style={{ fontWeight: 500 }}>Opened</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenViewOnce}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 12px',
                  borderRadius: '16px',
                  background: 'rgba(255, 255, 255, 0.12)',
                  color: '#fff',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  cursor: 'pointer',
                  fontSize: '0.92rem',
                  fontWeight: 500,
                  transition: 'transform 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                  <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3" />
                  <text
                    x="12"
                    y="15.5"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="800"
                    fill="currentColor"
                    fontFamily="sans-serif"
                  >
                    {String(viewLimit || 1)}
                  </text>
                </svg>
                <span>{message.type === 'video' ? 'Video' : 'Photo'}</span>
              </button>
            )}
          </div>
        )}

        {/* WhatsApp-Style Minimalist Dust Image (Scratch-to-Reveal / 10s Burn) */}
        {(message.type === 'image' || message.type === 'video') && message.isFogSnap && (
          <div style={{ padding: '2px 0' }}>
            {isFogBurned ? null : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowFogSnapModal(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 12px',
                  borderRadius: '16px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#fff',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  cursor: 'pointer',
                  fontSize: '0.92rem',
                  fontWeight: 500,
                  transition: 'transform 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, color: '#f59e0b' }}>
                  <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3" />
                  <text
                    x="12"
                    y="15.5"
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="800"
                    fill="currentColor"
                    fontFamily="sans-serif"
                  >
                    10s
                  </text>
                </svg>
                <span>{message.type === 'video' ? 'Video' : 'Photo'}</span>
              </button>
            )}
          </div>
        )}

        {/* Multi-Photo Stack (Instagram Card Deck) */}
        {(message.type === 'image_group' || (Array.isArray(message.mediaUrls) && message.mediaUrls.length > 1)) && (
          <div style={{ position: 'relative', margin: '4px 0 6px 0', maxWidth: '100%' }}>
            {/* Top Stack Header (e.g. ♡ Suhani sent 4 photos) */}
            <div style={{
              fontSize: '0.86rem',
              fontWeight: 600,
              color: 'var(--text-main, #fff)',
              marginBottom: '10px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <span style={{ color: '#ec4899', fontSize: '0.95rem' }}>♡</span>
              <span>{isMine ? 'You' : (senderName || 'User')} sent {message.mediaUrls.length} photos</span>
            </div>

            {/* Stacked Cards Deck */}
            <div
              onClick={() => setShowMultiGallery(true)}
              style={{
                position: 'relative',
                width: '230px',
                height: '280px',
                cursor: 'pointer',
                margin: '8px auto 14px 10px',
                userSelect: 'none'
              }}
              title="Click to view all photos"
            >
              {(activeMediaUrls || message.mediaUrls).slice(0, 4).map((url, idx, arr) => {
                const count = arr.length;
                let rot = 0;
                let transX = 0;
                let transY = 0;
                if (count > 1) {
                  if (idx === 0) { rot = -8; transX = -12; transY = -4; }
                  else if (idx === 1) { rot = 6; transX = 10; transY = -2; }
                  else if (idx === 2) { rot = -3; transX = -5; transY = 2; }
                  else if (idx === 3) { rot = 0; transX = 0; transY = 4; }
                }
                const zIndex = idx + 1;
                return (
                  <div
                    key={idx}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      transform: `rotate(${rot}deg) translate(${transX}px, ${transY}px)`,
                      borderRadius: '20px',
                      overflow: 'hidden',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                      border: '2px solid rgba(255,255,255,0.22)',
                      background: '#18181b',
                      zIndex,
                      transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                    }}
                  >
                    <CachedImage
                      src={url}
                      alt={`Photo ${idx + 1}`}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block'
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Standard Media / Image / Video Message */}
        {(message.type === 'image' || message.type === 'video') && !message.isViewOnce && !message.isFogSnap && (!message.mediaUrls || message.mediaUrls.length <= 1) && message.mediaUrl && (
          <div style={{ position: 'relative', borderRadius: '13px', overflow: 'hidden', marginBottom: isPureMedia ? '0' : '4px', maxWidth: '100%' }}>
            {message.type === 'video' ? (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '280px', maxWidth: '100%' }}>
                <video
                  src={activeMediaUrl}
                  controls
                  playsInline
                  preload="metadata"
                  style={{ maxWidth: '100%', maxHeight: '320px', objectFit: 'contain', borderRadius: '13px', display: 'block', background: '#000' }}
                />
                {/* 0ms Optimistic Video Upload Spinner - strictly for active temp upload */}
                {(message.isUploading && !message.mediaUrl?.startsWith('http') && message.id?.startsWith('temp_')) && (
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.6)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    zIndex: 20
                  }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      background: 'rgba(15, 23, 42, 0.85)',
                      border: '2.5px solid rgba(255,255,255,0.2)',
                      borderTopColor: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
                      animation: 'spin 0.9s linear infinite'
                    }} />
                    <span style={{ fontSize: '0.74rem', color: '#fff', fontWeight: 700, letterSpacing: '0.3px', textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>
                      Sending video...
                    </span>
                  </div>
                )}
                {/* WhatsApp-style bottom-right timestamp badge */}
                {isPureMedia && (
                  <div style={{
                    position: 'absolute',
                    bottom: '6px',
                    right: '8px',
                    background: 'rgba(0, 0, 0, 0.66)',
                    color: '#fff',
                    borderRadius: '12px',
                    padding: '2px 8px',
                    fontSize: '0.68rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    pointerEvents: 'none',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
                    zIndex: 5
                  }}>
                    {isStarred && <Star size={10} fill="#f59e0b" color="#f59e0b" />}
                    <span>{timeStr}</span>
                    {isMine && (
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        {(() => {
                          const hasPartnerReaction = message.reactions && Object.values(message.reactions).some(uList => Array.isArray(uList) && uList.some(u => String(u) !== String(currentUser?.id) && String(u) !== String(currentUser?._id)));
                          const curStatus = hasPartnerReaction ? 'read' : (message.status || 'sent');

                          if (curStatus === 'failed') {
                            return (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (typeof onRetryMessage === 'function') onRetryMessage(message);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                    if (typeof onRetryMessage === 'function') onRetryMessage(message);
                                  }
                                }}
                                title={message.error === 'NO_E2EE_KEY' ? 'Waiting for recipient E2EE key registration. Click to retry.' : 'Failed to send. Click to retry.'}
                                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                              >
                                <XCircle size={12} color="#ef4444" />
                              </span>
                            );
                          } else if (curStatus === 'pending') {
                            return <Clock size={11} color="#e2e8f0" />;
                          } else if (curStatus === 'read' || curStatus === 'seen') {
                            return <CheckCheck size={13} color="#38bdf8" />;
                          } else if (curStatus === 'delivered') {
                            return <CheckCheck size={13} color="#e2e8f0" />;
                          } else {
                            return <Check size={13} color="#e2e8f0" />;
                          }
                        })()}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                style={{
                  position: 'relative',
                  display: 'inline-block',
                  maxWidth: '100%',
                  width: '280px',
                  borderRadius: '13px',
                  overflow: 'hidden',
                  background: 'rgba(255,255,255,0.06)'
                }}
                onClick={() => setShowImagePreview(true)}
              >
                <CachedImage
                  src={activeMediaUrl}
                  alt={message.fileName || "Attached Media"}
                  loading="eager"
                  decoding="async"
                  style={{
                    width: '100%',
                    maxHeight: '340px',
                    objectFit: 'cover',
                    borderRadius: '13px',
                    display: 'block',
                    cursor: 'pointer',
                    opacity: 1,
                    filter: 'none'
                  }}
                />
                {/* 0ms Optimistic Upload Spinner - strictly for active temp upload */}
                {(message.isUploading && !message.mediaUrl?.startsWith('http') && message.id?.startsWith('temp_')) && (
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.45)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    zIndex: 20
                  }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      background: 'rgba(15, 23, 42, 0.85)',
                      border: '3px solid rgba(255,255,255,0.2)',
                      borderTopColor: '#38bdf8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 0 16px rgba(56, 189, 248, 0.5)',
                      animation: 'spin 0.85s linear infinite'
                    }} />
                    <span style={{ fontSize: '0.74rem', color: '#fff', fontWeight: 700, letterSpacing: '0.3px', textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>
                      Sending...
                    </span>
                  </div>
                )}
                {/* WhatsApp-style bottom-right timestamp badge */}
                {isPureMedia && (
                  <div style={{
                    position: 'absolute',
                    bottom: '6px',
                    right: '8px',
                    background: 'rgba(0, 0, 0, 0.66)',
                    color: '#fff',
                    borderRadius: '12px',
                    padding: '2px 8px',
                    fontSize: '0.68rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    pointerEvents: 'none',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
                    zIndex: 5
                  }}>
                    {isStarred && <Star size={10} fill="#f59e0b" color="#f59e0b" />}
                    <span>{timeStr}</span>
                    {isMine && (
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        {(() => {
                          const hasPartnerReaction = message.reactions && Object.values(message.reactions).some(uList => Array.isArray(uList) && uList.some(u => String(u) !== String(currentUser?.id) && String(u) !== String(currentUser?._id)));
                          const curStatus = hasPartnerReaction ? 'read' : (message.status || 'sent');

                          if (curStatus === 'failed') {
                            return (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (typeof onRetryMessage === 'function') onRetryMessage(message);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                    if (typeof onRetryMessage === 'function') onRetryMessage(message);
                                  }
                                }}
                                title={message.error === 'NO_E2EE_KEY' ? 'Waiting for recipient E2EE key registration. Click to retry.' : 'Failed to send. Click to retry.'}
                                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                              >
                                <XCircle size={12} color="#ef4444" />
                              </span>
                            );
                          } else if (curStatus === 'pending') {
                            return <Clock size={11} color="#e2e8f0" />;
                          } else if (curStatus === 'read' || curStatus === 'seen') {
                            return <CheckCheck size={13} color="#38bdf8" />;
                          } else if (curStatus === 'delivered') {
                            return <CheckCheck size={13} color="#e2e8f0" />;
                          } else {
                            return <Check size={13} color="#e2e8f0" />;
                          }
                        })()}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Document Attachment Message */}
        {message.type === 'document' && message.mediaUrl && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'rgba(0, 0, 0, 0.22)',
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            minWidth: '220px',
            maxWidth: '320px',
            marginBottom: '4px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden', flex: 1 }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(99, 102, 241, 0.25)',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <FileText size={18} />
              </div>
              <div style={{ overflow: 'hidden', textAlign: 'left', flex: 1 }}>
                <div style={{
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: 'var(--text-main)'
                }}>
                  {message.fileName || 'Attached Document'}
                </div>
                {message.fileSize && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {message.fileSize}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => handleDownloadMedia(e, activeMediaUrl, message.fileName || `pulsechat_file_${Date.now()}`)}
              style={{
                background: 'var(--accent)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                padding: '6px 11px',
                fontSize: '0.75rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                flexShrink: 0
              }}
              title={message.isUploading ? "Uploading document..." : "Download Document"}
            >
              {message.isUploading ? (
                <>
                  <Loader2 size={14} className="spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>{downloadState || 'Save'}</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Call Log Message */}
        {message.type === 'call' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '200px', padding: '2px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                background: message.callData?.status === 'completed' ? 'rgba(16, 185, 129, 0.2)' : (message.callData?.status === 'ongoing' ? 'rgba(99, 102, 241, 0.25)' : 'rgba(239, 68, 68, 0.2)'),
                color: message.callData?.status === 'completed' ? '#10b981' : (message.callData?.status === 'ongoing' ? 'var(--accent)' : '#ef4444'),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                {message.callData?.isVideo ? (
                  (message.callData?.status === 'completed' || message.callData?.status === 'ongoing') ? <Video size={18} /> : <VideoOff size={18} />
                ) : (
                  (message.callData?.status === 'completed' || message.callData?.status === 'ongoing') ? <Phone size={18} /> : <PhoneOff size={18} />
                )}
              </div>

              <div style={{ flex: 1 }}>
                <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {message.isGroup ? (message.callData?.isVideo ? 'Group Video Call' : 'Group Voice Call') : (message.callData?.isVideo ? 'Video Call' : 'Voice Call')}
                </h4>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {message.callData?.status === 'ongoing'
                    ? 'Group Call Active'
                    : (message.callData?.status === 'completed'
                        ? (message.callData?.duration ? `Duration: ${Math.floor(message.callData.duration / 60)}m ${message.callData.duration % 60}s` : 'Call Ended')
                        : (message.callData?.status === 'declined' ? 'Call Declined' : 'Missed Call'))}
                </p>
              </div>
            </div>

            {message.isGroup && message.callData?.status === 'ongoing' && onJoinGroupCall && (
              <button
                className="btn-primary"
                onClick={() => onJoinGroupCall(message.callData?.isVideo)}
                style={{ padding: '6px 12px', fontSize: '0.8rem', borderRadius: '10px', marginTop: '2px', background: '#10b981', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <Phone size={14} /> Join Group Call
              </button>
            )}
          </div>
        )}

        {/* Virtual Gift 3D Animated Gift Sticker (100% Clean like Coffee) */}
        {message.type === 'gift' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: isMine ? 'flex-end' : 'flex-start' }}>
            <Sticker3D
              giftId={isGiftUnboxed ? (message.giftData?.giftId || 'coffee') : 'giftbox'}
              sparkAmount={message.giftData?.sparkAmount || 10}
              isMine={isMine}
              timeStr={timeStr}
              status={message.status}
              onClick={() => setShowGiftUnboxModal(true)}
            />

            {showGiftUnboxModal && (
              <React.Suspense fallback={<ModalLoadingFallback />}><GiftUnboxModal giftData={message.giftData}
                senderName={message.senderName || senderName || 'Friend'}
                senderAvatar={message.senderAvatar || null}
                isMine={isMine}
                messageId={message.id}
                onClose={() => {
                  setShowGiftUnboxModal(false);
                  if (giftStorageKey && localStorage.getItem(giftStorageKey) === 'true') {
                    setIsGiftUnboxed(true);
                  }
                }}
                onOpenWallet={() => {
                  setShowGiftUnboxModal(false);
                  if (onOpenSparksWallet) {
                    onOpenSparksWallet();
                  } else if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('pulsechat_open_sparks_wallet'));
                  }
                }}
              /></React.Suspense>
            )}
          </div>
        )}

        {/* 3D Animated Typography Message (VIP Pro Feature) */}
        {message.type === '3d_text' && (
          message.isEncrypted && !message.content && !message._decrypted ? (
            <div style={{ padding: '8px 12px', fontStyle: 'italic', opacity: 0.7, fontSize: '13px' }}>
              🔒 Decrypting 3D message...
            </div>
          ) : (
            <Animated3DText
              text={message.content || '...'}
              styleType={message.textStyle || 'cyber-neon'}
              isMine={isMine}
              timeStr={timeStr}
              status={message.status}
            />
          )
        )}

        {/* Poll Message */}
        {message.type === 'poll' && pollData && (() => {
          const pollTheme = getPollTheme(pollData.theme || 'purple');
          const pollAura = getPollAura(pollData.aura || 'standard');
          const isQuiz = Boolean(pollData.correctAnswerId);
          const hasCurrentUserVoted = pollData.options.some(opt => opt.votes && opt.votes.includes(currentUser?.id));
          const myVotedOption = pollData.options.find(opt => opt.votes && opt.votes.includes(currentUser?.id));
          const isMyVoteCorrect = isQuiz && hasCurrentUserVoted && myVotedOption?.id === pollData.correctAnswerId;

          return (
            <div className={`poll-aura-card poll-aura-${pollData.aura || 'standard'}`} style={{ minWidth: '230px', maxWidth: '330px', padding: pollData.aura && pollData.aura !== 'standard' ? '10px' : '0' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '10px',
                borderBottom: `1.5px solid ${pollTheme.border}`,
                paddingBottom: '8px',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flex: 1, minWidth: 0 }}>
                  <div style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    background: pollTheme.gradient,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '2px',
                    boxShadow: `0 2px 8px ${pollTheme.glow}`
                  }}>
                    <BarChart2 size={16} color="#fff" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {isQuiz && (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: hasCurrentUserVoted ? (isMyVoteCorrect ? '#10b981' : '#ef4444') : pollTheme.color,
                        background: hasCurrentUserVoted
                          ? (isMyVoteCorrect ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)')
                          : pollTheme.bgLight,
                        padding: '1px 7px',
                        borderRadius: '6px',
                        marginBottom: '3px'
                      }}>
                        {hasCurrentUserVoted
                          ? (isMyVoteCorrect ? '🎯 Quiz: Correct! 🎉' : '🎯 Quiz: Wrong answer ❌')
                          : '🎯 Quiz Question'}
                      </div>
                    )}
                    <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '600', lineHeight: 1.35, wordBreak: 'break-word' }}>
                      {pollData.question}
                    </h4>
                  </div>
                </div>

                {/* Edit button — sirf creator ke liye */}
                {isMine && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowEditPoll(true); }}
                    title="Edit Poll & Theme"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: pollTheme.gradient,
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      flexShrink: 0,
                      boxShadow: `0 2px 8px ${pollTheme.glow}`,
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
                    onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                  >
                    <Pencil size={11} />
                    Edit
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {pollData.options.map((opt) => {
                  const votesCount = opt.votes ? opt.votes.length : 0;
                  const pct = totalVotes > 0 ? Math.round((votesCount / totalVotes) * 100) : 0;
                  const hasVotedThis = Boolean(opt.votes && opt.votes.includes(currentUser?.id));
                  const isThisCorrect = isQuiz && pollData.correctAnswerId === opt.id;

                  // Quiz styling logic
                  let borderColor = 'rgba(255,255,255,0.18)';
                  let bgColor = 'rgba(0,0,0,0.18)';
                  let barColor = pollTheme.barBg;
                  let showBar = hasCurrentUserVoted || !isQuiz;
                  let statusBadge = null;
                  let leadIcon = null;

                  if (isQuiz) {
                    if (hasCurrentUserVoted) {
                      // Result is revealed!
                      if (hasVotedThis) {
                        if (isThisCorrect) {
                          borderColor = '#10b981';
                          bgColor = 'rgba(16, 185, 129, 0.15)';
                          barColor = 'rgba(16, 185, 129, 0.35)';
                          leadIcon = <CheckCircle2 size={16} color="#10b981" />;
                          statusBadge = (
                            <span style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 700, background: 'rgba(16,185,129,0.2)', padding: '2px 7px', borderRadius: '6px' }}>
                              ✓ Correct!
                            </span>
                          );
                        } else {
                          borderColor = '#ef4444';
                          bgColor = 'rgba(239, 68, 68, 0.14)';
                          barColor = 'rgba(239, 68, 68, 0.3)';
                          leadIcon = <XCircle size={16} color="#ef4444" />;
                          statusBadge = (
                            <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 700, background: 'rgba(239,68,68,0.2)', padding: '2px 7px', borderRadius: '6px' }}>
                              ✗ Wrong
                            </span>
                          );
                        }
                      } else if (isThisCorrect) {
                        // User picked wrong or didn't pick this, reveal the true correct answer!
                        borderColor = 'rgba(16, 185, 129, 0.7)';
                        bgColor = 'rgba(16, 185, 129, 0.08)';
                        barColor = 'rgba(16, 185, 129, 0.22)';
                        leadIcon = <CheckCircle2 size={16} color="#10b981" />;
                        statusBadge = (
                          <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 600, background: 'rgba(16,185,129,0.15)', padding: '2px 6px', borderRadius: '6px' }}>
                            ✓ Right Answer
                          </span>
                        );
                      }
                    } else {
                      // Quiz: current user hasn't voted yet!
                      // Answer is completely HIDDEN!
                      borderColor = 'rgba(255,255,255,0.18)';
                      bgColor = 'rgba(0,0,0,0.15)';
                      showBar = false; // Don't leak answer through popularity before vote!
                    }
                  } else {
                    // Standard opinion poll
                    if (hasVotedThis) {
                      borderColor = pollTheme.primary;
                      bgColor = pollTheme.bgLight;
                      leadIcon = <CheckCircle2 size={16} color={pollTheme.primary} />;
                    }
                  }

                  return (
                    <div
                      key={opt.id}
                      onClick={() => handleVotePoll(opt.id)}
                      style={{
                        position: 'relative',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: `1.5px solid ${borderColor}`,
                        background: bgColor,
                        cursor: 'pointer',
                        overflow: 'hidden',
                        transition: 'all 0.2s ease',
                        boxShadow: (hasVotedThis && isQuiz && isThisCorrect) ? '0 0 12px rgba(16,185,129,0.25)' : undefined
                      }}
                    >
                      {/* Animated Progress bar */}
                      {showBar && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            bottom: 0,
                            width: `${pct}%`,
                            background: barColor,
                            transition: 'width 0.45s cubic-bezier(0.4, 0, 0.2, 1)',
                            pointerEvents: 'none'
                          }}
                        />
                      )}

                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 1, gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', flex: 1, minWidth: 0 }}>
                          {leadIcon}
                          <span style={{
                            color: (isQuiz && hasCurrentUserVoted && isThisCorrect) ? '#10b981' : ((isQuiz && hasCurrentUserVoted && hasVotedThis && !isThisCorrect) ? '#fca5a5' : 'var(--text-main)'),
                            fontWeight: hasVotedThis ? 600 : 400,
                            wordBreak: 'break-word'
                          }}>
                            {opt.text}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          {statusBadge}
                          {showBar ? (
                            <span style={{ fontSize: '0.78rem', fontWeight: '600', opacity: 0.9 }}>
                              {pct}% {totalVotes > 0 && `(${votesCount})`}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: pollTheme.color, opacity: 0.85, fontWeight: 500 }}>
                              Tap to answer
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Info */}
              <div style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: '9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>
                  {isQuiz
                    ? (hasCurrentUserVoted
                        ? (isMyVoteCorrect ? '🎉 Correct answer submitted!' : '❌ Incorrect answer chosen')
                        : '🔒 Answer reveals after you vote')
                    : (pollData.isMultipleChoice ? 'Multiple choice' : 'Single choice')}
                </span>
                <span>
                  {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                </span>
              </div>
            </div>
          );
        })()}


        {/* Timestamp & Ticks (hidden for pure media, gift stickers, and 3D text) */}
        {message.type !== 'gift' && message.type !== '3d_text' && !isPureMedia && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem', marginTop: '0.35rem', fontSize: '0.68rem', opacity: 0.75 }}>
            {message.isVanish && (
              <Ghost size={11} color="#c084fc" style={{ marginRight: '1px', flexShrink: 0 }} title="Vanish Mode Message · Disappears when chat is closed" />
            )}
            {isStarred && (
              <Star size={11} fill="#f59e0b" color="#f59e0b" style={{ marginRight: '1px', flexShrink: 0 }} title="Starred message" />
            )}
            {message.isEdited && (
              <span style={{ fontSize: '0.62rem', opacity: 0.72, fontStyle: 'italic', marginRight: '3px' }}>
                Edited
              </span>
            )}
            <span>{timeStr}</span>
            {isMine && (
              <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                {(() => {
                  const hasPartnerReaction = message.reactions && Object.values(message.reactions).some(uList => Array.isArray(uList) && uList.some(u => String(u) !== String(currentUser?.id) && String(u) !== String(currentUser?._id)));
                  const curStatus = hasPartnerReaction ? 'read' : (message.status || 'sent');

                  if (curStatus === 'failed') {
                    return (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (typeof onRetryMessage === 'function') onRetryMessage(message);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                            if (typeof onRetryMessage === 'function') onRetryMessage(message);
                          }
                        }}
                        title={message.error === 'NO_E2EE_KEY' ? 'Waiting for recipient E2EE key registration. Click to retry.' : 'Failed to send. Click to retry.'}
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                      >
                        <XCircle size={13} color="#ef4444" />
                      </span>
                    );
                  } else if (curStatus === 'pending') {
                    return <Clock size={12} color="#9ca3af" title="Waiting for network / Pending" />;
                  } else if (curStatus === 'read' || curStatus === 'seen') {
                    return <CheckCheck size={14} color="#53bdeb" title="Read" />;
                  } else if (curStatus === 'delivered') {
                    return <CheckCheck size={14} color="#9ca3af" title="Delivered" />;
                  } else {
                    return <Check size={14} color="#9ca3af" title="Sent" />;
                  }
                })()}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Outside Bottom-Corner Floating Emoji Reactions */}
      {(() => {
        const reactionEntries = message.reactions
          ? Object.entries(message.reactions).filter(([, userIds]) => Array.isArray(userIds) && userIds.length > 0)
          : [];
        if (reactionEntries.length === 0) return null;
        return (
          <div
            style={{
              position: 'absolute',
              bottom: '1px',
              [isMine ? 'right' : 'left']: '8px',
              display: 'inline-flex',
              flexWrap: 'nowrap',
              alignItems: 'center',
              gap: '3px',
              zIndex: 8,
              transform: `translateX(${dragX}px)`,
              transition: isDragging ? 'none' : 'transform 0.25s cubic-bezier(0.2, 0.9, 0.3, 1)'
            }}
          >
            {reactionEntries.map(([emoji, userIds]) => {
              const hasReacted = userIds.includes(currentUser?.id) || userIds.includes(currentUser?._id);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleReact(emoji); }}
                  style={{
                    background: hasReacted ? 'var(--accent)' : 'var(--bg-sidebar, #1e293b)',
                    color: hasReacted ? '#fff' : 'var(--text-main, #f8fafc)',
                    border: hasReacted ? '1.5px solid var(--bg-chat, #0f172a)' : '1px solid var(--border, rgba(255,255,255,0.18))',
                    borderRadius: '999px',
                    padding: '2px 7px',
                    height: '22px',
                    fontSize: '0.74rem',
                    lineHeight: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.28)',
                    transition: 'transform 0.12s ease'
                  }}
                  title={hasReacted ? 'Click to remove reaction' : 'Click to add reaction'}
                >
                  <span>{emoji}</span>
                  {userIds.length > 1 && (
                    <span style={{ fontWeight: 700, fontSize: '0.68rem' }}>{userIds.length}</span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* WhatsApp-Style Floating Quick Reaction Bar above message */}
      {isSelectedForAction && actionSelectedCount <= 1 && (
        <div
          className="floating-reaction-bar"
          style={{
            position: 'absolute',
            top: '-50px',
            [isMine ? 'right' : 'left']: '0px',
            background: '#0f172a',
            border: '1.5px solid rgba(255, 255, 255, 0.22)',
            borderRadius: '30px',
            padding: '5px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            zIndex: 99999,
            boxShadow: '0 12px 36px rgba(0,0,0,0.7)',
            userSelect: 'none',
            pointerEvents: 'auto',
            maxWidth: 'calc(100vw - 20px)',
            boxSizing: 'border-box'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {quickReactions.slice(0, 7).map((em) => (
            <button
              key={em}
              type="button"
              className="reaction-emoji-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleReact(em);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                fontSize: '1.45rem',
                cursor: 'pointer',
                padding: '2px 4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'transform 0.15s ease',
                lineHeight: 1,
                pointerEvents: 'auto',
                flexShrink: 0
              }}
              onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.35)'}
              onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
              {em}
            </button>
          ))}

          <div className="reaction-divider" style={{ width: '1px', height: '18px', background: 'rgba(255,255,255,0.22)', margin: '0 2px', flexShrink: 0 }} />

          {/* Plus button for Unlimited Emojis */}
          <button
            type="button"
            className="reaction-action-btn"
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenUnlimitedEmoji) onOpenUnlimitedEmoji(message);
            }}
            title="More reactions (Unlimited emojis)"
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              pointerEvents: 'auto',
              flexShrink: 0
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'var(--accent)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.12)'}
          >
            <Plus size={16} />
          </button>

          {/* Customize / Set Default Emojis Button */}
          <button
            type="button"
            className="reaction-action-btn"
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenCustomizeReactions) onOpenCustomizeReactions();
            }}
            title="Customize default reaction emojis"
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              pointerEvents: 'auto',
              flexShrink: 0
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#f59e0b'; e.currentTarget.style.background = 'rgba(245, 158, 11, 0.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)'; }}
          >
            <SlidersHorizontal size={14} />
          </button>

          {/* Quick Translate Message Button */}
          {message.content && typeof message.content === 'string' && (!message.type || message.type === 'text') && onTranslateMessage && (
            <button
              type="button"
              className="reaction-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                onTranslateMessage(message.id, message.content);
                if (onDismissAction) onDismissAction();
              }}
              title="Translate message (Live Translation)"
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                background: 'rgba(56, 189, 248, 0.15)',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                color: '#38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                pointerEvents: 'auto',
                flexShrink: 0
              }}
            >
              <Globe size={14} />
            </button>
          )}
        </div>
      )}

      {/* Fullscreen Image / Drawing Preview Modal (Portal to body so header and footer are completely hidden) */}
      {showImagePreview && message.mediaUrl && !message.isViewOnce && !message.isFogSnap && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            background: '#000000',
            zIndex: 9999999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'hidden',
            userSelect: 'none'
          }}
          onClick={() => setShowLightboxControls(prev => !prev)}
        >
          {/* WhatsApp Top Bar */}
          {showLightboxControls && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '62px',
                padding: '0 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'linear-gradient(180deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0) 100%)',
                zIndex: 20
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff' }}>
                <button
                  type="button"
                  onClick={() => setShowImagePreview(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fff',
                    cursor: 'pointer',
                    padding: '6px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title="Back"
                >
                  <ArrowLeft size={22} />
                </button>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontWeight: 700, fontSize: '1rem', color: '#fff', lineHeight: 1.2 }}>
                    {isMine ? 'You' : (senderName || 'Partner')}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.72)', marginTop: '2px' }}>
                    {formatLightboxDateTime(message.timestamp)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: '#fff' }}>
                <button
                  type="button"
                  onClick={handleToggleStar}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
                  title={isStarredLocally ? "Unstar" : "Star"}
                >
                  <Star size={20} fill={isStarredLocally ? "#f59e0b" : "none"} color={isStarredLocally ? "#f59e0b" : "#fff"} />
                </button>

                <button
                  type="button"
                  onClick={(e) => handleDownloadMedia(e, activeMediaUrl, message.fileName || `pulsechat_image_${Date.now()}.jpg`)}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
                  title="Download"
                >
                  <Download size={20} />
                </button>

                <button
                  type="button"
                  onClick={() => setShowForwardModal(true)}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
                  title="Forward"
                >
                  <Forward size={20} />
                </button>

                {onEditDrawing && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowImagePreview(false);
                      onEditDrawing(activeMediaUrl, message.whiteboardData);
                    }}
                    style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
                    title="Edit on Drawboard"
                  >
                    <Edit3 size={20} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    if (navigator.share) {
                      try {
                        await navigator.share({ title: message.fileName || 'PulseChat Photo', url: activeMediaUrl });
                      } catch {}
                    } else {
                      navigator.clipboard.writeText(activeMediaUrl);
                      alert('Image link copied to clipboard!');
                    }
                  }}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
                  title="Share"
                >
                  <Share2 size={20} />
                </button>
              </div>
            </div>
          )}

          {/* Center Image View */}
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '12px',
              boxSizing: 'border-box'
            }}
            onTouchStart={handleImageTouchStart}
            onTouchMove={handleImageTouchMove}
            onTouchEnd={handleImageTouchEnd}
          >
            <CachedImage
              src={activeMediaUrl}
              alt="Fullscreen View"
              draggable={false}
              style={{
                maxWidth: '100vw',
                maxHeight: '100vh',
                objectFit: 'contain',
                transform: imageDragY > 0 ? `translateY(${imageDragY}px) scale(${Math.max(0.75, 1 - imageDragY / 700)})` : 'none',
                transition: isDraggingImage ? 'none' : 'transform 0.22s ease'
              }}
            />
          </div>

          {/* WhatsApp Bottom Bar */}
          {showLightboxControls && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                padding: '14px 18px 22px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'linear-gradient(0deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0) 100%)',
                gap: '14px',
                zIndex: 20
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setShowImagePreview(false);
                  if (onReply) onReply(message);
                }}
                style={{
                  flex: 1,
                  maxWidth: '220px',
                  background: 'rgba(30, 41, 59, 0.88)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  borderRadius: '24px',
                  padding: '10px 18px',
                  color: 'rgba(255, 255, 255, 0.85)',
                  fontSize: '0.94rem',
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer'
                }}
              >
                <CornerUpLeft size={16} color="#38bdf8" />
                <span>Reply</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  type="button"
                  onClick={() => handleReact('❤️')}
                  style={{ background: 'none', border: 'none', fontSize: '1.65rem', cursor: 'pointer', padding: 0, lineHeight: 1 }}
                >
                  ❤️
                </button>
                <button
                  type="button"
                  onClick={() => handleReact('😂')}
                  style={{ background: 'none', border: 'none', fontSize: '1.65rem', cursor: 'pointer', padding: 0, lineHeight: 1 }}
                >
                  😂
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenUnlimitedEmoji) {
                      setShowImagePreview(false);
                      onOpenUnlimitedEmoji(message);
                    } else {
                      handleReact('👍');
                    }
                  }}
                  style={{
                    background: 'rgba(255, 255, 255, 0.15)',
                    border: 'none',
                    borderRadius: '50%',
                    width: '36px',
                    height: '36px',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                  title="Reactions"
                >
                  <Plus size={18} />
                </button>
              </div>
            </div>
          )}

          {/* Forward Modal */}
          {showForwardModal && (
            <React.Suspense fallback={<ModalLoadingFallback />}><ForwardModal message={message}
              currentUserId={currentUser?.id}
              onClose={() => setShowForwardModal(false)}
              onForward={handleForwardToTargets}
            /></React.Suspense>
          )}
        </div>,
        document.body
      )}

      {showThread && (
        <React.Suspense fallback={<ModalLoadingFallback />}><ThreadModal message={message} onClose={() => setShowThread(false)} currentUser={currentUser} /></React.Suspense>
      )}

      {showViewOnceModal && (
        <React.Suspense fallback={<ModalLoadingFallback />}><ViewOnceModal message={{ ...message, mediaUrl: activeMediaUrl }}
          viewCount={currentViewCount + 1}
          senderName={senderName}
          isMine={isMine}
          onReply={onReply}
          onReact={handleReact}
          onOpenUnlimitedEmoji={onOpenUnlimitedEmoji}
          onMarkViewed={handleMarkViewed}
          onClose={() => setShowViewOnceModal(false)}
        /></React.Suspense>
      )}

      {showFogSnapModal && (
        <React.Suspense fallback={<ModalLoadingFallback />}><FogSnapModal message={{ ...message, mediaUrl: activeMediaUrl }}
          chatId={chatId}
          senderName={senderName}
          isMine={isMine}
          currentUserId={currentUser?.id}
          currentUserName={currentUser?.name || currentUser?.username}
          onRevealed={() => setFogStatus('revealed')}
          onBurned={() => {
            if (message.mediaUrl) evictCachedMediaUrl(message.mediaUrl).catch(() => {});
            setFogStatus('burned');
            setShowFogSnapModal(false);
          }}
          onReply={onReply}
          onReact={handleReact}
          onOpenUnlimitedEmoji={onOpenUnlimitedEmoji}
          onClose={() => setShowFogSnapModal(false)}
          socket={socket}
        /></React.Suspense>
      )}

      {showMultiGallery && (
        <React.Suspense fallback={<ModalLoadingFallback />}><MultiPhotoGalleryModal photos={activeMediaUrls || [activeMediaUrl || message.mediaUrl]}
          onClose={() => setShowMultiGallery(false)}
        /></React.Suspense>
      )}

      {showEditPoll && pollData && (
        <EditPollModal
          pollData={pollData}
          onClose={() => setShowEditPoll(false)}
          onSave={handleEditPoll}
        />
      )}
    </div>
  );
}

function areMessagePropsEqual(prevProps, nextProps) {
  if (prevProps.message !== nextProps.message) {
    const p = prevProps.message;
    const n = nextProps.message;
    if (
      p.id !== n.id ||
      p._id !== n._id ||
      p.clientTempId !== n.clientTempId ||
      p.status !== n.status ||
      p.content !== n.content ||
      p.type !== n.type ||
      p.mediaUrl !== n.mediaUrl ||
      p.mediaUrls !== n.mediaUrls ||
      p.mediaItems !== n.mediaItems ||
      p.isEncrypted !== n.isEncrypted ||
      p.mediaType !== n.mediaType ||
      p.fogSnapStatus !== n.fogSnapStatus ||
      p.isFogSnap !== n.isFogSnap ||
      p.isVanish !== n.isVanish ||
      p.isUploading !== n.isUploading ||
      p.reactions !== n.reactions ||
      p.pollData !== n.pollData ||
      p.viewedBy !== n.viewedBy ||
      p.isEdited !== n.isEdited ||
      p.editedAt !== n.editedAt
    ) {
      return false;
    }
  }

  if (prevProps.isSelected !== nextProps.isSelected) return false;
  if (prevProps.isSelectedForAction !== nextProps.isSelectedForAction) return false;
  if (prevProps.isStarred !== nextProps.isStarred) return false;
  if (prevProps.isMultiSelectMode !== nextProps.isMultiSelectMode) return false;
  if (prevProps.isInActionSelectionMode !== nextProps.isInActionSelectionMode) return false;
  if (prevProps.actionSelectedCount !== nextProps.actionSelectedCount) return false;
  if (prevProps.highlightSearchTerm !== nextProps.highlightSearchTerm) return false;
  if (prevProps.translationData !== nextProps.translationData) return false;
  if (prevProps.senderName !== nextProps.senderName) return false;
  if (prevProps.senderIsPro !== nextProps.senderIsPro) return false;
  if (prevProps.isMine !== nextProps.isMine) return false;
  if (prevProps.chatId !== nextProps.chatId) return false;
  if (prevProps.currentUser?.id !== nextProps.currentUser?.id) return false;
  if (prevProps.socket !== nextProps.socket) return false;

  return true;
}

export default React.memo(MessageItem, areMessagePropsEqual);

