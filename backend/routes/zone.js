const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');
const chessMatchManager = require('../chat/chessMatchManager');

/**
 * Zero-DB-Persistence Real-Time Zone Engine
 * All scores, levels, and streaks live strictly in mobile localStorage on the client
 * and are relayed through this bounded RAM Map purely for live multi-user leaderboards.
 * Zero game data is stored in MongoDB.
 */
const MAX_LIVE_PLAYERS = 500;
const livePlayersMap = new Map(); // userId -> { userId, username, displayName, avatar, bio, gender, score, level, maxUnlockedLevel, gamesPlayed, gameStats, streakDays, processedSubmissionIds, updatedAt }

// Daily Trivia Poll (In-memory daily question)
let currentDailyTrivia = {
  id: 'trivia_' + new Date().toISOString().split('T')[0],
  question: 'What is the #1 secret to keeping friendships strong in college?',
  options: [
    { id: 'a', text: 'Late night chats & gaming', votes: [] },
    { id: 'b', text: 'Memes & food runs', votes: [] },
    { id: 'c', text: 'Supporting through stress', votes: [] }
  ]
};

function normalizeGameKey(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('temple') || n.includes('pulse runner')) return 'temple';
  if (n.includes('candy') || n.includes('gem rush')) return 'candy';
  if (n.includes('block') || n.includes('8x8')) return 'blocks';
  if (n.includes('chess')) return 'chess';
  if (n.includes('arrow')) return 'arrow';
  if (n.includes('tapper') || n.includes('speed')) return 'tapper';
  if (n.includes('tic') || n.includes('toe')) return 'tictactoe';
  if (n.includes('draw') || n.includes('whiteboard') || n.includes('creative') || n.includes('artist')) return 'draw';
  return 'arrow';
}

function createEmptyGameStats() {
  return {
    arrow: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
    temple: { bestScore: 0, bestDistance: 0, totalCoins: 0, maxLevel: 1, gamesPlayed: 0 },
    candy: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
    blocks: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
    tapper: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
    tictactoe: { bestScore: 0, maxLevel: 1, wins: 0, draws: 0, losses: 0, gamesPlayed: 0 },
    chess: { bestScore: 0, maxLevel: 1, wins: 0, draws: 0, losses: 0, gamesPlayed: 0 }
  };
}

function getOrCreateLiveRecord(user, resolvedUserId) {
  if (livePlayersMap.has(resolvedUserId)) {
    const rec = livePlayersMap.get(resolvedUserId);
    if (user) {
      rec.username = user.username || rec.username || '';
      rec.displayName = user.displayName || user.username || rec.displayName || 'Player';
      rec.avatar = user.avatar || rec.avatar || '';
      rec.bio = user.bio || user.status || rec.bio || '';
      rec.isPro = Boolean(user.isPro);
      rec.proTier = user.proTier || 'none';
    }
    return rec;
  }

  // LRU eviction when exceeding RAM cap
  if (livePlayersMap.size >= MAX_LIVE_PLAYERS) {
    const oldestKey = livePlayersMap.keys().next().value;
    if (oldestKey) livePlayersMap.delete(oldestKey);
  }

  const fresh = {
    userId: resolvedUserId,
    username: user?.username || '',
    displayName: user?.displayName || user?.username || 'Player',
    avatar: user?.avatar || '',
    bio: user?.bio || user?.status || '',
    gender: user?.gender || '',
    isPro: Boolean(user?.isPro),
    proTier: user?.proTier || 'none',
    score: 0,
    level: 1,
    maxUnlockedLevel: 1,
    gamesPlayed: 0,
    streakDays: 0,
    gameStats: createEmptyGameStats(),
    processedSubmissionIds: [],
    createdAt: user?.createdAt || new Date(),
    updatedAt: new Date()
  };
  livePlayersMap.set(resolvedUserId, fresh);
  return fresh;
}

function computeTopLevelFromStats(rec) {
  const gs = rec?.gameStats || {};
  return Math.max(
    1,
    Number(rec?.level) || 1,
    Number(gs.arrow?.maxLevel) || 1,
    Number(gs.candy?.maxLevel) || 1,
    Number(gs.blocks?.maxLevel) || 1,
    Number(gs.temple?.maxLevel) || 1,
    Number(gs.chess?.maxLevel) || 1,
    Number(gs.tapper?.maxLevel) || 1,
    Number(gs.tictactoe?.maxLevel) || 1
  );
}

