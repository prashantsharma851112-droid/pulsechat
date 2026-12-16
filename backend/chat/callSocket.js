/**
 * 1-to-1 and Multi-Party Group WebRTC Call Signaling
 * Shared module-level activeGroupCalls Map ensures all connected sockets
 * share consistent group call participant state.
 */

const activeGroupCalls = new Map(); // groupId -> { groupId, groupName, isVideo, initiatorId, participants: Map(socketId -> participantInfo) }

function registerCallSocket(io, socket, { db, onlineUsers, dispatchWebPush }) {
  // Audio/Video Call WebRTC Signaling (1-to-1)
  socket.on('call_user', async ({ userToCall, signalData, from, callerName, callerAvatar, isVideo }) => {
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

    if (Array.isArray(memberIds)) {
      memberIds.forEach((mId) => {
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
}

function cleanupCallDisconnect(io, socket) {
  for (const [groupId, groupCall] of activeGroupCalls.entries()) {
    if (!groupCall.participants.has(socket.id)) continue;
    const removed = groupCall.participants.get(socket.id);
    groupCall.participants.delete(socket.id);
    const remaining = Array.from(groupCall.participants.values());
    if (remaining.length === 0) {
      activeGroupCalls.delete(groupId);
    } else {
      io.to(`group_call_${groupId}`).emit('group_call_user_left', {
        socketId: socket.id,
        userId: removed?.userId || socket.userId,
        participants: remaining
      });
    }
  }
}

module.exports = {
  registerCallSocket,
  cleanupCallDisconnect
};
