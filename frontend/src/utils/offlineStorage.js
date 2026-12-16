import { saveMessagesToLocalDb, getMessagesFromLocalDb, deleteMessagesFromLocalDb, updateMessageInLocalDb, clearChatFromLocalDb, cleanOldMessagesFromLocalDb, parseChatParticipants, getCanonicalChatId } from './localDatabase';

const STORAGE_KEYS = {
  USER: 'pulsechat_user',
  TOKEN: 'pulsechat_token',
  RECENT_PREFIX: 'pulsechat_recent_',
  GROUPS_PREFIX: 'pulsechat_groups_',
  MESSAGES_PREFIX: 'pulsechat_msgs_',
  OUTBOX_PREFIX: 'pulsechat_outbox_',
  ALL_USERS_PREFIX: 'pulsechat_allusers_',
  FRIENDS_PREFIX: 'pulsechat_friends_'
};

// json parse wrapper
function safeParse(str, fallback = null) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

// user cache
export function getCachedUser() {
  if (typeof window === 'undefined') return null;
  return safeParse(localStorage.getItem(STORAGE_KEYS.USER), null);
}

export function setCachedUser(user) {
  if (typeof window === 'undefined') return;
  if (!user) {
    localStorage.removeItem(STORAGE_KEYS.USER);
  } else {
    try {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    } catch (e) {
      console.warn('LocalStorage error setting user', e);
    }
  }
}

// recent chats
export function getCachedRecentChats(userId) {
  if (typeof window === 'undefined' || !userId) return [];
  const userObj = getCachedUser();
  const isSameUser = Boolean(userObj && (
    String(userObj.id) === String(userId) ||
    String(userObj._id) === String(userId) ||
    String(userObj.username) === String(userId)
  ));
  const keysToCheck = Array.from(new Set([
    String(userId),
    isSameUser ? userObj?.id : null,
    isSameUser ? (userObj?._id ? String(userObj._id) : null) : null
  ].filter(Boolean)));

  let raw = [];
  for (const k of keysToCheck) {
    const candidate = safeParse(localStorage.getItem(`${STORAGE_KEYS.RECENT_PREFIX}${k}`), []);
    if (Array.isArray(candidate) && candidate.length > raw.length) {
      raw = candidate;
    }
  }

  if (!Array.isArray(raw)) return [];
  const myVariants = new Set(keysToCheck);
  const healed = raw.map(c => {
    if (!c) return null;
    let effectiveId = c.id;
    if (!effectiveId || effectiveId === 'user' || effectiveId === 'undefined' || effectiveId === 'null') {
      const candChatId = c.chatId || (c.lastMessage && c.lastMessage.chatId);
      if (candChatId) {
        const parts = parseChatParticipants(candChatId);
        if (parts) {
          const partner = parts.find(p => !myVariants.has(p));
          if (partner && partner !== 'user') effectiveId = partner;
        }
      }
      if ((!effectiveId || effectiveId === 'user') && c.username && c.username !== 'user') {
        effectiveId = c.username;
      }
    }
    if (!effectiveId || effectiveId === 'user' || effectiveId === 'undefined' || effectiveId === 'null') {
      return null;
    }
    return { ...c, id: effectiveId };
  }).filter(Boolean);

  return healed.sort((a, b) => {
    const tA = new Date(a.lastMessageTimestamp || a.lastMessageTime || 0).getTime();
    const tB = new Date(b.lastMessageTimestamp || b.lastMessageTime || 0).getTime();
    return tB - tA;
  });
}

export function setCachedRecentChats(userId, chats) {
  if (typeof window === 'undefined' || !userId || !Array.isArray(chats)) return;
  try {
    const userObj = getCachedUser();
    const myVariants = new Set([
      userId,
      userObj?.id,
      userObj?._id ? String(userObj._id) : null,
      userObj?.username
    ].filter(Boolean).map(String));

    const valid = chats.map(c => {
      if (!c) return null;
      let effectiveId = c.id;
      if (!effectiveId || effectiveId === 'user' || effectiveId === 'undefined' || effectiveId === 'null') {
        const candChatId = c.chatId || (c.lastMessage && c.lastMessage.chatId);
        if (candChatId) {
          const parts = parseChatParticipants(candChatId);
          if (parts) {
            const partner = parts.find(p => !myVariants.has(p));
            if (partner && partner !== 'user') effectiveId = partner;
          }
        }
        if ((!effectiveId || effectiveId === 'user') && c.username && c.username !== 'user') {
          effectiveId = c.username;
        }
      }
      if (!effectiveId || effectiveId === 'user' || effectiveId === 'undefined' || effectiveId === 'null') {
        return null;
      }
      return { ...c, id: effectiveId };
    }).filter(Boolean);

    const sorted = [...valid].sort((a, b) => {
      const tA = new Date(a.lastMessageTimestamp || a.lastMessageTime || 0).getTime();
      const tB = new Date(b.lastMessageTimestamp || b.lastMessageTime || 0).getTime();
      return tB - tA;
    });
    const serialized = JSON.stringify(sorted);
    localStorage.setItem(`${STORAGE_KEYS.RECENT_PREFIX}${userId}`, serialized);
    const isSameUser = Boolean(userObj && (
      String(userObj.id) === String(userId) ||
      String(userObj._id) === String(userId) ||
      String(userObj.username) === String(userId)
    ));
    if (isSameUser) {
      if (userObj?.id && String(userObj.id) !== String(userId)) {
        localStorage.setItem(`${STORAGE_KEYS.RECENT_PREFIX}${userObj.id}`, serialized);
      }
      if (userObj?._id && String(userObj._id) !== String(userId)) {
        localStorage.setItem(`${STORAGE_KEYS.RECENT_PREFIX}${userObj._id}`, serialized);
      }
    }
  } catch (e) {
    console.warn('LocalStorage error setting recent chats', e);
  }
}

// deleted/hidden chats helper
export function getDeletedChatIds(userId) {
  if (typeof window === 'undefined' || !userId) return new Set();
  const raw = localStorage.getItem(`pulsechat_deleted_chats_${userId}`);
  return new Set(safeParse(raw, []));
}

export function addDeletedChatId(userId, chatId) {
  if (typeof window === 'undefined' || !userId || !chatId) return;
  const deletedSet = getDeletedChatIds(userId);
  deletedSet.add(chatId);
  try {
    localStorage.setItem(`pulsechat_deleted_chats_${userId}`, JSON.stringify(Array.from(deletedSet)));
  } catch (e) {}
}

export function restoreDeletedChatId(userId, chatId) {
  if (typeof window === 'undefined' || !userId || !chatId) return;
  const deletedSet = getDeletedChatIds(userId);
  if (deletedSet.has(chatId)) {
    deletedSet.delete(chatId);
    try {
      localStorage.setItem(`pulsechat_deleted_chats_${userId}`, JSON.stringify(Array.from(deletedSet)));
    } catch (e) {}
  }
}