function mergeLocalSnapshotIntoRecord(rec, snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  const totalScore = Math.max(0, Number(snapshot.totalScore) || 0);
  const gamesPlayed = Math.max(0, Number(snapshot.gamesPlayed) || 0);
  const streakDays = Math.min(7, Math.max(0, Number(snapshot.streakDays) || 0));

  rec.score = Math.max(rec.score || 0, totalScore);
  rec.gamesPlayed = Math.max(rec.gamesPlayed || 0, gamesPlayed);
  rec.streakDays = Math.max(rec.streakDays || 0, streakDays);

  if (snapshot.gameStats && typeof snapshot.gameStats === 'object') {
    const incoming = snapshot.gameStats;
    const keys = ['arrow', 'temple', 'candy', 'blocks', 'tapper', 'tictactoe', 'chess'];
    keys.forEach((k) => {
      const s = incoming[k];
      if (!s || typeof s !== 'object') return;
      const target = rec.gameStats[k] || {};
      target.bestScore = Math.max(Number(target.bestScore) || 0, Number(s.bestScore) || 0);
      target.maxLevel = Math.max(1, Number(target.maxLevel) || 1, Number(s.maxLevel) || 1);
      target.gamesPlayed = Math.max(Number(target.gamesPlayed) || 0, Number(s.gamesPlayed) || 0);
      if (k === 'temple') {
        target.bestDistance = Math.max(Number(target.bestDistance) || 0, Number(s.bestDistance) || 0);
        target.totalCoins = Math.max(Number(target.totalCoins) || 0, Number(s.totalCoins) || 0);
      }
      if (k === 'chess' || k === 'tictactoe') {
        target.wins = Math.max(Number(target.wins) || 0, Number(s.wins) || 0);
        target.draws = Math.max(Number(target.draws) || 0, Number(s.draws) || 0);
        target.losses = Math.max(Number(target.losses) || 0, Number(s.losses) || 0);
      }
      rec.gameStats[k] = target;
    });
  }

  rec.level = computeTopLevelFromStats(rec);
  rec.maxUnlockedLevel = Math.max(rec.maxUnlockedLevel || 1, rec.level);
  rec.updatedAt = new Date();
}

function getRankedIds() {
  const sortedAll = Array.from(livePlayersMap.values()).sort((a, b) => {
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const lvlDiff = computeTopLevelFromStats(b) - computeTopLevelFromStats(a);
    if (lvlDiff !== 0) return lvlDiff;
    return (b.gamesPlayed || 0) - (a.gamesPlayed || 0);
  });
  return {
    rank1UserId: sortedAll[0]?.userId || null,
    rank2UserId: sortedAll[1]?.userId || null
  };
}

