/**
 * Ephemeral Real-Time Watch Party (Pulse Synced Mini-Theater)
 * 100% in-memory Socket.IO state sync (0 MongoDB writes, 0 server video bandwidth).
 */

const crypto = require('crypto');

const WATCH_ROOM_PREFIX = 'watch_party_';
const MAX_ROOMS = 1000;
const MAX_PARTICIPANTS_PER_ROOM = 24;
const IDLE_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const INITIAL_STREAM_CHUNK_BYTES = 1024 * 1024; // 1 MB fast start for byte 0
const STREAM_RANGE_CHUNK_BYTES = 1536 * 1024;   // 1.5 MB per sequential/seek HTTP 206 slice

const ephemeralWatchRooms = new Map();
const pendingStreamRanges = new Map(); // reqId -> { res, roomId, timer }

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
    localStream: (room.sourceKind === 'local' && room.localStream && room.participants.has(room.localStream.ownerSocketId))
      ? {
          fileId: room.localStream.fileId,
          name: room.localStream.name,
          mimeType: room.localStream.mimeType,
          size: room.localStream.size,
          streamKey: room.localStream.streamKey,
          ownerSocketId: room.localStream.ownerSocketId
        }
      : null,
    participantCount: participants.length,
    participants,
    queue: Array.isArray(room.queue) ? room.queue : [],
    ...extra
  };
}

function abortPendingRangesForRoom(roomId) {
  for (const [reqId, entry] of pendingStreamRanges.entries()) {
    if (entry.roomId === roomId) {
      clearTimeout(entry.timer);
      pendingStreamRanges.delete(reqId);
      try {
        if (!entry.res.headersSent) entry.res.status(404).end();
        else entry.res.end();
      } catch (_) {}
    }
  }
}