export function getChatStorageKeys(chatId) {
  const keys = new Set();
  if (!chatId || typeof chatId !== 'string') return [];
  keys.add(chatId);

  const parts = parseChatParticipants(chatId);
  if (parts && parts.length === 2) {
    const sorted = [...parts].sort();
    keys.add(`${sorted[0]}::${sorted[1]}`);
    keys.add(`${sorted[0]}_${sorted[1]}`);
    keys.add(`${parts[0]}::${parts[1]}`);
    keys.add(`${parts[1]}::${parts[0]}`);
    keys.add(`${parts[0]}_${parts[1]}`);
    keys.add(`${parts[1]}_${parts[0]}`);
  }
  return Array.from(keys);
}

// Helper to generate all potential conversation keys for a pair of users
export function getConversationCandidateKeys(user, contact) {
  if (!user || !contact) return [];
  const myKeys = [user?.id, user?._id, user?.username].filter(Boolean).map(String);
  const contactKeys = [contact?.id, contact?._id, contact?.username].filter(Boolean).map(String);
  const keys = new Set();

  if (contact?.chatId) {
    keys.add(contact.chatId);
    for (const k of getChatStorageKeys(contact.chatId)) {
      keys.add(k);
    }
  }
  if (contact?.isGroup) {
    if (contact?.id) keys.add(contact.id);
    if (contact?._id) keys.add(String(contact._id));
    return Array.from(keys);
  }

  for (const m of myKeys) {
    for (const c of contactKeys) {
      if (m && c && m !== c) {
        keys.add([m, c].sort().join('_'));
        keys.add(`${m}_${c}`);
        keys.add(`${c}_${m}`);
        keys.add([m, c].sort().join('::'));
        keys.add(`${m}::${c}`);
        keys.add(`${c}::${m}`);
      }
    }
  }
  return Array.from(keys);
}

// Find absolute newest message stored locally across any conversation key variants
export function getLatestCachedMessageForContact(user, contact) {
  const candidateKeys = getConversationCandidateKeys(user, contact);
  let bestMsg = null;
  let bestTime = 0;
  for (const key of candidateKeys) {
    const msgs = getCachedMessages(key, user?.id);
    if (Array.isArray(msgs) && msgs.length > 0) {
      const last = msgs[msgs.length - 1];
      const t = new Date(last?.timestamp || last?.createdAt || 0).getTime();
      if (t > bestTime) {
        bestTime = t;
        bestMsg = last;
      }
    }
  }
  return bestMsg;
}

// Monotonic receipt progression resolver: pending -> sent -> delivered -> read
// Prevents late delivery/sent receipts from downgrading terminal read status
export function resolveNextMessageStatus(currentStatus, newStatus) {
  if (!newStatus) return currentStatus;
  if (!currentStatus) return newStatus;
  if (currentStatus === newStatus) return currentStatus;

  // Terminal: read cannot downgrade to anything
  if (currentStatus === 'read') {
    return 'read';
  }

  // Delivered cannot downgrade to sent, pending, or failed
  if (currentStatus === 'delivered') {
    if (newStatus === 'read') return 'read';
    return 'delivered';
  }

  // Sent can advance to delivered or read, or fail
  if (currentStatus === 'sent') {
    if (newStatus === 'delivered' || newStatus === 'read' || newStatus === 'failed') {
      return newStatus;
    }
    return 'sent'; // do not downgrade to pending
  }

  // Pending can advance to sent, delivered, read, or fail
  if (currentStatus === 'pending') {
    return newStatus;
  }

  // Failed message retry: can transition back to pending, sent, delivered, read
  if (currentStatus === 'failed') {
    if (newStatus === 'pending' || newStatus === 'sent' || newStatus === 'delivered' || newStatus === 'read') {
      return newStatus;
    }
    return 'failed';
  }

  return newStatus;
}

export function formatMessagePreview(message, isFromMe = false, fallbackText = 'New message') {
  if (!message) return fallbackText;
  if (message.content) {
    if (message.type === '3d_text') return `✨ 3D: ${message.content}`;
    if (message.type === 'stealth_dust' || message.isDustText) return '⚡ Stealth Dust Text';
    const raw = String(message.content || '');
    if (raw.startsWith('Replied to your story:')) {
      return isFromMe ? raw.replace(/^Replied to your story:\s*/, 'You replied: ') : raw;
    }
    if (raw.startsWith('Reacted ') && raw.includes(' to your story')) {
      return isFromMe ? raw.replace(/\s*to your story$/, ' to story') : raw;
    }
    if (raw.startsWith('Tipped ') && raw.includes(' on your story!')) {
      return isFromMe ? raw.replace(/\s*on your story!$/, ' on story!') : raw;
    }
    return raw;
  }
  if (message.type === 'story_reply' || message.storyReply) {
    const sr = message.storyReply;
    const isShared = (message.content && message.content.startsWith('Shared ')) || (!sr?.reactionEmoji && !sr?.tipSparks && !sr?.replyText);
    if (isShared) return isFromMe ? 'You shared a vibe ⚡' : 'Shared a vibe ⚡';
    if (sr?.reactionEmoji) return isFromMe ? `You reacted ${sr.reactionEmoji} to story` : `Reacted ${sr.reactionEmoji} to your story`;
    if (sr?.tipSparks) return isFromMe ? `You tipped ⚡ ${sr.tipSparks} Sparks on story` : `Tipped ⚡ ${sr.tipSparks} Sparks on your story!`;
    if (sr?.replyText) return isFromMe ? `You replied: "${sr.replyText}"` : `Replied to your story: "${sr.replyText}"`;
    return isFromMe ? 'You shared a vibe ⚡' : 'Shared a vibe ⚡';
  }
  if (message.type === 'voice' || message.type === 'audio') return '🎤 Voice note';
  if (message.type === 'image' || message.type === 'image_group' || message.type === 'fog_snap') {
    return message.isFogSnap ? '🌫️ Fog Snap' : '🖼️ Photo';
  }
  if (message.type === 'video') return '🎥 Video';
  if (message.type === 'gift') return '🎁 Gift';
  if (message.type === 'poll') return '📊 Poll';
  if (message.fileName) return `📁 ${message.fileName}`;
  if (message.type === 'document' || message.type === 'file') return '📁 Document';
  if (message.isEncrypted && !message.content && !message._decrypted) return '🔒 Encrypted message';
  return fallbackText;
}