function getLeaderboardList(gameCategory = 'all', rank1UserId = null, rank2UserId = null) {
  const allRecords = Array.from(livePlayersMap.values());

  const rows = allRecords.map((rec) => {
    let displayScore = rec.score || 0;
    let displayLevel = computeTopLevelFromStats(rec);
    let displayDetail = `Level ${displayLevel}`;
    let include = (displayScore > 0 || displayLevel > 1 || (rec.gamesPlayed || 0) > 0);

    if (gameCategory === 'temple') {
      const t = rec.gameStats?.temple || {};
      displayScore = Number(t.bestScore) || 0;
      displayLevel = Math.max(1, Number(t.maxLevel) || 1);
      displayDetail = `${Number(t.bestDistance || displayScore)}m run`;
      include = displayScore > 0 || (Number(t.bestDistance) || 0) > 0;
    } else if (gameCategory === 'arrow') {
      const a = rec.gameStats?.arrow || {};
      displayScore = Number(a.bestScore) || 0;
      displayLevel = Math.max(1, Number(a.maxLevel) || 1);
      displayDetail = `Level ${displayLevel}`;
      include = displayScore > 0 || displayLevel > 1;
    } else if (gameCategory === 'candy') {
      const c = rec.gameStats?.candy || {};
      displayScore = Number(c.bestScore) || 0;
      displayLevel = Math.max(1, Number(c.maxLevel) || 1);
      displayDetail = `Level ${displayLevel}`;
      include = displayScore > 0 || displayLevel > 1;
    } else if (gameCategory === 'blocks') {
      const b = rec.gameStats?.blocks || {};
      displayScore = Number(b.bestScore) || 0;
      displayLevel = Math.max(1, Number(b.maxLevel) || 1);
      displayDetail = `Level ${displayLevel}`;
      include = displayScore > 0 || displayLevel > 1;
    } else if (gameCategory === 'tapper') {
      const tp = rec.gameStats?.tapper || {};
      displayScore = Number(tp.bestScore) || 0;
      displayLevel = Math.max(1, Number(tp.maxLevel) || 1);
      displayDetail = `${displayScore} taps/15s`;
      include = displayScore > 0;
    } else if (gameCategory === 'tictactoe') {
      const ttt = rec.gameStats?.tictactoe || {};
      const wins = Number(ttt.wins) || 0;
      displayScore = Number(ttt.bestScore) || (wins * 25);
      displayLevel = Math.max(1, Number(ttt.maxLevel) || wins + 1);
      displayDetail = `${wins} Wins`;
      include = wins > 0 || displayScore > 0 || (Number(ttt.gamesPlayed) || 0) > 0;
    } else if (gameCategory === 'chess') {
      const ch = rec.gameStats?.chess || {};
      const wins = Number(ch.wins) || 0;
      displayScore = Number(ch.bestScore) || (wins * 100);
      displayLevel = Math.max(1, Number(ch.maxLevel) || 1);
      displayDetail = `Level ${displayLevel} • ${wins}W`;
      include = displayScore > 0 || wins > 0;
    }

    return {
      include,
      rec,
      displayScore,
      displayLevel,
      displayDetail
    };
  })
    .filter((entry) => entry.include)
    .sort((a, b) => {
      const scoreDiff = b.displayScore - a.displayScore;
      if (scoreDiff !== 0) return scoreDiff;
      const lvlDiff = b.displayLevel - a.displayLevel;
      if (lvlDiff !== 0) return lvlDiff;
      return (b.rec.gamesPlayed || 0) - (a.rec.gamesPlayed || 0);
    })
    .slice(0, 30);

  return rows.map((entry, idx) => {
    const r = entry.rec;
    const isRank1 = idx === 0 || (gameCategory === 'all' && r.userId === rank1UserId);
    const isRank2 = idx === 1 || (gameCategory === 'all' && r.userId === rank2UserId);

    return {
      id: r.userId,
      userId: r.userId,
      displayName: r.displayName,
      username: r.username,
      avatar: r.avatar,
      gameName: gameCategory,
      score: entry.displayScore,
      totalScore: r.score || 0,
      level: entry.displayLevel,
      detail: entry.displayDetail,
      gamesPlayed: r.gamesPlayed || 0,
      gameStats: r.gameStats,
      hasKingCrown: isRank1,
      hasSilverCrown: isRank2,
      hasStreakCrown: Boolean((r.streakDays || 0) >= 7),
      isDailyChampion: isRank1,
      timestamp: r.updatedAt
    };
  });
}

