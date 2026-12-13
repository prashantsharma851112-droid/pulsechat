import React, { useState, useEffect, useContext, useCallback } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { UserPlus, UserCheck, Users, UserX, Check, X, Search, MessageSquare, Clock, CheckCircle2, Sparkles, Zap, Radio, RotateCw } from 'lucide-react';
import { BACKEND_URL } from '../../utils/config';
import { parseSafeJson } from '../../utils/imageCompressor';
import { getCachedFriends, setCachedFriends, getCachedAllUsers } from '../../utils/offlineStorage';
import PulseVipBadge from '../common/PulseVipBadge';
import VibeAuraRing, { resolveUserAura, getProAuraRingClass } from '../common/VibeAuraRing';

export default function FriendsTab({ setActiveChat, onRequestsCountChange, initialSubTab = 'friends', hideSubNav = false, onOpenFullDp }) {
  const { user, token } = useContext(AuthContext);
  const { socket, onlineUsers, vibeAuras } = useContext(SocketContext);

  // Sub-view: 'friends' | 'requests' | 'add'
  const [subTab, setSubTab] = useState(initialSubTab || 'friends');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Data states - initialize friends instantly from offline cache (0ms)
  const [friends, setFriends] = useState(() => {
    const cached = getCachedFriends(user?.id) || [];
    const localUsers = getCachedAllUsers(user?.id) || [];
    if (!localUsers.length) return cached;
    const uMap = new Map();
    localUsers.forEach(u => {
      if (u.id) uMap.set(u.id, u);
      if (u._id) uMap.set(u._id, u);
      if (u.username) uMap.set(u.username, u);
    });
    return cached.map(f => {
      const match = uMap.get(f.id) || (f.username ? uMap.get(f.username) : null);
      return {
        ...f,
        isPro: Boolean(f.isPro || match?.isPro),
        proTier: f.proTier || match?.proTier || null,
        customBadge: f.customBadge || match?.customBadge || null,
        avatar: f.avatar || match?.avatar || ''
      };
    });
  });
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState({}); // { [id]: boolean }

  // Search in Add Friend
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [addSearchResults, setAddSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [requestStatusMap, setRequestStatusMap] = useState({}); // { [userId]: { status: 'none'|'friends'|'pending_sent'|'pending_received', requestId } }

  // 1. Fetch Friends
  const fetchFriends = useCallback(async () => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${curToken}` },
        signal: controller.signal
      });
      const data = await parseSafeJson(res);
      if (data && data.friends) {
        const localUsers = getCachedAllUsers(user?.id) || [];
        const uMap = new Map();
        localUsers.forEach(u => {
          if (u.id) uMap.set(u.id, u);
          if (u._id) uMap.set(u._id, u);
          if (u.username) uMap.set(u.username, u);
        });

        const enriched = data.friends.map(f => {
          const match = uMap.get(f.id) || (f.username ? uMap.get(f.username) : null);
          return {
            ...f,
            isPro: Boolean(f.isPro || match?.isPro),
            proTier: f.proTier || match?.proTier || null,
            customBadge: f.customBadge || match?.customBadge || null,
            avatar: f.avatar || match?.avatar || ''
          };
        });

        setFriends(enriched);
        if (user?.id) {
          setCachedFriends(user.id, enriched);
        }
      }
    } catch (err) {
      console.warn('Friends fetch notice:', err?.message);
    } finally {
      clearTimeout(timeoutId);
    }
  }, [token, user?.id]);

  // 2. Fetch Requests
  const fetchRequests = useCallback(async () => {
    const curToken = token || localStorage.getItem('pulsechat_token');
    if (!curToken) return;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/requests?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${curToken}` },
        signal: controller.signal
      });
      const data = await parseSafeJson(res);
      if (data) {
        const inc = data.incoming || [];
        const out = data.outgoing || [];
        setIncomingRequests(inc);
        setOutgoingRequests(out);
        if (onRequestsCountChange) {
          onRequestsCountChange(inc.length);
        }

        const statusMap = {};
        inc.forEach(r => {
          if (r.senderId) statusMap[r.senderId] = { status: 'pending_received', requestId: r.id };
          if (r.sender?.id) statusMap[r.sender.id] = { status: 'pending_received', requestId: r.id };
        });
        out.forEach(r => {
          if (r.receiverId) statusMap[r.receiverId] = { status: 'pending_sent', requestId: r.id };
          if (r.receiver?.id) statusMap[r.receiver.id] = { status: 'pending_sent', requestId: r.id };
        });
        setRequestStatusMap(prev => ({ ...prev, ...statusMap }));
      }
    } catch (err) {
      console.warn('Requests fetch notice:', err?.message);
    } finally {
      clearTimeout(timeoutId);
    }
  }, [token, onRequestsCountChange]);

  // Manual Refresh Handler
  const handleManualRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);

    // Hard safety guarantee: refresh spinner NEVER spins longer than 1.2s!
    const hardTimer = setTimeout(() => {
      setIsRefreshing(false);
    }, 1200);

    try {
      await Promise.allSettled([fetchFriends(), fetchRequests()]);
    } catch (e) {
      console.warn('Manual refresh notice:', e);
    } finally {
      clearTimeout(hardTimer);
      setIsRefreshing(false);
    }
  }, [isRefreshing, fetchFriends, fetchRequests]);

  // Initial load
  useEffect(() => {
    setLoading(true);
    Promise.all([fetchFriends(), fetchRequests()]).finally(() => setLoading(false));
  }, [fetchFriends, fetchRequests]);

  // Immediately re-fetch whenever user switches subtabs
  useEffect(() => {
    if (subTab === 'requests') {
      fetchRequests();
    } else if (subTab === 'friends') {
      fetchFriends();
    }
  }, [subTab, fetchRequests, fetchFriends]);

  // Safety sync on tab focus or gentle 60s fallback if socket disconnected (protects Render from continuous 4s HTTP polling)
  useEffect(() => {
    if (subTab !== 'requests') return;

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchRequests();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    let interval;
    if (!socket || !socket.connected) {
      interval = setInterval(() => {
        fetchRequests();
      }, 60000);
    }

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      if (interval) clearInterval(interval);
    };
  }, [subTab, fetchRequests, socket]);

  // Socket real-time 0ms instant event listeners
  useEffect(() => {
    if (!socket) return;

    const handleReqReceived = (data) => {
      const newReq = data?.request || (data?.requestId && {
        id: data.requestId,
        senderId: data.senderId,
        receiverId: data.receiverId || user?.id,
        status: 'pending',
        vibe: data.vibe || '⚡ Quick Pulse',
        sender: data.sender,
        createdAt: data.createdAt || new Date()
      });

      if (newReq && newReq.id) {
        setIncomingRequests(prev => {
          if (prev.some(r => r.id === newReq.id)) return prev;
          const next = [newReq, ...prev];
          if (onRequestsCountChange) onRequestsCountChange(next.length);
          return next;
        });
      }
      fetchRequests();
    };

    const handleReqAccepted = (data) => {
      const friendObj = data?.friend;
      const reqId = data?.requestId;

      if (friendObj && friendObj.id) {
        setFriends(prev => {
          if (prev.some(f => f.id === friendObj.id)) return prev;
          return [friendObj, ...prev];
        });
        setIncomingRequests(prev => {
          const next = prev.filter(r => r.id !== reqId && r.senderId !== friendObj.id);
          if (onRequestsCountChange) onRequestsCountChange(next.length);
          return next;
        });
        setOutgoingRequests(prev => prev.filter(r => r.id !== reqId && r.receiverId !== friendObj.id));
      }
      fetchFriends();
      fetchRequests();
    };

    const handleReqRejected = (data) => {
      const reqId = data?.requestId;
      const targetId = data?.userId;
      setOutgoingRequests(prev => prev.filter(r => r.id !== reqId && (!targetId || r.receiverId !== targetId)));
      fetchRequests();
    };

    const handleReqCancelled = (data) => {
      const reqId = data?.requestId;
      const senderId = data?.userId || data?.senderId;
      const targetId = data?.targetId || data?.receiverId;
      setIncomingRequests(prev => {
        const next = prev.filter(r => r.id !== reqId && (!senderId || r.senderId !== senderId));
        if (onRequestsCountChange) onRequestsCountChange(next.length);
        return next;
      });
      setOutgoingRequests(prev => prev.filter(r => r.id !== reqId));
      if (targetId) {
        setRequestStatusMap(prev => ({ ...prev, [targetId]: { status: 'none' } }));
      }
      if (senderId) {
        setRequestStatusMap(prev => ({ ...prev, [senderId]: { status: 'none' } }));
      }
      fetchRequests();
    };

    const handleFriendRemoved = (data) => {
      const removedId = data?.targetId || data?.userId;
      if (removedId) {
        setFriends(prev => {
          const next = prev.filter(f => f.id !== removedId && f._id !== removedId);
          if (user?.id) setCachedFriends(user.id, next);
          return next;
        });
      }
      fetchFriends();
    };

    socket.on('friend_request_received', handleReqReceived);
    socket.on('friend_request_accepted', handleReqAccepted);
    socket.on('friend_request_rejected', handleReqRejected);
    socket.on('friend_request_cancelled', handleReqCancelled);
    socket.on('friend_removed', handleFriendRemoved);

    return () => {
      socket.off('friend_request_received', handleReqReceived);
      socket.off('friend_request_accepted', handleReqAccepted);
      socket.off('friend_request_rejected', handleReqRejected);
      socket.off('friend_request_cancelled', handleReqCancelled);
      socket.off('friend_removed', handleFriendRemoved);
    };
  }, [socket, fetchFriends, fetchRequests, onRequestsCountChange, user?.id]);

  // Real-time DP / Profile updates in Friends & Requests lists
  useEffect(() => {
    const handleProfileUpdate = (data) => {
      if (!data) return;
      const { userId, userMongoId, username, displayName, avatar, status, isPro, proTier, customBadge } = data;

      const isMatch = (u) => {
        if (!u) return false;
        if (u.id && (u.id === userId || (userMongoId && u.id === userMongoId))) return true;
        if (u._id && (u._id === userId || (userMongoId && u._id === userMongoId))) return true;
        if (username && u.username === username) return true;
        return false;
      };

      setFriends(prev => {
        const next = prev.map(f => isMatch(f) ? {
          ...f,
          ...(displayName !== undefined && displayName !== '' && { displayName }),
          ...(avatar !== undefined && avatar !== '' && { avatar }),
          ...(status !== undefined && { status }),
          ...(isPro !== undefined && { isPro: Boolean(isPro) }),
          ...(proTier !== undefined && { proTier }),
          ...(customBadge !== undefined && { customBadge })
        } : f);
        if (user?.id) setCachedFriends(user.id, next);
        return next;
      });

      setIncomingRequests(prev => prev.map(r => {
        if (r.sender && isMatch(r.sender)) {
          return {
            ...r,
            sender: {
              ...r.sender,
              ...(displayName !== undefined && displayName !== '' && { displayName }),
              ...(avatar !== undefined && avatar !== '' && { avatar }),
              ...(isPro !== undefined && { isPro: Boolean(isPro) }),
              ...(proTier !== undefined && { proTier }),
              ...(customBadge !== undefined && { customBadge })
            }
          };
        }
        return r;
      }));

      setOutgoingRequests(prev => prev.map(r => {
        if (r.receiver && isMatch(r.receiver)) {
          return {
            ...r,
            receiver: {
              ...r.receiver,
              ...(displayName !== undefined && displayName !== '' && { displayName }),
              ...(avatar !== undefined && avatar !== '' && { avatar }),
              ...(isPro !== undefined && { isPro: Boolean(isPro) }),
              ...(proTier !== undefined && { proTier }),
              ...(customBadge !== undefined && { customBadge })
            }
          };
        }
        return r;
      }));

      setAddSearchResults(prev => prev.map(u => isMatch(u) ? {
        ...u,
        ...(displayName !== undefined && displayName !== '' && { displayName }),
        ...(avatar !== undefined && avatar !== '' && { avatar }),
        ...(status !== undefined && { status }),
        ...(isPro !== undefined && { isPro: Boolean(isPro) }),
        ...(proTier !== undefined && { proTier }),
        ...(customBadge !== undefined && { customBadge })
      } : u));
    };

    if (socket) socket.on('user_profile_updated', handleProfileUpdate);
    const handleWindowEvent = (e) => {
      if (e.detail?.updates) {
        handleProfileUpdate({ userId: e.detail.targetUserId, ...e.detail.updates });
      }
    };
    window.addEventListener('pulsechat_user_profile_updated', handleWindowEvent);

    return () => {
      if (socket) socket.off('user_profile_updated', handleProfileUpdate);
      window.removeEventListener('pulsechat_user_profile_updated', handleWindowEvent);
    };
  }, [socket]);

  // Accept Friend Request (0ms instant optimistic update)
  const handleAccept = async (requestId) => {
    const targetReq = incomingRequests.find(r => r.id === requestId);
    if (targetReq) {
      setIncomingRequests(prev => {
        const next = prev.filter(r => r.id !== requestId);
        if (onRequestsCountChange) onRequestsCountChange(next.length);
        return next;
      });
      if (targetReq.sender) {
        setFriends(prev => [targetReq.sender, ...prev]);
      }
    }

    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/accept/${requestId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        fetchFriends();
        fetchRequests();
      }
    } catch (err) {
      console.error('Error accepting friend request:', err);
      fetchFriends();
      fetchRequests();
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  // Reject Friend Request (0ms instant optimistic update)
  const handleReject = async (requestId) => {
    setIncomingRequests(prev => {
      const next = prev.filter(r => r.id !== requestId);
      if (onRequestsCountChange) onRequestsCountChange(next.length);
      return next;
    });

    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/reject/${requestId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        fetchRequests();
      }
    } catch (err) {
      console.error('Error rejecting friend request:', err);
      fetchRequests();
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  // Cancel Outgoing Request (0ms instant optimistic update)
  const handleCancel = async (requestId, targetUserId = null) => {
    let targetId = targetUserId;
    if (!targetId) {
      const targetReq = outgoingRequests.find(r => r.id === requestId);
      targetId = targetReq?.receiverId || targetReq?.receiver?.id;
    }

    setOutgoingRequests(prev => prev.filter(r => r.id !== requestId));
    if (targetId) {
      setRequestStatusMap(prev => ({
        ...prev,
        [targetId]: { status: 'none' }
      }));
    }

    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/cancel/${requestId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await parseSafeJson(res);
      if (data?.targetId) {
        setRequestStatusMap(prev => ({
          ...prev,
          [data.targetId]: { status: 'none' }
        }));
      }
      if (!res.ok) {
        fetchRequests();
      }
    } catch (err) {
      console.error('Error cancelling friend request:', err);
      fetchRequests();
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  // Unfriend / Unsync (0ms instant optimistic update)
  const handleUnfriend = async (friendId, friendName) => {
    if (!window.confirm(`Are you sure you want to unsync pulse with ${friendName}?`)) return;
    setFriends(prev => {
      const next = prev.filter(f => f.id !== friendId && f._id !== friendId);
      if (user?.id) setCachedFriends(user.id, next);
      return next;
    });
    window.dispatchEvent(new CustomEvent('pulsechat_friend_removed', { detail: { targetId: friendId } }));

    setActionLoading(prev => ({ ...prev, [friendId]: true }));
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/${friendId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        fetchFriends();
      }
    } catch (err) {
      console.error('Error unfriending user:', err);
      fetchFriends();
    } finally {
      setActionLoading(prev => ({ ...prev, [friendId]: false }));
    }
  };

  // Send Friend Request (0ms instant optimistic update)
  const handleSendRequest = async (targetId, vibe = '⚡ Quick Pulse') => {
    setRequestStatusMap(prev => ({
      ...prev,
      [targetId]: { status: 'pending_sent' }
    }));

    setActionLoading(prev => ({ ...prev, [targetId]: true }));
    try {
      const res = await fetch(`${BACKEND_URL}/api/friends/request/${targetId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ vibe })
      });
      const data = await parseSafeJson(res);
      if (data?.success) {
        if (data.status === 'accepted') {
          setRequestStatusMap(prev => ({
            ...prev,
            [targetId]: { status: 'friends' }
          }));
          if (data.friend) setFriends(prev => [data.friend, ...prev]);
        } else if (data.request) {
          setRequestStatusMap(prev => ({
            ...prev,
            [targetId]: { status: 'pending_sent', requestId: data.request.id }
          }));
          setOutgoingRequests(prev => [data.request, ...prev]);
        }
      } else {
        setRequestStatusMap(prev => ({
          ...prev,
          [targetId]: { status: 'none' }
        }));
        alert(data?.error || 'Could not send request');
      }
    } catch (err) {
      console.error('Error sending friend request:', err);
      setRequestStatusMap(prev => ({ ...prev, [targetId]: { status: 'none' } }));
    } finally {
      setActionLoading(prev => ({ ...prev, [targetId]: false }));
    }
  };

  // Search users in Add Friend tab
  useEffect(() => {
    if (!addSearchQuery.trim()) {
      setAddSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`${BACKEND_URL}/api/users/search?q=${encodeURIComponent(addSearchQuery.trim())}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) return;
        const text = await res.text();
        let usersList = [];
        try {
          usersList = JSON.parse(text);
        } catch (e) {
          return;
        }

        if (Array.isArray(usersList)) {
          setAddSearchResults(usersList);
          // Instant local status mapping from existing friends & requests (0ms, no network spam)
          const friendIds = new Set(friends.map(f => f.id));
          const outgoingMap = new Map(outgoingRequests.map(r => [r.receiverId || r.receiver?.id, r.id]));
          const incomingMap = new Map(incomingRequests.map(r => [r.senderId || r.sender?.id, r.id]));

          const newStatusMap = {};
          usersList.forEach(u => {
            if (friendIds.has(u.id)) {
              newStatusMap[u.id] = { status: 'friends' };
            } else if (outgoingMap.has(u.id)) {
              newStatusMap[u.id] = { status: 'pending_sent', requestId: outgoingMap.get(u.id) };
            } else if (incomingMap.has(u.id)) {
              newStatusMap[u.id] = { status: 'pending_received', requestId: incomingMap.get(u.id) };
            } else {
              newStatusMap[u.id] = { status: 'none' };
            }
          });
          setRequestStatusMap(prev => ({ ...prev, ...newStatusMap }));
        }
      } catch (err) {
        console.error('Error searching users:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [addSearchQuery, token]);

  const totalRequestsCount = incomingRequests.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: hideSubNav ? 'auto' : '100%', overflow: hideSubNav ? 'visible' : 'hidden' }}>
      {/* Sub-Tabs: Synced | Radar | Sync Pulse */}
      {!hideSubNav && (
      <div style={{
        display: 'flex',
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg-sidebar)',
        padding: '0.4rem 0.6rem',
        gap: '6px'
      }}>
        <button
          onClick={() => setSubTab('friends')}
          style={{
            flex: 1,
            padding: '0.45rem 0.5rem',
            borderRadius: '10px',
            border: 'none',
            background: subTab === 'friends' ? 'var(--accent)' : 'var(--bg-card)',
            color: subTab === 'friends' ? '#ffffff' : 'var(--text-muted)',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            transition: 'all 0.2s ease'
          }}
        >
          <Sparkles size={14} />
          <span>Synced ({friends.length})</span>
        </button>

        <button
          onClick={() => setSubTab('requests')}
          style={{
            flex: 1,
            padding: '0.45rem 0.5rem',
            borderRadius: '10px',
            border: 'none',
            background: subTab === 'requests' ? 'var(--accent)' : 'var(--bg-card)',
            color: subTab === 'requests' ? '#ffffff' : 'var(--text-muted)',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            position: 'relative',
            transition: 'all 0.2s ease'
          }}
        >
          <Radio size={14} />
          <span>Requests</span>
          {incomingRequests.length > 0 && (
            <span style={{
              background: '#ef4444',
              color: '#fff',
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: '10px',
              lineHeight: 1.2
            }}>
              {incomingRequests.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setSubTab('add')}
          style={{
            flex: 1,
            padding: '0.45rem 0.5rem',
            borderRadius: '10px',
            border: 'none',
            background: subTab === 'add' ? 'var(--accent)' : 'var(--bg-card)',
            color: subTab === 'add' ? '#ffffff' : 'var(--text-muted)',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            transition: 'all 0.2s ease'
          }}
        >
          <Zap size={14} />
          <span>Sync Pulse</span>
        </button>
      </div>
      )}

      {/* Main Content Area */}
      <div style={{ flex: hideSubNav ? 'none' : 1, overflowY: hideSubNav ? 'visible' : 'auto', padding: '0.75rem' }}>
        {/* 1. SYNCD PULSES LIST */}
        {subTab === 'friends' && (
          <div>
            {friends.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'var(--bg-card)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem auto',
                  color: 'var(--accent)'
                }}>
                  <Sparkles size={26} />
                </div>
                <h4 style={{ color: 'var(--text-main)', margin: '0 0 0.35rem 0', fontSize: '1rem', fontWeight: 600 }}>No Synced Pulses Yet</h4>
                <p style={{ fontSize: '0.84rem', margin: '0 0 1rem 0', lineHeight: 1.4 }}>
                  Tune into member frequencies and sync up to chat and vibe together!
                </p>
                <button
                  onClick={() => setSubTab('add')}
                  className="btn-primary"
                  style={{ fontSize: '0.84rem', padding: '0.55rem 1.1rem', borderRadius: '18px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Zap size={15} /> Discover & Sync
                </button>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem', padding: '0 4px', gap: '8px' }}>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>
                    Synced Pulses ({friends.length})
                  </h4>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {hideSubNav && (
                      <button
                        type="button"
                        onClick={() => setSubTab('add')}
                        className="icon-btn-ghost"
                        title="Find & Sync New Friends"
                        style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', color: '#fff', background: 'var(--accent)', border: 'none', borderRadius: '8px', cursor: 'pointer', padding: '4px 10px', fontWeight: 700 }}
                      >
                        <UserPlus size={12} />
                        <span>Add</span>
                      </button>
                    )}
                    <button
                      onClick={handleManualRefresh}
                      disabled={isRefreshing}
                      className="icon-btn-ghost"
                      title="Refresh Synced Pulses"
                      style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', color: 'var(--accent)', background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.25)', borderRadius: '8px', cursor: isRefreshing ? 'not-allowed' : 'pointer', padding: '4px 9px', fontWeight: 600, transition: 'all 0.2s ease' }}
                    >
                      <RotateCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
                      <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {friends.map(friend => {
                  const isFriendOnline = onlineUsers.includes(friend.id);
                  return (
                    <div
                      key={friend.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.75rem',
                        borderRadius: '14px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        transition: 'background 0.2s'
                      }}
                    >
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0, cursor: 'pointer' }}
                        onClick={() => setActiveChat(friend)}
                      >
                        {(() => {
                          const friendAura = resolveUserAura(friend, vibeAuras);
                          return (
                            <VibeAuraRing aura={friendAura} size={42} hasCrown={Boolean(friend.hasKingCrown || friend.hasSilverCrown || friend.hasStreakCrown)}>
                              <div
                                className={getProAuraRingClass(friendAura, friend.isPro)}
                                style={{ position: 'relative', flexShrink: 0 }}
                              >
                                {friend.hasKingCrown ? (
                                  <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(245, 158, 11, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
                                ) : friend.hasSilverCrown ? (
                                  <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(203, 213, 225, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
                                ) : friend.hasStreakCrown ? (
                                  <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(239, 68, 68, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
                                ) : null}
                                <img
                                  src={friend.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${friend.username}`}
                                  alt={friend.displayName}
                                  loading="lazy"
                                  decoding="async"
                                  style={{
                                    width: '42px',
                                    height: '42px',
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    border: friend.hasKingCrown
                                      ? '2.5px solid #fbbf24'
                                      : friend.hasSilverCrown
                                      ? '2.5px solid #cbd5e1'
                                      : friend.hasStreakCrown
                                      ? '2.5px solid #f97316'
                                      : 'none'
                                  }}
                                  onClick={(e) => {
                                    if (onOpenFullDp) {
                                      e.stopPropagation();
                                      onOpenFullDp(friend.avatar, friend.displayName, friend.username);
                                    }
                                  }}
                                />
                                <span
                                  style={{
                                    position: 'absolute',
                                    bottom: 1,
                                    right: 1,
                                    width: '10px',
                                    height: '10px',
                                    borderRadius: '50%',
                                    backgroundColor: isFriendOnline ? '#10b981' : '#9ca3af',
                                    border: '2px solid var(--bg-card)'
                                  }}
                                />
                              </div>
                            </VibeAuraRing>
                          );
                        })()}

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <span style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {friend.displayName || friend.username}
                            </span>
                            {friend.isEmailVerified && (
                              <CheckCircle2 size={13} color="#10b981" style={{ flexShrink: 0 }} />
                            )}
                            {friend.isPro && (
                              <PulseVipBadge size={14} showLabel={false} />
                            )}
                          </div>
                          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            @{friend.username}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <button
                          onClick={() => setActiveChat(friend)}
                          className="icon-btn-ghost"
                          title="Open Chat"
                          style={{ color: 'var(--accent)', padding: '6px' }}
                        >
                          <MessageSquare size={17} />
                        </button>
                        <button
                          onClick={() => handleUnfriend(friend.id, friend.displayName || friend.username)}
                          disabled={actionLoading[friend.id]}
                          className="icon-btn-ghost"
                          title="Unsync Pulse"
                          style={{ color: 'var(--text-muted)', padding: '6px' }}
                        >
                          <UserX size={17} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. REQUESTS SECTION (INCOMING & OUTGOING) */}
        {subTab === 'requests' && (
          <div>
            {/* Incoming Requests */}
            <div style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>
                  Incoming Frequencies ({incomingRequests.length})
                </h4>
                <button
                  onClick={handleManualRefresh}
                  disabled={isRefreshing}
                  className="icon-btn-ghost"
                  title="Refresh Frequencies"
                  style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', color: 'var(--accent)', background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.25)', borderRadius: '8px', cursor: 'pointer', padding: '4px 9px', fontWeight: 600, transition: 'all 0.2s ease' }}
                >
                  <RotateCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
                  <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
                </button>
              </div>

              {incomingRequests.length === 0 ? (
                <div style={{ padding: '1rem', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border)', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No pending incoming frequency requests.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {incomingRequests.map(req => {
                    const sender = req.sender || {};
                    return (
                      <div
                        key={req.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.75rem',
                          borderRadius: '14px',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border)',
                          gap: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                          <VibeAuraRing aura={resolveUserAura(sender, vibeAuras)} size={40}>
                            <div
                              className={getProAuraRingClass(resolveUserAura(sender, vibeAuras), sender.isPro)}
                              style={{ position: 'relative', flexShrink: 0, display: 'inline-flex' }}
                            >
                              <img
                                src={sender.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${sender.username}`}
                                alt={sender.displayName}
                                loading="lazy"
                                decoding="async"
                                onClick={(e) => {
                                  if (onOpenFullDp) {
                                    e.stopPropagation();
                                    onOpenFullDp(sender.avatar, sender.displayName, sender.username);
                                  }
                                }}
                                style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0, cursor: 'pointer' }}
                                title="Click to view full photo"
                              />
                            </div>
                          </VibeAuraRing>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {sender.displayName || sender.username}
                              </span>
                              {sender.isEmailVerified && <CheckCircle2 size={12} color="#10b981" />}
                              {sender.isPro && <PulseVipBadge size={13} showLabel={false} />}
                            </div>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>@{sender.username}</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <button
                            onClick={() => handleAccept(req.id)}
                            disabled={actionLoading[req.id]}
                            style={{
                              background: '#10b981',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '5px 10px',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Zap size={13} /> Sync Back
                          </button>
                          <button
                            onClick={() => handleReject(req.id)}
                            disabled={actionLoading[req.id]}
                            style={{
                              background: 'var(--hover-bg)',
                              color: 'var(--text-muted)',
                              border: '1px solid var(--border)',
                              borderRadius: '8px',
                              padding: '5px 8px',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title="Decline"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Outgoing Requests */}
            <div>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 0.65rem 0' }}>
                Outgoing Frequency Beams ({outgoingRequests.length})
              </h4>

              {outgoingRequests.length === 0 ? (
                <div style={{ padding: '1rem', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border)', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No active frequency beams.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {outgoingRequests.map(req => {
                    const receiver = req.receiver || {};
                    return (
                      <div
                        key={req.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.75rem',
                          borderRadius: '14px',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border)',
                          gap: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                          <VibeAuraRing aura={resolveUserAura(receiver, vibeAuras)} size={40}>
                            <div
                              className={getProAuraRingClass(resolveUserAura(receiver, vibeAuras), receiver.isPro)}
                              style={{ position: 'relative', flexShrink: 0, display: 'inline-flex' }}
                            >
                              <img
                                src={receiver.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${receiver.username}`}
                                alt={receiver.displayName}
                                loading="lazy"
                                decoding="async"
                                onClick={(e) => {
                                  if (onOpenFullDp) {
                                    e.stopPropagation();
                                    onOpenFullDp(receiver.avatar, receiver.displayName, receiver.username);
                                  }
                                }}
                                style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0, cursor: 'pointer' }}
                                title="Click to view full photo"
                              />
                            </div>
                          </VibeAuraRing>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {receiver.displayName || receiver.username}
                              </span>
                            </div>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>@{receiver.username}</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <span style={{ fontSize: '0.75rem', color: 'var(--accent)', background: 'var(--hover-bg)', padding: '3px 8px', borderRadius: '8px', fontWeight: 600 }}>
                            📡 Beaming...
                          </span>
                          <button
                            onClick={() => handleCancel(req.id)}
                            disabled={actionLoading[req.id]}
                            style={{
                              background: 'transparent',
                              color: '#ef4444',
                              border: 'none',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: '4px 6px'
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. SYNC PULSE / DISCOVER */}
        {subTab === 'add' && (
          <div>
            {hideSubNav && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                <button
                  type="button"
                  onClick={() => setSubTab(initialSubTab === 'requests' ? 'requests' : 'friends')}
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    padding: '4px 10px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: 'var(--text-main)',
                    cursor: 'pointer'
                  }}
                >
                  ← Back
                </button>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Sync New Pulse
                </span>
              </div>
            )}
            <div style={{ position: 'relative', marginBottom: '1rem' }}>
              <Search size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={addSearchQuery}
                onChange={e => setAddSearchQuery(e.target.value)}
                placeholder="Tune into @username or name..."
                className="form-input input-with-icon"
                style={{ borderRadius: '20px', fontSize: '0.88rem' }}
                autoFocus
              />
            </div>

            {isSearching ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Scanning frequencies...
              </div>
            ) : addSearchQuery.trim() === '' ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                <Zap size={32} style={{ margin: '0 auto 0.5rem auto', color: 'var(--accent)', display: 'block' }} />
                Type a username or display name above to tune into member frequencies!
              </div>
            ) : addSearchResults.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No pulse signals found matching "{addSearchQuery}".
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {addSearchResults.map(target => {
                  const statusInfo = requestStatusMap[target.id] || { status: 'none' };
                  const isTargetOnline = onlineUsers.includes(target.id);

                  return (
                    <div
                      key={target.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.75rem',
                        borderRadius: '14px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                        <VibeAuraRing aura={resolveUserAura(target, vibeAuras)} size={40}>
                          <div
                            className={getProAuraRingClass(resolveUserAura(target, vibeAuras), target.isPro)}
                            style={{ position: 'relative', flexShrink: 0 }}
                          >
                            <img
                              src={target.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${target.username}`}
                              alt={target.displayName}
                              loading="lazy"
                              decoding="async"
                              onClick={(e) => {
                                if (onOpenFullDp) {
                                  e.stopPropagation();
                                  onOpenFullDp(target.avatar, target.displayName, target.username);
                                }
                              }}
                              style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                              title="Click to view full photo"
                            />
                            {isTargetOnline && (
                              <span style={{
                                position: 'absolute',
                                bottom: 1,
                                right: 1,
                                width: '9px',
                                height: '9px',
                                borderRadius: '50%',
                                backgroundColor: '#10b981',
                                border: '2px solid var(--bg-card)'
                              }} />
                            )}
                          </div>
                        </VibeAuraRing>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {target.displayName || target.username}
                            </span>
                              {target.isEmailVerified && <CheckCircle2 size={12} color="#10b981" />}
                              {target.isPro && <PulseVipBadge size={13} showLabel={false} />}
                          </div>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>@{target.username}</span>
                        </div>
                      </div>

                      <div style={{ flexShrink: 0 }}>
                        {statusInfo.status === 'friends' ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <Sparkles size={14} /> Synced
                            </span>
                            <button
                              onClick={() => setActiveChat(target)}
                              className="btn-primary"
                              style={{ padding: '4px 8px', fontSize: '0.75rem', borderRadius: '8px' }}
                            >
                              Chat
                            </button>
                          </div>
                        ) : statusInfo.status === 'pending_sent' ? (
                          <button
                            onClick={() => {
                              const cancelId = statusInfo.requestId || outgoingRequests.find(r => r.receiverId === target.id || r.receiver?.id === target.id)?.id;
                              if (cancelId) handleCancel(cancelId, target.id);
                            }}
                            disabled={actionLoading[statusInfo.requestId]}
                            style={{
                              background: 'var(--hover-bg)',
                              color: 'var(--text-muted)',
                              border: '1px solid var(--border)',
                              borderRadius: '8px',
                              padding: '5px 10px',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Cancel Beam
                          </button>
                        ) : statusInfo.status === 'pending_received' ? (
                          <button
                            onClick={() => {
                              const acceptId = statusInfo.requestId || incomingRequests.find(r => r.senderId === target.id || r.sender?.id === target.id)?.id;
                              if (acceptId) handleAccept(acceptId);
                            }}
                            disabled={actionLoading[statusInfo.requestId]}
                            style={{
                              background: '#10b981',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '5px 10px',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Zap size={13} /> Sync Back
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSendRequest(target.id)}
                            disabled={actionLoading[target.id]}
                            className="btn-primary"
                            style={{
                              padding: '5px 12px',
                              fontSize: '0.78rem',
                              borderRadius: '8px',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Zap size={13} /> Sync Frequency
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