// update last message snippet in recent chats (1-on-1 direct chats only; groups delegate to cached groups)
export function updateRecentChatSnippet(userId, chatId, message, targetChat, options = {}) {
  if (!userId || !chatId || !message) return;

  const isStatusOnly = Boolean(
    message.status &&
    !message.content &&
    !message.type &&
    !message.mediaUrl &&
    !message.audioUrl &&
    !message.storyReply &&
    !message.pollData &&
    !message.giftData &&
    !message.fileName
  );

  if (message?.isGroup || targetChat?.isGroup || String(chatId).startsWith('group_')) {
    if (!isStatusOnly) {
      const userObj = getCachedUser();
      const myVars = new Set([userId, userObj?.id, userObj?._id, userObj?.username].filter(Boolean).map(String));
      const fromMe = myVars.has(String(message.senderId));
      const isView = options?.isViewing !== undefined ? Boolean(options.isViewing) : (fromMe || !options?.increment);
      updateGroupSnippet(userId, chatId, message, {
        isViewing: isView,
        increment: !isView && Boolean(options?.increment)
      });
    }
    return;
  }

  restoreDeletedChatId(userId, chatId);
  if (targetChat?.id && targetChat.id !== 'user') restoreDeletedChatId(userId, targetChat.id);
  if (targetChat?._id) restoreDeletedChatId(userId, targetChat._id);

  let recent = getCachedRecentChats(userId);

  const userObj = getCachedUser();
  const myVariants = new Set([
    userId,
    userObj?.id,
    userObj?._id,
    userObj?.username
  ].filter(Boolean).map(String));

  const isFromMe = myVariants.has(String(message.senderId));

  const contactId = (!isFromMe && message.senderId && !myVariants.has(String(message.senderId)))
    ? message.senderId
    : (targetChat?.id || targetChat?._id || message.receiverId || null);

  const existingIdx = recent.findIndex(c => {
    if (!c) return false;
    if (contactId && (c.id === contactId || c._id === contactId || (c.username && String(c.username).toLowerCase() === String(contactId).toLowerCase()))) return true;
    if (targetChat?._id && (c.id === String(targetChat._id) || c._id === String(targetChat._id))) return true;
    if (targetChat?.id && (c.id === String(targetChat.id) || c._id === String(targetChat.id))) return true;
    if (targetChat?.username && c.username && String(c.username).toLowerCase() === String(targetChat.username).toLowerCase()) return true;
    if (message.senderUsername && c.username && String(c.username).toLowerCase() === String(message.senderUsername).toLowerCase()) return true;
    if (message.senderName && c.displayName && String(c.displayName).toLowerCase() === String(message.senderName).toLowerCase()) return true;
    if (message.senderName && c.username && String(c.username).toLowerCase() === String(message.senderName).toLowerCase()) return true;
    if (chatId) {
      if (c.id === chatId || c._id === chatId || c.chatId === chatId) return true;
      const parts = String(chatId).includes('::') ? String(chatId).split('::') : (String(chatId).includes('_') ? String(chatId).split('_') : []);
      if (parts.length > 0 && (parts.includes(String(c.id)) || (c._id && parts.includes(String(c._id))))) return true;
      if (typeof chatId === 'string' && (chatId.includes(c.id) || (c._id && chatId.includes(String(c._id))))) return true;
    }
    return false;
  });

  if (isStatusOnly) {
    if (existingIdx !== -1) {
      const currentStatus = recent[existingIdx]?.lastMessageStatus;
      const targetStatus = resolveNextMessageStatus(currentStatus, message.status);
      recent[existingIdx] = {
        ...recent[existingIdx],
        lastMessageStatus: targetStatus
      };
      setCachedRecentChats(userId, recent);
    }
    return;
  }

  const existingFallback = (existingIdx !== -1 && recent[existingIdx]?.lastMessage)
    ? recent[existingIdx].lastMessage
    : 'New message';
  const formattedContent = formatMessagePreview(message, isFromMe, existingFallback);

  const msgTime = message.timestamp || new Date().toISOString();
  const existing = existingIdx !== -1 ? recent[existingIdx] : null;
  const msgId = message.id || message._id || null;
  const tempId = message.clientTempId || null;

  const isSameMessage = Boolean(
    existing && (
      (msgId && existing.lastMessageId && (String(existing.lastMessageId) === String(msgId) || (existing.lastMessageClientTempId && String(existing.lastMessageClientTempId) === String(msgId)))) ||
      (tempId && existing.lastMessageClientTempId && String(existing.lastMessageClientTempId) === String(tempId)) ||
      (tempId && existing.lastMessageId && String(existing.lastMessageId) === String(tempId)) ||
      (existing.lastMessageTimestamp === msgTime && existing.lastMessage === formattedContent)
    )
  );

  // Apply monotonic status progression ONLY if this update refers to the same message
  // For genuinely new messages replacing the preview, initialize from that new message's status
  const targetSnippetStatus = (isSameMessage && existing?.lastMessageStatus)
    ? resolveNextMessageStatus(existing.lastMessageStatus, message.status || 'sent')
    : (message.status || 'sent');

  const snippet = {
    lastMessage: formattedContent,
    lastMessageTime: msgTime,
    lastMessageTimestamp: msgTime,
    lastMessageType: message.type || 'text',
    lastMessageFromMe: isFromMe,
    lastMessageStatus: targetSnippetStatus,
    lastMessageId: msgId || (isSameMessage ? existing?.lastMessageId : null),
    lastMessageClientTempId: tempId || (isSameMessage ? existing?.lastMessageClientTempId : null)
  };

  let effectiveTarget = targetChat;
  if (!effectiveTarget) {
    const allUsers = getCachedAllUsers(userId);
    const found = allUsers.find(u =>
      (contactId && (u.id === contactId || u._id === contactId || (u.username && String(u.username).toLowerCase() === String(contactId).toLowerCase()))) ||
      (message.senderUsername && u.username && String(u.username).toLowerCase() === String(message.senderUsername).toLowerCase()) ||
      (message.senderName && u.displayName && String(u.displayName).toLowerCase() === String(message.senderName).toLowerCase())
    );
    if (found) {
      effectiveTarget = found;
    } else {
      let realContactId = null;
      if (contactId && contactId !== userId && !myVariants.has(contactId) && contactId !== 'user') {
        const parts = parseChatParticipants(contactId);
        realContactId = parts ? parts.find(p => !myVariants.has(p)) : contactId;
      }
      if (!realContactId && chatId) {
        const parts = parseChatParticipants(chatId);
        if (parts) realContactId = parts.find(p => !myVariants.has(p));
      }
      if (!realContactId || realContactId === 'user') realContactId = (contactId && contactId !== 'user') ? contactId : chatId;

      effectiveTarget = {
        id: realContactId,
        displayName: (!isFromMe && (message.senderName || message.senderUsername)) ? (message.senderName || message.senderUsername) : 'Chat',
        username: (!isFromMe && message.senderUsername) ? message.senderUsername : '',
        avatar: (!isFromMe && message.senderAvatar) ? message.senderAvatar : ''
      };
    }
  }

  const shouldInc = options?.increment !== undefined ? Boolean(options.increment) : true;
  let updatedEntry;
  if (existingIdx !== -1) {
    const prevUnread = Number(existing.unreadCount) || 0;
    const resolvedUnread = isFromMe ? 0 : (isStatusOnly || isSameMessage ? prevUnread : (options?.isViewing ? 0 : (shouldInc ? prevUnread + 1 : prevUnread)));

    let effectiveExistingId = existing.id;
    if (effectiveExistingId === 'user' || !effectiveExistingId) {
      const parts = parseChatParticipants(chatId);
      if (parts) {
        const partner = parts.find(p => !myVariants.has(p));
        if (partner && partner !== 'user') effectiveExistingId = partner;
      }
      if (effectiveTarget?.id && effectiveTarget.id !== 'user') {
        effectiveExistingId = effectiveTarget.id;
      }
    }

    updatedEntry = {
      ...existing,
      id: effectiveExistingId || existing.id,
      chatId: chatId || existing.chatId,
      ...snippet,
      avatar: effectiveTarget?.avatar || existing.avatar || '',
      displayName: effectiveTarget?.displayName || effectiveTarget?.name || existing.displayName,
      username: effectiveTarget?.username || existing.username || '',
      isPro: effectiveTarget?.isPro !== undefined ? Boolean(effectiveTarget.isPro) : Boolean(existing.isPro),
      proTier: effectiveTarget?.proTier || existing.proTier || null,
      customBadge: effectiveTarget?.customBadge !== undefined ? effectiveTarget.customBadge : (existing.customBadge || null),
      unreadCount: resolvedUnread
    };
  } else if (effectiveTarget) {
    let resolvedContactId = null;
    if (contactId && contactId !== userId && !myVariants.has(contactId) && contactId !== 'user') {
      const parts = parseChatParticipants(contactId);
      resolvedContactId = parts ? parts.find(p => !myVariants.has(p)) : contactId;
    }
    if (!resolvedContactId && effectiveTarget?.id && !myVariants.has(effectiveTarget.id) && effectiveTarget.id !== 'user') {
      const parts = parseChatParticipants(effectiveTarget.id);
      resolvedContactId = parts ? parts.find(p => !myVariants.has(p)) : effectiveTarget.id;
    }
    if (!resolvedContactId && effectiveTarget?._id && !myVariants.has(String(effectiveTarget._id))) {
      resolvedContactId = String(effectiveTarget._id);
    }
    if (!resolvedContactId && chatId) {
      const parts = parseChatParticipants(chatId);
      if (parts) resolvedContactId = parts.find(p => !myVariants.has(p));
    }
    if (!resolvedContactId || resolvedContactId === 'user') {
      resolvedContactId = effectiveTarget.id || effectiveTarget._id || contactId || chatId;
    }

    updatedEntry = {
      id: resolvedContactId,
      chatId: chatId,
      displayName: effectiveTarget.displayName || effectiveTarget.name || effectiveTarget.username || 'Chat',
      username: effectiveTarget.username || '',
      avatar: effectiveTarget.avatar || '',
      isGroup: Boolean(effectiveTarget.isGroup),
      isPro: Boolean(effectiveTarget.isPro),
      proTier: effectiveTarget.proTier || null,
      customBadge: effectiveTarget.customBadge || null,
      unreadCount: isFromMe || isStatusOnly || options?.isViewing ? 0 : (shouldInc ? 1 : 0),
      ...snippet
    };
  } else return;

  const filtered = recent.filter((_, i) => i !== existingIdx);
  const newRecent = [updatedEntry, ...filtered].sort((a, b) => {
    const tA = new Date(a.lastMessageTimestamp || a.lastMessageTime || 0).getTime();
    const tB = new Date(b.lastMessageTimestamp || b.lastMessageTime || 0).getTime();
    return tB - tA;
  });

  setCachedRecentChats(userId, newRecent);
  const isSameUser = Boolean(userObj && (
    String(userObj.id) === String(userId) ||
    String(userObj._id) === String(userId) ||
    String(userObj.username) === String(userId)
  ));
  if (isSameUser) {
    if (userObj?.id && String(userObj.id) !== String(userId)) setCachedRecentChats(userObj.id, newRecent);
    if (userObj?._id && String(userObj._id) !== String(userId)) setCachedRecentChats(userObj._id, newRecent);
  }
}

