/**
 * Ephemeral Real-Time Watch Party (Pulse Synced Mini-Theater)
 * 100% in-memory Socket.IO state sync (0 MongoDB writes, 0 server video bandwidth).
 */

const WATCH_ROOM_PREFIX = 'watch_party_';
const MAX_ROOMS = 1000;
const MAX_PARTICIPANTS_PER_ROOM = 24;
const IDLE_ROOM_TTL_MS = 2 * 60 * 60 * 1000;

const ephemeralWatchRooms = new Map();

function sanitizeRoomId(raw) {
  let clean = String(raw || '').trim();
  if (!clean || clean.length > 260) return '';
  const queryMatch = clean.match(/[?&]watchRoom=([^&#\s]+)/i);
  if (queryMatch && queryMatch[1]) {
    try { clean = decodeURIComponent(queryMatch[1]); } catch (_) { clean = queryMatch[1]; }
  }
  const safe = clean.replace(/[^A-Za-z0-9_:\s-]/g, '').trim();
  if (!safe) return '';
  const lower = safe.toLowerCase();
  if (/^\d{4,6}$/.test(lower)) {
    return `watch-${lower}`;
  }
  const watchMatch = lower.match(/^watch[\s_-]*([a-z0-9]+)$/);
  if (watchMatch && watchMatch[1]) {
    return `watch-${watchMatch[1]}`;
  }
  const compact = lower.replace(/\s+/g, '');
  if (compact.startsWith('chat_')) {
    const body = compact.slice(5);
    if (!body.startsWith('group_')) {
      const parts = body.split('_').filter(Boolean);
      if (parts.length === 2) {
        return `chat_${parts.sort().join('_')}`;
      }
    }
  }
  return compact.slice(0, 80);
}

function isValidYouTubeId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id.trim());
}

function sanitizeMediaUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
  } catch (_) {}
  return '';
}

function sanitizeSourceKind(kind) {
  return ['youtube', 'video', 'iframe', 'local'].includes(kind) ? kind : 'youtube';
}

function clampPosition(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(86400, n);
}

function clampRate(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1;
  return Math.min(2, Math.max(0.5, n));
}

function computeEffectivePositionSec(room, nowMs = Date.now()) {
  if (!room) return 0;
  const base = clampPosition(room.positionSec);
  if (!room.isPlaying) return base;
  const elapsedSec = Math.max(0, (nowMs - (room.lastSyncServerMs || nowMs)) / 1000);
  return clampPosition(base + elapsedSec * clampRate(room.playbackRate));
}

function buildPublicRoomState(room, extra = {}) {
  const nowMs = Date.now();
  const participants = Array.from(room.participants.values()).map((p) => ({
    userId: p.userId,
    name: p.name,
    avatar: p.avatar,
    socketId: p.socketId,
    micOn: Boolean(p.micOn),
    camOn: Boolean(p.camOn)
  }));
  return {
    roomId: room.roomId,
    sourceKind: room.sourceKind || (room.videoId ? 'youtube' : ''),
    videoId: room.videoId || '',
    mediaUrl: room.mediaUrl || '',
    videoTitle: room.videoTitle || '',
    isPlaying: Boolean(room.isPlaying),
    positionSec: Number(computeEffectivePositionSec(room, nowMs).toFixed(3)),
    playbackRate: clampRate(room.playbackRate),
    serverNowMs: nowMs,
    hostUserId: room.hostUserId || '',
    participantCount: participants.length,
    participants,
    ...extra
  };
}

// Background sweep of idle/expired watch rooms (.unref() avoids blocking test exit)
const watchSweeper = setInterval(() => {
  const now = Date.now();
  for (const [id, room] of ephemeralWatchRooms.entries()) {
    if (room.participants.size === 0 && now - (room.updatedAt || 0) > 10 * 60 * 1000) {
      ephemeralWatchRooms.delete(id);
    } else if (now - (room.updatedAt || 0) > IDLE_ROOM_TTL_MS) {
      ephemeralWatchRooms.delete(id);
    }
  }
}, 60 * 1000);
if (typeof watchSweeper.unref === 'function') {
  watchSweeper.unref();
}

