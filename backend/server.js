const express = require('express');

const http = require('http');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const config = require('./config');
const db = require('./database/db');
const Message = require('./models/Message');
const User = require('./models/User');
const webpush = require('./utils/webpush');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const messageRoutes = require('./routes/messages');
const groupRoutes = require('./routes/groups');
const friendRoutes = require('./routes/friends');
const uploadRoutes = require('./routes/upload');
const paymentRoutes = require('./routes/payments');
const adminRoutes = require('./routes/admin');
const vibeRoutes = require('./routes/vibes');
const zoneRoutes = require('./routes/zone');
const sparksRoutes = require('./routes/sparks');
const legalRoutes = require('./routes/legal');
const keyRoutes = require('./routes/keys');
const { uploadToCloudinary } = require('./utils/cloudinary');
const { checkAndUpdateFileQuota } = require('./utils/fileQuota');
const redis = require('./utils/redis');
const chessMatchManager = require('./chat/chessMatchManager');

const compression = require('compression');
const app = express();
const server = http.createServer(app);

// Gzip/Brotli HTTP response compression (Instagram / high-scale efficiency: cuts JSON egress by 75-85%)
app.use(compression({
  level: 6,
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers['x-no-compression'] || req.path.startsWith('/api/watch/stream')) return false;
    return compression.filter(req, res);
  }
}));

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin']
}));
app.options('*', cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Middleware to catch body parser errors (e.g. 413 Payload Too Large) as JSON instead of HTML
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({ error: 'File size too large. Please upload an image or video under 50MB.' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request payload.' });
  }
  next(err);
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/vibes', vibeRoutes);
app.use('/api/zone', zoneRoutes);
app.use('/api/sparks', sparksRoutes);
app.use('/api/keys', keyRoutes);
app.use('/', legalRoutes); // Public Google Play URLs: /privacy, /terms
app.use('/api', legalRoutes);

// Health check endpoint for uptime monitoring & 0ms keep-alive
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    redis: redis.isConnected() ? 'connected (In-Memory RAM)' : 'standby (fallback mode)'
  });
});

app.get('/api/ping', (req, res) => {
  res.json({ pong: true, time: Date.now() });
});

// Ephemeral on-demand HTTP 206 Byte-Range proxy for Watch Party gallery movies
app.options('/api/watch/stream/:roomId/:fileId', (req, res) => handleWatchStreamRequest(req, res, io));
app.get('/api/watch/stream/:roomId/:fileId', (req, res) => handleWatchStreamRequest(req, res, io));
app.head('/api/watch/stream/:roomId/:fileId', (req, res) => handleWatchStreamRequest(req, res, io));

// Catch-all for unhandled /api/* requests so they ALWAYS return JSON 404, NEVER HTML
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: `API route ${req.method} ${req.originalUrl} not found.` });
});

// Automatic Redirect: Any user opening old Render link in browser is redirected ONCE to super-fast Vercel URL!
const VERCEL_REDIRECT_URL = 'https://pulsechat-ten-theta.vercel.app';

app.use((req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
    return next();
  }
  const currentHost = (req.hostname || '').toLowerCase();
  if (currentHost.includes('onrender.com')) {
    if (req.headers.accept && req.headers.accept.includes('text/html')) {
      return res.redirect(302, VERCEL_REDIRECT_URL);
    }
  }
  next();
});

// Fallback status endpoint for API root
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: '🚀 PulseChat API Server is live and running!',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Socket.io Real-Time Engine (WhatsApp / Instagram lightweight efficiency)
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  perMessageDeflate: {
    threshold: 1024 // Compresses WebSocket frames > 1KB to save bandwidth
  },
  pingInterval: 5000, // Fast 5s heartbeat for rapid offline detection
  pingTimeout: 7000,  // Drop dead sockets within 7s instead of lingering for minutes
  maxHttpBufferSize: 1e7
});

app.set('io', io);

const jwt = require('jsonwebtoken');
const { registerChatSocket } = require('./chat/registerChatSocket');
const { registerQrSyncSocket } = require('./chat/registerQrSyncSocket');
const { registerWatchPartySocket, handleWatchStreamRequest } = require('./chat/watchPartySocket');

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  const candidateDeviceId = socket.handshake.auth?.deviceId || socket.handshake.query?.deviceId || socket.handshake.headers?.['x-device-id'];

  if (typeof token !== 'string' || !token.trim()) {
    return next(new Error('AUTHENTICATION_FAILED: Token missing'));
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET || process.env.JWT_SECRET);
    const rawId = decoded.userId ?? decoded.id ?? decoded._id ?? decoded.user?.id ?? decoded.user?._id;

    if (rawId == null || !String(rawId).trim()) {
      return next(new Error('AUTHENTICATION_FAILED: Invalid user ID in token'));
    }

    socket.authenticatedUserId = String(rawId);
    if (typeof candidateDeviceId === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(candidateDeviceId)) {
      socket.authenticatedDeviceId = candidateDeviceId;
    }
    socket.data = socket.data || {};
    socket.data.userId = String(rawId);
    if (socket.authenticatedDeviceId) socket.data.deviceId = socket.authenticatedDeviceId;
    socket.userId = String(rawId);

    if (socket.authenticatedDeviceId) {
      let registeredDevice = null;
      try {
        const DeviceKey = require('./models/DeviceKey');
        registeredDevice = await DeviceKey.findOne({
          userId: String(rawId),
          deviceId: socket.authenticatedDeviceId,
          revoked: { $ne: true }
        }).select('userId deviceId').lean();
      } catch (_) {}

      if (!registeredDevice) {
        try {
          const DeviceIdentity = require('./models/DeviceIdentity');
          registeredDevice = await DeviceIdentity.findOne({
            userId: String(rawId),
            deviceId: socket.authenticatedDeviceId,
            isRevoked: false
          }).select('userId deviceId').lean();
        } catch (_) {}
      }

      if (!registeredDevice) {
        return next(new Error('AUTHENTICATION_FAILED: Device not registered or revoked'));
      }
    }

    return next();
  } catch (err) {
    return next(new Error('AUTHENTICATION_FAILED: ' + err.message));
  }
});

registerChatSocket(io, { receiptSecret: config.RECEIPT_SECRET || process.env.RECEIPT_SECRET });

// Ephemeral 7-day queue cleanup (both QueuedMessage and pending Message collection items)
const cleanupQueueTimer = setInterval(async () => {
  try {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const QueuedMessage = require('./models/QueuedMessage');
    const Message = require('./models/Message');
    const MessageLedger = require('./models/MessageLedger');

    await QueuedMessage.deleteMany({ expiresAt: { $lte: now } });

    // Transition undelivered items past their queue TTL to 'expired'
    await MessageLedger.updateMany(
      {
        state: { $in: ['queued', 'delivering'] },
        queueExpiresAt: { $lte: now }
      },
      { $set: { state: 'expired' } }
    );
    // Purge ledgers past their hard retention
    await MessageLedger.deleteMany({ expiresAt: { $lte: now } });
    
    // Purge expired sent messages
    await Message.deleteMany({
      status: 'sent',
      $or: [
        { expiresAt: { $lte: now } },
        { createdAt: { $lt: sevenDaysAgo } },
        { createdAt: { $gt: now } }
      ]
    });

    // Also sweep any expired messages regardless of status (delivered/read/vanish) past retention cutoff
    // to guarantee no message bodies remain indefinitely on the server
    const expiredNonSent = await Message.find({
      status: { $ne: 'sent' },
      $or: [
        { expiresAt: { $lte: now } },
        { createdAt: { $lt: sevenDaysAgo } }
      ]
    }, { id: 1, chatId: 1, cloudinaryPublicId: 1, mediaUrl: 1, audioUrl: 1 }).limit(500).lean();

    if (expiredNonSent.length > 0) {
      const idsToDelete = expiredNonSent.map(m => m._id);
      await Message.deleteMany({ _id: { $in: idsToDelete } });

      // Invalidate Redis RAM for affected chats
      try {
        const redis = require('./utils/redis');
        const uniqueChats = [...new Set(expiredNonSent.map(m => m.chatId).filter(Boolean))];
        uniqueChats.forEach(cid => {
          redis.invalidateChat(cid).catch(() => {});
          if (cid.includes('_')) {
            const canonical = cid.split('_').sort().join('_');
            if (canonical !== cid) redis.invalidateChat(canonical).catch(() => {});
          }
        });
      } catch (_) {}

      // Clean up orphaned Cloudinary assets with reference counting (protects forwarded/shared media)
      try {
        const { deleteFromCloudinary, extractPublicIdFromUrl, isValidCloudinaryPublicId } = require('./utils/cloudinary');
        for (const item of expiredNonSent) {
          const mediaTarget = item.mediaUrl || item.audioUrl;
          let pubId = null;

          // Validate stored cloudinaryPublicId first
          if (item.cloudinaryPublicId) {
            if (isValidCloudinaryPublicId(item.cloudinaryPublicId)) {
              pubId = item.cloudinaryPublicId;
            } else {
              console.warn('[Cloudinary Cleanup] Invalid stored cloudinaryPublicId detected, skipping deletion.');
            }
          }

          // Fallback to validated URL extraction if no valid stored publicId
          if (!pubId && mediaTarget) {
            const extracted = extractPublicIdFromUrl(item.mediaUrl) || extractPublicIdFromUrl(item.audioUrl);
            if (extracted && isValidCloudinaryPublicId(extracted)) {
              pubId = extracted;
            }
          }

          if (pubId && mediaTarget) {
            // Ensure no other active or forwarded message references this asset before destruction
            const remainingRefs = await Message.countDocuments({
              _id: { $nin: idsToDelete },
              $or: [
                { mediaUrl: mediaTarget },
                { audioUrl: mediaTarget },
                { cloudinaryPublicId: pubId }
              ]
            });
            if (remainingRefs === 0) {
              const resType = mediaTarget.includes('/raw/upload/') ? 'raw' : ((mediaTarget.includes('/video/upload/') || item.audioUrl) ? 'video' : 'image');
              deleteFromCloudinary(pubId, resType)
                .then(success => {
                  if (!success) {
                    console.warn(`[Cloudinary Cleanup] Destroy not confirmed for ${pubId}, will retry on next cycle.`);
                  }
                })
                .catch(err => {
                  console.warn(`[Cloudinary Cleanup] Error deleting asset:`, err.message);
                });
            }
          }
          if (mediaTarget) {
            try {
              const { extractR2KeyFromUrl, deleteFromR2 } = require('./utils/r2Storage');
              const r2Key = extractR2KeyFromUrl(mediaTarget);
              if (r2Key) {
                const remainingR2Refs = await Message.countDocuments({
                  _id: { $nin: idsToDelete },
                  $or: [{ mediaUrl: mediaTarget }, { audioUrl: mediaTarget }]
                });
                if (remainingR2Refs === 0) {
                  deleteFromR2(r2Key).catch(() => {});
                }
              }
            } catch (_) {}
          }
        }
      } catch (_) {}
    }

    // Sweep expired PendingMedia transit assets whose TTL expired
    try {
      const PendingMedia = require('./models/PendingMedia');
      const expiredMedia = await PendingMedia.find({ expiresAt: { $lte: now } }).limit(200).lean();
      if (expiredMedia.length > 0) {
        const { deleteFromCloudinary, extractPublicIdFromUrl, isValidCloudinaryPublicId } = require('./utils/cloudinary');
        const { deleteFromR2 } = require('./utils/r2Storage');
        for (const pm of expiredMedia) {
          const remainingRefs = await Message.countDocuments({
            $or: [
              { mediaUrl: pm.url },
              { audioUrl: pm.url },
              { mediaUrls: pm.url }
            ]
          });
          if (remainingRefs === 0) {
            if (pm.cloudinaryPublicId && isValidCloudinaryPublicId(pm.cloudinaryPublicId)) {
              await deleteFromCloudinary(pm.cloudinaryPublicId, pm.resourceType || 'raw').catch(() => {});
            } else if (pm.url) {
              const extId = extractPublicIdFromUrl(pm.url);
              if (extId && isValidCloudinaryPublicId(extId)) {
                await deleteFromCloudinary(extId, pm.resourceType || 'raw').catch(() => {});
              }
            }
            if (pm.r2Key) {
              await deleteFromR2(pm.r2Key).catch(() => {});
            }
          }
        }
        await PendingMedia.deleteMany({ _id: { $in: expiredMedia.map(pm => pm._id) } });
      }
    } catch (_) {}
  } catch (e) {
    console.warn('Periodic queue cleanup error:', e.message);
  }
}, 60000);
cleanupQueueTimer.unref();

const getOtherParticipantId = async (chatId, myUserId) => {
  if (!chatId || !myUserId) return null;
  try {
    const isObjectId = mongoose.Types.ObjectId.isValid(myUserId);
    const me = await User.findOne({
      $or: [
        { id: myUserId },
        { username: myUserId },
        ...(isObjectId ? [{ _id: myUserId }] : [])
      ]
    }).select('id username _id').lean();
    const myKeys = [myUserId, me?.id, me?.username, me?._id?.toString()].filter(Boolean);

    let otherKey = null;
    if (chatId.includes('::')) {
      const parts = chatId.split('::');
      if (parts.length === 2 && parts[0] && parts[1]) {
        const p0 = parts[0].trim();
        const p1 = parts[1].trim();
        if (myKeys.includes(p0)) otherKey = p1;
        else if (myKeys.includes(p1)) otherKey = p0;
      }
    } else {
      for (const m of myKeys) {
        if (chatId.startsWith(m + '_')) {
          otherKey = chatId.slice(m.length + 1);
          break;
        } else if (chatId.endsWith('_' + m)) {
          otherKey = chatId.slice(0, -(m.length + 1));
          break;
        }
      }
    }

    // CRITICAL: If chatId is a single ID (e.g. partner ID), otherKey is directly chatId!
    if (!otherKey && !myKeys.includes(chatId) && !String(chatId).includes('::') && !String(chatId).includes('_') && !String(chatId).startsWith('group_')) {
      otherKey = chatId;
    }

    if (otherKey) {
      const isOtherObjectId = mongoose.Types.ObjectId.isValid(otherKey);
      const other = await User.findOne({
        $or: [
          { id: otherKey },
          { username: otherKey },
          ...(isOtherObjectId ? [{ _id: otherKey }] : [])
        ]
      }).select('id username _id').lean();
      return other?.id || otherKey;
    }
    return null;
  } catch {
    return null;
  }
};

const resolveGhostMode = async (userId, chatId) => {
  if (!userId) return false;
  try {
    const isObjectId = mongoose.Types.ObjectId.isValid(userId);
    const u = await User.findOne({
      $or: [
        { id: userId },
        ...(isObjectId ? [{ _id: userId }] : []),
        { username: userId }
      ]
    }).select('id username _id hideReadReceipts ghostChats').lean();
    if (!u) return false;
    if (u.hideReadReceipts) return true;

    if (chatId && Array.isArray(u.ghostChats) && u.ghostChats.length > 0) {
      if (u.ghostChats.includes(chatId)) return true;

      const myKeys = [userId, u.id, u.username, u._id?.toString()].filter(Boolean);
      let otherTarget = null;
      for (const mKey of myKeys) {
        if (chatId.startsWith(mKey + '_')) {
          otherTarget = chatId.slice(mKey.length + 1);
          break;
        } else if (chatId.endsWith('_' + mKey)) {
          otherTarget = chatId.slice(0, -(mKey.length + 1));
          break;
        }
      }

      if (otherTarget && u.ghostChats.includes(otherTarget)) {
        return true;
      }

      for (const gId of u.ghostChats) {
        if (!gId) continue;
        const gStr = String(gId);
        if (chatId === gStr) return true;
        if (chatId.startsWith(gStr + '_') || chatId.endsWith('_' + gStr) || chatId.includes('_' + gStr + '_')) {
          return true;
        }
      }

      if (otherTarget) {
        const isOtherObjectId = mongoose.Types.ObjectId.isValid(otherTarget);
        const otherUser = await User.findOne({
          $or: [
            { id: otherTarget },
            { username: otherTarget },
            ...(isOtherObjectId ? [{ _id: otherTarget }] : [])
          ]
        }).select('id username _id').lean();
        if (otherUser) {
          const otherKeys = [otherUser.id, otherUser.username, otherUser._id?.toString()].filter(Boolean);
          if (otherKeys.some(k => u.ghostChats.includes(k))) {
            return true;
          }
        }
      }
    }
    return false;
  } catch {
    return false;
  }
};

const onlineUsers = new Map(); // userId -> socketId (most recently active socketId)
const userSockets = new Map(); // userId -> Set<socketId> (tracks all active sockets for multi-device support)
const hiddenOnlineUsers = new Set(); // userId set of users with hideOnlineStatus enabled
const userVibeAuras = new Map(); // userId -> { mood, emoji, auraColor, auraType, isLowBattery, batteryLevel, inGame, updatedAt }

const registerUserSocket = (userId, socketId) => {
  if (!userId || !socketId) return;
  const str = String(userId);
  if (!userSockets.has(str)) userSockets.set(str, new Set());
  userSockets.get(str).add(socketId);
  onlineUsers.set(str, socketId);
};

const unregisterUserSocket = (userId, socketId) => {
  if (!userId) return true;
  const str = String(userId);
  if (userSockets.has(str)) {
    if (socketId) userSockets.get(str).delete(socketId);
    else userSockets.get(str).clear();

    if (userSockets.get(str).size === 0) {
      userSockets.delete(str);
      onlineUsers.delete(str);
      return true; // fully offline
    } else {
      // Pick another alive socket
      const remaining = userSockets.get(str).values().next().value;
      onlineUsers.set(str, remaining);
      return false; // still online on other sockets/devices
    }
  }
  onlineUsers.delete(str);
  return true;
};

const getPublicOnlineUsers = () => {
  return Array.from(onlineUsers.keys()).filter(id => !hiddenOnlineUsers.has(id));
};

const getLiveOnlineUsersDetails = () => {
  const rawOnlineIds = new Set();

  // 1. Direct active sockets on the server
  if (io && io.sockets && io.sockets.sockets) {
    for (const [sId, s] of io.sockets.sockets) {
      if (s.connected && s.userId) {
        rawOnlineIds.add(String(s.userId));
        if (s.userCustomId) rawOnlineIds.add(String(s.userCustomId));
        if (s.userMongoId) rawOnlineIds.add(String(s.userMongoId));
        if (s.userUsername) rawOnlineIds.add(String(s.userUsername));
      }
    }
  }

  // 2. Active onlineUsers map (verify socket is still alive)
  for (const [uId, sId] of onlineUsers.entries()) {
    if (io && io.sockets && io.sockets.sockets && io.sockets.sockets.has(sId)) {
      rawOnlineIds.add(String(uId));
    }
  }

  return {
    rawOnlineIds: Array.from(rawOnlineIds),
    hiddenUserIds: Array.from(hiddenOnlineUsers)
  };
};

const updateUserOnlinePrivacy = (userId, hideOnlineStatus) => {
  if (hideOnlineStatus) {
    hiddenOnlineUsers.add(userId);
  } else {
    hiddenOnlineUsers.delete(userId);
  }
  if (hideOnlineStatus) {
    io.emit('user_status', { userId, status: 'offline', lastSeen: new Date().toISOString() });
  } else {
    if (onlineUsers.has(userId)) {
      io.emit('user_status', { userId, status: 'online' });
    }
  }
  io.emit('online_users_list', getPublicOnlineUsers());
};

app.set('updateUserOnlinePrivacy', updateUserOnlinePrivacy);
app.set('getRawOnlineUsersMap', () => onlineUsers);
app.set('getLiveOnlineUsersDetails', getLiveOnlineUsersDetails);

// Global In-memory cache for resolved user rooms to eliminate redundant remote DB roundtrips on every socket message
const userRoomsCache = new Map();
const USER_ROOMS_CACHE_TTL = 120_000; // 2 minutes

const invalidateUserRoomsCache = (rawUserId) => {
  if (!rawUserId) return;
  const strId = String(rawUserId);
  userRoomsCache.delete(strId);
  userRoomsCache.delete(`user_${strId}`);
};

app.set('invalidateUserRoomsCache', invalidateUserRoomsCache);

// =========================================================================
// EPHEMERAL REAL-TIME COUPLE ADVENTURE GAMES (100% IN-MEMORY, ZERO DB STORAGE)
// =========================================================================
const ephemeralCoupleRooms = new Map();
const ephemeralCoupleLobbies = new Map();
const activeIslandExplorers = new Map();

const normalizeCoupleCode = (raw) => {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^\d{4,6}$/.test(clean)) return `LOVE-${clean}`;
  if (/^LOVE[\s_-]*(\d{4,6})$/.test(clean)) return clean.replace(/^LOVE[\s_-]*/, 'LOVE-');
  return clean;
};

// Periodic garbage collection for stale couple rooms, lobbies & idle island explorers (100% in-memory)
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of ephemeralCoupleRooms.entries()) {
    if (now - (r.createdAt || 0) > 2 * 60 * 60 * 1000) {
      ephemeralCoupleRooms.delete(code);
    }
  }
  for (const [code, l] of ephemeralCoupleLobbies.entries()) {
    if (now - (l.createdAt || 0) > 2 * 60 * 60 * 1000) {
      ephemeralCoupleLobbies.delete(code);
    }
  }
  for (const [sId, exp] of activeIslandExplorers.entries()) {
    if (now - (exp.lastSeen || 0) > 2 * 60 * 1000) {
      activeIslandExplorers.delete(sId);
    }
  }
}, 60 * 1000);