// clear unread count
export function clearUnreadCount(userId, targetId) {
  if (!userId || !targetId) return;
  let recent = getCachedRecentChats(userId);
  let updated = false;
  const targetStr = String(targetId).trim();
  const targetParts = parseChatParticipants(targetStr) || (
    targetStr.includes('::')
      ? targetStr.split('::').filter(Boolean)
      : [targetStr]
  );

  const newRecent = recent.map(c => {
    if (!c) return c;
    const isExactMatch = Boolean(
      (c.id && String(c.id) === targetStr) ||
      (c._id && String(c._id) === targetStr) ||
      (c.username && String(c.username).toLowerCase() === targetStr.toLowerCase()) ||
      (c.chatId && c.chatId === targetStr)
    );
    const isParticipantMatch = targetParts.length > 1 && targetParts.some(p =>
      p && p !== 'user' && (
        (c.id && String(c.id) === p) ||
        (c._id && String(c._id) === p) ||
        (c.username && String(c.username).toLowerCase() === p.toLowerCase())
      )
    );
    if (isExactMatch || isParticipantMatch) {
      if (c.unreadCount > 0 || c.unreadCount === undefined) {
        updated = true;
        return { ...c, unreadCount: 0 };
      }
    }
    return c;
  });
  if (updated) {
    setCachedRecentChats(userId, newRecent);
  }
}

// cached groups
export function getCachedGroups(userId) {
  if (typeof window === 'undefined' || !userId) return [];
  return safeParse(localStorage.getItem(`${STORAGE_KEYS.GROUPS_PREFIX}${userId}`), []);
}

export function setCachedGroups(userId, groups) {
  if (typeof window === 'undefined' || !userId || !Array.isArray(groups)) return;
  try {
    localStorage.setItem(`${STORAGE_KEYS.GROUPS_PREFIX}${userId}`, JSON.stringify(groups));
  } catch (e) {
    console.warn('LocalStorage error setting groups', e);
  }
}