function applyLiveScoreUpdate({ user, resolvedUserId, gameName, score, level, stats, submissionId, localProfile }) {
  const rawScore = Math.max(0, parseInt(score || '0', 10) || 0);
  const rawLevel = Math.max(1, parseInt(level || '1', 10) || 1);
  const gameKey = normalizeGameKey(gameName);

  const rec = getOrCreateLiveRecord(user, resolvedUserId);

  if (submissionId && rec.processedSubmissionIds.includes(submissionId)) {
    return {
      duplicate: true,
      currentScore: rec.score,
      level: rec.level
    };
  }

  if (localProfile) {
    mergeLocalSnapshotIntoRecord(rec, localProfile);
  } else {
    const entry = rec.gameStats[gameKey] || { bestScore: 0, maxLevel: 1, gamesPlayed: 0 };
    const runBestCandidate = Math.max(rawScore, parseInt(stats?.runBestScore || '0', 10) || 0);
    entry.bestScore = Math.max(entry.bestScore || 0, runBestCandidate);
    entry.maxLevel = Math.max(entry.maxLevel || 1, rawLevel);
    if (!stats?.skipPlayIncrement) {
      entry.gamesPlayed = (entry.gamesPlayed || 0) + 1;
      rec.gamesPlayed = (rec.gamesPlayed || 0) + 1;
    }

    if (gameKey === 'temple') {
      const dist = Math.max(0, Math.floor(stats?.distance ?? stats?.bestDistance ?? rawScore));
      const coins = Math.max(0, Math.floor(stats?.coins ?? stats?.totalCoins ?? 0));
      entry.bestDistance = Math.max(entry.bestDistance || 0, dist);
      entry.totalCoins = (entry.totalCoins || 0) + coins;
    } else if (gameKey === 'chess' || gameKey === 'tictactoe') {
      if (stats?.outcome === 'win' || (gameKey === 'tictactoe' && !stats?.outcome && rawScore > 0)) {
        entry.wins = (entry.wins || 0) + 1;
      } else if (stats?.outcome === 'draw') {
        entry.draws = (entry.draws || 0) + 1;
      } else if (stats?.outcome === 'loss') {
        entry.losses = (entry.losses || 0) + 1;
      }
    }

    rec.gameStats[gameKey] = entry;
    rec.score = Math.max(0, (rec.score || 0) + rawScore);
  }

  if (submissionId) {
    rec.processedSubmissionIds.push(submissionId);
    if (rec.processedSubmissionIds.length > 100) rec.processedSubmissionIds.shift();
  }

  rec.level = computeTopLevelFromStats(rec);
  rec.maxUnlockedLevel = Math.max(rec.maxUnlockedLevel || 1, rec.level);
  rec.updatedAt = new Date();

  return {
    duplicate: false,
    rec,
    newTotalScore: rec.score,
    newLevel: rec.level,
    newMax: rec.maxUnlockedLevel,
    newGamesCount: rec.gamesPlayed
  };
}