io.on('connection', (socket) => {
  console.log('⚡ Socket Connected:', socket.id);
  registerQrSyncSocket(io, socket);
  registerWatchPartySocket(io, socket);

  // User explicitly signals going offline (data turned off / app hidden)
  socket.on('user_offline', (userId) => {
    const id = userId || socket.userId;
    const toDelete = Array.from(new Set([id, socket.userId, socket.userCustomId, socket.userMongoId, socket.userUsername].filter(Boolean)));
    toDelete.forEach(k => {
      const isFullyOffline = unregisterUserSocket(String(k), socket.id);
      if (isFullyOffline) {
        invalidateUserRoomsCache(k);
        if (!hiddenOnlineUsers.has(String(k))) {
          io.emit('user_status', { userId: String(k), status: 'offline', lastSeen: new Date().toISOString() });
        }
      }
    });
    io.emit('online_users_list', getPublicOnlineUsers());
  });

  // Dynamic socket event for toggling online status privacy in real time
  socket.on('toggle_online_privacy', ({ hideOnlineStatus, userId }) => {
    const targetId = userId || socket.userId;
    if (targetId) {
      updateUserOnlinePrivacy(targetId, Boolean(hideOnlineStatus));
    }
  });

  // Real-time actual presence check for interactive features (Games, Whiteboard, Music Sync)
  // Allows multiplayer/interactive activities to function even if user has stealth indicator on
  socket.on('check_real_presence', ({ targetUserId, targetUsername, targetMongoId }, callback) => {
    if (typeof callback !== 'function') return;
    const ids = [targetUserId, targetUsername, targetMongoId].filter(Boolean).map(String);
    let isActuallyConnected = false;
    for (const id of ids) {
      if (onlineUsers.has(id)) {
        isActuallyConnected = true;
        break;
      }
    }
    if (!isActuallyConnected && io && io.sockets && io.sockets.sockets) {
      for (const [sId, s] of io.sockets.sockets) {
        if (s.connected && (
          ids.includes(String(s.userId)) ||
          ids.includes(String(s.userCustomId)) ||
          ids.includes(String(s.userMongoId)) ||
          ids.includes(String(s.userUsername))
        )) {
          isActuallyConnected = true;
          break;
        }
      }
    }
    callback({ isOnline: isActuallyConnected });
  });

  // Helper to resolve all room names (id, Mongo _id, username) for a given user
  const resolveUserRooms = async (rawUserId) => {
    if (!rawUserId) return [];
    const strId = String(rawUserId);
    const cached = userRoomsCache.get(strId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.rooms;
    }

    const rooms = new Set();
    rooms.add(strId);
    rooms.add(`user_${strId}`);
    try {
      const isOid = mongoose.Types.ObjectId.isValid(strId);
      const u = await User.findOne({
        $or: [
          { id: strId },
          ...(isOid ? [{ _id: strId }] : []),
          { username: strId }
        ]
      }).select('id _id username').lean();
      if (u) {
        if (u.id) { rooms.add(String(u.id)); rooms.add(`user_${u.id}`); }
        if (u._id) { const oid = u._id.toString(); rooms.add(oid); rooms.add(`user_${oid}`); }
        if (u.username) { rooms.add(String(u.username)); rooms.add(`user_${u.username}`); }
      }
    } catch {}
    const arr = Array.from(rooms);
    userRoomsCache.set(strId, { rooms: arr, expiresAt: Date.now() + USER_ROOMS_CACHE_TTL });
    return arr;
  };

  // User comes online (mobile data ON / socket connected)
  socket.on('setup', async (rawUserId) => {
    // Security: Authenticated JWT identity is strictly mandatory (no unauthenticated spoofing)
    const userId = socket.authenticatedUserId;
    if (!userId) {
      console.warn('Rejected setup event: unauthenticated socket', socket.id);
      return;
    }

    socket.userId = userId;
    socket.join(`user_${userId}`); // Join user's personal private room
    socket.join(userId);           // Also join direct userId room
    registerUserSocket(userId, socket.id);

    try {
      const mongoose = require('mongoose');
      const isObjectId = mongoose.Types.ObjectId.isValid(userId);
      const uDoc = await User.findOne({
        $or: [
          { id: userId },
          ...(isObjectId ? [{ _id: userId }] : []),
          { username: userId }
        ]
      }).select('id _id username hideOnlineStatus').lean();

      if (uDoc) {
        socket.userMongoId = uDoc._id ? uDoc._id.toString() : null;
        socket.userUsername = uDoc.username || null;
        socket.userCustomId = uDoc.id || null;
        if (uDoc.hideOnlineStatus) {
          hiddenOnlineUsers.add(userId);
          if (uDoc.id) hiddenOnlineUsers.add(uDoc.id);
          if (uDoc._id) hiddenOnlineUsers.add(uDoc._id.toString());
          if (uDoc.username) hiddenOnlineUsers.add(uDoc.username);
        } else {
          hiddenOnlineUsers.delete(userId);
          if (uDoc.id) hiddenOnlineUsers.delete(uDoc.id);
          if (uDoc._id) hiddenOnlineUsers.delete(uDoc._id.toString());
          if (uDoc.username) hiddenOnlineUsers.delete(uDoc.username);
        }

        if (uDoc.id) {
          socket.join(`user_${uDoc.id}`);
          socket.join(uDoc.id);
          registerUserSocket(uDoc.id, socket.id);
        }
        if (uDoc._id) {
          const strId = uDoc._id.toString();
          socket.join(`user_${strId}`);
          socket.join(strId);
          registerUserSocket(strId, socket.id);
        }
        if (uDoc.username) {
          socket.join(`user_${uDoc.username}`);
          socket.join(uDoc.username);
          registerUserSocket(uDoc.username, socket.id);
        }

        const myRooms = [
          userId, `user_${userId}`,
          ...(uDoc.id ? [String(uDoc.id), `user_${uDoc.id}`] : []),
          ...(uDoc._id ? [uDoc._id.toString(), `user_${uDoc._id.toString()}`] : []),
          ...(uDoc.username ? [String(uDoc.username), `user_${uDoc.username}`] : [])
        ];
        const uniqueRooms = Array.from(new Set(myRooms));
        [userId, uDoc.id, uDoc._id?.toString(), uDoc.username].filter(Boolean).forEach(k => {
          userRoomsCache.set(String(k), { rooms: uniqueRooms, expiresAt: Date.now() + USER_ROOMS_CACHE_TTL });
        });
      }
    } catch {}

    if (!hiddenOnlineUsers.has(userId)) {
      io.emit('user_status', { userId, status: 'online' });
    }
    io.emit('online_users_list', getPublicOnlineUsers());

    // Mobile data on ya user connect hone par pending 'sent' messages ko 'delivered' mark karo
    try {
      const allUserVariants = Array.from(new Set([
        userId,
        socket.userCustomId,
        socket.userMongoId,
        socket.userUsername
      ].filter(Boolean)));

      const now = new Date();
      const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      // Explicit cleanup of any expired queued messages before delivery (24h retention policy)
      Message.deleteMany({
        receiverId: { $in: allUserVariants },
        status: 'sent',
        $or: [
          { createdAt: { $lt: oneDayAgo } },
          { expiresAt: { $lte: now } }
        ]
      }).catch(err => {
        console.warn('Queue expiry cleanup warning:', err.message);
      });

      // Enforce strict server-side expiry: only deliver messages bounded by [oneDayAgo, now + 5min] and not expired
      const pendingMsgs = await Message.find({
        receiverId: { $in: allUserVariants },
        status: 'sent',
        createdAt: {
          $gte: oneDayAgo,
          $lte: new Date(now.getTime() + 5 * 60 * 1000)
        },
        $or: [
          { expiresAt: { $gt: now } },
          { expiresAt: { $exists: false } },
          { expiresAt: null }
        ]
      }).sort({ timestamp: 1 }).lean();
      if (pendingMsgs.length > 0) {
        // 1. Deliver each queued message to the connected recipient
        // NOTE: Do NOT delete from MongoDB here. The receiver will commit to local IndexedDB
        // and send 'message_delivered' ACK, which will safely delete the message from MongoDB.
        const { createReceiptToken } = require('./chat/receiptToken');
        const receiptSecret = config.RECEIPT_SECRET || process.env.RECEIPT_SECRET;
        for (const pMsg of pendingMsgs) {
          if (!pMsg.receiptToken) {
            pMsg.receiptToken = createReceiptToken({
              messageId: pMsg.id,
              senderId: pMsg.senderId,
              receiverId: pMsg.receiverId,
              expiresAt: pMsg.expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000)
            }, receiptSecret);
          }
          socket.emit('new_message', pMsg);
        }
      }

      // 2. Sender Delivery Status Recovery:
      // If server crashed after ACK or sender disconnected, recover Double Tick from MessageLedger
      try {
        const MessageLedger = require('./models/MessageLedger');
        const deliveredLedgers = await MessageLedger.find({
          senderId: { $in: allUserVariants },
          state: 'delivered'
        }).sort({ updatedAt: -1 }).limit(100).lean();

        for (const row of deliveredLedgers) {
          if (row.senderId && row.receiverId) {
            const unambiguousCanonical = [String(row.senderId), String(row.receiverId)].sort().join('::');
            socket.emit('message_delivered_update', {
              messageId: row.messageId,
              chatId: unambiguousCanonical,
              canonicalChatId: unambiguousCanonical,
              senderId: row.senderId,
              receiverId: row.receiverId,
              status: 'delivered'
            });
          }
        }
      } catch (syncErr) {}
    } catch (err) {
      console.error('Error delivering pending messages on setup:', err);
    }
  });

  // Join Chat Room / Group Room (With strict membership verification)
  socket.on('join_chat', async (chatId, callback) => {
    if (!chatId || typeof chatId !== 'string' || chatId.trim() === '') {
      console.warn('Rejected join_chat: empty or invalid chatId');
      if (typeof callback === 'function') callback({ success: false, error: 'INVALID_CHAT_ID', rooms: Array.from(socket.rooms) });
      return;
    }

    const callerId = socket.authenticatedUserId;
    if (!callerId) {
      console.warn('Rejected join_chat: unauthenticated socket', socket.id);
      if (typeof callback === 'function') callback({ success: false, error: 'UNAUTHENTICATED', rooms: Array.from(socket.rooms) });
      return;
    }

    const myKeys = [
      callerId,
      socket.userCustomId,
      socket.userMongoId,
      socket.userUsername
    ].filter(Boolean).map(String);

    // 1. If 1-on-1 private chat (canonical '::' or legacy '_'): verify caller is a participant, peer exists, not blocked, and are synced friends
    if ((chatId.includes('::') || chatId.includes('_')) && !chatId.startsWith('group_')) {
      let peerKey = null;

      if (chatId.includes('::')) {
        const parts = chatId.split('::');
        if (parts.length !== 2 || !parts[0] || !parts[1] || parts[0].trim() === '' || parts[1].trim() === '') {
          console.warn(`Rejected join_chat: malformed canonical chat ${chatId}`);
          if (typeof callback === 'function') callback({ success: false, error: 'MALFORMED_CHAT_ID', rooms: Array.from(socket.rooms) });
          return;
        }

        const p1 = parts[0].trim();
        const p2 = parts[1].trim();

        if (p1 === p2) {
          console.warn(`Rejected join_chat: canonical chatId cannot have identical participants ${chatId}`);
          if (typeof callback === 'function') callback({ success: false, error: 'IDENTICAL_PARTICIPANTS', rooms: Array.from(socket.rooms) });
          return;
        }

        const isP1 = myKeys.includes(p1);
        const isP2 = myKeys.includes(p2);

        if (!isP1 && !isP2) {
          console.warn(`Rejected join_chat: user ${callerId} is not a member of chat ${chatId}`);
          if (typeof callback === 'function') callback({ success: false, error: 'NOT_A_CHAT_PARTICIPANT', rooms: Array.from(socket.rooms) });
          return;
        }

        peerKey = isP1 ? p2 : p1;
      } else {
        // Legacy underscore conversation compatibility
        let isParticipant = false;

        for (const m of myKeys) {
          if (chatId.startsWith(m + '_')) {
            peerKey = chatId.slice(m.length + 1).trim();
            isParticipant = true;
            break;
          } else if (chatId.endsWith('_' + m)) {
            peerKey = chatId.slice(0, -(m.length + 1)).trim();
            isParticipant = true;
            break;
          }
        }

        if (!isParticipant || !peerKey || peerKey === '') {
          console.warn(`Rejected join_chat: user ${callerId} is not an unambiguous participant of legacy chat ${chatId}`);
          if (typeof callback === 'function') callback({ success: false, error: 'NOT_A_CHAT_PARTICIPANT', rooms: Array.from(socket.rooms) });
          return;
        }

        if (myKeys.includes(peerKey)) {
          console.warn(`Rejected join_chat: legacy chat cannot have identical participants ${chatId}`);
          if (typeof callback === 'function') callback({ success: false, error: 'IDENTICAL_PARTICIPANTS', rooms: Array.from(socket.rooms) });
          return;
        }
      }

      try {
        // Resolve caller and peer in MongoDB
        const isCallerObj = mongoose.Types.ObjectId.isValid(callerId);
        const callerDoc = await User.findOne({
          $or: [
            { id: callerId },
            ...(isCallerObj ? [{ _id: callerId }] : []),
            { username: callerId }
          ]
        }).select('id username _id friends blockedUsers').lean();

        const isPeerObj = mongoose.Types.ObjectId.isValid(peerKey);
        const peerDoc = await User.findOne({
          $or: [
            { id: peerKey },
            ...(isPeerObj ? [{ _id: peerKey }] : []),
            { username: peerKey }
          ]
        }).select('id username _id friends blockedUsers').lean();

        if (!callerDoc || !peerDoc) {
          console.warn(`Rejected join_chat: caller ${callerId} or peer ${peerKey} not found in database`);
          if (typeof callback === 'function') callback({ success: false, error: 'INVALID_CHAT_PARTICIPANT', rooms: Array.from(socket.rooms) });
          return;
        }

        if (callerDoc.id === peerDoc.id || String(callerDoc._id) === String(peerDoc._id)) {
          console.warn(`Rejected join_chat: caller and peer resolve to the same user (${callerId})`);
          if (typeof callback === 'function') callback({ success: false, error: 'IDENTICAL_PARTICIPANTS', rooms: Array.from(socket.rooms) });
          return;
        }

        const peerIdentifiers = [peerDoc.id, peerDoc._id?.toString(), peerDoc.username, peerKey].filter(Boolean).map(String);
        const callerIdentifiers = [callerDoc.id, callerDoc._id?.toString(), callerDoc.username, callerId].filter(Boolean).map(String);

        // Mutual block check
        const callerBlockedPeer = Boolean(callerDoc.blockedUsers && callerDoc.blockedUsers.some(b => peerIdentifiers.includes(String(b))));
        const peerBlockedCaller = Boolean(peerDoc.blockedUsers && peerDoc.blockedUsers.some(b => callerIdentifiers.includes(String(b))));
        let isBlocked = callerBlockedPeer || peerBlockedCaller;
        if (!isBlocked && typeof db.isUserBlocked === 'function') {
          const blockStatus = await db.isUserBlocked(callerDoc.id, peerDoc.id);
          if (blockStatus && blockStatus.isBlocked) {
            isBlocked = true;
          }
        }

        const unambiguousCanonical = [String(callerDoc.id || callerId), String(peerDoc.id || peerKey)].sort().join('::');

        if (isBlocked) {
          socket.leave(chatId);
          socket.leave(unambiguousCanonical);
          console.warn(`Rejected join_chat: block relationship between ${callerId} and ${peerKey}`);
          if (typeof callback === 'function') callback({ success: false, error: 'BLOCKED', rooms: Array.from(socket.rooms) });
          return;
        }

        // Friendship / Contact sync check (consistent with send_message policy)
        const isFriend = (Array.isArray(callerDoc.friends) && callerDoc.friends.some(f => peerIdentifiers.includes(String(f)))) ||
                         (Array.isArray(peerDoc.friends) && peerDoc.friends.some(f => callerIdentifiers.includes(String(f))));

        if (!isFriend) {
          socket.leave(chatId);
          socket.leave(unambiguousCanonical);
          console.warn(`Rejected join_chat: user ${callerId} and peer ${peerKey} are not friends`);
          if (typeof callback === 'function') callback({ success: false, error: 'NOT_FRIENDS', rooms: Array.from(socket.rooms) });
          return;
        }

        // Verified: join primary room and canonical :: alias
        socket.join(chatId);
        if (unambiguousCanonical !== chatId) {
          socket.join(unambiguousCanonical);
        }

        if (typeof callback === 'function') {
          callback({ success: true, chatId, canonicalChatId: unambiguousCanonical, rooms: Array.from(socket.rooms) });
        }
        return;
      } catch (err) {
        console.error('Error validating direct chat in join_chat (failing closed):', err.message);
        if (typeof callback === 'function') callback({ success: false, error: 'AUTHORIZATION_CHECK_FAILED', rooms: Array.from(socket.rooms) });
        return;
      }
    }

    // 2. If Group chat: verify caller is in group.members (Strict Fail-Closed)
    if (chatId.startsWith('group_') || (!chatId.includes('_') && !chatId.includes('::'))) {
      try {
        const Group = require('./models/Group');
        const isObjId = mongoose.Types.ObjectId.isValid(chatId);
        const group = await Group.findOne({
          $or: [
            { id: chatId },
            ...(isObjId ? [{ _id: chatId }] : [])
          ]
        }).select('members').lean();

        if (!group || !Array.isArray(group.members)) {
          console.warn(`Rejected join_chat: group ${chatId} not found or invalid members`);
          if (typeof callback === 'function') callback({ success: false, error: 'GROUP_NOT_FOUND', rooms: Array.from(socket.rooms) });
          return; // Fail-closed: do not join room
        }

        const isMember = group.members.some(m => myKeys.includes(String(m)));
        if (!isMember) {
          console.warn(`Rejected join_chat: user ${callerId} is not a member of group ${chatId}`);
          if (typeof callback === 'function') callback({ success: false, error: 'NOT_A_GROUP_MEMBER', rooms: Array.from(socket.rooms) });
          return; // Fail-closed: do not join room
        }

        socket.join(chatId);
        if (typeof callback === 'function') callback({ success: true, chatId, rooms: Array.from(socket.rooms) });
        return;
      } catch (err) {
        console.warn('Error checking group membership in join_chat (failing closed):', err.message);
        if (typeof callback === 'function') callback({ success: false, error: 'GROUP_MEMBERSHIP_CHECK_FAILED', rooms: Array.from(socket.rooms) });
        return; // Fail-closed: do not join room on DB failure
      }
    }

    // Unrecognized or invalid chatId format
    console.warn(`Rejected join_chat: unrecognized chatId ${chatId}`);
    if (typeof callback === 'function') callback({ success: false, error: 'INVALID_CHAT_ID', rooms: Array.from(socket.rooms) });
  });

  // Ephemeral Authenticated Typing Indicators (Never persisted in DB or IndexedDB)
  socket.on('typing_start', async ({ chatId, userId, username, receiverId }) => {
    const callerId = socket.authenticatedUserId;
    if (!callerId || !chatId) return;

    // Membership verification: sender must be authorized for chat
    const { isParticipantInChat, getCanonicalChatId } = require('./utils/backupCrypto');
    const myKeys = [
      callerId,
      socket.userCustomId,
      socket.userMongoId,
      socket.userUsername
    ].filter(Boolean).map(String);

    let isAuthorized = false;
    if (typeof chatId === 'string') {
      if (chatId.startsWith('group_')) {
        isAuthorized = await isUserAuthorizedForChat(chatId, callerId);
      } else {
        isAuthorized = myKeys.some(m => isParticipantInChat(chatId, m)) || await isUserAuthorizedForChat(chatId, callerId);
      }
    }
    if (!isAuthorized) return;

    const otherId = receiverId || await getOtherParticipantId(chatId, callerId);
    const unambiguousCanonical = (!chatId.startsWith('group_')) ? getCanonicalChatId(chatId) : null;
    const safeUsername = username || socket.userUsername || 'Someone';

    const payload = {
      chatId,
      canonicalChatId: unambiguousCanonical || chatId,
      userId: callerId,
      username: safeUsername
    };

    socket.to(chatId).emit('typing_start', payload);
    if (unambiguousCanonical && unambiguousCanonical !== chatId) {
      socket.to(unambiguousCanonical).emit('typing_start', payload);
    }
    if (otherId) {
      const oRooms = await resolveUserRooms(otherId);
      oRooms.forEach(r => socket.to(r).emit('typing_start', payload));
    }
  });

  socket.on('typing_stop', async ({ chatId, userId, receiverId }) => {
    const callerId = socket.authenticatedUserId;
    if (!callerId || !chatId) return;

    const { getCanonicalChatId } = require('./utils/backupCrypto');
    const otherId = receiverId || await getOtherParticipantId(chatId, callerId);
    const unambiguousCanonical = (!chatId.startsWith('group_')) ? getCanonicalChatId(chatId) : null;

    const payload = {
      chatId,
      canonicalChatId: unambiguousCanonical || chatId,
      userId: callerId
    };

    socket.to(chatId).emit('typing_stop', payload);
    if (unambiguousCanonical && unambiguousCanonical !== chatId) {
      socket.to(unambiguousCanonical).emit('typing_stop', payload);
    }
    if (otherId) {
      const oRooms = await resolveUserRooms(otherId);
      oRooms.forEach(r => socket.to(r).emit('typing_stop', payload));
    }
  });

  // Helper function to dispatch background web push (for closed app)
  const dispatchWebPush = async (targetUserId, title, body, tag, chatTargetId, messageId = null, senderId = null, isGroup = false, iconUrl = null) => {
    try {
      const mongoose = require('mongoose');
      const isObjectId = mongoose.Types.ObjectId.isValid(targetUserId);
      const targetUser = await User.findOne({
        $or: [
          { id: targetUserId },
          ...(isObjectId ? [{ _id: targetUserId }] : []),
          { username: targetUserId }
        ]
      });

      if (targetUser && targetUser.pushSubscriptions && targetUser.pushSubscriptions.length > 0) {
        const queryParams = new URLSearchParams();
        if (chatTargetId) queryParams.set('openChat', chatTargetId);
        if (senderId) queryParams.set('senderId', senderId);
        if (isGroup) queryParams.set('isGroup', '1');

        const resolvedIcon = iconUrl || '/icon-192.png';

        const pushPayload = {
          title,
          body,
          icon: resolvedIcon,
          badge: '/icon-192.png',
          tag,
          data: {
            url: `/?${queryParams.toString()}`,
            chatId: chatTargetId,
            messageId,
            senderId,
            isGroup: !!isGroup,
            icon: resolvedIcon
          }
        };

        let pushDelivered = false;
        const deadEndpoints = [];
        for (const sub of targetUser.pushSubscriptions) {
          try {
            const res = await webpush.sendPushNotification(sub, pushPayload);
            if (res && res.expired) {
              deadEndpoints.push(sub.endpoint);
            } else if (res && !res.error && !res.expired) {
              pushDelivered = true;
            }
          } catch (err) {}
        }

        if (deadEndpoints.length > 0) {
          targetUser.pushSubscriptions = targetUser.pushSubscriptions.filter(
            s => !deadEndpoints.includes(s.endpoint)
          );
          targetUser.markModified('pushSubscriptions');
          await targetUser.save();
        }
        // Note: Web push alert dispatched. Delivery ACK (Double Tick) is strictly authoritative
        // from receiver's IndexedDB commit, NOT from Web push notification dispatch.
      }
    } catch (e) {
      console.warn('Push notification dispatch error:', e.message);
    }
  };

  // Send Real-Time Message (Instant 0ms emission & parallel background save)
  socket.on('send_message', async (messageData, ackCallback) => {
    const callerId = socket.authenticatedUserId;
    if (!callerId) {
      console.warn('Rejected send_message: unauthenticated socket', socket.id);
      if (typeof ackCallback === 'function') ackCallback({ error: 'AUTHENTICATION_REQUIRED' });
      return;
    }

    const {
      chatId, senderId: clientSenderId, receiverId, isGroup, content, type, textStyle,
      audioUrl, mediaUrl, mediaUrls, fileName, fileSize, pollData, giftData, callData,
      isViewOnce, replyTo, storyReply, clientTempId
    } = messageData || {};

    const myKeys = [
      callerId,
      socket.userCustomId,
      socket.userMongoId,
      socket.userUsername
    ].filter(Boolean).map(String);

    // Derive authoritative senderId from authenticated socket (prevents sender spoofing)
    let senderId = socket.userCustomId || callerId;
    if (clientSenderId && myKeys.includes(String(clientSenderId))) {
      senderId = String(clientSenderId);
    }

    try {
      // Membership verification: Verify caller belongs to the chat or group (Strict Fail-Closed)
      if (isGroup) {
        try {
          const Group = require('./models/Group');
          const isObjId = mongoose.Types.ObjectId.isValid(chatId);
          const groupDoc = await Group.findOne({
            $or: [{ id: chatId }, ...(isObjId ? [{ _id: chatId }] : [])]
          }).select('members').lean();

          if (!groupDoc || !Array.isArray(groupDoc.members)) {
            console.warn(`Rejected send_message: group ${chatId} not found or invalid members`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'GROUP_NOT_FOUND' });
            return;
          }

          const isMember = groupDoc.members.some(m => myKeys.includes(String(m)));
          if (!isMember) {
            console.warn(`Rejected send_message: user ${callerId} is not a member of group ${chatId}`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'NOT_A_GROUP_MEMBER' });
            return;
          }
        } catch (err) {
          console.error('Group membership check error:', err);
          if (typeof ackCallback === 'function') ackCallback({ error: 'GROUP_MEMBERSHIP_CHECK_FAILED' });
          return;
        }
      } else if (chatId && typeof chatId === 'string') {
        if (chatId.includes('::')) {
          // Canonical direct-chat identity with '::' delimiter
          const parts = chatId.split('::');
          // Validate exactly two non-empty participant IDs
          if (parts.length !== 2 || !parts[0] || !parts[1] || parts[0].trim() === '' || parts[1].trim() === '') {
            console.warn(`Rejected send_message: malformed canonical chatId ${chatId}`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'MALFORMED_CHAT_ID' });
            return;
          }

          const p1 = parts[0].trim();
          const p2 = parts[1].trim();

          if (p1 === p2) {
            console.warn(`Rejected send_message: canonical chatId cannot have identical participants ${chatId}`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'MALFORMED_CHAT_ID' });
            return;
          }

          const isP1 = myKeys.includes(p1);
          const isP2 = myKeys.includes(p2);

          if (!isP1 && !isP2) {
            console.warn(`Rejected send_message: user ${callerId} is not a participant of canonical chat ${chatId}`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'NOT_A_CHAT_PARTICIPANT' });
            return;
          }

          // Authoritative peer is the other participant
          const expectedPeer = isP1 ? p2 : p1;

          // Verify the peer is a registered user
          const isPeerObj = mongoose.Types.ObjectId.isValid(expectedPeer);
          const peerDoc = await User.findOne({
            $or: [
              { id: expectedPeer },
              { username: expectedPeer },
              ...(isPeerObj ? [{ _id: expectedPeer }] : [])
            ]
          }).select('id username _id').lean();

          if (!peerDoc) {
            console.warn(`Rejected send_message: peer ${expectedPeer} in canonical chat ${chatId} not found`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'INVALID_CHAT_RECIPIENT' });
            return;
          }

          // If client provided receiverId, verify it matches the authorized peer
          if (receiverId && receiverId !== 'user') {
            const validPeerIdentifiers = new Set([
              expectedPeer,
              peerDoc?.id,
              peerDoc?.username,
              peerDoc?._id?.toString()
            ].filter(Boolean).map(String));

            if (!validPeerIdentifiers.has(String(receiverId))) {
              console.warn(`Rejected send_message: receiverId ${receiverId} does not match canonical peer ${expectedPeer}`);
              if (typeof ackCallback === 'function') ackCallback({ error: 'RECIPIENT_CONVERSATION_MISMATCH' });
              return;
            }
          }
        } else if (chatId.includes('_') && !chatId.startsWith('group_')) {
          // Legacy underscore conversation compatibility:
          // Resolve boundaries unambiguously from trusted metadata, NEVER arbitrary split('_')
          let isParticipant = false;
          let legacyPeer = null;

          for (const m of myKeys) {
            if (chatId.startsWith(m + '_')) {
              legacyPeer = chatId.slice(m.length + 1);
              isParticipant = true;
              break;
            } else if (chatId.endsWith('_' + m)) {
              legacyPeer = chatId.slice(0, -(m.length + 1));
              isParticipant = true;
              break;
            }
          }

          if (!isParticipant || !legacyPeer || legacyPeer.trim() === '') {
            console.warn(`Rejected send_message: user ${callerId} is not an unambiguous participant of legacy chat ${chatId}`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'NOT_A_CHAT_PARTICIPANT' });
            return;
          }
        }
      }

      // 1. Instant fast block status check
      if (receiverId && !isGroup) {
        const blockStatus = await db.isUserBlocked(senderId, receiverId);
        if (blockStatus.isBlocked) {
          socket.emit('message_blocked', {
            chatId,
            receiverId,
            reason: blockStatus.bBlockedA
              ? 'You cannot send messages to this contact because you have been blocked.'
              : 'You have blocked this contact. Unblock to send messages.'
          });
          if (typeof ackCallback === 'function') ackCallback({ error: 'blocked' });
          return;
        }
      }

      // 1.1 Enforce 5MB single file limit & 10MB 24h daily transfer quota
      if (type === 'document' || type === 'image' || type === 'video' || type === 'voice' || mediaUrl || audioUrl) {
        let estimatedBytes = 0;
        if (typeof mediaUrl === 'string' && mediaUrl.startsWith('data:')) {
          estimatedBytes = Math.ceil((mediaUrl.length * 3) / 4);
        } else if (typeof audioUrl === 'string' && audioUrl.startsWith('data:')) {
          estimatedBytes = Math.ceil((audioUrl.length * 3) / 4);
        } else if (fileSize) {
          const num = parseFloat(fileSize);
          if (!isNaN(num)) {
            estimatedBytes = String(fileSize).toLowerCase().includes('mb') ? Math.ceil(num * 1024 * 1024) : Math.ceil(num * 1024);
          }
        }

        if (estimatedBytes > 0) {
          const quotaResult = await checkAndUpdateFileQuota(senderId, estimatedBytes);
          if (!quotaResult.success) {
            socket.emit('file_limit_error', { chatId, error: quotaResult.error });
            if (typeof ackCallback === 'function') ackCallback({ error: quotaResult.error });
            return;
          }
        }
      }

      // Authoritative resolution of sender details from DB / cache (prevents client spoofing Pro/badge/avatar)
      let resolvedSenderName = socket.userUsername || senderId;
      let resolvedSenderUsername = socket.userUsername || '';
      let resolvedSenderAvatar = null;
      let resolvedSenderIsPro = false;
      let resolvedSenderProTier = 'none';
      let resolvedSenderCustomBadge = '';
      let resolvedSenderDoc = null;

      try {
        const isSenderObj = mongoose.Types.ObjectId.isValid(callerId);
        const senderDoc = await User.findOne({
          $or: [
            { id: callerId },
            { id: senderId },
            ...(isSenderObj ? [{ _id: callerId }] : []),
            { username: callerId }
          ]
        }).select('id _id displayName username avatar isPro proTier customBadge friends').lean();
        resolvedSenderDoc = senderDoc;

        if (senderDoc) {
          resolvedSenderName = senderDoc.displayName || senderDoc.username || senderId;
          resolvedSenderUsername = senderDoc.username || resolvedSenderUsername;
          resolvedSenderAvatar = senderDoc.avatar || null;
          resolvedSenderIsPro = Boolean(senderDoc.isPro);
          resolvedSenderProTier = senderDoc.proTier || 'none';
          resolvedSenderCustomBadge = senderDoc.customBadge || '';
        }
      } catch (e) {}

      // Fast check for disappearing messages setting (cached or default)
      let chatSetting = null;
      try {
        chatSetting = await db.getChatSetting(chatId);
      } catch (e) {}

      const MAX_QUEUE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
      const isDisappearing = Boolean(chatSetting && chatSetting.disappearingEnabled);
      const expiresAt = isDisappearing
        ? new Date(Math.min(Date.now() + (chatSetting.disappearingDuration || 86400) * 1000, Date.now() + MAX_QUEUE_TTL_MS))
        : new Date(Date.now() + MAX_QUEUE_TTL_MS); // Strictly 7 days maximum queue retention rule

      // Cloudinary Auto-Upload: Offload heavy Base64 media to Cloudinary CDN
      let finalMediaUrl = mediaUrl || null;
      let finalAudioUrl = audioUrl || null;

      if (finalMediaUrl && typeof finalMediaUrl === 'string' && finalMediaUrl.startsWith('data:')) {
        try {
          const isOctet = finalMediaUrl.startsWith('data:application/octet-stream');
          const resType = isOctet ? 'raw' : (type === 'video' ? 'video' : (type === 'audio' || type === 'voice' ? 'video' : 'auto'));
          finalMediaUrl = await uploadToCloudinary(finalMediaUrl, 'pulsechat_media', resType);
        } catch (e) {
          console.warn('Cloudinary upload fallback:', e.message);
        }
      }

      if (finalAudioUrl && typeof finalAudioUrl === 'string' && finalAudioUrl.startsWith('data:')) {
        try {
          finalAudioUrl = await uploadToCloudinary(finalAudioUrl, 'pulsechat_voice', 'video');
        } catch (e) {
          console.warn('Cloudinary audio upload fallback:', e.message);
        }
      }

      // 3D Animated Text / Emoji Validation & Sparks Cost Engine:
      if (type === '3d_text') {
        const senderUser = await User.findOne({
          $or: [
            { id: senderId },
            ...(mongoose.Types.ObjectId.isValid(senderId) ? [{ _id: senderId }] : []),
            { username: senderId }
          ]
        });
        if (senderUser) {
          const isPro = Boolean(senderUser.isPro && senderUser.proExpiresAt && new Date(senderUser.proExpiresAt) > new Date());
          const hasUsedTrial = Boolean(senderUser.hasUsed3DTrial);

          if (!hasUsedTrial) {
            senderUser.hasUsed3DTrial = true;
            await senderUser.save();
            socket.emit('user_profile_updated', {
              userId: senderId,
              hasUsed3DTrial: true
            });
            socket.emit('3d_trial_used', { hasUsed3DTrial: true });
          } else if (!isPro) {
            // Free users without subscription spend 10 Sparks
            const SPARKS_COST = 10;
            const currentSparks = senderUser.pulseSparks || 0;
            if (currentSparks < SPARKS_COST) {
              socket.emit('message_blocked', {
                chatId,
                receiverId,
                reason: `Sparks kam hain! 3D text bhejne ke liye 10 Sparks lagte hain, aapke paas sirf ${currentSparks} Sparks hain. Sparks Wallet se Ad dekh kar ya Free Daily claim karein.`
              });
              if (typeof ackCallback === 'function') ackCallback({ error: 'insufficient_sparks' });
              return;
            }

            senderUser.pulseSparks = currentSparks - SPARKS_COST;
            await senderUser.save();

            socket.emit('sparks_updated', { pulseSparks: senderUser.pulseSparks });
            socket.emit('user_profile_updated', {
              userId: senderId,
              pulseSparks: senderUser.pulseSparks
            });
          }
          // Pro users get it 100% free with 0 Sparks
        }
      }

      // Stealth Dust Note Validation & Sparks Cost Engine:
      if (type === 'stealth_dust') {
        const senderUser = await User.findOne({
          $or: [
            { id: senderId },
            ...(mongoose.Types.ObjectId.isValid(senderId) ? [{ _id: senderId }] : []),
            { username: senderId }
          ]
        });
        if (senderUser) {
          const isPro = Boolean(senderUser.isPro && senderUser.proExpiresAt && new Date(senderUser.proExpiresAt) > new Date());
          if (!isPro) {
            const SPARKS_COST = 5;
            const currentSparks = senderUser.pulseSparks || 0;
            if (currentSparks < SPARKS_COST) {
              socket.emit('message_blocked', {
                chatId,
                receiverId,
                reason: `Sparks kam hain! Dust text secret note ke liye 5 Sparks lagte hain. Sparks Wallet se Ad dekh kar free Sparks lein.`
              });
              if (typeof ackCallback === 'function') ackCallback({ error: 'insufficient_sparks' });
              return;
            }
            senderUser.pulseSparks = currentSparks - SPARKS_COST;
            await senderUser.save();
            socket.emit('sparks_updated', { pulseSparks: senderUser.pulseSparks });
            socket.emit('user_profile_updated', {
              userId: senderId,
              pulseSparks: senderUser.pulseSparks
            });
          }
        }
      }

      // Interactive Poll Validation & Sparks Cost Engine:
      if (type === 'poll') {
        const senderUser = await User.findOne({
          $or: [
            { id: senderId },
            ...(mongoose.Types.ObjectId.isValid(senderId) ? [{ _id: senderId }] : []),
            { username: senderId }
          ]
        });
        if (senderUser) {
          const isPro = Boolean(senderUser.isPro && senderUser.proExpiresAt && new Date(senderUser.proExpiresAt) > new Date());
          if (!isPro) {
            const SPARKS_COST = 5;
            const currentSparks = senderUser.pulseSparks || 0;
            if (currentSparks < SPARKS_COST) {
              socket.emit('message_blocked', {
                chatId,
                receiverId,
                reason: `Sparks kam hain! Poll create karne ke liye 5 Sparks lagte hain. Sparks Wallet se Ad dekh kar free Sparks lein.`
              });
              if (typeof ackCallback === 'function') ackCallback({ error: 'insufficient_sparks' });
              return;
            }
            senderUser.pulseSparks = currentSparks - SPARKS_COST;
            await senderUser.save();
            socket.emit('sparks_updated', { pulseSparks: senderUser.pulseSparks });
            socket.emit('user_profile_updated', {
              userId: senderId,
              pulseSparks: senderUser.pulseSparks
            });
          }
        }
      }

      // Independent Server-Side Receiver Validation for 1-on-1 private conversations:
      let resolvedReceiverId = '';
      let expectedUserDoc = null;
      if (!isGroup) {
        if (!chatId) {
          if (typeof ackCallback === 'function') ackCallback({ error: 'CHAT_ID_REQUIRED' });
          return;
        }
        const expectedReceiverId = await getOtherParticipantId(chatId, senderId);
        if (!expectedReceiverId) {
          console.warn(`Rejected send_message: cannot determine expected recipient from chatId ${chatId}`);
          if (typeof ackCallback === 'function') ackCallback({ error: 'INVALID_CHAT_RECIPIENT' });
          return;
        }

        const isExpObj = mongoose.Types.ObjectId.isValid(expectedReceiverId);
        expectedUserDoc = await User.findOne({
          $or: [
            { id: expectedReceiverId },
            ...(isExpObj ? [{ _id: expectedReceiverId }] : []),
            { username: expectedReceiverId }
          ]
        }).select('id _id username friends').lean();

        const validReceiverIdentifiers = [
          expectedReceiverId,
          expectedUserDoc?.id,
          expectedUserDoc?._id?.toString(),
          expectedUserDoc?.username
        ].filter(Boolean).map(String);

        if (receiverId && receiverId !== 'user') {
          if (!validReceiverIdentifiers.includes(String(receiverId))) {
            console.warn(`Rejected send_message: receiverId ${receiverId} does not match conversation participant`);
            if (typeof ackCallback === 'function') ackCallback({ error: 'RECIPIENT_CONVERSATION_MISMATCH' });
            return;
          }
        }
        resolvedReceiverId = expectedUserDoc?.id || expectedReceiverId;
      }

      // Enforce friendship for 1-on-1 messages: non-synced users cannot send messages
      if (!isGroup && resolvedReceiverId && senderId !== resolvedReceiverId) {
        try {
          const sUser = resolvedSenderDoc || await User.findOne({
            $or: [
              { id: senderId },
              ...(mongoose.Types.ObjectId.isValid(senderId) ? [{ _id: senderId }] : []),
              { username: senderId }
            ]
          }).select('id _id username friends').lean();

          const rUser = expectedUserDoc || await User.findOne({
            $or: [
              { id: resolvedReceiverId },
              ...(mongoose.Types.ObjectId.isValid(resolvedReceiverId) ? [{ _id: resolvedReceiverId }] : []),
              { username: resolvedReceiverId }
            ]
          }).select('id _id username friends').lean();

          if (sUser && rUser) {
            const rIdentifiers = [rUser.id, rUser._id?.toString(), rUser.username, resolvedReceiverId].filter(Boolean).map(String);
            const sIdentifiers = [sUser.id, sUser._id?.toString(), sUser.username, senderId].filter(Boolean).map(String);
            const isFriend = sUser.friends?.some(f => rIdentifiers.includes(String(f))) || rUser.friends?.some(f => sIdentifiers.includes(String(f)));
            if (!isFriend) {
              socket.emit('message_blocked', {
                chatId,
                receiverId: resolvedReceiverId,
                reason: 'Aap sirf apne synced friends ko message bhej sakte hain. Pehle Sync Request accept karwayein.'
              });
              if (typeof ackCallback === 'function') {
                ackCallback({ error: 'not_friends', message: 'You can only message synced friends.' });
              }
              return;
            }
          }
        } catch (e) {
          console.error('Error verifying friendship for send_message:', e);
        }
      }

      // Check if recipient is currently online (check all identifier variants)
      let isReceiverOnline = false;
      if (resolvedReceiverId && !isGroup) {
        const rVars = [
          resolvedReceiverId,
          expectedUserDoc?.id,
          expectedUserDoc?._id?.toString(),
          expectedUserDoc?.username
        ].filter(Boolean).map(String);
        isReceiverOnline = rVars.some(v => onlineUsers.has(v));

        // Pre-seed userRoomsCache immediately to ensure zero-latency emission
        if (expectedUserDoc) {
          const preseededRooms = new Set();
          rVars.forEach(v => {
            preseededRooms.add(v);
            preseededRooms.add(`user_${v}`);
          });
          const roomsArr = Array.from(preseededRooms);
          userRoomsCache.set(String(resolvedReceiverId), { rooms: roomsArr, expiresAt: Date.now() + USER_ROOMS_CACHE_TTL });
          if (expectedUserDoc.id) userRoomsCache.set(String(expectedUserDoc.id), { rooms: roomsArr, expiresAt: Date.now() + USER_ROOMS_CACHE_TTL });
          if (expectedUserDoc._id) userRoomsCache.set(String(expectedUserDoc._id), { rooms: roomsArr, expiresAt: Date.now() + USER_ROOMS_CACHE_TTL });
        }
      }
      // WhatsApp True Delivery: Sender starts with 'sent' (Single Tick).
      // Double Tick occurs strictly AFTER receiver's device commits to IndexedDB and emits 'message_delivered' ACK.
      const initialStatus = 'sent';

      const canonicalChatId = (!isGroup && senderId && resolvedReceiverId && resolvedReceiverId !== 'user')
        ? [senderId, resolvedReceiverId].sort().join('_')
        : chatId;

      const newMsg = {
        id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
        clientTempId: clientTempId || null,
        chatId: canonicalChatId,
        senderId,
        senderName: resolvedSenderName,
        senderUsername: resolvedSenderUsername,
        senderAvatar: resolvedSenderAvatar,
        senderIsPro: resolvedSenderIsPro,
        senderProTier: resolvedSenderProTier,
        senderCustomBadge: resolvedSenderCustomBadge,
        receiverId: resolvedReceiverId,
        isGroup: !!isGroup,
        isForwarded: Boolean(messageData.isForwarded),
        content: Boolean(messageData.isEncrypted) ? '' : (content || ''),
        type: type || 'text',
        textStyle: textStyle || (type === '3d_text' ? 'cyber-neon' : null),
        audioUrl: finalAudioUrl,
        mediaUrl: finalMediaUrl || (Array.isArray(mediaUrls) && mediaUrls.length > 0 ? mediaUrls[0] : null),
        mediaUrls: Array.isArray(mediaUrls) ? mediaUrls : (finalMediaUrl ? [finalMediaUrl] : []),
        fileName: Boolean(messageData.isEncrypted) ? null : (fileName || null),
        fileSize: Boolean(messageData.isEncrypted) ? null : (fileSize || null),
        pollData: pollData || null,
        giftData: giftData || null,
        callData: callData || null,
        isViewOnce: Boolean(isViewOnce || messageData.isViewTwice),
        isViewTwice: Boolean(messageData.isViewTwice),
        viewLimit: messageData.isViewTwice ? 2 : (messageData.viewLimit || (isViewOnce ? 1 : 1)),
        viewCounts: {},
        isFogSnap: Boolean(messageData.isFogSnap || messageData.isDustImage),
        isDustImage: Boolean(messageData.isDustImage),
        fogSnapDuration: messageData.fogSnapDuration || 10,
        fogSnapStatus: 'unrevealed',
        viewedBy: [],
        status: initialStatus,
        createdAt: new Date(),
        timestamp: new Date().toISOString(),
        reactions: {},
        replyTo: (messageData.isEncrypted && replyTo)
          ? { id: replyTo.id, type: replyTo.type, senderId: replyTo.senderId, senderName: replyTo.senderName }
          : (replyTo || null),
        storyReply: Boolean(messageData.isEncrypted) ? null : (storyReply || messageData.storyReply || null),
        isVanish: Boolean(messageData.isVanish),
        expiresAt: (() => {
          if (!isGroup) {
            const max24h = new Date(Date.now() + 24 * 60 * 60 * 1000);
            if (expiresAt && new Date(expiresAt) < max24h) {
              return new Date(expiresAt);
            }
            return max24h;
          }
          return expiresAt || new Date(Date.now() + (messageData.isEncrypted ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000));
        })(),
        isEncrypted: Boolean(messageData.isEncrypted),
        envelope: messageData.envelope || null
      };

      // Bind cryptographic HMAC receiptToken ONLY for 1-on-1 direct messages (never in group broadcasts)
      if (!isGroup && resolvedReceiverId && resolvedReceiverId !== 'user') {
        const { createReceiptToken } = require('./chat/receiptToken');
        const receiptSecret = config.RECEIPT_SECRET || process.env.RECEIPT_SECRET;
        newMsg.receiptToken = createReceiptToken({
          messageId: newMsg.id,
          senderId,
          receiverId: resolvedReceiverId,
          expiresAt: newMsg.expiresAt
        }, receiptSecret);
      }

      // Sahi Order:
      // 1. DURABLE PERSISTENCE FIRST: Save to MongoDB and update MessageLedger concurrently before notifying sender or receiver
      await Promise.all([
        db.saveMessage(newMsg),
        (async () => {
          try {
            const MessageLedger = require('./models/MessageLedger');
            const now = new Date();
            await MessageLedger.findOneAndUpdate(
              { messageId: newMsg.id },
              {
                $set: {
                  state: 'queued',
                  senderId,
                  receiverId: resolvedReceiverId,
                  createdAt: now,
                  queueExpiresAt: newMsg.expiresAt,
                  expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
                }
              },
              { upsert: true }
            );
          } catch (e) {}
        })()
      ]);

      // Track temporary transit media URLs with TTL so they are automatically purged
      // after delivery confirmation or queue TTL expiration (never stored permanently on server)
      const allMediaTargets = Array.from(new Set([
        newMsg.mediaUrl,
        newMsg.audioUrl,
        ...(Array.isArray(newMsg.mediaUrls) ? newMsg.mediaUrls : [])
      ].filter(u => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://')))));
      if (allMediaTargets.length > 0) {
        setImmediate(async () => {
          try {
            const PendingMedia = require('./models/PendingMedia');
            const { extractPublicIdFromUrl, isValidCloudinaryPublicId } = require('./utils/cloudinary');
            const { extractR2KeyFromUrl } = require('./utils/r2Storage');
            for (const url of allMediaTargets) {
              const extPubId = extractPublicIdFromUrl(url);
              const validPubId = extPubId && isValidCloudinaryPublicId(extPubId) ? extPubId : null;
              const r2Key = extractR2KeyFromUrl(url);
              if (validPubId || r2Key) {
                const resType = url.includes('/raw/upload/') ? 'raw' : ((url.includes('/video/upload/') || url === newMsg.audioUrl) ? 'video' : 'image');
                await PendingMedia.create({
                  url,
                  messageId: newMsg.id,
                  cloudinaryPublicId: validPubId,
                  r2Key,
                  resourceType: resType,
                  expiresAt: newMsg.expiresAt
                });
              }
            }
          } catch (_) {}
        });
      }

      // Prepare public wire message with receiptToken stripped (receiptToken is strictly for intended receiver)
      const publicWireMsg = { ...newMsg };
      delete publicWireMsg.receiptToken;

      // 2. Sender Ack (Single Tick confirmed saved to disk) - receiptToken STRIPPED
      if (typeof ackCallback === 'function') {
        ackCallback({ success: true, message: publicWireMsg });
      }

      // 3. Emit new_message: Intended receiver receives receiptToken; multi-device sender receives stripped wire message
      if (!isGroup && resolvedReceiverId && resolvedReceiverId !== 'user') {
        const rRooms = await resolveUserRooms(resolvedReceiverId);
        if (rRooms.length > 0) {
          let receiverBroadcaster = io;
          rRooms.forEach(r => { receiverBroadcaster = receiverBroadcaster.to(r); });
          receiverBroadcaster.emit('new_message', newMsg);
        }

        // Multi-device sender sync: other active sessions/devices of sender receive stripped wire message
        const sRooms = (await resolveUserRooms(senderId)).filter(r => !socket.rooms.has(r));
        if (sRooms.length > 0) {
          let senderBroadcaster = io;
          sRooms.forEach(r => { senderBroadcaster = senderBroadcaster.to(r); });
          senderBroadcaster.emit('new_message', publicWireMsg);
        }
      } else {
        // Group chat or general broadcast
        if (chatId) io.to(chatId).emit('new_message', publicWireMsg);
        if (canonicalChatId && canonicalChatId !== chatId) io.to(canonicalChatId).emit('new_message', publicWireMsg);
      }

      // Auto-update Pulse Streak for 1-on-1 chats
      if (!isGroup && resolvedReceiverId && senderId !== resolvedReceiverId) {
        db.updateChatStreak(chatId, senderId, resolvedReceiverId).then(streakInfo => {
          if (streakInfo) {
            const canonicalChatId = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
            io.to(chatId).emit('streak_updated', streakInfo);
            if (canonicalChatId && canonicalChatId !== chatId) {
              io.to(canonicalChatId).emit('streak_updated', streakInfo);
            }
            io.to(`user_${senderId}`).emit('streak_updated', streakInfo);
            io.to(`user_${resolvedReceiverId}`).emit('streak_updated', streakInfo);

            if (streakInfo.bonusSparks > 0 || streakInfo.milestoneHit === 3) {
              const rewardPayload = {
                bonusSparks: streakInfo.bonusSparks || 15,
                streakCount: streakInfo.streakCount,
                milestoneHit: streakInfo.milestoneHit,
                auraUnlocked: streakInfo.auraUnlocked || (streakInfo.streakCount >= 3 ? 'neon_flame' : null)
              };
              io.to(`user_${senderId}`).emit('streak_sparks_reward', rewardPayload);
              io.to(`user_${resolvedReceiverId}`).emit('streak_sparks_reward', rewardPayload);
              // Fetch latest sparks and notify
              User.findOne({ $or: [{ id: senderId }, { username: senderId }] }).select('pulseSparks hasNeonFlameAura').lean().then(u => {
                if (u) {
                  io.to(`user_${senderId}`).emit('sparks_updated', { pulseSparks: u.pulseSparks });
                  io.to(`user_${senderId}`).emit('user_profile_updated', { userId: senderId, hasNeonFlameAura: u.hasNeonFlameAura });
                }
              }).catch(() => {});
              User.findOne({ $or: [{ id: resolvedReceiverId }, { username: resolvedReceiverId }] }).select('pulseSparks hasNeonFlameAura').lean().then(u => {
                if (u) {
                  io.to(`user_${resolvedReceiverId}`).emit('sparks_updated', { pulseSparks: u.pulseSparks });
                  io.to(`user_${resolvedReceiverId}`).emit('user_profile_updated', { userId: resolvedReceiverId, hasNeonFlameAura: u.hasNeonFlameAura });
                }
              }).catch(() => {});
            }
          }
        }).catch(err => {
          console.error('Streak update error:', err);
        });
      }

      // Invalidate Redis recent cache for real-time order update
      if (resolvedReceiverId && !isGroup) {
        redis.invalidateRecent(resolvedReceiverId).catch(() => {});
        redis.invalidateRecent(senderId).catch(() => {});
      } else if (isGroup) {
        redis.invalidateAllRecent().catch(() => {});
      }

      // Background notifications & Push (non-blocking)
      setImmediate(async () => {
        try {
          if (resolvedReceiverId && !isGroup) {
            const bodyText = (newMsg.isEncrypted || newMsg.type === 'text' || newMsg.type === '3d_text')
              ? 'New message'
              : (newMsg.type === 'image' || newMsg.type === 'video' ? 'Sent an attachment' : `Sent a ${newMsg.type}`);
            dispatchWebPush(resolvedReceiverId, `💬 ${resolvedSenderName}`, bodyText, `pc-${chatId}`, chatId, newMsg.id, senderId, false, resolvedSenderAvatar);
          } else if (isGroup) {
            const Group = require('./models/Group');
            const group = await Group.findOne({ id: chatId }).lean();

            if (group && group.members) {
              const notifPayload = {
                ...publicWireMsg,
                isGroup: true,
                groupName: group.name,
                senderName: resolvedSenderName,
                senderAvatar: group.avatar || resolvedSenderAvatar || null
              };
              const bodyText = `${resolvedSenderName} sent a message`;

              group.members.forEach(memberId => {
                if (memberId !== senderId) {
                  io.to(`user_${memberId}`).emit('new_message', publicWireMsg);
                  io.to(`user_${memberId}`).emit('message_notification', notifPayload);
                  dispatchWebPush(memberId, `👥 ${group.name}`, bodyText, `pc-${chatId}`, chatId, newMsg.id, senderId, true, notifPayload.senderAvatar);
                }
              });
            }
          }
        } catch (bgErr) {
          console.error('Background notification dispatch error:', bgErr);
        }
      });
    } catch (sendErr) {
      console.error('send_message error:', sendErr);
      if (typeof ackCallback === 'function') ackCallback({ error: 'Failed to send message' });
    }
  });

  // Message Delivered Acknowledgment from Recipient - WhatsApp Pure Post Office
  socket.on('message_delivered', async (data) => {
    try {
      const { messageId, chatId, senderId, receiptToken, clientTempId, mediaCached } = data || {};
      if (!messageId) return;

      const callerId = socket.authenticatedUserId;
      if (!callerId) {
        console.warn('Rejected delivery ACK: unauthenticated socket for message', messageId);
        return;
      }

      // 1. Mandatory HMAC Receipt Token Verification (Fail-Closed)
      if (!receiptToken || typeof receiptToken !== 'string') {
        console.warn('Rejected delivery ACK: receipt token missing for message', messageId);
        return;
      }

      const { verifyReceiptToken } = require('./chat/receiptToken');
      const receiptSecret = config.RECEIPT_SECRET || process.env.RECEIPT_SECRET;
      const claims = verifyReceiptToken(receiptToken, receiptSecret);

      if (!claims || claims.messageId !== String(messageId)) {
        console.warn('Rejected delivery ACK: invalid receipt token for message', messageId);
        return;
      }

      // Verify caller identity against token receiverId
      const allowedReceiverKeys = [
        callerId,
        socket.userCustomId,
        socket.userMongoId,
        socket.userUsername
      ].filter(Boolean).map(String);

      if (!allowedReceiverKeys.includes(String(claims.receiverId))) {
        console.warn('Rejected delivery ACK: receiver identity mismatch for message', messageId);
        return;
      }

      // Sender cannot acknowledge delivery of their own message
      const verifiedSenderId = claims.senderId || senderId;
      if (allowedReceiverKeys.includes(String(verifiedSenderId))) {
        console.warn('Rejected delivery ACK: sender cannot acknowledge delivery of own message');
        return;
      }

      // 2. Atomic Idempotent State Transition in MessageLedger FIRST (Prevents concurrent race conditions)
      // Only transition from non-delivered to 'delivered'. Concurrent ACKs will fail the filter or unique index.
      const MessageLedger = require('./models/MessageLedger');
      const now = new Date();
      let ledgerEntry = null;

      try {
        ledgerEntry = await MessageLedger.findOneAndUpdate(
          {
            messageId: String(messageId),
            state: { $ne: 'delivered' }
          },
          {
            $set: {
              state: 'delivered',
              senderId: verifiedSenderId || 'unknown',
              receiverId: callerId,
              deliveredAt: now,
              expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
            }
          },
          { new: true }
        );
      } catch (findErr) {
        console.error('Error in atomic MessageLedger transition:', findErr);
        return; // Fail-closed: do not delete or emit if DB update failed
      }

      if (!ledgerEntry) {
        // Document either already delivered OR not yet created in MessageLedger
        const existing = await MessageLedger.findOne({ messageId: String(messageId) });
        if (existing && existing.state === 'delivered') {
          // Point C: Stale queue cleanup on retry / crash recovery
          // Even if already delivered, ensure leftover pending queue records are wiped if a previous server crash interrupted deletion
          const isMongoId = mongoose.Types.ObjectId.isValid(messageId);
          await Message.deleteMany({
            $or: [
              { id: String(messageId) },
              { clientTempId: String(messageId) },
              ...(isMongoId ? [{ _id: messageId }] : [])
            ],
            receiverId: { $in: allowedReceiverKeys },
            status: 'sent'
          });
          try {
            const QueuedMessage = require('./models/QueuedMessage');
            await QueuedMessage.deleteMany({
              messageId: String(messageId),
              receiverId: { $in: allowedReceiverKeys }
            });
          } catch {}
          return; // Suppress duplicate Double Tick event emission
        }

        // If no ledger record existed yet, create it atomically (unique index on messageId prevents race)
        try {
          ledgerEntry = await MessageLedger.create({
            messageId: String(messageId),
            senderId: verifiedSenderId || 'unknown',
            receiverId: callerId,
            state: 'delivered',
            createdAt: now,
            queueExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
          });
        } catch (createErr) {
          if (createErr.code === 11000) {
            // Concurrent ACK already inserted and marked delivered
            return;
          }
          console.error('Failed to create MessageLedger record on ACK:', createErr);
          return; // Fail-closed
        }
      }

      // 3. Narrow Scoped Queue Deletion: Exact messageId, authenticated recipient, and any active queue status
      let resolvedClientTempId = clientTempId || null;
      const isMongoId = mongoose.Types.ObjectId.isValid(messageId);
      let candidateDocs = [];
      try {
        candidateDocs = await Message.find({
          $or: [
            { id: String(messageId) },
            { clientTempId: String(messageId) },
            ...(isMongoId ? [{ _id: messageId }] : [])
          ]
        }).select('_id clientTempId mediaUrl audioUrl mediaUrls cloudinaryPublicId').lean();
        if (!resolvedClientTempId && candidateDocs[0]?.clientTempId) {
          resolvedClientTempId = candidateDocs[0].clientTempId;
        }
      } catch (_) {}

      await Message.deleteMany({
        $or: [
          { id: String(messageId) },
          { clientTempId: String(messageId) },
          ...(isMongoId ? [{ _id: messageId }] : [])
        ],
        receiverId: { $in: allowedReceiverKeys },
        status: { $in: ['sent', 'delivered', 'read'] }
      });

      // If recipient confirmed media blob is durably saved on their phone (IndexedDB),
      // immediately purge the transit CDN copy if no other pending messages reference it.
      if (mediaCached === true && candidateDocs.length > 0) {
        setImmediate(async () => {
          try {
            const PendingMedia = require('./models/PendingMedia');
            const { deleteFromCloudinary, extractPublicIdFromUrl, isValidCloudinaryPublicId } = require('./utils/cloudinary');
            const { extractR2KeyFromUrl, deleteFromR2 } = require('./utils/r2Storage');
            const urlsToCheck = new Set();
            for (const doc of candidateDocs) {
              if (doc.mediaUrl) urlsToCheck.add(doc.mediaUrl);
              if (doc.audioUrl) urlsToCheck.add(doc.audioUrl);
              if (Array.isArray(doc.mediaUrls)) doc.mediaUrls.forEach(u => u && urlsToCheck.add(u));
            }
            for (const url of urlsToCheck) {
              if (typeof url !== 'string' || (!url.startsWith('http://') && !url.startsWith('https://'))) continue;
              const remainingRefs = await Message.countDocuments({
                $or: [{ mediaUrl: url }, { audioUrl: url }, { mediaUrls: url }]
              });
              if (remainingRefs === 0) {
                const pubId = extractPublicIdFromUrl(url);
                if (pubId && isValidCloudinaryPublicId(pubId)) {
                  const resType = url.includes('/raw/upload/') ? 'raw' : (url.includes('/video/upload/') ? 'video' : 'image');
                  await deleteFromCloudinary(pubId, resType).catch(() => {});
                }
                const r2Key = extractR2KeyFromUrl(url);
                if (r2Key) {
                  await deleteFromR2(r2Key).catch(() => {});
                }
                await PendingMedia.deleteMany({ url }).catch(() => {});
              }
            }
          } catch (_) {}
        });
      }

      try {
        const QueuedMessage = require('./models/QueuedMessage');
        await QueuedMessage.deleteMany({
          messageId: String(messageId),
          receiverId: { $in: allowedReceiverKeys }
        });
      } catch {}

      // 4. Double Tick Notification (Only emitted on verified atomic transition)
      // Unambiguously derive canonical conversation ID using non-colliding '::' separator
      const unambiguousCanonical = (verifiedSenderId && claims && claims.receiverId)
        ? [String(verifiedSenderId), String(claims.receiverId)].sort().join('::')
        : null;
      const legacyCanonical = (verifiedSenderId && claims && claims.receiverId)
        ? [String(verifiedSenderId), String(claims.receiverId)].sort().join('_')
        : chatId;
      const canonicalChatId = unambiguousCanonical || legacyCanonical;

      // Invalidate Redis RAM for the chat so stale delivered messages are not served
      try {
        const redis = require('./utils/redis');
        if (chatId) redis.invalidateChat(chatId).catch(() => {});
        if (legacyCanonical && legacyCanonical !== chatId) redis.invalidateChat(legacyCanonical).catch(() => {});
        if (unambiguousCanonical) redis.invalidateChat(unambiguousCanonical).catch(() => {});
      } catch {}

      const singlePayload = { messageId, clientTempId: resolvedClientTempId, chatId, canonicalChatId, status: 'delivered', senderId: verifiedSenderId, receiverId: claims?.receiverId || callerId };
      const multiPayload = { chatId, canonicalChatId, messageIds: [messageId], clientTempIds: resolvedClientTempId ? [resolvedClientTempId] : [], status: 'delivered', senderId: verifiedSenderId, receiverId: claims?.receiverId || callerId };

      const targetRooms = new Set();
      if (chatId) targetRooms.add(chatId);
      if (canonicalChatId) targetRooms.add(canonicalChatId);
      if (unambiguousCanonical) targetRooms.add(unambiguousCanonical);

      if (verifiedSenderId) {
        const sRooms = await resolveUserRooms(verifiedSenderId);
        sRooms.forEach(r => targetRooms.add(r));
      }
      if (claims && claims.receiverId) {
        const rRooms = await resolveUserRooms(claims.receiverId);
        rRooms.forEach(r => targetRooms.add(r));
      }
      if (callerId) {
        const cRooms = await resolveUserRooms(callerId);
        cRooms.forEach(r => targetRooms.add(r));
      }

      if (targetRooms.size > 0) {
        let delivBroadcaster = io;
        targetRooms.forEach(r => { delivBroadcaster = delivBroadcaster.to(r); });
        delivBroadcaster.emit('message_delivered_update', singlePayload);
        delivBroadcaster.emit('messages_delivered', multiPayload);
      }
    } catch (err) {
      console.error('Error handling message_delivered ack:', err);
    }
  });

  // View Once Opened Handler (Recipient opened photo/video -> Double Blue Tick & Viewed Badge)
  socket.on('view_once_opened', async ({ messageId, userId, chatId }) => {
    try {
      const updatedMsg = await db.markViewOnceOpened(messageId, userId);
      if (updatedMsg) {
        const canonicalChatId = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
        const viewPayload = {
          messageId: updatedMsg.id || messageId,
          messageMongoId: String(updatedMsg._id),
          viewedBy: updatedMsg.viewedBy,
          viewCounts: updatedMsg.viewCounts,
          status: updatedMsg.status || 'read'
        };
        const readPayload = { messageId: updatedMsg.id || messageId, messageMongoId: String(updatedMsg._id), chatId, canonicalChatId, status: 'read' };

        if (chatId) io.to(chatId).emit('view_once_updated', viewPayload);
        if (canonicalChatId && canonicalChatId !== chatId) io.to(canonicalChatId).emit('view_once_updated', viewPayload);
        if (chatId && chatId.includes('_')) {
          const parts = chatId.split('_');
          io.to(`${parts[1]}_${parts[0]}`).emit('view_once_updated', viewPayload);
          parts.forEach(uId => {
            io.to(`user_${uId}`).emit('view_once_updated', viewPayload);
            io.to(uId).emit('view_once_updated', viewPayload);
          });
        }

        if (updatedMsg.senderId) {
          io.to(`user_${updatedMsg.senderId}`).emit('view_once_updated', viewPayload);
          io.to(updatedMsg.senderId).emit('view_once_updated', viewPayload);
          io.to(`user_${updatedMsg.senderId}`).emit('message_read_update', readPayload);
          io.to(updatedMsg.senderId).emit('message_read_update', readPayload);
        }
        if (chatId) io.to(chatId).emit('message_read_update', readPayload);
        if (canonicalChatId && canonicalChatId !== chatId) io.to(canonicalChatId).emit('message_read_update', readPayload);
      }
    } catch (err) {
      console.error('view_once_opened error:', err);
    }
  });

  // Poll Vote Handler
  socket.on('vote_poll', async ({ messageId, optionId, userId, chatId }) => {
    const updatedMsg = await db.updatePollVote(messageId, optionId, userId);
    if (updatedMsg) {
      io.to(chatId).emit('poll_updated', { messageId, pollData: updatedMsg.pollData });
    }
  });

  // Poll Edit Handler (Creator can edit question, options, mark correct answer)
  socket.on('edit_poll', async ({ messageId, chatId, pollData }) => {
    const updatedMsg = await db.updatePollData(messageId, pollData);
    if (updatedMsg) {
      io.to(chatId).emit('poll_edited', { messageId, pollData: updatedMsg.pollData });
    }
  });

  // Unsend / Delete Message Handler
  socket.on('delete_message', async ({ messageId, chatId }) => {
    if (!messageId || typeof messageId !== 'string') return;
    const cleanId = messageId.trim();
    if (!cleanId || cleanId === 'undefined' || cleanId === 'null') return;
    await db.deleteMessage(cleanId);
    io.to(chatId).emit('message_deleted', { messageId: cleanId });
  });

  // Delete Message For Me Handler (Single user deletion)
  socket.on('delete_message_for_me', async ({ messageId, chatId, userId }) => {
    const targetUser = userId || socket.userId;
    if (messageId && targetUser) {
      await db.deleteMessageForMe(messageId, targetUser);
    }
  });

  // Delete Multiple Messages For Me Handler
  socket.on('delete_multiple_messages_for_me', async ({ messageIds, chatId, userId }) => {
    const targetUser = userId || socket.userId;
    if (Array.isArray(messageIds) && targetUser) {
      await db.deleteMultipleMessagesForMe(messageIds, targetUser);
    }
  });

  // Helper for participant authorization in chat modification and restore handlers
  async function isUserAuthorizedForChat(cId, uId) {
    if (!cId || !uId) return false;
    const cidStr = String(cId).trim();
    const uidStr = String(uId).trim();

    if (cidStr.includes('_') && !cidStr.startsWith('group_')) {
      const { isParticipantInChat } = require('./utils/backupCrypto');
      return isParticipantInChat(cidStr, uidStr);
    }

    try {
      const Group = require('./models/Group');
      const groupId = cidStr.startsWith('group_') ? cidStr.replace('group_', '') : cidStr;
      const group = await Group.findOne({
        $or: [{ id: groupId }, { _id: groupId }]
      });
      if (!group || !Array.isArray(group.members)) return false;
      return group.members.some(m => {
        const mid = typeof m === 'object' ? (m.userId || m.id || m._id) : m;
        return String(mid) === uidStr;
      });
    } catch {
      return false;
    }
  }

  // Restore Message Handler (Undo Delete)
  socket.on('restore_message', async ({ messageId, chatId }) => {
    const authUserId = socket.authenticatedUserId || socket.data?.userId || socket.userId;
    if (!authUserId || !chatId || !messageId) return;
    const isAuth = await isUserAuthorizedForChat(chatId, authUserId);
    if (!isAuth) return;

    const restoredMsg = await db.restoreMessage(messageId);
    if (restoredMsg) {
      io.to(chatId).emit('message_restored', { restoredMsg });
    }
  });

  // Clear Specific Chat Handler
  socket.on('clear_chat', async ({ chatId }) => {
    if (!chatId) return;
    const authUserId = socket.authenticatedUserId || socket.data?.userId || socket.userId;
    if (!authUserId) return;
    const isAuth = await isUserAuthorizedForChat(chatId, authUserId);
    if (!isAuth) return;

    const canonicalChatId = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
    await db.clearChatMessages(chatId);
    io.to(chatId).emit('chat_cleared', { chatId });
    if (canonicalChatId && canonicalChatId !== chatId) {
      io.to(canonicalChatId).emit('chat_cleared', { chatId: canonicalChatId });
    }
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      io.to(`${parts[1]}_${parts[0]}`).emit('chat_cleared', { chatId: `${parts[1]}_${parts[0]}` });
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('chat_cleared', { chatId });
        io.to(uId).emit('chat_cleared', { chatId });
      });
    }
  });

  // Restore Cleared Chat Handler (Undo Clear Chat)
  socket.on('restore_chat_messages', async ({ chatId, messages }) => {
    if (!chatId || !Array.isArray(messages) || messages.length === 0 || messages.length > 1000) return;
    const authUserId = socket.authenticatedUserId || socket.data?.userId || socket.userId;
    if (!authUserId) return;
    const isAuth = await isUserAuthorizedForChat(chatId, authUserId);
    if (!isAuth) return;

    const validMessages = messages.filter(m => m && typeof m === 'object' && String(m.chatId || '') === String(chatId));
    if (validMessages.length === 0) return;

    await db.restoreChatMessages(validMessages);
    io.to(chatId).emit('chat_restored', { chatId, messages: validMessages });
  });

  // Delete Multiple Selected Messages
  socket.on('delete_multiple_messages', async ({ messageIds, chatId }) => {
    if (!chatId || !Array.isArray(messageIds) || messageIds.length === 0) return;
    const validIds = messageIds
      .filter(id => id && typeof id === 'string' && id.trim().length > 0 && id.trim() !== 'undefined' && id.trim() !== 'null')
      .map(id => id.trim());
    if (validIds.length === 0) return;
    const authUserId = socket.authenticatedUserId || socket.data?.userId || socket.userId;
    if (!authUserId) return;
    const isAuth = await isUserAuthorizedForChat(chatId, authUserId);
    if (!isAuth) return;

    await db.deleteMultipleMessages(validIds);
    io.to(chatId).emit('multiple_messages_deleted', { messageIds: validIds, chatId });
  });

  // Restore Multiple Selected Messages (Undo Delete Selected)
  socket.on('restore_multiple_messages', async ({ messageIds, chatId }) => {
    if (!chatId || !Array.isArray(messageIds) || messageIds.length === 0) return;
    const authUserId = socket.authenticatedUserId || socket.data?.userId || socket.userId;
    if (!authUserId) return;
    const isAuth = await isUserAuthorizedForChat(chatId, authUserId);
    if (!isAuth) return;

    await db.restoreMultipleMessages(messageIds);
    io.to(chatId).emit('multiple_messages_restored', { messageIds, chatId });
  });

  // Vanish Mode Handlers
  socket.on('toggle_vanish_mode', async ({ chatId, enabled, userId }) => {
    if (!chatId) return;
    const actorId = userId || socket.userId;
    const setting = await db.setVanishMode(chatId, enabled, actorId);
    const payload = {
      chatId: setting?.chatId || chatId,
      originalChatId: chatId,
      vanishMode: Boolean(setting?.vanishMode ?? enabled),
      setBy: actorId
    };
    io.to(chatId).emit('chat_vanish_mode_updated', payload);
    if (chatId.includes('_')) {
      const parts = chatId.split('_');
      io.to(`${parts[1]}_${parts[0]}`).emit('chat_vanish_mode_updated', payload);
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('chat_vanish_mode_updated', payload);
        io.to(uId).emit('chat_vanish_mode_updated', payload);
      });
    }
  });

  socket.on('evaporate_vanish_messages', async ({ chatId }) => {
    if (!chatId) return;
    const deletedIds = await db.evaporateVanishMessages(chatId);
    if (deletedIds && deletedIds.length > 0) {
      const payload = {
        chatId,
        deletedMessageIds: deletedIds,
        count: deletedIds.length
      };
      io.to(chatId).emit('vanish_messages_evaporated', payload);
      if (chatId.includes('_')) {
        const parts = chatId.split('_');
        const canonical = parts.sort().join('_');
        io.to(canonical).emit('vanish_messages_evaporated', payload);
        io.to(`${parts[1]}_${parts[0]}`).emit('vanish_messages_evaporated', payload);
        parts.forEach(uId => {
          io.to(`user_${uId}`).emit('vanish_messages_evaporated', payload);
          io.to(uId).emit('vanish_messages_evaporated', payload);
        });
      }
    }
  });

  // Panic Wipe Handler
  socket.on('panic_wipe', async ({ userId }) => {
    await db.panicWipeChats(userId);
    socket.emit('chats_wiped');
  });

  // Read Receipt (Blue Double Tick) - WhatsApp Pure Stateless Event-Forwarding
  socket.on('mark_read', async ({ messageId, chatId, senderId, isGhost }) => {
    const callerId = socket.authenticatedUserId;
    if (!callerId) {
      console.warn('Rejected mark_read: unauthenticated socket', socket.id);
      return;
    }

    const myKeys = [
      callerId,
      socket.userCustomId,
      socket.userMongoId,
      socket.userUsername
    ].filter(Boolean).map(String);

    // Membership verification: reader must be authorized for chat
    const { isParticipantInChat } = require('./utils/backupCrypto');
    let isAuthorized = false;
    if (typeof chatId === 'string') {
      if (chatId.startsWith('group_')) {
        isAuthorized = await isUserAuthorizedForChat(chatId, callerId);
      } else {
        isAuthorized = myKeys.some(m => isParticipantInChat(chatId, m)) || await isUserAuthorizedForChat(chatId, callerId);
      }
    }
    if (!isAuthorized) {
      console.warn(`Rejected mark_read: caller ${callerId} is not a member of chat ${chatId}`);
      return;
    }

    const readerId = callerId;
    const isGhostMode = Boolean(isGhost) || await resolveGhostMode(readerId, chatId);
    const senderTarget = senderId || await getOtherParticipantId(chatId, readerId);
    const unambiguousCanonical = (senderTarget && readerId)
      ? [String(readerId), String(senderTarget)].sort().join('::')
      : null;
    const canonicalChatId = unambiguousCanonical || ((senderTarget && readerId)
      ? [String(readerId), String(senderTarget)].sort().join('_')
      : chatId);

    const targetRooms = new Set();
    if (chatId) targetRooms.add(chatId);
    if (canonicalChatId) targetRooms.add(canonicalChatId);
    if (unambiguousCanonical) targetRooms.add(unambiguousCanonical);

    if (senderTarget) {
      const sRooms = await resolveUserRooms(senderTarget);
      sRooms.forEach(r => targetRooms.add(r));
    }
    if (readerId) {
      const rRooms = await resolveUserRooms(readerId);
      rRooms.forEach(r => targetRooms.add(r));
    }
    if (chatId && chatId.includes('_') && !chatId.startsWith('group_')) {
      for (const m of myKeys) {
        if (chatId.startsWith(m + '_')) {
          const rem = chatId.slice(m.length + 1);
          if (rem) {
            const pRooms = await resolveUserRooms(rem);
            pRooms.forEach(r => targetRooms.add(r));
          }
          break;
        } else if (chatId.endsWith('_' + m)) {
          const rem = chatId.slice(0, -(m.length + 1));
          if (rem) {
            const pRooms = await resolveUserRooms(rem);
            pRooms.forEach(r => targetRooms.add(r));
          }
          break;
        }
      }
    }

    if (isGhostMode) {
      const delivPayload = { messageId, chatId, canonicalChatId, status: 'delivered', userId: readerId };
      targetRooms.forEach(r => {
        io.to(r).emit('message_delivered_update', delivPayload);
        io.to(r).emit('messages_delivered', { chatId, canonicalChatId, messageIds: [messageId], status: 'delivered', userId: readerId });
      });
      return;
    }

    // Pure Stateless Event-Forwarding: Server acts purely as real-time event router
    const readPayload = { messageId, chatId, canonicalChatId, userId: readerId, readerId, otherId: senderTarget, status: 'read' };
    const chatReadPayload = { chatId, canonicalChatId, userId: readerId, readerId, otherId: senderTarget, status: 'read', messageIds: [messageId] };

    targetRooms.forEach(r => {
      io.to(r).emit('message_read_update', readPayload);
      io.to(r).emit('chat_read_update', chatReadPayload);
    });
  });

  // Read Receipt for entire Chat (Blue Double Tick) - Pure Stateless Event-Forwarding
  socket.on('mark_chat_read', async ({ chatId, isGhost, messageIds }) => {
    const callerId = socket.authenticatedUserId;
    if (!callerId) {
      console.warn('Rejected mark_chat_read: unauthenticated socket', socket.id);
      return;
    }

    const myKeys = [
      callerId,
      socket.userCustomId,
      socket.userMongoId,
      socket.userUsername
    ].filter(Boolean).map(String);

    // Membership verification: reader must be authorized for chat
    const { isParticipantInChat } = require('./utils/backupCrypto');
    let isAuthorized = false;
    if (typeof chatId === 'string') {
      if (chatId.startsWith('group_')) {
        isAuthorized = await isUserAuthorizedForChat(chatId, callerId);
      } else {
        isAuthorized = myKeys.some(m => isParticipantInChat(chatId, m)) || await isUserAuthorizedForChat(chatId, callerId);
      }
    }
    if (!isAuthorized) {
      console.warn(`Rejected mark_chat_read: caller ${callerId} is not a member of chat ${chatId}`);
      return;
    }

    const readerId = callerId;
    const isGhostMode = Boolean(isGhost) || await resolveGhostMode(readerId, chatId);
    const otherId = await getOtherParticipantId(chatId, readerId);
    const unambiguousCanonical = (otherId && readerId)
      ? [String(readerId), String(otherId)].sort().join('::')
      : null;
    const canonicalChatId = unambiguousCanonical || ((otherId && readerId)
      ? [String(readerId), String(otherId)].sort().join('_')
      : chatId);

    const targetRooms = new Set();
    if (chatId) targetRooms.add(chatId);
    if (canonicalChatId) targetRooms.add(canonicalChatId);
    if (unambiguousCanonical) targetRooms.add(unambiguousCanonical);

    if (otherId) {
      const sRooms = await resolveUserRooms(otherId);
      sRooms.forEach(r => targetRooms.add(r));
    }
    if (readerId) {
      const rRooms = await resolveUserRooms(readerId);
      rRooms.forEach(r => targetRooms.add(r));
    }
    if (chatId && chatId.includes('_') && !chatId.startsWith('group_')) {
      for (const m of myKeys) {
        if (chatId.startsWith(m + '_')) {
          const rem = chatId.slice(m.length + 1);
          if (rem) {
            const pRooms = await resolveUserRooms(rem);
            pRooms.forEach(r => targetRooms.add(r));
          }
          break;
        } else if (chatId.endsWith('_' + m)) {
          const rem = chatId.slice(0, -(m.length + 1));
          if (rem) {
            const pRooms = await resolveUserRooms(rem);
            pRooms.forEach(r => targetRooms.add(r));
          }
          break;
        }
      }
    }

    if (isGhostMode) {
      const delivPayload = { chatId, canonicalChatId, status: 'delivered', userId: readerId, messageIds: Array.isArray(messageIds) ? messageIds : null };
      targetRooms.forEach(r => io.to(r).emit('messages_delivered', delivPayload));
      return;
    }

    const chatReadPayload = { chatId, canonicalChatId, userId: readerId, readerId, otherId, status: 'read', messageIds: Array.isArray(messageIds) ? messageIds : null };
    targetRooms.forEach(r => io.to(r).emit('chat_read_update', chatReadPayload));
  });

  // Pulse Aura Soundscapes Synchronization
  socket.on('set_aura', ({ chatId, auraId, userId }) => {
    io.to(chatId).emit('aura_changed', { chatId, auraId, setBy: userId });
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      parts.forEach(uId => io.to(`user_${uId}`).emit('aura_changed', { chatId, auraId, setBy: userId }));
    }
  });

  // Chat Live & Custom Wallpaper Real-Time Synchronization
  // Chat Live & Custom Wallpaper Real-Time Synchronization
  socket.on('set_chat_wallpaper', async (data) => {
    if (!data) return;
    const { chatId, wallpaperId, customWallpaperUrl, customImage, userId, setBy, isTrial, trialExpiresAt } = data;
    const finalCustomUrl = customWallpaperUrl || customImage || null;
    const finalUserId = userId || setBy || socket.userId || null;

    let userIsPro = Boolean(socket.userIsPro);
    if (!userIsPro && finalUserId) {
      try {
        const mongoose = require('mongoose');
        const isObjectId = mongoose.Types.ObjectId.isValid(finalUserId);
        const userConditions = [
          { id: String(finalUserId) },
          { username: String(finalUserId) }
        ];
        if (isObjectId) userConditions.push({ _id: finalUserId });
        const u = await User.findOne({ $or: userConditions }).select('isPro proExpiresAt isAdmin').lean();
        if (u && (u.isAdmin || (u.isPro && (!u.proExpiresAt || new Date(u.proExpiresAt) > new Date())))) {
          userIsPro = true;
        }
      } catch (e) {}
    }

    const calculatedTrialExpiresAt = (!userIsPro && (isTrial || trialExpiresAt))
      ? (Number(trialExpiresAt) || (Date.now() + 5 * 60 * 1000))
      : null;

    let setting = null;
    try {
      setting = await db.setChatWallpaper(chatId, wallpaperId, finalCustomUrl, finalUserId, calculatedTrialExpiresAt);
    } catch (e) {
      console.error('Error saving chat wallpaper to database:', e);
    }

    const payload = {
      chatId: setting?.chatId || chatId,
      originalChatId: chatId,
      wallpaperId: setting?.wallpaperId || wallpaperId,
      customWallpaperUrl: setting?.customWallpaperUrl || finalCustomUrl,
      customImage: setting?.customWallpaperUrl || finalCustomUrl,
      userId: finalUserId,
      setBy: finalUserId,
      isTrial: Boolean(calculatedTrialExpiresAt),
      trialExpiresAt: calculatedTrialExpiresAt
    };

    io.to(chatId).emit('chat_wallpaper_updated', payload);
    if (setting?.chatId && setting.chatId !== chatId) {
      io.to(setting.chatId).emit('chat_wallpaper_updated', payload);
    }
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      io.to(`${parts[1]}_${parts[0]}`).emit('chat_wallpaper_updated', payload);
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('chat_wallpaper_updated', payload);
        io.to(uId).emit('chat_wallpaper_updated', payload);
      });
    }

    // Server-side trial auto-expiration timer for 5-minute preview
    if (calculatedTrialExpiresAt) {
      const waitMs = Math.max(1000, calculatedTrialExpiresAt - Date.now());
      setTimeout(async () => {
        const curSetting = await db.getChatSetting(chatId);
        if (curSetting && curSetting.wallpaperId === wallpaperId) {
          const resetSetting = await db.setChatWallpaper(chatId, 'none', null, finalUserId, null);
          const resetPayload = {
            chatId: resetSetting?.chatId || chatId,
            originalChatId: chatId,
            wallpaperId: 'none',
            customWallpaperUrl: null,
            customImage: null,
            userId: finalUserId,
            setBy: 'system',
            trialExpired: true
          };
          io.to(chatId).emit('chat_wallpaper_updated', resetPayload);
          if (chatId.includes('_')) {
            const parts = chatId.split('_');
            io.to(`${parts[1]}_${parts[0]}`).emit('chat_wallpaper_updated', resetPayload);
            parts.forEach(uId => {
              io.to(`user_${uId}`).emit('chat_wallpaper_updated', resetPayload);
              io.to(uId).emit('chat_wallpaper_updated', resetPayload);
            });
          }
        }
      }, waitMs);
    }
  });

  // Chat Solid Color Theme Real-Time Synchronization
  socket.on('set_chat_theme', async ({ chatId, themeId, setBy, userId, isTrial, trialExpiresAt }) => {
    const finalUserId = userId || setBy || socket.userId || null;
    let userIsPro = Boolean(socket.userIsPro);
    if (!userIsPro && finalUserId) {
      try {
        const mongoose = require('mongoose');
        const isObjectId = mongoose.Types.ObjectId.isValid(finalUserId);
        const userConditions = [
          { id: String(finalUserId) },
          { username: String(finalUserId) }
        ];
        if (isObjectId) userConditions.push({ _id: finalUserId });
        const u = await User.findOne({ $or: userConditions }).select('isPro proExpiresAt isAdmin').lean();
        if (u && (u.isAdmin || (u.isPro && (!u.proExpiresAt || new Date(u.proExpiresAt) > new Date())))) {
          userIsPro = true;
        }
      } catch (e) {}
    }

    const calculatedTrialExpiresAt = (!userIsPro && (isTrial || trialExpiresAt))
      ? (Number(trialExpiresAt) || (Date.now() + 5 * 60 * 1000))
      : null;

    let setting = null;
    try {
      setting = await db.setChatTheme(chatId, themeId, finalUserId, calculatedTrialExpiresAt);
    } catch (e) {
      console.error('Error saving chat theme to database:', e);
    }

    const payload = {
      chatId: setting?.chatId || chatId,
      originalChatId: chatId,
      themeId: setting?.chatTheme || themeId,
      setBy: finalUserId,
      isTrial: Boolean(calculatedTrialExpiresAt),
      trialExpiresAt: calculatedTrialExpiresAt
    };
    io.to(chatId).emit('chat_theme_updated', payload);
    if (setting?.chatId && setting.chatId !== chatId) {
      io.to(setting.chatId).emit('chat_theme_updated', payload);
    }
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      io.to(`${parts[1]}_${parts[0]}`).emit('chat_theme_updated', payload);
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('chat_theme_updated', payload);
        io.to(uId).emit('chat_theme_updated', payload);
      });
    }

    // Server-side trial auto-expiration timer for 5-minute theme preview
    if (calculatedTrialExpiresAt) {
      const waitMs = Math.max(1000, calculatedTrialExpiresAt - Date.now());
      setTimeout(async () => {
        const curSetting = await db.getChatSetting(chatId);
        if (curSetting && curSetting.chatTheme === themeId) {
          const resetSetting = await db.setChatTheme(chatId, 'midnight_amoled', finalUserId, null);
          const resetPayload = {
            chatId: resetSetting?.chatId || chatId,
            originalChatId: chatId,
            themeId: 'midnight_amoled',
            setBy: 'system',
            trialExpired: true
          };
          io.to(chatId).emit('chat_theme_updated', resetPayload);
          if (chatId.includes('_')) {
            const parts = chatId.split('_');
            io.to(`${parts[1]}_${parts[0]}`).emit('chat_theme_updated', resetPayload);
            parts.forEach(uId => {
              io.to(`user_${uId}`).emit('chat_theme_updated', resetPayload);
              io.to(uId).emit('chat_theme_updated', resetPayload);
            });
          }
        }
      }, waitMs);
    }
  });

  // Stealth Dust Note Dissolve Handler (Permanent Deletion)
  socket.on('dissolve_stealth_dust', async ({ chatId, messageId, messageMongoId, clientTempId }) => {
    try {
      const orConditions = [];
      if (messageId) {
        orConditions.push({ id: String(messageId) });
        orConditions.push({ clientTempId: String(messageId) });
        if (mongoose.Types.ObjectId.isValid(String(messageId))) {
          orConditions.push({ _id: new mongoose.Types.ObjectId(String(messageId)) });
        }
      }
      if (clientTempId) {
        orConditions.push({ id: String(clientTempId) });
        orConditions.push({ clientTempId: String(clientTempId) });
        if (mongoose.Types.ObjectId.isValid(String(clientTempId))) {
          orConditions.push({ _id: new mongoose.Types.ObjectId(String(clientTempId)) });
        }
      }
      if (messageMongoId && mongoose.Types.ObjectId.isValid(String(messageMongoId))) {
        orConditions.push({ _id: new mongoose.Types.ObjectId(String(messageMongoId)) });
      }

      if (orConditions.length > 0) {
        await Message.deleteMany({ $or: orConditions });
      }

      if (chatId) {
        await redis.invalidateChat(chatId).catch(() => {});
        if (chatId.includes('_')) {
          const parts = chatId.split('_');
          const revChatId = [parts[1], parts[0]].join('_');
          await redis.invalidateChat(revChatId).catch(() => {});
          await redis.invalidateChat(parts[0]).catch(() => {});
          await redis.invalidateChat(parts[1]).catch(() => {});
          redis.invalidateRecent(parts[0]).catch(() => {});
          redis.invalidateRecent(parts[1]).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Stealth dust deletion error:', e.message);
    }
    const payload = { chatId, messageId, messageMongoId, clientTempId };
    if (chatId) io.to(chatId).emit('stealth_dust_dissolved', payload);
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      parts.forEach(uId => io.to(`user_${uId}`).emit('stealth_dust_dissolved', payload));
    }
  });

  // Dual-Sided Real-Time Chat Music Track Synchronization
  socket.on('chat_music_changed', ({ chatId, song, senderId }) => {
    const payload = { chatId, song, senderId };
    io.to(chatId).emit('chat_music_updated', payload);
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      const canonical = parts.slice().sort().join('_');
      const reversed = parts.slice().reverse().join('_');
      io.to(canonical).emit('chat_music_updated', payload);
      io.to(reversed).emit('chat_music_updated', payload);
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('chat_music_updated', payload);
        io.to(String(uId)).emit('chat_music_updated', payload);
      });
    }
  });

  // Dual-Sided Real-Time Chat Music Play/Pause/Seek Playback Synchronization
  socket.on('chat_music_action', ({ chatId, action, currentTime, senderId }) => {
    if (!chatId) return;
    const payload = { chatId, action, currentTime, senderId };
    socket.to(chatId).emit('chat_music_action', payload);
    if (chatId.includes('_')) {
      const parts = chatId.split('_');
      const canonical = parts.slice().sort().join('_');
      const reversed = parts.slice().reverse().join('_');
      socket.to(canonical).emit('chat_music_action', payload);
      socket.to(reversed).emit('chat_music_action', payload);
      parts.forEach(uId => {
        if (String(uId) !== String(senderId)) {
          io.to(`user_${uId}`).emit('chat_music_action', payload);
          io.to(String(uId)).emit('chat_music_action', payload);
        }
      });
    }
  });

  // 3D Live Emoji Particle Burst Handler - Dual-Sided Broadcast
  socket.on('trigger_emoji_burst', async ({ chatId, emoji, userId }) => {
    if (!userId || !emoji) return;

    try {
      const u = await User.findOne({
        $or: [
          { id: userId },
          ...(mongoose.Types.ObjectId.isValid(userId) ? [{ _id: userId }] : []),
          { username: userId }
        ]
      });

      if (u) {
        const isPro = Boolean(u.isPro && u.proExpiresAt && new Date(u.proExpiresAt) > new Date());
        if (!isPro) {
          const SPARKS_COST = 5;
          const currentSparks = u.pulseSparks || 0;
          if (currentSparks < SPARKS_COST) {
            socket.emit('message_blocked', {
              chatId,
              reason: `Sparks kam hain! Emoji Rain ke liye 5 Sparks lagte hain. Sparks Wallet se Ad dekh kar free Sparks lein.`
            });
            return;
          }
          u.pulseSparks = currentSparks - SPARKS_COST;
          await u.save();
          socket.emit('sparks_updated', { pulseSparks: u.pulseSparks });
          socket.emit('user_profile_updated', { userId, pulseSparks: u.pulseSparks });
        }
      }
    } catch (e) {
      console.error('Error handling sparks for emoji burst:', e);
    }

    const payload = { chatId, emoji, userId };
    io.to(chatId).emit('emoji_burst_received', payload);
    if (chatId && chatId.includes('_')) {
      const parts = chatId.split('_');
      const canonical = parts.slice().sort().join('_');
      const reversed = parts.slice().reverse().join('_');
      io.to(canonical).emit('emoji_burst_received', payload);
      io.to(reversed).emit('emoji_burst_received', payload);
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('emoji_burst_received', payload);
        io.to(String(uId)).emit('emoji_burst_received', payload);
      });
    }
  });

  // Helper to clear a user's vibe aura across memory, MongoDB, Redis, and all connected clients
  const clearUserAura = async (targetId) => {
    if (!targetId) return;
    const strId = String(targetId);
    userVibeAuras.delete(strId);
    if (socket.userId) userVibeAuras.delete(String(socket.userId));
    if (socket.userMongoId) userVibeAuras.delete(String(socket.userMongoId));
    if (socket.userUsername) userVibeAuras.delete(String(socket.userUsername));
    try {
      const mongoose = require('mongoose');
      const isObjectId = mongoose.Types.ObjectId.isValid(strId);
      const clearConditions = [
        { id: strId },
        { username: strId }
      ];
      if (isObjectId) clearConditions.push({ _id: strId });
      await User.updateOne({ $or: clearConditions }, { $unset: { vibeAura: 1 } });
    } catch (e) {}

    redis.invalidateUser(strId).catch(() => {});
    if (socket.userMongoId) redis.invalidateUser(socket.userMongoId).catch(() => {});
    if (socket.userUsername) redis.invalidateUser(socket.userUsername).catch(() => {});

    io.emit('user_profile_updated', {
      userId: strId,
      vibeAura: null
    });

    io.emit('vibe_aura_updated', {
      userId: strId,
      username: socket.userUsername || '',
      cleared: true,
      mood: '',
      isLowBattery: false,
      batteryLevel: null,
      inGame: '',
      auraType: 'none',
      auraColor: null
    });
  };

  // =========================================================================
  // OPTION 3: PULSE VIBE RADAR & LIVE AURA SYNCHRONIZATION
  // =========================================================================
  socket.on('update_vibe_aura', async (auraData) => {
    if (!auraData || !auraData.userId) return;
    const isCleared = Boolean(
      auraData.cleared ||
      auraData.auraType === 'none' ||
      (!auraData.mood && !auraData.isLowBattery && !auraData.inGame)
    );

    if (isCleared) {
      await clearUserAura(auraData.userId);
      return;
    }

    const hasLowBattery = Boolean(auraData.isLowBattery);
    const resolvedUsername = socket.userUsername || auraData.username || '';

    // Check if user is Pro VIP
    let userIsPro = Boolean(socket.userIsPro);
    try {
      const mongoose = require('mongoose');
      const isObjectId = mongoose.Types.ObjectId.isValid(auraData.userId);
      const userConditions = [
        { id: String(auraData.userId) },
        { username: String(auraData.userId) }
      ];
      if (isObjectId) userConditions.push({ _id: auraData.userId });
      if (socket.userId) userConditions.push({ id: String(socket.userId) });
      if (socket.userMongoId) userConditions.push({ _id: socket.userMongoId });
      if (socket.userUsername) userConditions.push({ username: socket.userUsername });

      const uDoc = await User.findOne({ $or: userConditions }).select('isPro proExpiresAt isAdmin').lean();
      if (uDoc && (uDoc.isAdmin || (uDoc.isPro && (!uDoc.proExpiresAt || new Date(uDoc.proExpiresAt) > new Date())))) {
        userIsPro = true;
      }
    } catch (e) {}

    if (auraData.isPro && !auraData.isTrial) {
      userIsPro = true;
    }

    // VIP auras (dragon_glow, cyber_neon) for non-pro users are 5-min trials!
    // BUT for Pro VIP members (or streak unlocked), it is PERMANENT and NEVER expires!
    const isVipAura = auraData.auraType === 'dragon_glow' || auraData.auraType === 'cyber_neon';
    const isTrial = userIsPro ? Boolean(auraData.isTrial && auraData.trialExpiresAt) : Boolean(auraData.isTrial || auraData.trialExpiresAt || isVipAura);
    const trialExpiresAt = isTrial ? (Number(auraData.trialExpiresAt) || (Date.now() + 5 * 60 * 1000)) : null;

    const clean = {
      userId: auraData.userId,
      username: resolvedUsername,
      mood: (auraData.mood || '').trim(),
      emoji: auraData.emoji || '⚡',
      auraColor: auraData.auraColor || '#a855f7',
      auraType: auraData.auraType || 'neon_pulse',
      isLowBattery: hasLowBattery,
      batteryLevel: hasLowBattery && typeof auraData.batteryLevel === 'number' ? auraData.batteryLevel : null,
      inGame: auraData.inGame || '',
      isTrial: Boolean(isTrial),
      trialExpiresAt: trialExpiresAt,
      updatedAt: new Date().toISOString()
    };
    userVibeAuras.set(String(auraData.userId), clean);
    if (resolvedUsername) userVibeAuras.set(String(resolvedUsername), clean);
    if (socket.userId) userVibeAuras.set(String(socket.userId), clean);
    if (socket.userMongoId) userVibeAuras.set(String(socket.userMongoId), clean);

    try {
      const mongoose = require('mongoose');
      const isObjectId = mongoose.Types.ObjectId.isValid(auraData.userId);
      const updateConditions = [
        { id: String(auraData.userId) },
        { username: String(auraData.userId) }
      ];
      if (isObjectId) updateConditions.push({ _id: auraData.userId });
      await User.updateOne({ $or: updateConditions }, { vibeAura: clean });
    } catch (e) {}

    // Invalidate Redis user profile cache
    redis.invalidateUser(auraData.userId).catch(() => {});
    if (socket.userMongoId) redis.invalidateUser(socket.userMongoId).catch(() => {});
    if (socket.userUsername) redis.invalidateUser(socket.userUsername).catch(() => {});

    io.emit('user_profile_updated', {
      userId: auraData.userId,
      vibeAura: clean
    });

    io.emit('vibe_aura_updated', clean);

    // If trial, schedule exact server-side expiration timer
    if (clean.isTrial && clean.trialExpiresAt) {
      const waitMs = Math.max(1000, clean.trialExpiresAt - Date.now());
      setTimeout(async () => {
        const cur = userVibeAuras.get(String(auraData.userId));
        if (cur && cur.isTrial && cur.trialExpiresAt && Date.now() >= cur.trialExpiresAt - 1000) {
          await clearUserAura(auraData.userId);
        }
      }, waitMs);
    }
  });

  socket.on('get_vibe_auras', () => {
    const now = Date.now();
    for (const [k, v] of userVibeAuras.entries()) {
      if (v && v.isTrial && v.trialExpiresAt && now > Number(v.trialExpiresAt)) {
        userVibeAuras.delete(k);
      }
    }
    socket.emit('vibe_auras_list', Object.fromEntries(userVibeAuras.entries()));
  });

  // =========================================================================
  // OPTION 2: FOG SNAPS (SCRATCH-TO-REVEAL & SCREENSHOT ALERT)
  // =========================================================================
  socket.on('reveal_fog_snap', async ({ messageId, chatId, userId }) => {
    try {
      const mongoose = require('mongoose');
      const query = { $or: [{ id: messageId }] };
      if (mongoose.Types.ObjectId.isValid(messageId)) {
        query.$or.push({ _id: messageId });
      }
      const existing = await Message.findOne(query);
      if (!existing) return;

      const callerId = String(userId || socket.userId || '');
      if (callerId && (String(existing.senderId) === callerId)) {
        return; // Sender viewing their own sent media never triggers reveal broadcast
      }

      await Message.updateOne(query, { fogSnapStatus: 'revealed' });
      if (chatId) {
        io.to(chatId).emit('fog_snap_revealed', { messageId, chatId, revealedBy: callerId });
        if (chatId.includes('_')) {
          chatId.split('_').forEach(uId => io.to(`user_${uId}`).emit('fog_snap_revealed', { messageId, chatId, revealedBy: callerId }));
        }
      }
    } catch (e) {}
  });

  socket.on('burn_fog_snap', async ({ messageId, chatId }) => {
    try {
      const mongoose = require('mongoose');
      const redis = require('./utils/redis');
      const query = { $or: [{ id: messageId }] };
      if (mongoose.Types.ObjectId.isValid(messageId)) {
        query.$or.push({ _id: messageId });
      }
      const existing = await Message.findOne(query);
      if (!existing) return;

      const callerId = String(socket.userId || '');
      if (callerId && (String(existing.senderId) === callerId)) {
        return; // Sender closing or viewing sent dust image must NEVER burn it for recipient!
      }

      await Message.deleteOne(query);
      if (chatId) {
        await redis.invalidateChat(chatId).catch(() => {});
        if (chatId.includes('_')) {
          const parts = chatId.split('_');
          const revChatId = `${parts[1]}_${parts[0]}`;
          await redis.invalidateChat(revChatId).catch(() => {});
          await redis.invalidateChat(parts[0]).catch(() => {});
          await redis.invalidateChat(parts[1]).catch(() => {});
          redis.invalidateRecent(parts[0]).catch(() => {});
          redis.invalidateRecent(parts[1]).catch(() => {});
        }
        io.to(chatId).emit('fog_snap_burned', { messageId, chatId });
        if (chatId.includes('_')) {
          chatId.split('_').forEach(uId => io.to(`user_${uId}`).emit('fog_snap_burned', { messageId, chatId }));
        }
      }
    } catch (e) {}
  });

  socket.on('snap_screenshot_alert', async ({ messageId, chatId, userId, userName }) => {
    const alertData = {
      messageId,
      chatId,
      takenBy: userId,
      userName: userName || 'User',
      timestamp: new Date().toISOString()
    };
    try {
      await Message.updateOne({ id: messageId }, { screenshotAlert: alertData });
    } catch (e) {}
    if (chatId) {
      io.to(chatId).emit('snap_screenshot_alert', alertData);
      if (chatId.includes('_')) {
        chatId.split('_').forEach(uId => io.to(`user_${uId}`).emit('snap_screenshot_alert', alertData));
      }
    }
  });

  // Toggle Disappearing Messages via Socket
  socket.on('toggle_disappearing', async ({ chatId, enabled, userId }) => {
    const setting = await db.setDisappearingMessages(chatId, enabled, userId);
    const sysMsg = {
      id: 'msg_sys_' + Date.now(),
      chatId,
      senderId: 'system',
      receiverId: '',
      isGroup: !chatId.includes('_'),
      type: 'system',
      content: enabled ? '⏱️ Messages in this chat will disappear 24 hours after being sent.' : '⏱️ Disappearing messages was turned off.',
      status: 'sent',
      timestamp: new Date().toISOString()
    };
    await db.saveMessage(sysMsg);
    io.to(chatId).emit('chat_setting_updated', setting);
    io.to(chatId).emit('new_message', sysMsg);
    if (chatId.includes('_')) {
      const parts = chatId.split('_');
      parts.forEach(uId => {
        io.to(`user_${uId}`).emit('chat_setting_updated', setting);
        io.to(`user_${uId}`).emit('new_message', sysMsg);
      });
    }
  });

  // Emoji Reaction - WhatsApp Pure Event-Forwarding Router (Independent of MongoDB retention)
  socket.on('add_reaction', async ({ messageId, chatId, emoji, userId, reactions }) => {
    if (!messageId || !emoji) return;
    let resolvedReactions = (reactions && typeof reactions === 'object') ? reactions : null;
    let canonicalChatId = (chatId && chatId.includes('_')) ? chatId.split('_').sort().join('_') : chatId;
    let isAdded = true;

    try {
      const updatedMsg = await db.toggleReaction(messageId, emoji, userId);
      if (updatedMsg) {
        resolvedReactions = updatedMsg.reactions;
        if (updatedMsg.chatId) canonicalChatId = updatedMsg.chatId;
        const userReactions = updatedMsg.reactions?.[emoji] || [];
        isAdded = userReactions.includes(userId);
      }
    } catch (e) {}

    // Fallback: If message was wiped from MongoDB (WhatsApp delivered/read 0-byte rule),
    // calculate / route reactions in memory so both users receive the reaction in 0ms!
    if (!resolvedReactions) {
      if (!global.memoryReactions) global.memoryReactions = new Map();
      if (!global.memoryReactions.has(messageId)) {
        global.memoryReactions.set(messageId, {});
      }
      const cur = global.memoryReactions.get(messageId);
      const userList = cur[emoji] || [];
      if (userList.includes(userId)) {
        cur[emoji] = userList.filter(id => id !== userId);
        if (cur[emoji].length === 0) delete cur[emoji];
        isAdded = false;
      } else {
        cur[emoji] = [...userList, userId];
        isAdded = true;
      }
      resolvedReactions = { ...cur };
    }

    const payload = {
      messageId,
      chatId: canonicalChatId,
      reactions: resolvedReactions,
      emoji,
      userId,
      isAdded
    };

    const targetRooms = new Set();
    if (chatId) targetRooms.add(chatId);
    if (canonicalChatId) targetRooms.add(canonicalChatId);
    if (canonicalChatId && canonicalChatId.includes('_')) {
      for (const uId of canonicalChatId.split('_')) {
        const uRooms = await resolveUserRooms(uId);
        uRooms.forEach(r => targetRooms.add(r));
        redis.invalidateRecent(uId).catch(() => {});
      }
    }

    targetRooms.forEach(r => io.to(r).emit('reaction_updated', payload));

    // A reaction proves beyond doubt that recipient has SEEN & READ the message!
    if (isAdded) {
      const readPayload = { messageId, chatId: canonicalChatId, status: 'read' };
      const chatReadPayload = { chatId: canonicalChatId, userId, status: 'read' };
      targetRooms.forEach(r => {
        io.to(r).emit('message_read_update', readPayload);
        io.to(r).emit('chat_read_update', chatReadPayload);
      });
    }
  });

  // Real-Time Collaborative Whiteboard
  socket.on('wb_join', ({ chatId }) => {
    socket.join(chatId);
  });

  socket.on('wb_draw', ({ chatId, stroke }) => {
    socket.to(chatId).emit('wb_draw', stroke);
  });

  socket.on('wb_shape', ({ chatId, shape }) => {
    socket.to(chatId).emit('wb_shape', shape);
  });

  socket.on('wb_sticker', ({ chatId, sticker }) => {
    socket.to(chatId).emit('wb_sticker', sticker);
  });

  socket.on('wb_clear', ({ chatId }) => {
    socket.to(chatId).emit('wb_clear');
  });

  socket.on('wb_restore', ({ chatId, boardDataUrl }) => {
    socket.to(chatId).emit('wb_restore', { boardDataUrl });
  });

  socket.on('wb_text', ({ chatId, textItem }) => {
    socket.to(chatId).emit('wb_text', textItem);
  });

  socket.on('wb_text_update', ({ chatId, textItems }) => {
    socket.to(chatId).emit('wb_text_update', textItems);
  });

  socket.on('wb_board_color', ({ chatId, boardColor }) => {
    socket.to(chatId).emit('wb_board_color', { boardColor });
  });

  socket.on('wb_sticker_update', ({ chatId, stickerItems }) => {
    socket.to(chatId).emit('wb_sticker_update', stickerItems);
  });

  socket.on('wb_undo', ({ chatId, boardDataUrl }) => {
    socket.to(chatId).emit('wb_undo', { boardDataUrl });
  });

  // Real-Time Live Arrow Battle Game Socket Handlers
  socket.on('arrow_game_start', (data) => {
    if (data && data.chatId) {
      io.to(data.chatId).emit('arrow_game_start', data);
    }
  });

  socket.on('arrow_game_match_started', (data) => {
    if (data && data.chatId) {
      io.to(data.chatId).emit('arrow_game_match_started', data);
    }
  });

  socket.on('arrow_tap', (data) => {
    if (data && data.chatId) {
      io.to(data.chatId).emit('arrow_tap', data);
    }
  });

  // Real-Time Tic-Tac-Toe Arena Handlers
  const relayTicTacToeEvent = (eventName, data) => {
    if (!data || !data.chatId) return;
    socket.to(data.chatId).emit(eventName, data);
    if (data.chatId.includes('_')) {
      const parts = data.chatId.split('_');
      const canonical = parts.slice().sort().join('_');
      if (canonical !== data.chatId) socket.to(canonical).emit(eventName, data);
      parts.forEach(pId => {
        socket.to(`user_${pId}`).emit(eventName, data);
        socket.to(pId).emit(eventName, data);
      });
    }
  };

  socket.on('tictactoe_join', (data) => relayTicTacToeEvent('tictactoe_join', data));
  socket.on('tictactoe_state', (data) => relayTicTacToeEvent('tictactoe_state', data));
  socket.on('tictactoe_move', (data) => relayTicTacToeEvent('tictactoe_move', data));
  socket.on('tictactoe_reset', (data) => relayTicTacToeEvent('tictactoe_reset', data));

  // Real-Time 1v1 Chess Arena Handlers
  const relayChessEvent = (eventName, data) => {
    if (!data || !data.chatId) return;
    io.to(data.chatId).emit(eventName, data);
    if (data.chatId.includes('::')) {
      const parts = data.chatId.split('::').filter(Boolean);
      parts.forEach(pId => {
        io.to(`user_${pId}`).emit(eventName, data);
        io.to(pId).emit(eventName, data);
      });
    } else if (data.chatId.includes('_')) {
      const parts = data.chatId.split('_').filter(Boolean);
      const canonical = parts.slice().sort().join('_');
      if (canonical !== data.chatId) io.to(canonical).emit(eventName, data);
      parts.forEach(pId => {
        io.to(`user_${pId}`).emit(eventName, data);
        io.to(pId).emit(eventName, data);
      });
    }
    if (data.recipientId) {
      io.to(`user_${data.recipientId}`).emit(eventName, data);
      io.to(data.recipientId).emit(eventName, data);
    }
  };

  socket.on('chess_invite', (data) => {
    if (!data || !data.chatId) return;
    relayChessEvent('chess_invited', data);
    relayChessEvent('chess_invitation', data);
  });

  socket.on('chess_accept', (data) => {
    if (!data || !data.chatId) return;
    const { chatId, inviter, recipient, color } = data;
    const pickWhite = color === 'w' ? inviter : (color === 'b' ? recipient : (Math.random() < 0.5 ? inviter : recipient));
    const pickBlack = pickWhite.id === inviter.id ? recipient : inviter;

    const match = chessMatchManager.createMatch({
      chatId,
      whitePlayer: pickWhite,
      blackPlayer: pickBlack
    });

    relayChessEvent('chess_match_started', { chatId, match });
  });

  socket.on('chess_decline', (data) => {
    if (!data || !data.chatId) return;
    relayChessEvent('chess_declined', data);
  });

  socket.on('chess_move', (data, ack) => {
    if (!data || !data.matchId) {
      if (typeof ack === 'function') ack({ success: false, error: 'INVALID_PAYLOAD' });
      return;
    }
    const userId = socket.authenticatedUserId || socket.userId || data.userId;
    const result = chessMatchManager.applyMove(data.matchId, userId, data.move, data.moveNumber);

    if (result.success) {
      if (typeof ack === 'function') ack({ success: true, move: result.move, san: result.san });
      relayChessEvent('chess_move_applied', {
        matchId: data.matchId,
        chatId: result.match.chatId,
        move: result.move,
        san: result.san,
        fen: result.match.fen,
        turn: result.match.turn,
        moveNumber: result.match.moveNumber,
        status: result.match.status,
        statusReason: result.match.statusReason,
        winner: result.match.winner,
        inCheck: result.match.inCheck,
        history: result.match.history
      });

      if (result.match.status !== 'active' && result.match.status !== 'check') {
        relayChessEvent('chess_game_over', {
          matchId: data.matchId,
          chatId: result.match.chatId,
          status: result.match.status,
          statusReason: result.match.statusReason,
          winner: result.match.winner
        });
      }
    } else {
      if (typeof ack === 'function') ack(result);
    }
  });

  socket.on('chess_resign', (data, ack) => {
    if (!data || !data.matchId) return;
    const userId = socket.authenticatedUserId || socket.userId || data.userId;
    const result = chessMatchManager.resignMatch(data.matchId, userId);
    if (result.success) {
      if (typeof ack === 'function') ack({ success: true });
      relayChessEvent('chess_game_over', {
        matchId: data.matchId,
        chatId: result.match.chatId,
        status: result.match.status,
        statusReason: result.match.statusReason,
        winner: result.match.winner
      });
    } else {
      if (typeof ack === 'function') ack(result);
    }
  });

  socket.on('chess_draw_offer', (data) => {
    if (!data || !data.matchId) return;
    const userId = socket.authenticatedUserId || socket.userId || data.userId;
    const match = chessMatchManager.getMatch(data.matchId);
    if (!match) return;
    chessMatchManager.offerDraw(data.matchId, userId);
    relayChessEvent('chess_draw_offered', { ...data, chatId: match.chatId, userId });
  });

  socket.on('chess_draw_response', (data) => {
    if (!data || !data.matchId) return;
    const userId = socket.authenticatedUserId || socket.userId || data.userId;
    const result = chessMatchManager.respondDraw(data.matchId, userId, data.accepted);
    if (result.success) {
      if (data.accepted) {
        relayChessEvent('chess_game_over', {
          matchId: data.matchId,
          chatId: result.match.chatId,
          status: result.match.status,
          statusReason: result.match.statusReason,
          winner: result.match.winner
        });
      } else {
        relayChessEvent('chess_draw_declined', { matchId: data.matchId, chatId: data.chatId });
      }
    }
  });

  socket.on('chess_rematch', (data) => {
    if (!data || !data.matchId) return;
    const newMatch = chessMatchManager.createRematch(data.matchId);
    if (newMatch) {
      relayChessEvent('chess_match_started', { chatId: newMatch.chatId, match: newMatch });
    }
  });

  socket.on('chess_sync', (data, ack) => {
    if (!data || !data.chatId) {
      if (typeof ack === 'function') ack({ hasActiveMatch: false });
      return;
    }
    const match = chessMatchManager.getMatchByChatId(data.chatId);
    if (typeof ack === 'function') {
      ack({
        hasActiveMatch: Boolean(match && match.status !== 'abandoned'),
        match: match || null
      });
    }
  });

  // Audio/Video Call WebRTC Signaling (1-to-1)
  socket.on('call_user', async ({ userToCall, signalData, from, callerName, callerAvatar, isVideo }) => {
    // Check if target user has blocked caller or caller has blocked target user
    const blockStatus = await db.isUserBlocked(from, userToCall);
    if (blockStatus.isBlocked) {
      socket.emit('call_rejected', {
        reason: blockStatus.bBlockedA
          ? 'Cannot call this contact because you are blocked.'
          : 'You have blocked this contact. Unblock to call.'
      });
      return;
    }

    const payload = { signal: signalData, from, callerName, callerAvatar, isVideo };
    const recipientSocket = onlineUsers.get(userToCall);
    if (recipientSocket) {
      io.to(recipientSocket).emit('incoming_call', payload);
    }
    io.to(`user_${userToCall}`).to(userToCall).emit('incoming_call', payload);

    // Also dispatch background web push so recipient gets ringing notification even if browser/app is backgrounded
    dispatchWebPush(
      userToCall,
      `📞 Incoming ${isVideo ? 'Video' : 'Voice'} Call`,
      `${callerName || 'Someone'} is calling you...`,
      `pc-call-${from}`,
      from,
      null,
      from,
      false,
      callerAvatar || null
    );
  });

  socket.on('answer_call', (data) => {
    const callerSocket = onlineUsers.get(data.to);
    if (callerSocket) {
      io.to(callerSocket).emit('call_accepted', data.signal);
    }
    io.to(`user_${data.to}`).to(data.to).emit('call_accepted', data.signal);
  });

  socket.on('ice_candidate', ({ to, candidate }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('ice_candidate', { candidate });
    }
    io.to(`user_${to}`).to(to).emit('ice_candidate', { candidate });
  });

  socket.on('reject_call', ({ to }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('call_rejected');
    }
    io.to(`user_${to}`).to(to).emit('call_rejected');
  });

  socket.on('end_call', ({ to }) => {
    const targetSocket = onlineUsers.get(to);
    if (targetSocket) {
      io.to(targetSocket).emit('call_ended');
    }
    io.to(`user_${to}`).to(to).emit('call_ended');
  });

  // --- REAL-TIME MULTI-PARTY GROUP CALL SIGNALING ---
  const activeGroupCalls = new Map(); // groupId -> { groupName, isVideo, participants: Map(socketId -> { userId, displayName, avatar, socketId }) }

  socket.on('start_group_call', async ({ groupId, groupName, isVideo, callerId, callerName, callerAvatar, memberIds }) => {
    const callRoomId = `group_call_${groupId}`;
    socket.join(callRoomId);

    const participantInfo = { userId: callerId, displayName: callerName, avatar: callerAvatar, socketId: socket.id };

    if (!activeGroupCalls.has(groupId)) {
      activeGroupCalls.set(groupId, {
        groupId,
        groupName,
        isVideo,
        initiatorId: callerId,
        participants: new Map([[socket.id, participantInfo]])
      });

      // Save Group Call Started message to DB & emit to group chat
      const callMsg = {
        id: Date.now().toString() + '_' + Math.random().toString(36).substring(2, 7),
        chatId: groupId,
        senderId: callerId,
        receiverId: '',
        isGroup: true,
        type: 'call',
        content: isVideo ? 'Group Video Call Started' : 'Group Voice Call Started',
        callData: {
          isVideo,
          status: 'ongoing',
          duration: 0
        },
        status: 'sent',
        timestamp: new Date().toISOString()
      };
      await db.saveMessage(callMsg);
      io.to(groupId).emit('new_message', callMsg);
    } else {
      activeGroupCalls.get(groupId).participants.set(socket.id, participantInfo);
    }

    // Notify all online group members & send web push
    if (Array.isArray(memberIds)) {
      memberIds.forEach(mId => {
        if (mId !== callerId) {
          const mSocketId = onlineUsers.get(mId);
          if (mSocketId) {
            io.to(mSocketId).emit('incoming_group_call', {
              groupId,
              groupName,
              isVideo,
              callerId,
              callerName,
              callerAvatar
            });
          }
          dispatchWebPush(
            mId,
            `📞 Group ${isVideo ? 'Video' : 'Voice'} Call`,
            `${callerName || 'Someone'} started a group call in ${groupName}`,
            `pc-call-${groupId}`,
            groupId,
            null,
            callerId,
            true,
            callerAvatar || null
          );
        }
      });
    }

    socket.emit('group_call_started', {
      groupId,
      groupName,
      isVideo,
      participants: [participantInfo]
    });
  });

  socket.on('join_group_call', ({ groupId, userId, displayName, avatar, isVideo }) => {
    const callRoomId = `group_call_${groupId}`;
    socket.join(callRoomId);

    const participantInfo = { userId, displayName, avatar, socketId: socket.id };
    let groupCall = activeGroupCalls.get(groupId);

    if (!groupCall) {
      groupCall = {
        groupId,
        groupName: 'Group Call',
        isVideo,
        participants: new Map()
      };
      activeGroupCalls.set(groupId, groupCall);
    }

    groupCall.participants.set(socket.id, participantInfo);
    const allParticipants = Array.from(groupCall.participants.values());

    socket.emit('group_call_joined', {
      groupId,
      groupName: groupCall.groupName,
      isVideo: groupCall.isVideo,
      participants: allParticipants
    });

    socket.to(callRoomId).emit('group_call_user_joined', {
      participant: participantInfo,
      participants: allParticipants
    });
  });

  socket.on('group_call_peer_signal', ({ toSocketId, fromSocketId, signal, candidate }) => {
    if (toSocketId) {
      io.to(toSocketId).emit('group_call_peer_signal', {
        fromSocketId,
        signal,
        candidate
      });
    }
  });

  socket.on('leave_group_call', async ({ groupId, userId }) => {
    const callRoomId = `group_call_${groupId}`;
    socket.leave(callRoomId);

    const groupCall = activeGroupCalls.get(groupId);
    if (groupCall) {
      groupCall.participants.delete(socket.id);
      const remaining = Array.from(groupCall.participants.values());

      if (remaining.length === 0) {
        const lastGroupCall = { ...groupCall };
        activeGroupCalls.delete(groupId);

        // Save Group Call Ended message to DB & emit to group chat
        const endedMsg = {
          id: Date.now().toString() + '_' + Math.random().toString(36).substring(2, 7),
          chatId: groupId,
          senderId: userId,
          receiverId: '',
          isGroup: true,
          type: 'call',
          content: lastGroupCall.isVideo ? 'Group Video Call Ended' : 'Group Voice Call Ended',
          callData: {
            isVideo: lastGroupCall.isVideo,
            status: 'completed',
            duration: 0
          },
          status: 'sent',
          timestamp: new Date().toISOString()
        };
        await db.saveMessage(endedMsg);
        io.to(groupId).emit('new_message', endedMsg);
      } else {
        io.to(callRoomId).emit('group_call_user_left', {
          socketId: socket.id,
          userId,
          participants: remaining
        });
      }
    }
  });

  // Real-time Auto-Open Modal Requests (Live Arrow Game, Tic-Tac-Toe, Live Drawboard, Music)
  const broadcastActivityOpen = (event, data) => {
    if (!data || !data.chatId) return;
    io.to(data.chatId).emit(event, data);
    if (data.chatId.includes('_')) {
      const canonical = data.chatId.split('_').sort().join('_');
      if (canonical !== data.chatId) io.to(canonical).emit(event, data);
    }
    if (data.receiverId) {
      io.to(`user_${data.receiverId}`).emit(event, data);
      io.to(data.receiverId).emit(event, data);
    }
  };

  socket.on('request_open_arrow_game', (data) => broadcastActivityOpen('auto_open_arrow_game', data));
  socket.on('request_open_whiteboard', (data) => broadcastActivityOpen('auto_open_whiteboard', data));
  socket.on('request_open_tictactoe', (data) => broadcastActivityOpen('auto_open_tictactoe', data));
  socket.on('request_open_chess', (data) => broadcastActivityOpen('auto_open_chess', data));
  socket.on('request_open_music', (data) => broadcastActivityOpen('auto_open_music', data));

  // Symmetrical two-way close synchronization for live activities
  socket.on('request_close_arrow_game', (data) => broadcastActivityOpen('auto_close_arrow_game', data));
  socket.on('request_close_whiteboard', (data) => broadcastActivityOpen('auto_close_whiteboard', data));
  socket.on('request_close_tictactoe', (data) => broadcastActivityOpen('auto_close_tictactoe', data));
  socket.on('request_close_chess', (data) => broadcastActivityOpen('auto_close_chess', data));

  // =========================================================================
  // REAL-TIME IN-GAME VOICE CHAT (FREE FIRE / DISCORD GAMING MIC & AUDIO)
  // =========================================================================
  const getCanonicalVoiceRoom = (chatId) => {
    if (!chatId) return '';
    const str = String(chatId).trim();
    if (str.toLowerCase().startsWith('couple_')) {
      return str.toUpperCase();
    }
    if (str.includes('_') && str.split('_').length === 2 && !str.startsWith('group_')) {
      return str.split('_').sort().join('_');
    }
    return str;
  };

  socket.on('game_voice_join', ({ chatId, userId, userName, userAvatar }) => {
    if (!chatId || !userId) return;
    const canonicalChatId = getCanonicalVoiceRoom(chatId);
    const room = `game_voice_${canonicalChatId}`;
    socket.join(room);
    if (room !== `game_voice_${chatId}`) {
      socket.join(`game_voice_${chatId}`);
    }
    socket.gameVoiceChatId = canonicalChatId;
    socket.gameVoiceUserId = String(userId);

    // Get any existing peers already in this game voice room
    const roomSet = io.sockets.adapter.rooms.get(room);
    const existingPeerSockets = Array.from(roomSet || []).filter(sId => sId !== socket.id);

    // Inform existing room peers that a new player joined
    socket.to(room).to(`game_voice_${chatId}`).emit('game_voice_peer_joined', {
      userId: String(userId),
      userName,
      userAvatar,
      socketId: socket.id
    });

    // Inform the joining player about existing peers in the room
    if (existingPeerSockets.length > 0) {
      const existingPeers = existingPeerSockets.map(sId => {
        const peerSock = io.sockets.sockets.get(sId);
        return {
          socketId: sId,
          userId: peerSock?.gameVoiceUserId || ''
        };
      }).filter(p => Boolean(p.userId));

      socket.emit('game_voice_room_users', { peers: existingPeers });
    }
  });

  socket.on('game_voice_signal', ({ chatId, toUserId, fromUserId, signal, type, toSocketId }) => {
    if (!chatId) return;
    const canonical = getCanonicalVoiceRoom(chatId);
    const payload = {
      fromUserId: String(fromUserId || socket.gameVoiceUserId || ''),
      fromSocketId: socket.id,
      signal,
      type
    };

    // Always broadcast to the room so all peers in this voice room receive it
    socket.to(`game_voice_${canonical}`).to(`game_voice_${chatId}`).emit('game_voice_signal', payload);

    if (toSocketId && io.sockets.sockets.has(toSocketId)) {
      io.to(toSocketId).emit('game_voice_signal', payload);
    }
    if (toUserId && toUserId !== 'couple' && toUserId !== 'null' && toUserId !== 'undefined') {
      io.to(`user_${toUserId}`).to(String(toUserId)).emit('game_voice_signal', payload);
    }
  });

  socket.on('game_voice_state', ({ chatId, userId, isMuted, isDeafened }) => {
    if (!chatId) return;
    const canonical = getCanonicalVoiceRoom(chatId);
    const room = `game_voice_${canonical}`;
    socket.to(room).to(`game_voice_${chatId}`).emit('game_voice_state_changed', {
      userId,
      isMuted,
      isDeafened
    });
  });

  socket.on('game_voice_leave', ({ chatId, userId }) => {
    if (!chatId) return;
    const canonical = getCanonicalVoiceRoom(chatId);
    const room = `game_voice_${canonical}`;
    socket.leave(room);
    socket.leave(`game_voice_${chatId}`);
    socket.to(room).to(`game_voice_${chatId}`).emit('game_voice_peer_left', { userId });
  });

  // =========================================================================
  // PERSISTENT IN-MEMORY COUPLE LOBBY PAIRING (ZERO DATABASE STORAGE)
  // Pair once in the Couple tab, then seamlessly launch any game together!
  // =========================================================================
  socket.on('couple_lobby_create', ({ roomCode, user: userInfo }, callback) => {
    try {
      let code = normalizeCoupleCode(roomCode);
      const myId = String(userInfo?.id || socket.userId || `host_${socket.id}`);

      const genFreshCode = () => {
        let candidate = '';
        do {
          candidate = `LOVE-${Math.floor(1000 + Math.random() * 9000)}`;
        } while (ephemeralCoupleLobbies.has(candidate));
        return candidate;
      };

      if (!code) {
        code = genFreshCode();
      } else {
        const collision = ephemeralCoupleLobbies.get(code);
        if (
          collision &&
          collision.host &&
          collision.host.id !== myId &&
          collision.host.socketId !== socket.id &&
          io.sockets.sockets.get(collision.host.socketId)?.connected
        ) {
          code = genFreshCode();
        }
      }

      // If this socket was previously hosting a different lobby, leave old one cleanly
      if (socket.coupleLobbyCode && socket.coupleLobbyCode !== code) {
        const prevCode = socket.coupleLobbyCode;
        socket.leave(`couple_lobby_${prevCode}`);
        if (socket.coupleLobbyRole === 'host') {
          const prevLobby = ephemeralCoupleLobbies.get(prevCode);
          if (prevLobby && prevLobby.host?.socketId === socket.id) {
            io.to(`couple_lobby_${prevCode}`).emit('couple_lobby_partner_disconnected', { role: 'host' });
            ephemeralCoupleLobbies.delete(prevCode);
          }
        }
      }

      const existing = ephemeralCoupleLobbies.get(code);
      const lobbyData = {
        roomCode: code,
        host: {
          id: myId,
          name: userInfo?.name || userInfo?.displayName || userInfo?.username || 'Partner 1',
          avatar: userInfo?.avatar || '',
          color: userInfo?.color || '#38bdf8',
          socketId: socket.id
        },
        partner: existing?.partner && io.sockets.sockets.get(existing.partner.socketId)?.connected ? existing.partner : null,
        activeGame: existing?.activeGame || null,
        createdAt: existing?.createdAt || Date.now()
      };

      ephemeralCoupleLobbies.set(code, lobbyData);
      socket.coupleLobbyCode = code;
      socket.coupleLobbyRole = 'host';
      socket.join(`couple_lobby_${code}`);

      const res = { success: true, roomCode: code, lobby: lobbyData, role: 'host' };
      if (typeof callback === 'function') callback(res);

      if (lobbyData.partner) {
        io.to(`couple_lobby_${code}`).emit('couple_lobby_paired', {
          roomCode: code,
          host: lobbyData.host,
          partner: lobbyData.partner,
          activeGame: lobbyData.activeGame
        });
      }
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, message: e.message });
    }
  });

  socket.on('couple_lobby_join', ({ roomCode, user: userInfo }, callback) => {
    try {
      const code = normalizeCoupleCode(roomCode);
      if (!code || code.length < 4) {
        if (typeof callback === 'function') callback({ success: false, message: 'Please enter a valid Couple Code.' });
        return;
      }

      const lobby = ephemeralCoupleLobbies.get(code);
      if (!lobby || !lobby.host) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Couple room not found! Ask your partner to open their Couple tab and share their live code.' });
        }
        return;
      }

      const hostSocketAlive = io.sockets.sockets.get(lobby.host.socketId)?.connected;
      if (!hostSocketAlive) {
        ephemeralCoupleLobbies.delete(code);
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Partner is offline or closed their Couple tab. Ask them for their new code.' });
        }
        return;
      }

      if (lobby.host.socketId === socket.id) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'That is your own code! Enter your partner’s code to pair.' });
        }
        return;
      }

      const myId = String(userInfo?.id || socket.userId || `partner_${socket.id}`);
      if (
        lobby.partner &&
        lobby.partner.socketId !== socket.id &&
        lobby.partner.id !== myId &&
        io.sockets.sockets.get(lobby.partner.socketId)?.connected
      ) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'This couple room is already paired with another partner.' });
        }
        return;
      }

      // Leave previous lobby if partner was in one
      if (socket.coupleLobbyCode && socket.coupleLobbyCode !== code) {
        const oldCode = socket.coupleLobbyCode;
        socket.leave(`couple_lobby_${oldCode}`);
        const oldLobby = ephemeralCoupleLobbies.get(oldCode);
        if (oldLobby) {
          if (oldLobby.host?.socketId === socket.id) {
            io.to(`couple_lobby_${oldCode}`).emit('couple_lobby_partner_disconnected', { role: 'host' });
            ephemeralCoupleLobbies.delete(oldCode);
          } else if (oldLobby.partner?.socketId === socket.id) {
            oldLobby.partner = null;
            oldLobby.activeGame = null;
            io.to(`couple_lobby_${oldCode}`).emit('couple_lobby_partner_disconnected', { role: 'partner' });
          }
        }
      }

      lobby.partner = {
        id: myId,
        name: userInfo?.name || userInfo?.displayName || userInfo?.username || 'Partner 2',
        avatar: userInfo?.avatar || '',
        color: userInfo?.color || '#ec4899',
        socketId: socket.id
      };

      socket.coupleLobbyCode = code;
      socket.coupleLobbyRole = 'partner';
      socket.join(`couple_lobby_${code}`);

      const res = { success: true, roomCode: code, lobby, role: 'partner' };
      if (typeof callback === 'function') callback(res);

      io.to(`couple_lobby_${code}`).emit('couple_lobby_paired', {
        roomCode: code,
        host: lobby.host,
        partner: lobby.partner,
        activeGame: lobby.activeGame
      });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, message: e.message });
    }
  });

  socket.on('couple_lobby_launch_game', ({ roomCode, gameId }, callback) => {
    try {
      const code = normalizeCoupleCode(roomCode);
      const lobby = ephemeralCoupleLobbies.get(code);
      if (!lobby || !lobby.host || !lobby.partner) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Connect with your partner first before launching a game!' });
        }
        return;
      }

      const hostAlive = io.sockets.sockets.get(lobby.host.socketId)?.connected;
      const partnerAlive = io.sockets.sockets.get(lobby.partner.socketId)?.connected;
      if (!hostAlive || !partnerAlive) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Partner disconnected. Reconnect in the Couple tab first.' });
        }
        return;
      }

      let gameRoomCode = `${code}-${String(gameId || 'island').toUpperCase()}`;
      if (gameId === 'watch') {
        const digits = code.replace(/^LOVE-/, '');
        gameRoomCode = `WATCH-${digits}`;
      }

      lobby.activeGame = {
        gameId,
        gameRoomCode,
        startedBy: socket.coupleLobbyRole || 'host',
        startedAt: Date.now()
      };

      const payload = {
        roomCode: code,
        gameId,
        gameRoomCode,
        host: lobby.host,
        partner: lobby.partner
      };

      io.to(`couple_lobby_${code}`).emit('couple_lobby_game_started', payload);
      if (typeof callback === 'function') callback({ success: true, ...payload });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, message: e.message });
    }
  });

  socket.on('couple_lobby_end_game', ({ roomCode }) => {
    if (!roomCode) return;
    const code = normalizeCoupleCode(roomCode);
    const lobby = ephemeralCoupleLobbies.get(code);
    if (lobby) {
      lobby.activeGame = null;
    }
  });

  socket.on('couple_lobby_leave', ({ roomCode }) => {
    const code = normalizeCoupleCode(roomCode || socket.coupleLobbyCode);
    if (!code) return;
    socket.leave(`couple_lobby_${code}`);
    const lobby = ephemeralCoupleLobbies.get(code);
    if (lobby) {
      if (lobby.partner?.socketId === socket.id) {
        lobby.partner = null;
        lobby.activeGame = null;
        io.to(`couple_lobby_${code}`).emit('couple_lobby_partner_disconnected', { role: 'partner' });
      } else if (lobby.host?.socketId === socket.id) {
        io.to(`couple_lobby_${code}`).emit('couple_lobby_partner_disconnected', { role: 'host' });
        ephemeralCoupleLobbies.delete(code);
      }
    }
    if (socket.coupleLobbyCode === code) {
      socket.coupleLobbyCode = null;
      socket.coupleLobbyRole = null;
    }
  });

  // =========================================================================
  // EPHEMERAL COUPLE ADVENTURE GAMES (100% IN-MEMORY, ZERO DATABASE STORAGE)
  // =========================================================================
  socket.on('couple_room_create', ({ roomCode, gameType = 'island3d', user: userInfo }, callback) => {
    try {
      const code = String(roomCode || Math.floor(100000 + Math.random() * 900000)).trim().toUpperCase();
      const existing = ephemeralCoupleRooms.get(code);

      const roomData = {
        roomCode: code,
        gameType,
        host: {
          id: String(userInfo?.id || socket.userId || 'host'),
          name: userInfo?.name || userInfo?.displayName || userInfo?.username || 'Partner 1',
          avatar: userInfo?.avatar || '',
          color: userInfo?.color || '#38bdf8',
          socketId: socket.id
        },
        partner: existing ? existing.partner : null,
        state: existing ? existing.state : {
          crystalsCollected: 0,
          dualPadsActive: false,
          bridgeUnlocked: false,
          currentQuestionIdx: 0,
          questStep: 1
        },
        createdAt: Date.now()
      };

      ephemeralCoupleRooms.set(code, roomData);
      socket.coupleRoomCode = code;
      socket.coupleRole = 'host';
      socket.join(`couple_room_${code}`);

      const res = { success: true, roomCode: code, roomData, role: 'host' };
      if (typeof callback === 'function') callback(res);
      socket.emit('couple_room_created', res);

      // If partner was already waiting in room, emit ready
      if (roomData.partner) {
        io.to(`couple_room_${code}`).emit('couple_room_ready', {
          roomCode: code,
          gameType: roomData.gameType,
          host: roomData.host,
          partner: roomData.partner,
          state: roomData.state
        });
      }
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, message: e.message });
    }
  });

  socket.on('couple_room_join', ({ roomCode, user: userInfo }, callback) => {
    try {
      const code = String(roomCode || '').trim().toUpperCase();
      let roomData = ephemeralCoupleRooms.get(code);
      
      const myId = String(userInfo?.id || socket.userId || 'partner');

      if (!roomData) {
        // If room does not exist yet (e.g. partner entered code first), create placeholder room
        roomData = {
          roomCode: code,
          gameType: 'island3d',
          host: null,
          partner: {
            id: myId,
            name: userInfo?.name || userInfo?.displayName || userInfo?.username || 'Partner 2',
            avatar: userInfo?.avatar || '',
            color: userInfo?.color || '#ec4899',
            socketId: socket.id
          },
          state: {
            crystalsCollected: 0,
            dualPadsActive: false,
            bridgeUnlocked: false,
            currentQuestionIdx: 0,
            questStep: 1
          },
          createdAt: Date.now()
        };
        ephemeralCoupleRooms.set(code, roomData);
        socket.coupleRoomCode = code;
        socket.coupleRole = 'partner';
        socket.join(`couple_room_${code}`);
        const res = { success: true, roomCode: code, roomData, role: 'partner', waitingForHost: true };
        if (typeof callback === 'function') callback(res);
        return;
      }

      if (roomData.host && (roomData.host.socketId === socket.id || (roomData.host.id === myId && !io.sockets.sockets.get(roomData.host.socketId)?.connected))) {
        roomData.host.socketId = socket.id;
        socket.coupleRoomCode = code;
        socket.coupleRole = 'host';
        socket.join(`couple_room_${code}`);
        if (typeof callback === 'function') callback({ success: true, roomCode: code, roomData, role: 'host' });
        return;
      }

      roomData.partner = {
        id: myId,
        name: userInfo?.name || userInfo?.displayName || userInfo?.username || 'Partner 2',
        avatar: userInfo?.avatar || '',
        color: userInfo?.color || '#ec4899',
        socketId: socket.id
      };

      socket.coupleRoomCode = code;
      socket.coupleRole = 'partner';
      socket.join(`couple_room_${code}`);

      const response = { success: true, roomCode: code, roomData, role: 'partner' };
      if (typeof callback === 'function') callback(response);

      // Notify all players in room that couple session is ready
      io.to(`couple_room_${code}`).emit('couple_room_ready', {
        roomCode: code,
        gameType: roomData.gameType,
        host: roomData.host,
        partner: roomData.partner,
        state: roomData.state
      });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, message: e.message });
    }
  });

  socket.on('couple_player_sync', ({ roomCode, playerState }) => {
    if (!roomCode) return;
    const code = String(roomCode).trim().toUpperCase();
    socket.to(`couple_room_${code}`).emit('couple_player_updated', {
      senderRole: socket.coupleRole,
      playerState
    });
  });

  socket.on('couple_action_sync', ({ roomCode, actionType, payload }) => {
    if (!roomCode) return;
    const code = String(roomCode).trim().toUpperCase();
    const roomData = ephemeralCoupleRooms.get(code);
    if (roomData && roomData.state && payload && payload.updateState) {
      Object.assign(roomData.state, payload.updateState);
    }
    socket.to(`couple_room_${code}`).emit('couple_action_received', {
      senderRole: socket.coupleRole,
      actionType,
      payload
    });
  });

  socket.on('couple_room_leave', ({ roomCode }) => {
    if (!roomCode) return;
    const code = String(roomCode).trim().toUpperCase();
    socket.leave(`couple_room_${code}`);
    socket.to(`couple_room_${code}`).emit('couple_partner_left', { role: socket.coupleRole });
    if (socket.coupleRoomCode === code) {
      socket.coupleRoomCode = null;
      socket.coupleRole = null;
    }
    const roomSet = io.sockets.adapter.rooms.get(`couple_room_${code}`);
    if (!roomSet || roomSet.size === 0) {
      ephemeralCoupleRooms.delete(code);
    }
  });

  // =========================================================================
  // SHARED MULTIPLAYER ISLAND WORLD (ALL EXPLORERS VISIBLE IN REAL TIME)
  // =========================================================================
  socket.on('island_world_join', ({ user, roomCode, role }) => {
    try {
      socket.join('couple_island_world');
      socket.islandUser = {
        socketId: socket.id,
        userId: String(user?.id || user?._id || socket.userId || socket.id),
        name: String(user?.name || user?.displayName || user?.username || 'Explorer').slice(0, 30),
        avatar: user?.avatar || '',
        roomCode: String(roomCode || '').trim().toUpperCase(),
        role: role || 'host',
        x: role === 'partner' ? 2 : -2,
        y: 3.0,
        z: 0,
        rot: 0,
        isMoving: false,
        lastSeen: Date.now()
      };
      activeIslandExplorers.set(socket.id, socket.islandUser);

      // Return all currently active players on the island
      const currentPlayers = Array.from(activeIslandExplorers.values()).filter(p => p.socketId !== socket.id);
      socket.emit('island_world_players', currentPlayers);

      // Broadcast new player arrival to all other players on the island
      socket.to('couple_island_world').emit('island_player_joined', socket.islandUser);
    } catch (e) {
      console.warn('island_world_join error:', e.message);
    }
  });

  socket.on('island_player_sync', ({ playerState }) => {
    if (!socket.islandUser || !playerState) return;
    socket.islandUser.x = playerState.x;
    socket.islandUser.y = playerState.y;
    socket.islandUser.z = playerState.z;
    socket.islandUser.rot = playerState.rot;
    socket.islandUser.isMoving = playerState.isMoving;
    socket.islandUser.lastSeen = Date.now();

    // Broadcast 3D position to everyone on the island
    socket.to('couple_island_world').emit('island_player_moved', {
      socketId: socket.id,
      userId: socket.islandUser.userId,
      roomCode: socket.islandUser.roomCode,
      playerState
    });
  });

  socket.on('island_world_leave', () => {
    if (activeIslandExplorers.has(socket.id)) {
      activeIslandExplorers.delete(socket.id);
      socket.leave('couple_island_world');
      socket.to('couple_island_world').emit('island_player_left', {
        socketId: socket.id,
        userId: socket.islandUser?.userId
      });
      socket.islandUser = null;
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    if (activeIslandExplorers.has(socket.id)) {
      activeIslandExplorers.delete(socket.id);
      socket.to('couple_island_world').emit('island_player_left', {
        socketId: socket.id,
        userId: socket.islandUser?.userId
      });
      socket.islandUser = null;
    }
    if (socket.coupleLobbyCode) {
      const lCode = socket.coupleLobbyCode;
      const lobby = ephemeralCoupleLobbies.get(lCode);
      if (lobby) {
        if (lobby.partner?.socketId === socket.id) {
          lobby.partner = null;
          lobby.activeGame = null;
          io.to(`couple_lobby_${lCode}`).emit('couple_lobby_partner_disconnected', { role: 'partner' });
        } else if (lobby.host?.socketId === socket.id) {
          io.to(`couple_lobby_${lCode}`).emit('couple_lobby_partner_disconnected', { role: 'host' });
          ephemeralCoupleLobbies.delete(lCode);
        }
      }
      socket.coupleLobbyCode = null;
      socket.coupleLobbyRole = null;
    }
    if (socket.coupleRoomCode) {
      const code = socket.coupleRoomCode;
      io.to(`couple_room_${code}`).emit('couple_partner_left', { role: socket.coupleRole });
      const roomSet = io.sockets.adapter.rooms.get(`couple_room_${code}`);
      if (!roomSet || roomSet.size === 0) {
        ephemeralCoupleRooms.delete(code);
      }
    }
    if (socket.gameVoiceChatId && socket.gameVoiceUserId) {
      io.to(`game_voice_${socket.gameVoiceChatId}`).emit('game_voice_peer_left', { userId: socket.gameVoiceUserId });
    }
    const toDelete = Array.from(new Set([socket.userId, socket.userCustomId, socket.userMongoId, socket.userUsername].filter(Boolean)));
    toDelete.forEach(id => {
      const isFullyOffline = unregisterUserSocket(String(id), socket.id);
      if (isFullyOffline) {
        invalidateUserRoomsCache(id);
        if (!hiddenOnlineUsers.has(String(id))) {
          io.emit('user_status', { userId: String(id), status: 'offline', lastSeen: new Date().toISOString() });
        }
      }
    });
    io.emit('online_users_list', getPublicOnlineUsers());
    console.log('⚡ Socket Disconnected:', socket.id);
  });
});