export function updateGroupSnippet(userId, groupId, message, options = {}) {
  if (!userId || !groupId || !message) return;
  const targetGid = String(groupId).trim();
  const groups = getCachedGroups(userId);
  if (!Array.isArray(groups) || groups.length === 0) return;

  const userObj = getCachedUser();
  const myVariants = new Set([
    userId,
    userObj?.id,
    userObj?._id,
    userObj?.username
  ].filter(Boolean).map(String));

  const isFromMe = myVariants.has(String(message.senderId));
  const msgId = message.id || message._id || null;
  const tempId = message.clientTempId || null;
  const msgTime = message.timestamp || message.createdAt || new Date().toISOString();
  const preview = formatMessagePreview(message, isFromMe, 'New message');
  const senderPrefix = isFromMe
    ? 'You: '
    : (message.senderName || message.senderUsername ? `${message.senderName || message.senderUsername}: ` : '');
  const formattedLastMessage = `${senderPrefix}${preview}`;

  let matched = false;
  const shouldInc = options?.increment !== undefined ? Boolean(options.increment) : true;

  const nextGroups = groups.map((g) => {
    if (!g) return g;
    const isMatch = String(g.id || '') === targetGid || String(g._id || '') === targetGid;
    if (!isMatch) return g;
    matched = true;

    const isSameMessage = Boolean(
      (msgId && g.lastMessageId && String(g.lastMessageId) === String(msgId)) ||
      (tempId && g.lastMessageClientTempId && String(g.lastMessageClientTempId) === String(tempId)) ||
      (msgId && g.lastMessageClientTempId && String(g.lastMessageClientTempId) === String(msgId))
    );

    const prevUnread = Number(g.unreadCount) || 0;
    const nextUnread = (isFromMe || options?.isViewing)
      ? 0
      : (isSameMessage ? prevUnread : (shouldInc ? prevUnread + 1 : prevUnread));

    return {
      ...g,
      lastMessage: formattedLastMessage,
      lastMessageTime: msgTime,
      lastMessageTimestamp: msgTime,
      lastMessageId: msgId || g.lastMessageId || null,
      lastMessageClientTempId: tempId || g.lastMessageClientTempId || null,
      unreadCount: nextUnread
    };
  });

  if (matched) {
    nextGroups.sort((a, b) => {
      const tA = new Date(a.lastMessageTimestamp || a.lastMessageTime || a.createdAt || 0).getTime();
      const tB = new Date(b.lastMessageTimestamp || b.lastMessageTime || b.createdAt || 0).getTime();
      return tB - tA;
    });
    setCachedGroups(userId, nextGroups);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_groups_updated', { detail: nextGroups }));
    }
  }
}

export function clearGroupUnreadCount(userId, groupId) {
  if (!userId || !groupId) return;
  const targetGid = String(groupId).trim();
  const groups = getCachedGroups(userId);
  if (!Array.isArray(groups) || groups.length === 0) return;

  let changed = false;
  const nextGroups = groups.map((g) => {
    if (!g) return g;
    if ((String(g.id || '') === targetGid || String(g._id || '') === targetGid) && (Number(g.unreadCount) || 0) > 0) {
      changed = true;
      return { ...g, unreadCount: 0 };
    }
    return g;
  });

  if (changed) {
    setCachedGroups(userId, nextGroups);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_groups_updated', { detail: nextGroups }));
    }
  }
}

// cached friends
export function getCachedFriends(userId) {
  if (typeof window === 'undefined' || !userId) return [];
  return safeParse(localStorage.getItem(`${STORAGE_KEYS.FRIENDS_PREFIX}${userId}`), []);
}

export function setCachedFriends(userId, friends) {
  if (typeof window === 'undefined' || !userId || !Array.isArray(friends)) return;
  try {
    localStorage.setItem(`${STORAGE_KEYS.FRIENDS_PREFIX}${userId}`, JSON.stringify(friends));
  } catch (e) {
    console.warn('LocalStorage error setting friends', e);
  }
}

export function isCachedFriend(userId, targetId) {
  if (!userId || !targetId) return false;
  const friends = getCachedFriends(userId);
  return friends.some(f => f.id === targetId || f._id === targetId);
}

// all users cache
export function getCachedAllUsers(userId) {
  if (typeof window === 'undefined' || !userId) return [];
  return safeParse(localStorage.getItem(`${STORAGE_KEYS.ALL_USERS_PREFIX}${userId}`), []);
}

export function setCachedAllUsers(userId, users) {
  if (typeof window === 'undefined' || !userId || !Array.isArray(users)) return;
  try {
    localStorage.setItem(`${STORAGE_KEYS.ALL_USERS_PREFIX}${userId}`, JSON.stringify(users));
  } catch (e) {
    console.warn('LocalStorage error setting all users', e);
  }
}

// merge new users into cached users list
export function mergeIntoAllUsersCache(userId, newUsers) {
  if (!userId || !Array.isArray(newUsers) || newUsers.length === 0) return;
  const current = getCachedAllUsers(userId);
  const map = new Map();
  current.forEach(u => map.set(u.id || u._id, u));
  newUsers.forEach(u => {
    const key = u.id || u._id;
    if (key) {
      const existing = map.get(key) || {};
      map.set(key, { ...existing, ...u });
    }
  });
  setCachedAllUsers(userId, Array.from(map.values()));
}

// Helper to validate message IDs and prevent accidental deletion matching
export function isValidMessageId(id) {
  if (id === null || id === undefined) return false;
  const s = String(id).trim();
  return s.length > 0 && s !== 'undefined' && s !== 'null' && s !== '[object Object]';
}

export function filterValidMessageIds(ids) {
  if (!Array.isArray(ids)) return [];
  return ids.filter(isValidMessageId).map(id => String(id).trim());
}

// Pure-IndexedDB message history cache with fast bounded in-memory LRU map (0 synchronous localStorage bloat)
const IN_MEMORY_CHAT_CACHE = new Map();
const MAX_IN_MEMORY_CHATS = 45;

function setInMemoryChatMessages(canonicalKey, msgs) {
  if (!canonicalKey || !Array.isArray(msgs)) return;
  if (IN_MEMORY_CHAT_CACHE.has(canonicalKey)) {
    IN_MEMORY_CHAT_CACHE.delete(canonicalKey);
  }
  IN_MEMORY_CHAT_CACHE.set(canonicalKey, msgs);
  if (IN_MEMORY_CHAT_CACHE.size > MAX_IN_MEMORY_CHATS) {
    const oldestKey = IN_MEMORY_CHAT_CACHE.keys().next().value;
    if (oldestKey) IN_MEMORY_CHAT_CACHE.delete(oldestKey);
  }
}

function getCanonicalCacheKey(chatId) {
  return getCanonicalChatId(chatId) || String(chatId || '').trim();
}

function migrateLegacyLocalStorageMessages(chatId) {
  if (typeof window === 'undefined' || !chatId) return [];
  const candidateKeys = getChatStorageKeys(chatId);
  let migrated = null;
  for (const k of candidateKeys) {
    const lsKey = `${STORAGE_KEYS.MESSAGES_PREFIX}${k}`;
    try {
      const raw = localStorage.getItem(lsKey);
      if (raw) {
        if (!migrated) {
          const parsed = safeParse(raw, null);
          if (Array.isArray(parsed) && parsed.length > 0) {
            migrated = parsed;
          }
        }
        localStorage.removeItem(lsKey);
      }
    } catch (_) {}
  }
  if (migrated && migrated.length > 0) {
    const cKey = getCanonicalCacheKey(chatId);
    setInMemoryChatMessages(cKey, migrated);
    saveMessagesToLocalDb(cKey, migrated).catch(() => {});
    return migrated;
  }
  return [];
}

