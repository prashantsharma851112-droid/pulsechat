import React, { useState, useEffect, useContext, useMemo } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { Plus } from 'lucide-react';
import { BACKEND_URL } from '../../utils/config';
import { getCachedAllUsers } from '../../utils/offlineStorage';
import { preloadMediaUrls } from '../../utils/mediaCache';
import InstaMusicNoteBubble from './InstaMusicNoteBubble';
import CreateMusicNoteModal from './CreateMusicNoteModal';

// =========================================================================
// ATOMIC ISOLATED VIBES SCROLL BUBBLE COMPONENTS (React.memo + 0ms GPU Feedback)
// =========================================================================

const getVibeId = (v) => String(v?.id || v?._id || '');

export const MyVibeStoryBubble = React.memo(function MyVibeStoryBubble({
  user,
  hasVibes,
  hasUnviewed,
  myHasKing,
  myHasSilver,
  myHasStreak,
  activePoppedNoteId,
  onOpenViewerOrCreate,
  onOpenMusicNoteModal,
  onTogglePop
}) {
  const showHighlightRing = Boolean(hasVibes && hasUnviewed);
  return (
    <div
      onClick={onOpenViewerOrCreate}
      className="interactive-tap vibe-story-bubble"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '4px',
        cursor: 'pointer',
        flexShrink: 0,
        minWidth: '76px',
        zIndex: activePoppedNoteId === 'mine' ? 60 : 2
      }}
    >
      <div style={{
        position: 'relative',
        width: '56px',
        height: '56px',
        borderRadius: '50%',
        padding: '2.5px',
        background: showHighlightRing
          ? 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)'
          : 'transparent',
        boxShadow: showHighlightRing
          ? '0 0 14px rgba(220, 39, 67, 0.45)'
          : 'none',
        transition: 'background 0.25s ease, box-shadow 0.25s ease'
      }}>
        {/* Instagram-style Floating Music Note Bubble */}
        <InstaMusicNoteBubble
          note={user?.musicNote}
          authorUser={user}
          onOpenPicker={onOpenMusicNoteModal}
          isPopped={activePoppedNoteId === 'mine'}
          onPop={onTogglePop}
        />

        {myHasKing ? (
          <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
        ) : myHasSilver ? (
          <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
        ) : myHasStreak ? (
          <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
        ) : null}
        <div style={{ width: '100%', height: '100%', borderRadius: '50%', padding: '2px', background: 'var(--bg-card, #0f172a)' }}>
          <img
            src={user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.username || 'user'}`}
            alt="My Vibe"
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              objectFit: 'cover',
              background: '#111'
            }}
          />
        </div>
        {/* Plus Icon Overlay */}
        <div style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: '18px',
          height: '18px',
          borderRadius: '50%',
          background: '#38bdf8',
          color: '#fff',
          border: '2px solid var(--bg-card, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 6px rgba(0,0,0,0.5)'
        }}>
          <Plus size={11} strokeWidth={3} />
        </div>
      </div>
      <span style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', maxWidth: '58px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        My Vibe
      </span>
    </div>
  );
});

export const FriendVibeStoryBubble = React.memo(function FriendVibeStoryBubble({
  group,
  hasVibes,
  viewed,
  crowns,
  isPopped,
  displayName,
  onOpenViewer,
  onTogglePop
}) {
  const showHighlight = Boolean(hasVibes && !viewed);
  return (
    <div
      onClick={onOpenViewer}
      className="interactive-tap vibe-story-bubble"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '4px',
        cursor: 'pointer',
        flexShrink: 0,
        minWidth: '76px',
        opacity: hasVibes && viewed ? 0.88 : 1,
        zIndex: isPopped ? 60 : 1
      }}
    >
      <div style={{
        position: 'relative',
        width: '56px',
        height: '56px',
        borderRadius: '50%',
        padding: '2.5px',
        background: showHighlight
          ? 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)'
          : 'transparent',
        boxShadow: showHighlight
          ? '0 0 14px rgba(220, 39, 67, 0.45)'
          : 'none',
        animation: showHighlight ? 'pulseGlow 2.5s infinite alternate' : 'none',
        transition: 'background 0.25s ease, box-shadow 0.25s ease'
      }}>
        {/* Friend's Instagram-style Floating Music Note Bubble */}
        {group.musicNote && (
          <InstaMusicNoteBubble
            note={group.musicNote}
            authorUser={group}
            isMine={false}
            isPopped={isPopped}
            onPop={onTogglePop}
          />
        )}

        {crowns.king ? (
          <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
        ) : crowns.silver ? (
          <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
        ) : crowns.streak ? (
          <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1rem', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
        ) : null}
        <div style={{ width: '100%', height: '100%', borderRadius: '50%', padding: '2px', background: 'var(--bg-card, #0f172a)' }}>
          <img
            src={group.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${group.username || 'vibe'}`}
            alt={displayName}
            loading="lazy"
            decoding="async"
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              objectFit: 'cover',
              background: '#111'
            }}
          />
        </div>
      </div>
      <span style={{ fontSize: '0.68rem', fontWeight: 600, color: viewed ? 'var(--text-muted)' : 'var(--text-main)', maxWidth: '58px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {displayName}
      </span>
    </div>
  );
});