mongoose.connect(config.MONGO_URI)
  .then(async () => {
    console.log('✅ Connected to MongoDB');
    try {
      const VapidKey = require('./models/VapidKey');
      await webpush.syncWithMongo(VapidKey);
    } catch (e) {
      console.warn('VapidKey sync warning:', e.message);
    }

    // Hydrate userVibeAuras from MongoDB on startup so active vibes survive server restarts
    try {
      const { hydrateUserVibeAuras } = require('./utils/vibeHydration');
      await hydrateUserVibeAuras(User, userVibeAuras);
      console.log(`[VibeRadar] Hydrated ${userVibeAuras.size} user vibe auras from DB`);

      // Server-wide background sweeper every 5 seconds for aura trial expiration
      setInterval(async () => {
        const curTime = Date.now();
        const expiredUserIds = new Set();
        for (const [k, val] of userVibeAuras.entries()) {
          if (val && val.isTrial && val.trialExpiresAt && curTime >= Number(val.trialExpiresAt)) {
            expiredUserIds.add(String(val.userId || k));
          }
        }
        for (const uid of expiredUserIds) {
          userVibeAuras.delete(uid);
          try {
            const isObjectId = mongoose.Types.ObjectId.isValid(uid);
            await User.updateOne({
              $or: [
                { id: uid },
                { username: uid },
                ...(isObjectId ? [{ _id: uid }] : [])
              ]
            }, { $unset: { vibeAura: 1 } });
          } catch (e) {}
          redis.invalidateUser(uid).catch(() => {});
          io.emit('user_profile_updated', { userId: uid, vibeAura: null });
          io.emit('vibe_aura_updated', {
            userId: uid,
            cleared: true,
            mood: '',
            isLowBattery: false,
            batteryLevel: null,
            inGame: '',
            auraType: 'none',
            auraColor: null
          });
        }
      }, 5000);
    } catch (vhErr) {
      console.warn('[VibeRadar] Vibe hydration warning:', vhErr.message);
    }
    server.listen(config.PORT, () => {
      console.log(`🚀 PulseChat Backend running on port ${config.PORT}`);

      // keep-alive ping
      const renderUrl = process.env.RENDER_EXTERNAL_URL || process.env.SELF_PING_URL || 'https://pulsechat-api-v2.onrender.com';
      if (renderUrl) {
        console.log(`Keep-Alive activated for: ${renderUrl}`);
        setInterval(() => {
          try {
            const https = renderUrl.startsWith('https') ? require('https') : require('http');
            https.get(`${renderUrl}/api/health`, (res) => {
            }).on('error', (err) => {
              console.warn('Keep-alive ping error:', err.message);
            });
          } catch (pingErr) {}
        }, 10 * 60 * 1000);
      }

      // WhatsApp Post Office auto-cleanup: 7-day max queue protection
      const AUTO_CLEANUP_INTERVAL = 6 * 60 * 60 * 1000;
      setTimeout(async () => {
        try {
          console.log('Running 7-day Post Office queue cleanup (WhatsApp-style DB protection)...');
          await db.runAutoCleanupJob(7);
        } catch (e) {
          console.warn('Auto-cleanup startup error:', e.message);
        }
      }, 60 * 1000);

      setInterval(async () => {
        try {
          console.log('Running periodic 7-day Post Office queue cleanup...');
          await db.runAutoCleanupJob(7);
        } catch (e) {
          console.warn('Auto-cleanup interval error:', e.message);
        }
      }, AUTO_CLEANUP_INTERVAL);
    });
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err);
  });