export function clearLegacyMessageLocalStorage() {
  if (typeof window === 'undefined') return;
  try {
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (k.startsWith(STORAGE_KEYS.MESSAGES_PREFIX)) {
        localStorage.removeItem(k);
      }
    }
  } catch (_) {}
}

// message history cache
export function getDeletedForMeIds(userId) {
  if (typeof window === 'undefined' || !userId) return new Set();
  const raw = localStorage.getItem(`pulsechat_deleted_msg_ids_${userId}`);
  const parsed = safeParse(raw, []);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.filter(isValidMessageId).map(id => String(id).trim()));
}

export function addDeletedForMeId(userId, messageId) {
  if (typeof window === 'undefined' || !userId || !isValidMessageId(messageId)) return;
  const cleanId = String(messageId).trim();
  const set = getDeletedForMeIds(userId);
  set.add(cleanId);
  try {
    const arr = Array.from(set).filter(isValidMessageId).slice(-500);
    localStorage.setItem(`pulsechat_deleted_msg_ids_${userId}`, JSON.stringify(arr));
  } catch (e) {}
}

export function getCachedMessages(chatId, userId = null) {
  if (typeof window === 'undefined' || !chatId) return [];
  const canonicalKey = getCanonicalCacheKey(chatId);
  let msgs = IN_MEMORY_CHAT_CACHE.get(canonicalKey);
  if (!Array.isArray(msgs)) {
    msgs = migrateLegacyLocalStorageMessages(chatId);
  }
  if (!Array.isArray(msgs)) msgs = [];
  if (userId) {
    const deletedSet = getDeletedForMeIds(userId);
    if (deletedSet.size > 0) {
      return msgs.filter(m => {
        const isDeleted = Boolean(
          (m.id && deletedSet.has(String(m.id).trim())) ||
          (m._id && deletedSet.has(String(m._id).trim())) ||
          (m.clientTempId && deletedSet.has(String(m.clientTempId).trim()))
        );
        return !isDeleted;
      });
    }
  }
  return msgs;
}

export function setCachedMessages(chatId, messages) {
  if (typeof window === 'undefined' || !chatId || !Array.isArray(messages)) return;
  const canonicalKey = getCanonicalCacheKey(chatId);

  // 1. Instant in-memory RAM cache (zero synchronous localStorage stringify blocking)
  setInMemoryChatMessages(canonicalKey, messages.slice(-250));

  // 2. Clean any stale legacy localStorage copies & persist authoritatively in IndexedDB
  try {
    saveMessagesToLocalDb(canonicalKey, messages).catch(() => {});
  } catch (_) {}
}

export function clearCachedMessages(chatId) {
  if (!chatId) return;
  const canonicalKey = getCanonicalCacheKey(chatId);
  IN_MEMORY_CHAT_CACHE.delete(canonicalKey);
  const targetKeys = getChatStorageKeys(chatId);
  for (const cId of targetKeys) {
    IN_MEMORY_CHAT_CACHE.delete(cId);
    try {
      localStorage.removeItem(`${STORAGE_KEYS.MESSAGES_PREFIX}${cId}`);
    } catch (e) {}
  }
  clearChatFromLocalDb(canonicalKey);
}

export async function getCachedMessagesFromLocalDb(chatId, limit = 100, beforeTimestamp = null) {
  const res = await getMessagesFromLocalDb(chatId, limit, beforeTimestamp);
  if (!beforeTimestamp && Array.isArray(res) && res.length > 0) {
    const canonicalKey = getCanonicalCacheKey(chatId);
    const existing = IN_MEMORY_CHAT_CACHE.get(canonicalKey);
    if (!Array.isArray(existing) || existing.length < res.length) {
      setInMemoryChatMessages(canonicalKey, res.slice(-250));
    }
  }
  return res;
}

export function appendCachedMessage(chatId, message) {
  if (!chatId || !message) return;
  const canonicalKey = getCanonicalCacheKey(chatId);
  const msgs = getCachedMessages(canonicalKey);
  const targetId = message.id || message.clientTempId;
  const targetTempId = message.clientTempId || message.tempId;

  const existingIdx = msgs.findIndex(m =>
    (targetId && (m.id === targetId || m._id === targetId)) ||
    (targetTempId && (m.clientTempId === targetTempId || m.tempId === targetTempId || m.id === targetTempId)) ||
    (m.clientTempId && targetId && m.clientTempId === targetId)
  );

  if (existingIdx !== -1) {
    const existing = msgs[existingIdx];
    const updatedMsg = {
      ...existing,
      ...message,
      content: message.content || existing.content || '',
      _decrypted: message._decrypted || existing._decrypted || false
    };
    const nextMsgs = [...msgs];
    nextMsgs[existingIdx] = updatedMsg;
    setInMemoryChatMessages(canonicalKey, nextMsgs.slice(-250));
  } else {
    const nextMsgs = [...msgs, message].sort((a, b) =>
      new Date(a.timestamp || a.createdAt || 0) - new Date(b.timestamp || b.createdAt || 0)
    );
    setInMemoryChatMessages(canonicalKey, nextMsgs.slice(-250));
  }

  // Persist directly to IndexedDB once
  try {
    saveMessagesToLocalDb(canonicalKey, [message]).catch(() => {});
  } catch (_) {}
}

export function updateCachedMessageStatus(chatId, messageIdOrTempId, updates) {
  if (!chatId || !messageIdOrTempId || !updates) return;
  const targetId = String(messageIdOrTempId).trim();
  if (!isValidMessageId(targetId)) return;
  const canonicalKey = getCanonicalCacheKey(chatId);
  const msgs = getCachedMessages(canonicalKey);
  if (Array.isArray(msgs) && msgs.length > 0) {
    let changed = false;
    const updated = msgs.map(m => {
      const isMatch = Boolean(
        (m.id && String(m.id).trim() === targetId) ||
        (m._id && String(m._id).trim() === targetId) ||
        (m.clientTempId && String(m.clientTempId).trim() === targetId) ||
        (m.tempId && String(m.tempId).trim() === targetId)
      );
      if (isMatch) {
        changed = true;
        const incomingStatus = typeof updates === 'string' ? updates : updates.status;
        const targetStatus = incomingStatus ? resolveNextMessageStatus(m.status, incomingStatus) : m.status;
        const updateObj = typeof updates === 'string' ? { status: targetStatus } : { ...updates, ...(incomingStatus ? { status: targetStatus } : {}) };
        return { ...m, ...updateObj };
      }
      return m;
    });
    if (changed) {
      setInMemoryChatMessages(canonicalKey, updated.slice(-250));
    }
  }
  try {
    const updateObj = typeof updates === 'string' ? { status: updates } : updates;
    updateMessageInLocalDb(targetId, updateObj);
  } catch (_) {}
}