export default function PulseVibesBar({ onOpenCreateVibe, onOpenVibeViewer, onOpenVibeSelector, myAura, recentChats = [], onVibesStatusChange }) {
  const { user, token } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);
  const [groupedVibes, setGroupedVibes] = useState([]);
  const [viewedSet, setViewedSet] = useState(new Set());
  const [showMusicNoteModal, setShowMusicNoteModal] = useState(false);
  const [activePoppedNoteId, setActivePoppedNoteId] = useState(null);

  useEffect(() => {
    if (!activePoppedNoteId) return;
    const handleDismissPopped = (e) => {
      if (
        e.target &&
        e.target.closest &&
        (e.target.closest('.insta-music-note-bubble-wrap') ||
         e.target.closest('.insta-music-note-owner-menu') ||
         e.target.closest('.insta-music-note-portal'))
      ) {
        return;
      }
      setActivePoppedNoteId(null);
    };
    window.addEventListener('click', handleDismissPopped);
    window.addEventListener('touchstart', handleDismissPopped, { passive: true });
    return () => {
      window.removeEventListener('click', handleDismissPopped);
      window.removeEventListener('touchstart', handleDismissPopped);
    };
  }, [activePoppedNoteId]);

  const resolveNickname = (grp) => {
    if (!grp) return null;
    const match = recentChats.find(c => {
      const cKeys = [c.id ? String(c.id) : null, c._id ? String(c._id) : null, c.username ? String(c.username) : null].filter(Boolean);
      return (grp.userId && cKeys.includes(String(grp.userId))) ||
             (grp.username && cKeys.includes(String(grp.username)));
    });
    if (match && typeof match.nickname === 'string' && match.nickname.trim()) {
      return match.nickname.trim();
    }
    return null;
  };

  const syncViewedSet = () => {
    try {
      const raw = localStorage.getItem('pulsechat_viewed_vibes');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setViewedSet(new Set(parsed.map(String)));
        }
      }
    } catch (e) {}
  };

  const isMyId = (id) => {
    if (!id) return false;
    const uId = user?.id;
    const uMongo = user?._id;
    const uName = user?.username;
    return id === uId || id === uMongo || (uMongo && id === uMongo.toString()) || id === uName;
  };

  const isGroupViewed = (group) => {
    if (!group || !group.vibes || group.vibes.length === 0) return true;
    return group.vibes.every(v => viewedSet.has(getVibeId(v)));
  };

  const fetchActiveVibes = async () => {
    let serverGroups = [];
    if (token) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/vibes/active`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) serverGroups = data;
        }
      } catch (e) {
        console.warn('Backend vibes offline, using local storage.');
      }
    }

    let combinedGroups = [...serverGroups];

    // Load active LocalStorage vibes
    let localVibes = [];
    try {
      const raw = localStorage.getItem('pulsechat_local_vibes');
      if (raw) {
        const items = JSON.parse(raw);
        const now = Date.now();
        localVibes = items.filter(v => (now - new Date(v.createdAt).getTime()) < 24 * 60 * 60 * 1000);
      }
    } catch (e) {}

    // Merge ALL active local vibes grouped by userId (so ANY user's local or socket vibes are visible)
    if (localVibes.length > 0) {
      const localMap = {};
      localVibes.forEach(vibe => {
        const uId = vibe.userId || (vibe.username ? `user_${vibe.username}` : 'local_user');
        if (!localMap[uId]) {
          localMap[uId] = {
            userId: uId,
            username: vibe.username || 'user',
            displayName: vibe.displayName || vibe.username || 'User',
            avatar: vibe.avatar || '',
            vibes: []
          };
        }
        localMap[uId].vibes.push(vibe);
      });

      Object.values(localMap).forEach(localGrp => {
        const existingIdx = combinedGroups.findIndex(g => isMyId(g.userId) ? isMyId(localGrp.userId) : (g.userId === localGrp.userId || (g.username && g.username === localGrp.username)));
        if (existingIdx >= 0) {
          const currentList = combinedGroups[existingIdx].vibes || [];
          const merged = [...localGrp.vibes, ...currentList];
          const uniqueVibes = [];
          merged.forEach(v => {
            const isDup = uniqueVibes.some(uv => 
              uv.id === v.id || 
              (uv.caption === v.caption && uv.mediaUrl === v.mediaUrl && Math.abs(new Date(uv.createdAt).getTime() - new Date(v.createdAt).getTime()) < 25000)
            );
            if (!isDup) uniqueVibes.push(v);
          });
          combinedGroups[existingIdx].vibes = uniqueVibes;
        } else {
          if (isMyId(localGrp.userId)) {
            combinedGroups.unshift(localGrp);
          } else {
            combinedGroups.push(localGrp);
          }
        }
      });
    }

    // STRICT DEDUPLICATION AND CHRONOLOGICAL SORTING FOR EVERY GROUP:
    // Jo new lagaya vo aage (newest first, index 0), jo pehle lagaya tha vo last (oldest last)!
    combinedGroups.forEach(grp => {
      if (Array.isArray(grp.vibes)) {
        const seen = new Set();
        const cleanList = [];
        grp.vibes.forEach(v => {
          const contentKey = `${v.caption || ''}_${v.mediaUrl || ''}_${Math.floor(new Date(v.createdAt).getTime() / 25000)}`;
          if (!seen.has(v.id) && !seen.has(contentKey)) {
            seen.add(v.id);
            seen.add(contentKey);
            cleanList.push(v);
          }
        });
        // Sort newest first (b.createdAt - a.createdAt)
        cleanList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        grp.vibes = cleanList;
      }
    });

    // Keep groups that have either active vibes or an active music note
    combinedGroups = combinedGroups.filter(g => (g.vibes && g.vibes.length > 0) || (g.musicNote && (g.musicNote.noteText || g.musicNote.songTitle)));
    setGroupedVibes(combinedGroups);

    // Preload & cache story avatar photos on device CacheStorage (WhatsApp/Instagram style)
    try {
      const avatars = combinedGroups.map(g => g.avatar).filter(Boolean);
      if (avatars.length > 0) preloadMediaUrls(avatars);
    } catch (_) {}
  };

  useEffect(() => {
    fetchActiveVibes();
    syncViewedSet();

    // Gentle fallback timer: only polls if socket is disconnected (protects Render from thousands of HTTP hits)
    const interval = setInterval(() => {
      syncViewedSet();
      if (!socket || !socket.connected) {
        fetchActiveVibes();
      }
    }, 60000);

    const handleUpdate = () => {
      fetchActiveVibes();
      syncViewedSet();
    };

    // Auto-sync when user returns to the app tab
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchActiveVibes();
        syncViewedSet();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    window.addEventListener('pulsechat_vibes_updated', handleUpdate);
    window.addEventListener('pulsechat_music_note_updated', handleUpdate);
    window.addEventListener('pulsechat_music_note_liked', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    let bc;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('pulsechat_vibes_channel');
      bc.onmessage = () => {
        fetchActiveVibes();
        syncViewedSet();
      };
    }

    if (socket) {
      socket.on('new_vibe_posted', handleUpdate);
      socket.on('vibe_deleted', handleUpdate);
      socket.on('user_music_note_updated', handleUpdate);
      socket.on('user_music_note_liked', handleUpdate);
    }

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pulsechat_vibes_updated', handleUpdate);
      window.removeEventListener('pulsechat_music_note_updated', handleUpdate);
      window.removeEventListener('pulsechat_music_note_liked', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      if (bc) bc.close();
      if (socket) {
        socket.off('new_vibe_posted', handleUpdate);
        socket.off('vibe_deleted', handleUpdate);
        socket.off('user_music_note_updated', handleUpdate);
        socket.off('user_music_note_liked', handleUpdate);
      }
    };
  }, [token, user, socket]);

  // Separate user's own vibes from others
  const myVibesGroup = groupedVibes.find(g => isMyId(g.userId));
  const otherVibesGroups = groupedVibes.filter(g => !isMyId(g.userId));

  // Notify Sidebar chat rows about which users have active / unviewed stories
  useEffect(() => {
    if (typeof onVibesStatusChange !== 'function') return;
    const statusMap = {};
    groupedVibes.forEach(g => {
      if (!g || !Array.isArray(g.vibes) || g.vibes.length === 0) return;
      const unviewed = !g.vibes.every(v => viewedSet.has(getVibeId(v)));
      const entry = { hasActiveStory: true, hasUnviewedStory: unviewed, group: g };
      if (g.userId) statusMap[String(g.userId)] = entry;
      if (g.username) statusMap[String(g.username).toLowerCase()] = entry;
    });
    onVibesStatusChange(statusMap, groupedVibes);
  }, [groupedVibes, viewedSet, onVibesStatusChange]);

  const cachedUsersMap = useMemo(() => {
    const currentUserId = user?.id || user?._id;
    if (!currentUserId) return {};
    try {
      const cachedUsers = getCachedAllUsers(currentUserId);
      if (!Array.isArray(cachedUsers)) return {};
      const map = {};
      for (let i = 0; i < cachedUsers.length; i++) {
        const u = cachedUsers[i];
        if (u.id) map[String(u.id)] = u;
        if (u._id) map[String(u._id)] = u;
        if (u.username) map[String(u.username).toLowerCase()] = u;
      }
      return map;
    } catch (e) {
      return {};
    }
  }, [user?.id, user?._id]);

  const getGroupCrowns = (group) => {
    let king = Boolean(group?.hasKingCrown);
    let silver = Boolean(group?.hasSilverCrown);
    let streak = Boolean(group?.hasStreakCrown);

    if (!king && !silver && !streak && group) {
      const gId = group.userId ? String(group.userId) : null;
      const gUser = group.username ? String(group.username).toLowerCase() : null;
      const matched = (gId && cachedUsersMap[gId]) || (gUser && cachedUsersMap[gUser]);
      if (matched) {
        king = Boolean(matched.hasKingCrown);
        silver = Boolean(matched.hasSilverCrown);
        streak = Boolean(matched.hasStreakCrown);
      }
    }
    return { king, silver, streak };
  };

  const myCrowns = getGroupCrowns(myVibesGroup);
  const myHasKing = Boolean(user?.hasKingCrown || myVibesGroup?.hasKingCrown || myCrowns.king);
  const myHasSilver = Boolean(user?.hasSilverCrown || myVibesGroup?.hasSilverCrown || myCrowns.silver);
  const myHasStreak = Boolean(user?.hasStreakCrown || myVibesGroup?.hasStreakCrown || myCrowns.streak);

  return (
    <div style={{
      padding: '4px 14px 8px 14px',
      background: 'rgba(0,0,0,0.2)',
      borderBottom: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'visible'
    }}>
      {/* Story Bubbles Horizontal Scroll Tray */}
      <div
        className="no-tab-swipe"
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '18px',
          overflowX: 'auto',
          overflowY: 'visible',
          paddingTop: '74px',
          paddingBottom: '8px',
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none',
          touchAction: 'pan-x pan-y'
        }}
      >
        {/* User's own Story Item (Isolated React.memo + 0ms GPU Feedback) */}
        <MyVibeStoryBubble
          user={user}
          hasVibes={Boolean(myVibesGroup && Array.isArray(myVibesGroup.vibes) && myVibesGroup.vibes.length > 0)}
          hasUnviewed={Boolean(myVibesGroup && Array.isArray(myVibesGroup.vibes) && myVibesGroup.vibes.length > 0 && !isGroupViewed(myVibesGroup))}
          myHasKing={myHasKing}
          myHasSilver={myHasSilver}
          myHasStreak={myHasStreak}
          activePoppedNoteId={activePoppedNoteId}
          onOpenViewerOrCreate={() => {
            const allGroupsList = [
              ...(myVibesGroup && myVibesGroup.vibes?.length ? [myVibesGroup] : []),
              ...otherVibesGroups
            ];
            if (myVibesGroup && Array.isArray(myVibesGroup.vibes) && myVibesGroup.vibes.length > 0) {
              onOpenVibeViewer(myVibesGroup, allGroupsList);
            } else {
              onOpenCreateVibe();
            }
          }}
          onOpenMusicNoteModal={() => setShowMusicNoteModal(true)}
          onTogglePop={() => setActivePoppedNoteId(prev => prev === 'mine' ? null : 'mine')}
        />

        {/* Other Users' / Friends' Stories (Isolated React.memo + 0ms GPU Feedback) */}
        {otherVibesGroups.map(group => {
          const hasVibes = Boolean(group && Array.isArray(group.vibes) && group.vibes.length > 0);
          const hasNote = Boolean(group?.musicNote && (group.musicNote.noteText || group.musicNote.songTitle));
          if (!hasVibes && !hasNote) return null;
          const viewed = hasVibes ? isGroupViewed(group) : true;
          const crowns = getGroupCrowns(group);
          const isPopped = activePoppedNoteId === group.userId;
          const displayName = resolveNickname(group) || (group.displayName ? group.displayName.split(' ')[0] : 'User');

          return (
            <FriendVibeStoryBubble
              key={group.userId}
              group={group}
              hasVibes={hasVibes}
              viewed={viewed}
              crowns={crowns}
              isPopped={isPopped}
              displayName={displayName}
              onOpenViewer={() => {
                if (hasVibes) {
                  const enrichedGroup = {
                    ...group,
                    displayName: resolveNickname(group) || group.displayName
                  };
                  const allGroupsList = [
                    ...(myVibesGroup && myVibesGroup.vibes?.length ? [myVibesGroup] : []),
                    ...otherVibesGroups.filter(g => g.vibes && g.vibes.length > 0).map(g => ({
                      ...g,
                      displayName: resolveNickname(g) || g.displayName
                    }))
                  ];
                  onOpenVibeViewer(enrichedGroup, allGroupsList);
                }
              }}
              onTogglePop={() => setActivePoppedNoteId(prev => prev === group.userId ? null : group.userId)}
            />
          );
        })}
      </div>

      {/* Instagram Music Note Creator Modal */}
      <CreateMusicNoteModal
        isOpen={showMusicNoteModal}
        onClose={() => setShowMusicNoteModal(false)}
      />
    </div>
  );
}
