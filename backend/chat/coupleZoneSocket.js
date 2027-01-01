/**
 * Ephemeral Real-Time Couple Lobbies, Couple Adventure Rooms & Shared 3D Island World
 * 100% in-memory state with zero database storage.
 */

const ephemeralCoupleRooms = new Map();
const ephemeralCoupleLobbies = new Map();
const activeIslandExplorers = new Map();

function normalizeCoupleCode(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^\d{4,6}$/.test(clean)) return `LOVE-${clean}`;
  if (/^LOVE[\s_-]*(\d{4,6})$/.test(clean)) return clean.replace(/^LOVE[\s_-]*/, 'LOVE-');
  return clean;
}

const coupleGcTimer = setInterval(() => {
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
if (typeof coupleGcTimer.unref === 'function') coupleGcTimer.unref();

function registerCoupleZoneSocket(io, socket) {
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
          gender: userInfo?.gender || '',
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
        gender: userInfo?.gender || '',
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
          gender: userInfo?.gender || '',
          color: userInfo?.color || '#38bdf8',
          socketId: socket.id
        },
        partner: existing ? existing.partner : null,
          state: existing ? existing.state : {
          crystalsCollected: 0,
          dualPadsActive: false,
          bridgeUnlocked: false,
          currentQuestionIdx: 0,
          questStep: 1,
          isHoldingHands: false,
          carryState: { active: false, carrierRole: '' },
          boatState: null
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
        roomData = {
          roomCode: code,
          gameType: 'island3d',
          host: null,
          partner: {
            id: myId,
            name: userInfo?.name || userInfo?.displayName || userInfo?.username || 'Partner 2',
            avatar: userInfo?.avatar || '',
            gender: userInfo?.gender || '',
            color: userInfo?.color || '#ec4899',
            socketId: socket.id
          },
            state: {
              crystalsCollected: 0,
              dualPadsActive: false,
              bridgeUnlocked: false,
              currentQuestionIdx: 0,
              questStep: 1,
              isHoldingHands: false,
              carryState: { active: false, carrierRole: '' },
              boatState: null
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
        gender: userInfo?.gender || '',
        color: userInfo?.color || '#ec4899',
        socketId: socket.id
      };

      socket.coupleRoomCode = code;
      socket.coupleRole = 'partner';
      socket.join(`couple_room_${code}`);

      const response = { success: true, roomCode: code, roomData, role: 'partner' };
      if (typeof callback === 'function') callback(response);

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
    const roomData = ephemeralCoupleRooms.get(code);
    if (roomData && roomData.state && playerState && playerState.boat) {
      roomData.state.boatState = playerState.boat;
    }
    socket.to(`couple_room_${code}`).emit('couple_player_updated', {
      senderRole: socket.coupleRole,
      playerState
    });
  });

  socket.on('couple_action_sync', ({ roomCode, actionType, payload }) => {
    if (!roomCode) return;
    const code = String(roomCode).trim().toUpperCase();
    const roomData = ephemeralCoupleRooms.get(code);
    if (roomData && roomData.state) {
      if (payload && payload.updateState) {
        Object.assign(roomData.state, payload.updateState);
      }
      if (actionType === 'hold_hands') {
        roomData.state.isHoldingHands = Boolean(payload?.active);
      } else if (actionType === 'carry_partner') {
        roomData.state.carryState = {
          active: Boolean(payload?.active),
          carrierRole: payload?.active ? (payload.carrierRole || '') : ''
        };
        if (payload?.active) roomData.state.isHoldingHands = false;
      } else if (actionType === 'boat_sync' && payload) {
        if (typeof payload.x === 'number') {
          roomData.state.boatState = { x: payload.x, z: payload.z, rot: payload.rot };
        }
        if (payload.inBoat !== undefined) {
          if (socket.coupleRole === 'host') roomData.state.hostInBoat = Boolean(payload.inBoat);
          else roomData.state.partnerInBoat = Boolean(payload.inBoat);
        }
      }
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
    const roomData = ephemeralCoupleRooms.get(code);
    if (roomData && roomData.state) {
      roomData.state.isHoldingHands = false;
      roomData.state.carryState = { active: false, carrierRole: '' };
      if (socket.coupleRole === 'host') roomData.state.hostInBoat = false;
      else roomData.state.partnerInBoat = false;
    }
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

  socket.on('island_world_join', ({ user, roomCode, role }) => {
    try {
      socket.join('couple_island_world');
      socket.islandUser = {
        socketId: socket.id,
        userId: String(user?.id || user?._id || socket.userId || socket.id),
        name: String(user?.name || user?.displayName || user?.username || 'Explorer').slice(0, 30),
        avatar: user?.avatar || '',
        gender: user?.gender || '',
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

      const currentPlayers = Array.from(activeIslandExplorers.values()).filter((p) => p.socketId !== socket.id);
      socket.emit('island_world_players', currentPlayers);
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
}

function cleanupCoupleZoneDisconnect(io, socket) {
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
}

module.exports = {
  registerCoupleZoneSocket,
  cleanupCoupleZoneDisconnect
};