export function markAllCachedMessagesRead(chatId, myUserId) {
  if (!chatId) return;
  const canonicalKey = getCanonicalCacheKey(chatId);
  const msgs = getCachedMessages(canonicalKey);
  if (!Array.isArray(msgs) || msgs.length === 0) return;

  const changedMsgs = [];
  const updated = msgs.map(m => {
    if (m.status !== 'read') {
      const next = { ...m, status: 'read' };
      changedMsgs.push(next);
      return next;
    }
    return m;
  });
  if (changedMsgs.length > 0) {
    setInMemoryChatMessages(canonicalKey, updated.slice(-250));
    saveMessagesToLocalDb(canonicalKey, changedMsgs).catch(() => {});
  }
}

export function markAllCachedMessagesDelivered(chatId, myUserId) {
  if (!chatId) return;
  const canonicalKey = getCanonicalCacheKey(chatId);
  const userObj = getCachedUser();
  const myVars = new Set([myUserId, userObj?.id, userObj?._id, userObj?.username].filter(Boolean).map(String));
  const msgs = getCachedMessages(canonicalKey);
  if (!Array.isArray(msgs) || msgs.length === 0) return;

  const changedMsgs = [];
  const updated = msgs.map(m => {
    if (myVars.has(String(m.senderId)) && m.status === 'sent') {
      const next = { ...m, status: 'delivered' };
      changedMsgs.push(next);
      return next;
    }
    return m;
  });
  if (changedMsgs.length > 0) {
    setInMemoryChatMessages(canonicalKey, updated.slice(-250));
    saveMessagesToLocalDb(canonicalKey, changedMsgs).catch(() => {});
  }
}

export function removeCachedMessages(chatId, messageIds, userId = null) {
  if (!chatId || !Array.isArray(messageIds) || messageIds.length === 0) return;
  const validIds = filterValidMessageIds(messageIds);
  if (validIds.length === 0) return;
  const idsSet = new Set(validIds);
  const canonicalKey = getCanonicalCacheKey(chatId);
  const msgs = getCachedMessages(canonicalKey);
  if (Array.isArray(msgs) && msgs.length > 0) {
    const filtered = msgs.filter(m => {
      const isMatch = Boolean(
        (m.id && idsSet.has(String(m.id).trim())) ||
        (m._id && idsSet.has(String(m._id).trim())) ||
        (m.clientTempId && idsSet.has(String(m.clientTempId).trim()))
      );
      return !isMatch;
    });
    setInMemoryChatMessages(canonicalKey, filtered.slice(-250));
  }
  try {
    deleteMessagesFromLocalDb(validIds);
  } catch (e) {}
  if (userId) {
    validIds.forEach(id => addDeletedForMeId(userId, id));
  }
}

export function markCachedMessagesDeleted(chatId, messageIds) {
  if (!chatId || !Array.isArray(messageIds) || messageIds.length === 0) return;
  const validIds = filterValidMessageIds(messageIds);
  if (validIds.length === 0) return;
  const idsSet = new Set(validIds);
  const canonicalKey = getCanonicalCacheKey(chatId);
  const msgs = getCachedMessages(canonicalKey);
  let changed = false;
  const updated = msgs.map(m => {
    const isMatch = Boolean(
      (m.id && idsSet.has(String(m.id).trim())) ||
      (m._id && idsSet.has(String(m._id).trim())) ||
      (m.clientTempId && idsSet.has(String(m.clientTempId).trim()))
    );
    if (isMatch) {
      changed = true;
      return { ...m, type: 'deleted', content: 'This message was deleted', mediaUrl: null, audioUrl: null, pollData: null };
    }
    return m;
  });
  if (changed) {
    setInMemoryChatMessages(canonicalKey, updated.slice(-250));
  }
  validIds.forEach(id => {
    updateMessageInLocalDb(id, { type: 'deleted', content: 'This message was deleted', mediaUrl: null, audioUrl: null, pollData: null });
  });
}

// outbox queue
export function getOutbox(userId) {
  if (typeof window === 'undefined' || !userId) return [];
  return safeParse(localStorage.getItem(`${STORAGE_KEYS.OUTBOX_PREFIX}${userId}`), []);
}

export function addToOutbox(userId, pendingMessage) {
  if (!userId || !pendingMessage) return;
  const current = getOutbox(userId);
  const key = pendingMessage.id || pendingMessage.clientTempId || pendingMessage.tempId;
  if (!key) return;

  const itemToSave = {
    ...pendingMessage,
    id: pendingMessage.id || key,
    clientTempId: pendingMessage.clientTempId || key,
    tempId: pendingMessage.tempId || key
  };

  const exists = current.some(m =>
    (m.id && (m.id === key || m.id === itemToSave.id || m.id === itemToSave.clientTempId)) ||
    (m.clientTempId && (m.clientTempId === key || m.clientTempId === itemToSave.clientTempId || m.clientTempId === itemToSave.id)) ||
    (m.tempId && (m.tempId === key || m.tempId === itemToSave.tempId))
  );

  if (!exists) {
    try {
      localStorage.setItem(`${STORAGE_KEYS.OUTBOX_PREFIX}${userId}`, JSON.stringify([...current, itemToSave]));
    } catch (e) {
      console.warn('LocalStorage error adding to outbox', e);
    }
  }
}

export function removeFromOutbox(userId, tempId) {
  if (!userId || !tempId) return;
  const current = getOutbox(userId);
  const target = String(tempId);
  const updated = current.filter(m =>
    String(m.tempId || '') !== target &&
    String(m.id || '') !== target &&
    String(m.clientTempId || '') !== target
  );
  try {
    localStorage.setItem(`${STORAGE_KEYS.OUTBOX_PREFIX}${userId}`, JSON.stringify(updated));
  } catch (e) {
    console.warn('LocalStorage error removing from outbox', e);
  }
}

export function clearOutbox(userId) {
  if (!userId) return;
  try {
    localStorage.removeItem(`${STORAGE_KEYS.OUTBOX_PREFIX}${userId}`);
  } catch (e) {
    console.warn('LocalStorage error clearing outbox', e);
  }
}