function registerWatchPartySocket(io, socket) {
  const removeSocketFromWatchRooms = () => {
    const joinedSet = socket.watchPartyRooms;
    if (!joinedSet || joinedSet.size === 0) return;

    for (const roomId of joinedSet) {
      const socketRoom = `${WATCH_ROOM_PREFIX}${roomId}`;
      socket.leave(socketRoom);
      const room = ephemeralWatchRooms.get(roomId);
      if (!room) continue;
      room.participants.delete(socket.id);
      room.updatedAt = Date.now();

      if (room.participants.size === 0) {
        ephemeralWatchRooms.delete(roomId);
      } else {
        io.to(socketRoom).emit('watch_party_participants', {
          roomId,
          participantCount: room.participants.size,
          participants: Array.from(room.participants.values())
        });
      }
    }
    joinedSet.clear();
  };

  socket.on('watch_party_ping', (clientSentMs, callback) => {
    if (typeof callback === 'function') {
      callback({
        clientSentMs: Number(clientSentMs) || Date.now(),
        serverNowMs: Date.now()
      });
    }
  });

  socket.on('watch_party_join', (payload = {}, callback) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) {
        if (typeof callback === 'function') callback({ success: false, message: 'Invalid watch room ID' });
        return;
      }

      if (!ephemeralWatchRooms.has(roomId) && ephemeralWatchRooms.size >= MAX_ROOMS) {
        if (typeof callback === 'function') callback({ success: false, message: 'Watch party capacity reached' });
        return;
      }

      let room = ephemeralWatchRooms.get(roomId);
      const userObj = payload.user || {};
      const actorId = String(socket.userId || userObj.id || userObj._id || socket.id).slice(0, 64);
      const actorName = String(userObj.displayName || userObj.name || userObj.username || 'Viewer').slice(0, 32);
      const actorAvatar = typeof userObj.avatar === 'string' && userObj.avatar.length <= 2000 ? userObj.avatar : '';
      const initialVid = isValidYouTubeId(payload.initialVideoId) ? payload.initialVideoId.trim() : '';
      const initialMediaUrl = sanitizeMediaUrl(payload.initialMediaUrl);
      const initialKind = initialVid
        ? 'youtube'
        : (initialMediaUrl ? sanitizeSourceKind(payload.initialSourceKind || 'video') : '');

      const targetChatId = payload.chatId ? String(payload.chatId).trim() : '';
      const targetPartnerId = payload.partnerId ? String(payload.partnerId).trim() : '';

      if (!room) {
        room = {
          roomId,
          sourceKind: initialKind,
          videoId: initialVid,
          mediaUrl: initialVid ? '' : initialMediaUrl,
          videoTitle: String(payload.videoTitle || '').slice(0, 120),
          isPlaying: Boolean((initialVid || initialMediaUrl) && payload.autoPlay),
          positionSec: 0,
          playbackRate: 1,
          lastSyncServerMs: Date.now(),
          hostUserId: actorId,
          chatId: targetChatId,
          partnerId: targetPartnerId,
          participants: new Map(),
          updatedAt: Date.now()
        };
        ephemeralWatchRooms.set(roomId, room);
      } else {
        if (!room.videoId && !room.mediaUrl && (initialVid || initialMediaUrl)) {
          room.sourceKind = initialKind;
          room.videoId = initialVid;
          room.mediaUrl = initialVid ? '' : initialMediaUrl;
          if (payload.autoPlay) {
            room.isPlaying = true;
            room.lastSyncServerMs = Date.now();
          }
        }
        if (targetChatId && !room.chatId) room.chatId = targetChatId;
        if (targetPartnerId && !room.partnerId) room.partnerId = targetPartnerId;
        if (room.participants.size >= MAX_PARTICIPANTS_PER_ROOM && !room.participants.has(socket.id)) {
          if (typeof callback === 'function') callback({ success: false, message: 'Watch room is full' });
          return;
        }
      }

      if (!socket.watchPartyRooms) socket.watchPartyRooms = new Set();
      socket.watchPartyRooms.add(roomId);
      const socketRoom = `${WATCH_ROOM_PREFIX}${roomId}`;
      socket.join(socketRoom);

      room.participants.set(socket.id, {
        socketId: socket.id,
        userId: actorId,
        name: actorName,
        avatar: actorAvatar,
        micOn: Boolean(payload.micOn),
        camOn: Boolean(payload.camOn)
      });
      room.updatedAt = Date.now();

      const snapshot = buildPublicRoomState(room, { action: 'join', actorUserId: actorId, actorName });
      if (typeof callback === 'function') {
        callback({ success: true, state: snapshot });
      }

      io.to(socketRoom).emit('watch_party_participants', {
        roomId,
        participantCount: snapshot.participantCount,
        participants: snapshot.participants
      });

      // Notify 1:1 or Group chat partners unobtrusively if launched from an active chat
      if (targetChatId && payload.notifyChat) {
        const invitePayload = {
          roomId,
          chatId: targetChatId,
          videoId: room.videoId,
          senderId: actorId,
          senderName: actorName
        };
        socket.to(targetChatId).emit('watch_party_invite', invitePayload);
        if (targetPartnerId) {
          socket.to(`user_${targetPartnerId}`).to(targetPartnerId).emit('watch_party_invite', invitePayload);
        }
      }
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, message: err.message });
    }
  });

  socket.on('watch_party_command', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      const nowMs = Date.now();
      const action = String(payload.action || '').trim();
      const participant = room.participants.get(socket.id);

      if (action === 'load') {
        const kind = sanitizeSourceKind(payload.sourceKind);
        const ytId = isValidYouTubeId(payload.videoId) ? payload.videoId.trim() : '';
        const safeUrl = sanitizeMediaUrl(payload.mediaUrl);

        if (kind === 'youtube') {
          if (!ytId) return;
          room.sourceKind = 'youtube';
          room.videoId = ytId;
          room.mediaUrl = '';
        } else if (kind === 'video' || kind === 'iframe') {
          if (!safeUrl) return;
          room.sourceKind = kind;
          room.videoId = '';
          room.mediaUrl = safeUrl;
        } else if (kind === 'local') {
          room.sourceKind = 'local';
          room.videoId = '';
          room.mediaUrl = '';
        } else {
          return;
        }
        room.videoTitle = String(payload.videoTitle || '').slice(0, 120);
        room.positionSec = clampPosition(payload.positionSec || 0);
        room.isPlaying = Boolean(payload.isPlaying);
        room.lastSyncServerMs = nowMs;
      } else if (action === 'play') {
        room.isPlaying = true;
        room.positionSec = payload.positionSec !== undefined
          ? clampPosition(payload.positionSec)
          : computeEffectivePositionSec(room, nowMs);
        room.lastSyncServerMs = nowMs;
      } else if (action === 'pause') {
        room.positionSec = payload.positionSec !== undefined
          ? clampPosition(payload.positionSec)
          : computeEffectivePositionSec(room, nowMs);
        room.isPlaying = false;
        room.lastSyncServerMs = nowMs;
      } else if (action === 'seek') {
        room.positionSec = clampPosition(payload.positionSec);
        if (typeof payload.isPlaying === 'boolean') {
          room.isPlaying = payload.isPlaying;
        }
        room.lastSyncServerMs = nowMs;
      } else if (action === 'rate') {
        room.positionSec = computeEffectivePositionSec(room, nowMs);
        room.playbackRate = clampRate(payload.playbackRate);
        room.lastSyncServerMs = nowMs;
      } else {
        return;
      }

      room.updatedAt = nowMs;
      const state = buildPublicRoomState(room, {
        action,
        commandId: payload.commandId ? String(payload.commandId).slice(0, 48) : `${nowMs}`,
        actorSocketId: socket.id,
        actorUserId: participant?.userId || '',
        actorName: participant?.name || 'Viewer'
      });

      io.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_state', state);

      if (action === 'load' && room.chatId && room.participants.size < 2) {
        const invitePayload = {
          roomId,
          chatId: room.chatId,
          videoId: room.videoId,
          senderId: participant?.userId || '',
          senderName: participant?.name || 'Viewer'
        };
        socket.to(room.chatId).emit('watch_party_invite', invitePayload);
        if (room.partnerId) {
          socket.to(`user_${room.partnerId}`).to(room.partnerId).emit('watch_party_invite', invitePayload);
        }
      }
    } catch (_) {}
  });

  socket.on('watch_party_sync_request', (payload = {}, callback) => {
    const roomId = sanitizeRoomId(payload.roomId);
    const room = roomId ? ephemeralWatchRooms.get(roomId) : null;
    if (!room) {
      if (typeof callback === 'function') callback({ success: false });
      return;
    }
    const state = buildPublicRoomState(room, { action: 'sync_poll' });
    if (typeof callback === 'function') callback({ success: true, state });
    else socket.emit('watch_party_state', state);
  });

  socket.on('watch_party_reaction', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      const participant = room.participants.get(socket.id);
      const emoji = String(payload.emoji || '❤️').slice(0, 12);
      const arBadge = String(payload.arBadge || '').slice(0, 12);
      let snapDataUrl = '';
      if (
        typeof payload.snapDataUrl === 'string' &&
        /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(payload.snapDataUrl) &&
        payload.snapDataUrl.length <= 95000
      ) {
        snapDataUrl = payload.snapDataUrl;
      }

      const reactionEvent = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        roomId,
        emoji,
        arBadge,
        snapDataUrl,
        senderUserId: participant?.userId || socket.id,
        senderName: String(payload.senderName || participant?.name || 'Viewer').slice(0, 28),
        sentAtMs: Date.now()
      };

      io.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_reaction_burst', reactionEvent);
    } catch (_) {}
  });

  // Live WebRTC AV (Audio + Corner Camera) Peer Signaling scoped strictly to Watch Party room
  socket.on('watch_party_rtc_signal', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      const sender = room.participants.get(socket.id);
      const toSocketId = payload.toSocketId ? String(payload.toSocketId).trim() : '';
      const signalMsg = {
        roomId,
        fromSocketId: socket.id,
        fromUserId: sender?.userId || '',
        fromName: sender?.name || 'Partner',
        type: String(payload.type || ''),
        signal: payload.signal
      };

      if (toSocketId && room.participants.has(toSocketId)) {
        io.to(toSocketId).emit('watch_party_rtc_signal', signalMsg);
      } else {
        socket.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_rtc_signal', signalMsg);
      }
    } catch (_) {}
  });

  // Ephemeral chunk relay fallback when mobile CGNAT/firewall blocks WebRTC P2P DataChannel (0 DB/disk storage)
  socket.on('watch_party_file_relay', (payload = {}, callback) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) {
        if (typeof callback === 'function') callback({ ok: false });
        return;
      }
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) {
        if (typeof callback === 'function') callback({ ok: false });
        return;
      }

      const toSocketId = payload.toSocketId ? String(payload.toSocketId).trim() : '';
      const relayMsg = {
        roomId,
        fromSocketId: socket.id,
        kind: String(payload.kind || ''),
        fileId: String(payload.fileId || ''),
        name: payload.name ? String(payload.name).slice(0, 120) : undefined,
        mimeType: payload.mimeType ? String(payload.mimeType).slice(0, 64) : undefined,
        size: typeof payload.size === 'number' ? payload.size : undefined,
        totalChunks: typeof payload.totalChunks === 'number' ? payload.totalChunks : undefined,
        seq: typeof payload.seq === 'number' ? payload.seq : undefined,
        chunk: payload.chunk
      };

      if (toSocketId && room.participants.has(toSocketId)) {
        io.to(toSocketId).emit('watch_party_file_relay', relayMsg);
      } else {
        socket.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_file_relay', relayMsg);
      }
      if (typeof callback === 'function') callback({ ok: true });
    } catch (_) {
      if (typeof callback === 'function') callback({ ok: false });
    }
  });

  socket.on('watch_party_media_state', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      const participant = room?.participants.get(socket.id);
      if (!participant) return;

      if (typeof payload.micOn === 'boolean') participant.micOn = payload.micOn;
      if (typeof payload.camOn === 'boolean') participant.camOn = payload.camOn;
      room.updatedAt = Date.now();

      io.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_participants', {
        roomId,
        participantCount: room.participants.size,
        participants: Array.from(room.participants.values())
      });
    } catch (_) {}
  });

  // Zero-DB ephemeral corner cam frame fallback when strict CGNAT blocks WebRTC video UDP
  socket.on('watch_party_cam_frame', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;
      if (
        typeof payload.frameDataUrl !== 'string' ||
        !/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(payload.frameDataUrl) ||
        payload.frameDataUrl.length > 28000
      ) {
        return;
      }
      const sender = room.participants.get(socket.id);
      socket.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_cam_frame', {
        roomId,
        fromSocketId: socket.id,
        fromName: sender?.name || 'Partner',
        frameDataUrl: payload.frameDataUrl
      });
    } catch (_) {}
  });

  socket.on('watch_party_leave', ({ roomId } = {}) => {
    const cleanId = sanitizeRoomId(roomId);
    if (!cleanId) {
      removeSocketFromWatchRooms();
      return;
    }
    const socketRoom = `${WATCH_ROOM_PREFIX}${cleanId}`;
    socket.leave(socketRoom);
    socket.watchPartyRooms?.delete(cleanId);
    const room = ephemeralWatchRooms.get(cleanId);
    if (room) {
      room.participants.delete(socket.id);
      room.updatedAt = Date.now();
      if (room.participants.size === 0) {
        ephemeralWatchRooms.delete(cleanId);
      } else {
        io.to(socketRoom).emit('watch_party_participants', {
          roomId: cleanId,
          participantCount: room.participants.size,
          participants: Array.from(room.participants.values())
        });
      }
    }
  });

  socket.on('disconnect', () => {
    removeSocketFromWatchRooms();
  });
}

module.exports = {
  registerWatchPartySocket,
  ephemeralWatchRooms,
  computeEffectivePositionSec
};