// Get Daily Trivia Poll
router.get('/daily-trivia', authMiddleware, async (req, res) => {
  try {
    const currentUserId = req.userId || req.user?.id || req.user?.userId;
    const totalVotes = currentDailyTrivia.options.reduce((acc, opt) => acc + opt.votes.length, 0);
    const hasVoted = currentDailyTrivia.options.some(opt => opt.votes.includes(currentUserId));
    const votedOptionId = currentDailyTrivia.options.find(opt => opt.votes.includes(currentUserId))?.id || null;

    const formattedOptions = currentDailyTrivia.options.map(opt => {
      const votesCount = opt.votes.length;
      const percentage = totalVotes > 0 ? Math.round((votesCount / totalVotes) * 100) : 0;
      return { id: opt.id, text: opt.text, votesCount, percentage };
    });

    res.json({
      id: currentDailyTrivia.id,
      question: currentDailyTrivia.question,
      totalVotes,
      hasVoted,
      votedOptionId,
      options: formattedOptions
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch daily trivia' });
  }
});

// Vote on Daily Trivia
router.post('/daily-trivia/vote', authMiddleware, async (req, res) => {
  try {
    const { optionId } = req.body;
    const userId = req.userId || req.user?.id || req.user?.userId;

    const hasVoted = currentDailyTrivia.options.some(opt => opt.votes.includes(userId));
    if (hasVoted) return res.status(400).json({ error: 'Already voted today' });

    const targetOpt = currentDailyTrivia.options.find(opt => opt.id === optionId);
    if (!targetOpt) return res.status(404).json({ error: 'Option not found' });

    targetOpt.votes.push(userId);
    res.json({ success: true, rewardSparks: 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit vote' });
  }
});

// Read-only Daily Task check (mobile localStorage holds streak truth)
router.get('/daily-task', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId || req.user?.id || req.user?.userId;
    const rec = livePlayersMap.get(userId);
    const { rank1UserId } = getRankedIds();
    res.json({
      storageMode: 'localStorage',
      taskCompletedToday: false,
      streakDays: rec?.streakDays || 0,
      hasKingCrown: Boolean(rank1UserId && rank1UserId === userId)
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch daily task' });
  }
});

// Fetch Live RAM Leaderboard (Zero MongoDB GameScore reads/writes)
router.get('/leaderboard', authMiddleware, async (req, res) => {
  try {
    const { rank1UserId, rank2UserId } = getRankedIds();
    const category = normalizeGameKeyOrAll(req.query.game);
    const list = getLeaderboardList(category, rank1UserId, rank2UserId);
    res.json(list);
  } catch (err) {
    console.error('Error fetching leaderboard:', err);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

function normalizeGameKeyOrAll(raw) {
  if (!raw || raw === 'all') return 'all';
  return normalizeGameKey(raw);
}

// Legacy compatibility stub (mobile stores game levels strictly in localStorage)
router.get('/my-score', authMiddleware, async (req, res) => {
  const userId = req.userId || req.user?.id || req.user?.userId;
  const rec = livePlayersMap.get(userId);
  res.json({
    success: true,
    storageMode: 'localStorage',
    level: rec?.level || 1,
    maxUnlockedLevel: rec?.maxUnlockedLevel || 1,
    score: rec?.score || 0,
    gamesPlayed: rec?.gamesPlayed || 0,
    gameStats: rec?.gameStats || createEmptyGameStats()
  });
});

router.post('/set-level', authMiddleware, async (req, res) => {
  const requestedLevel = Math.max(1, parseInt(req.body?.level || '1', 10));
  res.json({ success: true, level: requestedLevel, maxUnlockedLevel: requestedLevel });
});

// Sync full mobile localStorage snapshot into live RAM relay & broadcast over Socket.IO
router.post('/sync-local-profile', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId || req.user?.id || req.user?.userId;
    const isObjectId = mongoose.Types.ObjectId.isValid(userId);
    const user = await User.findOne({
      $or: [
        { id: userId },
        ...(isObjectId ? [{ _id: userId }] : []),
        { username: userId }
      ]
    }).select('id _id username displayName avatar bio status gender isPro proTier createdAt').lean();

    const resolvedUserId = user ? (user.id || (user._id ? user._id.toString() : userId)) : userId;
    const rec = getOrCreateLiveRecord(user, resolvedUserId);
    mergeLocalSnapshotIntoRecord(rec, req.body || {});

    const { rank1UserId, rank2UserId } = getRankedIds();
    const leaderboardList = getLeaderboardList('all', rank1UserId, rank2UserId);

    const io = req.app.get('io');
    if (io) {
      io.emit('leaderboard_updated', {
        category: 'all',
        leaderboard: leaderboardList
      });
    }

    res.json({
      success: true,
      storageMode: 'localStorage',
      totalScore: rec.score,
      level: rec.level,
      leaderboard: leaderboardList
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to sync local profile' });
  }
});

// Live Game Score Relay -> Updates RAM map & broadcasts via Socket.IO immediately (Zero MongoDB write)
router.post('/game-score', authMiddleware, async (req, res) => {
  try {
    const { gameName, score, level, stats, submissionId, matchId, chatId, gameMode, localProfile } = req.body;
    const userId = req.userId || req.user?.id || req.user?.userId;

    // Enforce trusted match context: prohibit submitting Chat Games as competitive scores
    const isChatMatch = Boolean(
      matchId ||
      chatId ||
      stats?.matchId ||
      stats?.chatId ||
      gameMode === 'chat' ||
      gameMode === 'friend' ||
      stats?.mode === 'chat' ||
      stats?.mode === 'friend' ||
      (matchId && chessMatchManager.getMatch(matchId))
    );

    if (isChatMatch) {
      return res.status(400).json({
        error: 'CASUAL_GAME_ISOLATION',
        message: 'Chat Game matches are strictly casual and cannot be submitted to competitive leaderboards.'
      });
    }

    const gameKey = normalizeGameKey(gameName);
    const rawScore = parseInt(score || '0', 10);
    const rawLevel = Math.max(1, parseInt(level || '1', 10));

    if (isNaN(rawScore) || rawScore < 0) {
      return res.status(400).json({ error: 'Invalid score' });
    }

    if (gameKey === 'chess') {
      const maxAllowedForLevel = rawLevel * 100;
      if (rawScore > maxAllowedForLevel) {
        return res.status(400).json({
          error: 'SCORE_EXCEEDS_MAX_LEVEL',
          message: `Score ${rawScore} exceeds maximum allowed score (${maxAllowedForLevel}) for Chess Level ${rawLevel}.`
        });
      }
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(userId);
    const user = await User.findOne({
      $or: [
        { id: userId },
        ...(isObjectId ? [{ _id: userId }] : []),
        { username: userId }
      ]
    }).select('id _id username displayName avatar bio status gender isPro proTier pulseSparks createdAt').lean();

    const resolvedUserId = user ? (user.id || (user._id ? user._id.toString() : userId)) : userId;

    const updateResult = applyLiveScoreUpdate({
      user,
      resolvedUserId,
      gameName,
      score: rawScore,
      level: rawLevel,
      stats,
      submissionId,
      localProfile
    });

    const { rank1UserId, rank2UserId } = getRankedIds();
    const isNowRank1 = rank1UserId === resolvedUserId;
    const isNowRank2 = rank2UserId === resolvedUserId;

    const leaderboardList = getLeaderboardList('all', rank1UserId, rank2UserId);
    const categoryLeaderboard = getLeaderboardList(gameKey, rank1UserId, rank2UserId);

    const io = req.app.get('io');
    if (io) {
      io.emit('leaderboard_updated', {
        category: 'all',
        gameCategory: gameKey,
        leaderboard: leaderboardList,
        categoryLeaderboard
      });
      io.emit('leaderboard_list', leaderboardList);
    }

    res.json({
      success: true,
      storageMode: 'localStorage',
      duplicate: Boolean(updateResult.duplicate),
      rewardSparks: 0,
      newSparksBalance: user?.pulseSparks || 0,
      streakDays: updateResult.rec?.streakDays || 0,
      hasKingCrown: isNowRank1,
      hasSilverCrown: isNowRank2,
      totalScore: updateResult.newTotalScore || updateResult.currentScore || 0,
      level: updateResult.newLevel || updateResult.level || 1,
      leaderboard: leaderboardList,
      categoryLeaderboard
    });
  } catch (err) {
    console.error('Error relaying live game score:', err);
    res.status(500).json({ error: 'Failed to submit game score' });
  }
});

// Batch live sync for offline queue & mobile localStorage profile
router.post('/sync-offline-scores', authMiddleware, async (req, res) => {
  try {
    const { submissions, localProfile } = req.body || {};
    const userId = req.userId || req.user?.id || req.user?.userId;
    const isObjectId = mongoose.Types.ObjectId.isValid(userId);
    const user = await User.findOne({
      $or: [
        { id: userId },
        ...(isObjectId ? [{ _id: userId }] : []),
        { username: userId }
      ]
    }).select('id _id username displayName avatar bio status gender isPro proTier createdAt').lean();

    const resolvedUserId = user ? (user.id || (user._id ? user._id.toString() : userId)) : userId;
    const rec = getOrCreateLiveRecord(user, resolvedUserId);

    let syncedCount = 0;
    if (localProfile) {
      mergeLocalSnapshotIntoRecord(rec, localProfile);
      syncedCount = Array.isArray(submissions) ? submissions.length : 1;
    } else if (Array.isArray(submissions)) {
      for (const sub of submissions) {
        if (!sub || typeof sub !== 'object') continue;
        const r = applyLiveScoreUpdate({
          user,
          resolvedUserId,
          gameName: sub.gameName,
          score: sub.score,
          level: sub.level,
          stats: sub.stats,
          submissionId: sub.submissionId
        });
        if (!r.duplicate) syncedCount++;
      }
    }

    const { rank1UserId, rank2UserId } = getRankedIds();
    const updatedLeaderboard = getLeaderboardList('all', rank1UserId, rank2UserId);

    const io = req.app.get('io');
    if (io && syncedCount > 0) {
      io.emit('leaderboard_updated', {
        category: 'all',
        leaderboard: updatedLeaderboard
      });
    }

    res.json({
      success: true,
      storageMode: 'localStorage',
      syncedCount,
      totalScore: rec.score || 0,
      leaderboard: updatedLeaderboard
    });
  } catch (err) {
    console.error('Error syncing offline scores:', err);
    res.status(500).json({ error: 'Failed to sync offline scores' });
  }
});

// Accessible Public Player Gaming Profile (Reads User identity + Live RAM stats)
router.get('/profile/:targetUserId', authMiddleware, async (req, res) => {
  try {
    const { targetUserId } = req.params;
    if (!targetUserId) return res.status(400).json({ error: 'User ID is required' });

    const isObjectId = mongoose.Types.ObjectId.isValid(targetUserId);
    const userDoc = await User.findOne({
      $or: [
        { id: targetUserId },
        ...(isObjectId ? [{ _id: targetUserId }] : []),
        { username: targetUserId }
      ]
    }).select('id _id username displayName avatar gender bio status isPro proTier proExpiresAt createdAt').lean();

    if (!userDoc) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const resolvedId = userDoc.id || (userDoc._id ? userDoc._id.toString() : targetUserId);
    const liveRec = livePlayersMap.get(resolvedId) || livePlayersMap.get(targetUserId) || null;

    const currentScore = liveRec?.score || 0;
    const currentPlays = liveRec?.gamesPlayed || 0;
    const gameStats = liveRec?.gameStats || createEmptyGameStats();
    const streak = liveRec?.streakDays || 0;

    const allRanked = getLeaderboardList('all');
    const foundRankIdx = allRanked.findIndex((r) => r.userId === resolvedId);
    const globalRank = foundRankIdx >= 0 ? foundRankIdx + 1 : 1;

    const achievements = [];
    if (currentScore >= 100) achievements.push({ id: 'centurion', title: 'Centurion', desc: 'Earned 100+ global points', icon: '⭐' });
    if (currentScore >= 500) achievements.push({ id: 'high_roller', title: 'High Roller', desc: 'Earned 500+ global points', icon: '💎' });
    if (currentScore >= 1000) achievements.push({ id: 'grand_master', title: 'Grand Master', desc: 'Crossed 1,000+ gaming points', icon: '👑' });
    if (streak >= 3) achievements.push({ id: 'flame_keeper', title: 'Flame Keeper', desc: 'Maintained 3-day gaming streak', icon: '🔥' });
    if (streak >= 7) achievements.push({ id: 'legendary_streak', title: 'Legendary Streak', desc: 'Completed full 7-day gaming quest', icon: '⚡' });
    if ((gameStats.temple?.bestDistance || 0) >= 300) achievements.push({ id: 'jungle_raider', title: 'Jungle Raider', desc: 'Ran 300m+ in Pulse Runner 3D', icon: '🗿' });
    if ((gameStats.candy?.maxLevel || 1) >= 3) achievements.push({ id: 'sugar_master', title: 'Gem Master', desc: 'Passed Level 3 in Gem Rush Pop', icon: '💎' });
    if ((gameStats.blocks?.maxLevel || 1) >= 4) achievements.push({ id: 'block_architect', title: 'Block Architect', desc: 'Reached Level 4+ in Pulse Blocks 8×8', icon: '🧩' });
    if ((gameStats.tictactoe?.wins || 0) >= 3) achievements.push({ id: 'ai_slayer', title: 'AI Slayer', desc: 'Defeated Master AI 3+ times', icon: '🤖' });
    if ((gameStats.arrow?.maxLevel || 1) >= 5) achievements.push({ id: 'puzzle_tactician', title: 'Puzzle Tactician', desc: 'Cleared Level 5 in Arrow Puzzle', icon: '🎯' });
    if ((gameStats.chess?.wins || 0) >= 1) achievements.push({ id: 'grandmaster_initiate', title: 'Grandmaster Initiate', desc: 'Defeated Computer Chess AI', icon: '♟️' });

    const isGenuinelyPro = Boolean(userDoc.isPro && (!userDoc.proExpiresAt || new Date(userDoc.proExpiresAt) > new Date()));

    res.json({
      success: true,
      player: {
        userId: resolvedId,
        username: userDoc.username || '',
        displayName: userDoc.displayName || userDoc.username || 'Player',
        avatar: userDoc.avatar || '',
        gender: userDoc.gender || '',
        bio: userDoc.bio || userDoc.status || '',
        isPro: isGenuinelyPro,
        proTier: isGenuinelyPro ? (userDoc.proTier || 'pro') : 'none',
        hasKingCrown: globalRank === 1 && currentScore > 0,
        hasSilverCrown: globalRank === 2 && currentScore > 0,
        hasStreakCrown: streak >= 7,
        gamingStreakCount: streak,
        globalRank,
        totalScore: currentScore,
        arrowLevel: gameStats.arrow?.maxLevel || 1,
        gamesPlayed: currentPlays,
        gameStats,
        achievements,
        memberSince: userDoc.createdAt || null
      }
    });
  } catch (err) {
    console.error('Error fetching player profile:', err);
    res.status(500).json({ error: 'Failed to load player profile' });
  }
});

// Ad Reward fallback (No DB mutation)
router.post('/claim-ad-reward', authMiddleware, async (req, res) => {
  res.json({ success: true, rewardSparks: 0 });
});

module.exports = router;