// online network helpers
export function isDeviceOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function subscribeToNetworkChanges(callback) {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => callback(true);
  const handleOffline = () => callback(false);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

// sync user profile in storage
export function updateUserProfileInStorage(targetUserId, updates, currentUserId) {
  if (!targetUserId || !updates) return;

  const { displayName, avatar, status, username, userMongoId } = updates;

  const isMatch = (u) => {
    if (!u) return false;
    if (u.id && (u.id === targetUserId || (userMongoId && u.id === userMongoId))) return true;
    if (u._id && (u._id === targetUserId || (userMongoId && u._id === userMongoId))) return true;
    if (username && u.username === username) return true;
    return false;
  };

  const applyUpdates = (u) => {
    if (!isMatch(u)) return u;
    return {
      ...u,
      ...(displayName !== undefined && displayName !== '' && { displayName }),
      ...(avatar !== undefined && avatar !== '' && { avatar }),
      ...(status !== undefined && { status }),
      ...(updates.isPro !== undefined && { isPro: updates.isPro }),
      ...(updates.proTier !== undefined && { proTier: updates.proTier }),
      ...(updates.customBadge !== undefined && { customBadge: updates.customBadge }),
      ...(updates.pulseSparks !== undefined && { pulseSparks: updates.pulseSparks }),
      ...(updates.hasUsed3DTrial !== undefined && { hasUsed3DTrial: updates.hasUsed3DTrial }),
      ...(updates.claimedFreeSparks !== undefined && { claimedFreeSparks: updates.claimedFreeSparks }),
      ...(updates.hasKingCrown !== undefined && { hasKingCrown: updates.hasKingCrown }),
      ...(updates.hasSilverCrown !== undefined && { hasSilverCrown: updates.hasSilverCrown }),
      ...(updates.hasStreakCrown !== undefined && { hasStreakCrown: updates.hasStreakCrown }),
      ...(updates.hasNeonFlameAura !== undefined && { hasNeonFlameAura: updates.hasNeonFlameAura }),
      ...(updates.vibeStreakCount !== undefined && { vibeStreakCount: updates.vibeStreakCount }),
      ...(updates.vibeAura !== undefined && { vibeAura: updates.vibeAura })
    };
  };

  if (currentUserId) {
    const recent = getCachedRecentChats(currentUserId);
    if (recent && recent.length > 0) {
      const updatedRecent = recent.map(applyUpdates);
      setCachedRecentChats(currentUserId, updatedRecent);
    }

    const allUsers = getCachedAllUsers(currentUserId);
    if (allUsers && allUsers.length > 0) {
      const updatedAllUsers = allUsers.map(applyUpdates);
      setCachedAllUsers(currentUserId, updatedAllUsers);
    }

    const friends = getCachedFriends(currentUserId);
    if (friends && friends.length > 0) {
      const updatedFriends = friends.map(applyUpdates);
      setCachedFriends(currentUserId, updatedFriends);
    }
  }

  const currentUser = getCachedUser();
  if (currentUser && isMatch(currentUser)) {
    const updatedMe = applyUpdates(currentUser);
    setCachedUser(updatedMe);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pulsechat_user_profile_updated', {
      detail: { targetUserId, updates }
    }));
  }
}

// sync group in storage
export function updateGroupInStorage(groupId, updates, currentUserId) {
  if (!groupId || !updates) return;

  const { name, avatar, description, members } = updates;

  const isGroupMatch = (g) => {
    if (!g) return false;
    return g.id === groupId || g._id === groupId;
  };

  const applyGroupUpdates = (g) => {
    if (!isGroupMatch(g)) return g;
    return {
      ...g,
      ...(name !== undefined && name !== '' && { name, displayName: name }),
      ...(avatar !== undefined && avatar !== '' && { avatar }),
      ...(description !== undefined && { description }),
      ...(members !== undefined && { members })
    };
  };

  if (currentUserId) {
    const groups = getCachedGroups(currentUserId);
    if (groups && groups.length > 0) {
      const updatedGroups = groups.map(applyGroupUpdates);
      setCachedGroups(currentUserId, updatedGroups);
    }

    const recent = getCachedRecentChats(currentUserId);
    if (recent && recent.length > 0) {
      const updatedRecent = recent.map(applyGroupUpdates);
      setCachedRecentChats(currentUserId, updatedRecent);
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pulsechat_group_updated', {
      detail: { groupId, updates }
    }));
  }
}

// Auto-cleanup local cached messages (keeps last N days safe, cleans older from localStorage & IndexedDB)
export async function cleanupLocalMessageStorage(days = 7) {
  if (typeof window === 'undefined') return 0;
  let cleanedCount = 0;
  try {
    const cutoffTime = Date.now() - (days * 24 * 60 * 60 * 1000);
    const keysToProcess = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_KEYS.MESSAGES_PREFIX)) {
        keysToProcess.push(key);
      }
    }

    keysToProcess.forEach((key) => {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const remaining = parsed.filter((m) => {
              const t = new Date(m.timestamp || m.createdAt || 0).getTime();
              return !t || t >= cutoffTime;
            });
            cleanedCount += Math.max(0, parsed.length - remaining.length);
            localStorage.setItem(key, JSON.stringify(remaining));
          }
        }
      } catch (err) {}
    });

    // Also clean messages from device IndexedDB
    try {
      const idbCleaned = await cleanOldMessagesFromLocalDb(days);
      cleanedCount += (idbCleaned || 0);
    } catch (idbErr) {
      console.warn('[OfflineStorage] IndexedDB cleanup warning:', idbErr);
    }
  } catch (e) {
    console.warn('[OfflineStorage] Error cleaning local messages:', e);
  }
  return cleanedCount;
}

const isRawGeneratedUserId = (val) => typeof val === 'string' && /^user_\d+_[a-z0-9]+$/i.test(val.trim());

/**
 * Resolves the human-readable sender name and avatar from message fields or local caches
 * so notifications never show raw IDs like user_1797... when contact info is cached locally.
 */
export function resolveSenderDisplayInfo(msg, currentUserId) {
  if (!msg) return { name: 'PulseChat', avatar: null };

  const senderIdStr = msg.senderId ? String(msg.senderId) : '';
  const senderUsernameStr = msg.senderUsername ? String(msg.senderUsername) : '';
  let name = msg.senderName && !isRawGeneratedUserId(msg.senderName) ? msg.senderName : '';
  let avatar = msg.senderAvatar || null;

  if ((!name || !avatar) && currentUserId && (senderIdStr || senderUsernameStr)) {
    const candidates = [
      ...getCachedRecentChats(currentUserId),
      ...getCachedFriends(currentUserId),
      ...getCachedAllUsers(currentUserId)
    ];

    const match = candidates.find((u) => {
      if (!u) return false;
      const ids = [u.id, u._id, u.userId, u.username].filter(Boolean).map(String);
      return (senderIdStr && ids.includes(senderIdStr)) || (senderUsernameStr && ids.includes(senderUsernameStr));
    });

    if (match) {
      if (!name) {
        const candidateName = match.nickname || match.displayName || match.name || match.username || '';
        if (candidateName && !isRawGeneratedUserId(candidateName)) {
          name = candidateName;
        }
      }
      if (!avatar && match.avatar) {
        avatar = match.avatar;
      }
    }
  }

  if (!name) {
    name = (senderUsernameStr && !isRawGeneratedUserId(senderUsernameStr))
      ? senderUsernameStr
      : (msg.senderName || senderIdStr || 'PulseChat');
  }

  return { name, avatar };
}