function handleWatchStreamRequest(req, res, io) {
  try {
    const roomId = sanitizeRoomId(req.params.roomId);
    const fileId = String(req.params.fileId || '').trim();
    const key = String(req.query.k || '').trim();

    const room = roomId ? ephemeralWatchRooms.get(roomId) : null;
    const ls = room?.localStream;
    if (
      !ls ||
      !fileId ||
      ls.fileId !== fileId ||
      !key ||
      ls.streamKey !== key ||
      !room.participants.has(ls.ownerSocketId) ||
      !ls.size ||
      ls.size <= 0
    ) {
      return res.status(404).end();
    }

    const totalSize = Number(ls.size);
    const contentType = ls.mimeType || 'video/mp4';

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Content-Type', contentType);

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(totalSize));
      return res.status(200).end();
    }

    let start = 0;
    let reqEnd = Math.min(totalSize - 1, INITIAL_STREAM_CHUNK_BYTES - 1);
    const rangeHeader = String(req.headers.range || '');

    if (rangeHeader) {
      const m = rangeHeader.match(/bytes=(\d*)-(\d*)/i);
      if (!m) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        return res.status(416).end();
      }
      if (m[1] !== '') {
        start = Number(m[1]);
        reqEnd = m[2] !== '' ? Number(m[2]) : (totalSize - 1);
      } else if (m[2] !== '') {
        const suffix = Number(m[2]);
        start = Math.max(0, totalSize - suffix);
        reqEnd = totalSize - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(reqEnd) || start < 0 || start >= totalSize || reqEnd < start) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        return res.status(416).end();
      }
    }

    const chunkCap = start === 0 ? INITIAL_STREAM_CHUNK_BYTES : STREAM_RANGE_CHUNK_BYTES;
    const end = Math.min(reqEnd, start + chunkCap - 1, totalSize - 1);
    const reqId = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const timer = setTimeout(() => {
      const entry = pendingStreamRanges.get(reqId);
      if (entry) {
        pendingStreamRanges.delete(reqId);
        try {
          if (!entry.res.headersSent) entry.res.status(504).end();
          else entry.res.end();
        } catch (_) {}
      }
    }, 15000);

    pendingStreamRanges.set(reqId, { res, roomId, ownerSocketId: ls.ownerSocketId, start, end, totalSize, contentType, timer });

    req.on('close', () => {
      const entry = pendingStreamRanges.get(reqId);
      if (entry) {
        clearTimeout(entry.timer);
        pendingStreamRanges.delete(reqId);
      }
    });

    io.to(ls.ownerSocketId).compress(false).emit('watch_party_range_request', {
      reqId,
      roomId,
      fileId,
      start,
      end
    });
  } catch (_) {
    try {
      if (!res.headersSent) res.status(500).end();
    } catch (_) {}
  }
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
      if (room.localStream?.ownerSocketId === socket.id) {
        room.localStream = null;
        abortPendingRangesForRoom(roomId);
      }

      if (room.participants.size === 0) {
        ephemeralWatchRooms.delete(roomId);
        abortPendingRangesForRoom(roomId);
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
          queue: [],
          lastAutoAdvanceMs: 0,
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
          room.localStream = null;
          abortPendingRangesForRoom(roomId);
        } else if (kind === 'video' || kind === 'iframe') {
          if (!safeUrl) return;
          room.sourceKind = kind;
          room.videoId = '';
          room.mediaUrl = safeUrl;
          room.localStream = null;
          abortPendingRangesForRoom(roomId);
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
      } else if (action === 'queue_add') {
        if (!Array.isArray(room.queue)) room.queue = [];
        if (room.queue.length >= 20) return;
        const kind = sanitizeSourceKind(payload.sourceKind);
        const ytId = isValidYouTubeId(payload.videoId) ? payload.videoId.trim() : '';
        const safeUrl = sanitizeMediaUrl(payload.mediaUrl);
        if (kind === 'youtube' && !ytId) return;
        if ((kind === 'video' || kind === 'iframe') && !safeUrl) return;
        if (kind === 'local') return;

        room.queue.push({
          id: `${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
          sourceKind: kind,
          videoId: kind === 'youtube' ? ytId : '',
          mediaUrl: kind === 'youtube' ? '' : safeUrl,
          title: String(payload.videoTitle || (kind === 'youtube' ? `YouTube (${ytId})` : 'Queued Video')).slice(0, 120),
          addedBy: participant?.name || 'Viewer'
        });
      } else if (action === 'queue_remove') {
        if (!Array.isArray(room.queue)) room.queue = [];
        const targetId = String(payload.itemId || '').trim();
        room.queue = room.queue.filter((item) => item.id !== targetId);
      } else if (action === 'queue_clear') {
        room.queue = [];
      } else if (action === 'queue_next') {
        if (!Array.isArray(room.queue) || room.queue.length === 0) return;
        if (payload.isAuto && nowMs - (room.lastAutoAdvanceMs || 0) < 1500) return;
        const nextItem = room.queue.shift();
        if (!nextItem) return;
        room.lastAutoAdvanceMs = nowMs;
        room.sourceKind = nextItem.sourceKind;
        room.videoId = nextItem.videoId || '';
        room.mediaUrl = nextItem.mediaUrl || '';
        room.videoTitle = nextItem.title || '';
        room.localStream = null;
        abortPendingRangesForRoom(roomId);
        room.positionSec = 0;
        room.isPlaying = true;
        room.lastSyncServerMs = nowMs;
      } else {
        return;
      }

      room.updatedAt = nowMs;
      const state = buildPublicRoomState(room, {
        action: action === 'queue_next' ? 'load' : action,
        autoAdvanced: action === 'queue_next',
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

  socket.on('watch_party_chat', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      const text = String(payload.text || '').trim().slice(0, 240);
      if (!text) return;

      const participant = room.participants.get(socket.id);
      const chatEvent = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        roomId,
        text,
        senderUserId: participant?.userId || socket.id,
        senderName: String(payload.senderName || participant?.name || 'Viewer').slice(0, 28),
        sentAtMs: Date.now()
      };

      io.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_chat_message', chatEvent);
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

  // On-demand WebRTC Movie Mirror Signaling (automatic fallback when peer browser cannot decode gallery codec)
  socket.on('watch_party_mirror_signal', (payload = {}) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      if (!roomId) return;
      const room = ephemeralWatchRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      const sender = room.participants.get(socket.id);
      const toSocketId = payload.toSocketId ? String(payload.toSocketId).trim() : '';
      const mirrorMsg = {
        roomId,
        fromSocketId: socket.id,
        fromName: sender?.name || 'Partner',
        type: String(payload.type || ''),
        signal: payload.signal || null
      };

      if (toSocketId && room.participants.has(toSocketId)) {
        io.to(toSocketId).emit('watch_party_mirror_signal', mirrorMsg);
      } else {
        socket.to(`${WATCH_ROOM_PREFIX}${roomId}`).emit('watch_party_mirror_signal', mirrorMsg);
      }
    } catch (_) {}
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

  // Ephemeral HTTP 206 Range streaming registration & byte-slice handler (0 server disk/DB storage)
  socket.on('watch_party_register_stream', (payload = {}, callback) => {
    try {
      const roomId = sanitizeRoomId(payload.roomId);
      const room = roomId ? ephemeralWatchRooms.get(roomId) : null;
      if (!room || !room.participants.has(socket.id)) {
        if (typeof callback === 'function') callback({ ok: false });
        return;
      }
      const fileId = String(payload.fileId || '').trim().slice(0, 80);
      const size = Number(payload.size || 0);
      if (!fileId || !Number.isFinite(size) || size <= 0) {
        if (typeof callback === 'function') callback({ ok: false });
        return;
      }

      abortPendingRangesForRoom(roomId);

      const safeMime = String(payload.mimeType || 'video/mp4').slice(0, 64) || 'video/mp4';
      const safeName = String(payload.name || 'Device Video').slice(0, 120);
      const streamKey = crypto.randomBytes(16).toString('hex');
      const sender = room.participants.get(socket.id);
      const preservePosition = Boolean(payload.preservePosition);

      room.sourceKind = 'local';
      room.videoId = '';
      room.mediaUrl = '';
      room.videoTitle = safeName;
      if (!preservePosition) {
        room.positionSec = 0;
        room.isPlaying = payload.isPlaying !== undefined ? Boolean(payload.isPlaying) : true;
        room.lastSyncServerMs = Date.now();
      }
      room.localStream = {
        fileId,
        name: safeName,
        mimeType: safeMime,
        size,
        ownerSocketId: socket.id,
        streamKey
      };
      room.updatedAt = Date.now();

      const info = {
        roomId,
        ownerSocketId: socket.id,
        actorSocketId: socket.id,
        actorName: sender?.name || 'Partner',
        fileId,
        name: safeName,
        mimeType: safeMime,
        size,
        streamKey
      };
      const socketRoom = `${WATCH_ROOM_PREFIX}${roomId}`;
      socket.to(socketRoom).emit('watch_party_local_stream', info);
      if (!preservePosition) {
        const stateSnapshot = buildPublicRoomState(room, {
          action: 'load',
          commandId: `${Date.now()}`,
          actorSocketId: socket.id,
          actorUserId: sender?.userId || '',
          actorName: sender?.name || 'Partner'
        });
        io.to(socketRoom).emit('watch_party_state', stateSnapshot);
      }
      if (typeof callback === 'function') callback({ ok: true, streamKey });
    } catch (_) {
      if (typeof callback === 'function') callback({ ok: false });
    }
  });

  socket.on('watch_party_range_response', (payload = {}) => {
    try {
      const reqId = String(payload.reqId || '');
      const entry = pendingStreamRanges.get(reqId);
      if (!entry || entry.ownerSocketId !== socket.id) return;
      clearTimeout(entry.timer);
      pendingStreamRanges.delete(reqId);

      if (!payload.ok || !payload.data) {
        if (!entry.res.headersSent) entry.res.status(404).end();
        return;
      }

      const buf = Buffer.isBuffer(payload.data) ? payload.data : Buffer.from(payload.data);
      if (!buf || buf.length === 0) {
        if (!entry.res.headersSent) entry.res.status(416).end();
        return;
      }
      const actualEnd = entry.start + buf.length - 1;
      entry.res.setHeader('Content-Range', `bytes ${entry.start}-${actualEnd}/${entry.totalSize}`);
      entry.res.setHeader('Content-Length', String(buf.length));
      entry.res.setHeader('Content-Type', entry.contentType || 'video/mp4');
      entry.res.status(206).send(buf);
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
      if (room.localStream?.ownerSocketId === socket.id) {
        room.localStream = null;
        abortPendingRangesForRoom(cleanId);
      }
      if (room.participants.size === 0) {
        ephemeralWatchRooms.delete(cleanId);
        abortPendingRangesForRoom(cleanId);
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
  handleWatchStreamRequest,
  ephemeralWatchRooms,
  computeEffectivePositionSec
};
