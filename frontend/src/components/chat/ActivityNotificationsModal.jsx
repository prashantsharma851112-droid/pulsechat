import React, { useState, useEffect, useCallback } from 'react';
import { X, Bell, Heart, UserPlus, Music, Sparkles, Check, Trash2, MessageCircle } from 'lucide-react';
import { BACKEND_URL } from '../../utils/config';
import { parseSafeJson } from '../../utils/imageCompressor';
import { useBackHandler } from '../../utils/backNavigation';

function formatRelativeTime(ts) {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export default function ActivityNotificationsModal({
  isOpen,
  onClose,
  user,
  token,
  notifications = [],
  incomingRequests = [],
  onRequestsChanged,
  onRefreshNotifications,
  onOpenStory,
  onOpenChatWithUser,
  onClearNotifications
}) {
  useBackHandler(onClose, isOpen);

  const [busyMap, setBusyMap] = useState({});
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    if (isOpen && onRefreshNotifications) {
      onRefreshNotifications();
    }
  }, [isOpen, onRefreshNotifications]);

  const handleRequestAction = useCallback(async (requestId, action) => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken || !requestId) return;
    setBusyMap((prev) => ({ ...prev, [requestId]: true }));
    setStatusError('');
    try {
      const endpoint = action === 'accept'
        ? `${BACKEND_URL}/api/friends/accept/${requestId}`
        : `${BACKEND_URL}/api/friends/reject/${requestId}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${curToken}` }
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        setStatusError(data?.error || 'Could not update request');
      } else {
        onRequestsChanged?.();
        onRefreshNotifications?.();
      }
    } catch (_) {
      setStatusError('Network error while updating request');
    } finally {
      setBusyMap((prev) => ({ ...prev, [requestId]: false }));
    }
  }, [token, onRequestsChanged, onRefreshNotifications]);

  if (!isOpen) return null;

  const hasContent = incomingRequests.length > 0 || notifications.length > 0;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{ zIndex: 1350 }}
    >
      <div
        className="modal-card modal-responsive"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '460px',
          width: '100%',
          maxHeight: '86dvh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '22px',
          overflow: 'hidden',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          boxShadow: '0 22px 54px rgba(0,0,0,0.55)'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '14px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-sidebar)',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
            <div style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, #f43f5e, #ec4899)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff'
            }}>
              <Bell size={17} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Notifications
              </h3>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Requests, Vibe notes & Story likes
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => onClearNotifications?.()}
                title="Clear activity history"
                className="icon-btn-ghost"
                style={{
                  padding: '6px 9px',
                  borderRadius: '10px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={13} />
                <span>Clear</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="icon-btn-ghost"
              title="Close Notifications"
              style={{ color: 'var(--text-main)' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {statusError && (
          <div style={{
            margin: '10px 14px 0 14px',
            padding: '8px 12px',
            borderRadius: '10px',
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#fca5a5',
            fontSize: '0.76rem'
          }}>
            {statusError}
          </div>
        )}

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* 1. Sync / Friend Requests (Instagram Follow Requests style) */}
          {incomingRequests.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <UserPlus size={13} color="#ec4899" />
                <span>Sync Requests ({incomingRequests.length})</span>
              </div>

              {incomingRequests.map((req) => {
                const sender = req.sender || {};
                const sid = sender.id || req.senderId;
                const sName = sender.displayName || sender.username || 'User';
                const isBusy = Boolean(busyMap[req.id]);
                return (
                  <div
                    key={req.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 11px',
                      borderRadius: '14px',
                      background: 'rgba(236, 72, 153, 0.08)',
                      border: '1px solid rgba(236, 72, 153, 0.25)'
                    }}
                  >
                    <img
                      src={sender.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(sender.username || sName)}`}
                      alt={sName}
                      style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {sName}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Sent you a sync request • {formatRelativeTime(req.createdAt)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRequestAction(req.id, 'accept')}
                        title="Accept Request"
                        style={{
                          padding: '6px 11px',
                          borderRadius: '10px',
                          border: 'none',
                          background: 'var(--accent)',
                          color: '#fff',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}
                      >
                        <Check size={13} />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRequestAction(req.id, 'reject')}
                        title="Decline Request"
                        style={{
                          padding: '6px 8px',
                          borderRadius: '10px',
                          border: '1px solid var(--border)',
                          background: 'var(--bg-sidebar)',
                          color: 'var(--text-muted)',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: isBusy ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. Likes & Activity Feed (Vibe Note Likes, Story Likes, Replies) */}
          {notifications.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Heart size={13} color="#f43f5e" fill="#f43f5e" />
                <span>Activity</span>
              </div>

              {notifications.map((item) => {
                const actorName = item.actorName || 'Someone';
                const avatarUrl = item.actorAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(item.actorUsername || actorName)}`;
                const isNoteLike = item.kind === 'note_like';
                const isStoryLike = item.kind === 'story_like';
                const isReqAccepted = item.kind === 'request_accepted';

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if ((isStoryLike || item.kind === 'story_reply') && item.vibeId && onOpenStory) {
                        onOpenStory(item);
                      } else if (item.actorUser && onOpenChatWithUser) {
                        onOpenChatWithUser(item.actorUser);
                        onClose?.();
                      }
                    }}
                    className="interactive-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 11px',
                      borderRadius: '14px',
                      background: item.unread ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-sidebar)',
                      border: item.unread ? '1px solid rgba(99, 102, 241, 0.35)' : '1px solid var(--border)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <img
                        src={avatarUrl}
                        alt={actorName}
                        style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                      <div style={{
                        position: 'absolute',
                        bottom: '-2px',
                        right: '-2px',
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        background: isNoteLike ? '#a855f7' : (isReqAccepted ? '#10b981' : '#f43f5e'),
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '2px solid var(--bg-card)'
                      }}>
                        {isNoteLike ? <Music size={9} /> : (isReqAccepted ? <Sparkles size={9} /> : <Heart size={9} fill="#fff" />)}
                      </div>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.35 }}>
                        <strong>{actorName}</strong> {item.text}
                      </div>
                      {item.previewText && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                          {item.previewText}
                        </div>
                      )}
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {formatRelativeTime(item.createdAt)}
                      </div>
                    </div>

                    {item.mediaThumb ? (
                      <img
                        src={item.mediaThumb}
                        alt="Story preview"
                        style={{ width: '40px', height: '40px', borderRadius: '9px', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--border)' }}
                      />
                    ) : item.actorUser ? (
                      <MessageCircle size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {!hasContent && (
            <div style={{ textAlign: 'center', padding: '3rem 1.25rem', color: 'var(--text-muted)' }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: 'rgba(244, 63, 94, 0.12)',
                color: '#f43f5e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto'
              }}>
                <Heart size={24} />
              </div>
              <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-main)' }}>
                No notifications yet
              </div>
              <p style={{ fontSize: '0.8rem', margin: '6px 0 0 0', lineHeight: 1.45 }}>
                When someone sends a sync request, likes your Vibe note, or likes your story, it will show up here.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
