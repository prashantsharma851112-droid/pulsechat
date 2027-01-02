/**
 * gameStorage.js
 * PulseChat Central Mobile-Local Game Scoring, Level Persistence & Live Relay Engine
 * Keeps 100% of game scores, levels, streaks, and stats in device localStorage
 * (zero MongoDB game storage), while relaying live snapshots for real-time leaderboard sync.
 */

import { BACKEND_URL } from './config';

const BESTS_KEY = 'pulsechat_game_bests';
const PENDING_QUEUE_KEY = 'pulsechat_pending_game_scores';
const TOTAL_SCORE_KEY = 'pulsechat_total_offline_score';
const LEADERBOARD_CACHE_PREFIX = 'pulsechat_cached_leaderboard_';
const LOCAL_PROFILE_KEY = 'pulsechat_local_game_profile_v2';

// Standardized game categories
export const GAME_METADATA = {
  arrow: {
    key: 'arrow',
    name: 'Arrow Puzzle',
    category: 'puzzle',
    icon: '🎯',
    badge: 'RANKED • #1',
    is3D: false,
    offlineReady: true,
    scoringRule: '+10 pts per cleared arrow, +50 pts level clear bonus'
  },
  temple: {
    key: 'temple',
    name: 'Pulse Runner 3D',
    category: 'runner',
    icon: '🗿',
    badge: '3D REAL-TIME',
    is3D: true,
    offlineReady: true,
    scoringRule: '+1 pt per 10m run distance, +5 pts per collected coin'
  },
  candy: {
    key: 'candy',
    name: 'Gem Rush Pop',
    category: 'arcade',
    icon: '💎',
    badge: 'MATCH 3',
    is3D: false,
    offlineReady: true,
    scoringRule: '30 pts per Match-3, 60 pts Match-4, 120 pts Match-5 + combo multiplier'
  },
  blocks: {
    key: 'blocks',
    name: 'Pulse Blocks',
    category: 'puzzle',
    icon: '🧩',
    badge: '8x8 PUZZLE',
    is3D: false,
    offlineReady: true,
    scoringRule: '+10 pts per placed block, +100x combo multiplier per cleared row/column'
  },
  tapper: {
    key: 'tapper',
    name: 'Speed Tapper',
    category: 'reflex',
    icon: '⚡',
    badge: 'REFLEX 15s',
    is3D: false,
    offlineReady: true,
    scoringRule: '+10 pts per rapid glowing pulse tap within 15 seconds'
  },
  tictactoe: {
    key: 'tictactoe',
    name: 'Tic-Tac-Toe Arena',
    category: 'ai_arena',
    icon: '❌⭕',
    badge: 'MASTER AI',
    is3D: false,
    offlineReady: true,
    scoringRule: '+25 pts hard win, +15 pts medium, +10 pts easy, +5 pts draw'
  },
  chess: {
    key: 'chess',
    name: '3D Chess',
    category: 'strategy',
    icon: '♟️',
    badge: '3D AI MASTER',
    is3D: true,
    offlineReady: true,
    scoringRule: '+100 pts per AI win x Level, +25 pts per draw'
  },
  draw: {
    key: 'draw',
    name: 'Whiteboard Studio',
    category: 'creative',
    icon: '🎨',
    badge: 'CREATIVE',
    is3D: false,
    offlineReady: true,
    scoringRule: 'Free creative art studio with direct device PNG saving'
  }
};

/**
 * Normalizes game name to canonical game key
 */
export function normalizeGameKey(name) {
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

function createDefaultProfile() {
  return {
    totalScore: 0,
    gamesPlayed: 0,
    maxLevel: 1,
    dailyStreak: {
      streakDays: 0,
      lastDate: ''
    },
    recentSubmissionIds: [],
    gameStats: {
      arrow: { bestScore: 0, currentLevel: 1, maxLevel: 1, gamesPlayed: 0 },
      temple: { bestScore: 0, bestDistance: 0, totalCoins: 0, maxLevel: 1, gamesPlayed: 0 },
      candy: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
      blocks: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
      chess: { bestScore: 0, maxLevel: 1, wins: 0, draws: 0, losses: 0, gamesPlayed: 0 },
      tapper: { bestScore: 0, maxLevel: 1, gamesPlayed: 0 },
      tictactoe: { bestScore: 0, maxLevel: 1, wins: 0, draws: 0, losses: 0, gamesPlayed: 0 }
    }
  };
}

function readIntLs(key, fallback = 0) {
  try {
    const val = parseInt(localStorage.getItem(key) || String(fallback), 10);
    return Number.isFinite(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Reads complete local gaming profile from device localStorage,
 * reconciling any legacy per-game localStorage keys seamlessly.
 */
export function getLocalGameProfile() {
  const base = createDefaultProfile();
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        base.totalScore = Math.max(0, Number(parsed.totalScore) || 0);
        base.gamesPlayed = Math.max(0, Number(parsed.gamesPlayed) || 0);
        base.maxLevel = Math.max(1, Number(parsed.maxLevel) || 1);
        if (parsed.dailyStreak) {
          base.dailyStreak = {
            streakDays: Math.max(0, Number(parsed.dailyStreak.streakDays) || 0),
            lastDate: String(parsed.dailyStreak.lastDate || '')
          };
        }
        if (Array.isArray(parsed.recentSubmissionIds)) {
          base.recentSubmissionIds = parsed.recentSubmissionIds.slice(-60);
        }
        if (parsed.gameStats && typeof parsed.gameStats === 'object') {
          Object.keys(base.gameStats).forEach((k) => {
            if (parsed.gameStats[k]) {
              base.gameStats[k] = { ...base.gameStats[k], ...parsed.gameStats[k] };
            }
          });
        }
      }
    }
  } catch {}

  // Hydrate from per-game localStorage keys so existing local progress is never lost
  const legacyBests = getLocalGameBests();
  const legacyTotal = readIntLs(TOTAL_SCORE_KEY, 0);
  if (legacyTotal > base.totalScore) base.totalScore = legacyTotal;

  const arrowLvl = Math.max(1, readIntLs('pulsechat_arrow_level', 1));
  const arrowMax = Math.max(arrowLvl, readIntLs('pulsechat_arrow_max_level', 1));
  base.gameStats.arrow.currentLevel = Math.max(base.gameStats.arrow.currentLevel || 1, arrowLvl);
  base.gameStats.arrow.maxLevel = Math.max(base.gameStats.arrow.maxLevel || 1, arrowMax);
  base.gameStats.arrow.bestScore = Math.max(base.gameStats.arrow.bestScore || 0, legacyBests.arrow || 0);

  const candyLvl = Math.max(1, readIntLs('pulsechat_candy_crush_level', 1));
  const candyBest = Math.max(0, readIntLs('pulsechat_candy_crush_high_score', 0));
  base.gameStats.candy.maxLevel = Math.max(base.gameStats.candy.maxLevel || 1, candyLvl);
  base.gameStats.candy.bestScore = Math.max(base.gameStats.candy.bestScore || 0, candyBest, legacyBests.candy || 0);

  const templeBest = Math.max(0, readIntLs('pulsechat_temple_highscore', 0));
  base.gameStats.temple.bestScore = Math.max(base.gameStats.temple.bestScore || 0, templeBest, legacyBests.temple || 0);

  const blocksBest = Math.max(0, readIntLs('pulsechat_blocks_puzzle_best_v1', 0));
  base.gameStats.blocks.bestScore = Math.max(base.gameStats.blocks.bestScore || 0, blocksBest, legacyBests.blocks || 0);

  const chessLvl = Math.max(1, readIntLs('pulsechat_chess_max_level', 1));
  base.gameStats.chess.maxLevel = Math.max(base.gameStats.chess.maxLevel || 1, chessLvl);
  base.gameStats.chess.bestScore = Math.max(base.gameStats.chess.bestScore || 0, legacyBests.chess || 0);

  base.gameStats.tapper.bestScore = Math.max(base.gameStats.tapper.bestScore || 0, legacyBests.tapper || 0);
  base.gameStats.tictactoe.bestScore = Math.max(base.gameStats.tictactoe.bestScore || 0, legacyBests.tictactoe || 0);

  // Recompute unified maxLevel & streak freshness
  const todayStr = new Date().toISOString().split('T')[0];
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  if (base.dailyStreak.lastDate && base.dailyStreak.lastDate !== todayStr && base.dailyStreak.lastDate !== yesterdayStr) {
    base.dailyStreak.streakDays = 0;
  }

  base.maxLevel = Math.max(
    1,
    base.gameStats.arrow.maxLevel || 1,
    base.gameStats.candy.maxLevel || 1,
    base.gameStats.blocks.maxLevel || 1,
    base.gameStats.temple.maxLevel || 1,
    base.gameStats.chess.maxLevel || 1,
    base.gameStats.tapper.maxLevel || 1,
    base.gameStats.tictactoe.maxLevel || 1
  );

  return base;
}

function saveLocalGameProfile(profile) {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
    localStorage.setItem(TOTAL_SCORE_KEY, String(profile.totalScore || 0));

    const bestsMap = {};
    Object.keys(profile.gameStats || {}).forEach((k) => {
      bestsMap[k] = profile.gameStats[k]?.bestScore || 0;
    });
    localStorage.setItem(BESTS_KEY, JSON.stringify(bestsMap));
  } catch (e) {
    console.warn('gameStorage: saveLocalGameProfile error:', e);
  }
}

export function setLocalArrowLevel(targetLevel, isUnlock = false) {
  const lvl = Math.max(1, parseInt(targetLevel || '1', 10) || 1);
  const profile = getLocalGameProfile();
  profile.gameStats.arrow.currentLevel = lvl;
  if (isUnlock || lvl > (profile.gameStats.arrow.maxLevel || 1)) {
    profile.gameStats.arrow.maxLevel = Math.max(profile.gameStats.arrow.maxLevel || 1, lvl);
  }
  profile.maxLevel = Math.max(profile.maxLevel || 1, profile.gameStats.arrow.maxLevel);
  saveLocalGameProfile(profile);
  try {
    localStorage.setItem('pulsechat_arrow_level', String(lvl));
    localStorage.setItem('pulsechat_arrow_max_level', String(profile.gameStats.arrow.maxLevel));
  } catch {}
  return profile;
}

/**
 * Retrieve all local personal bests
 */
export function getLocalGameBests() {
  try {
    const raw = localStorage.getItem(BESTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Retrieve personal best for a specific game
 */
export function getGamePersonalBest(gameNameOrKey) {
  const key = normalizeGameKey(gameNameOrKey);
  const bests = getLocalGameBests();
  return bests[key] || 0;
}

/**
 * Record a game update locally in device localStorage.
 * Handles personal bests, max levels, total points, streaks, and live broadcast queue.
 */
export function recordLocalGameScore({ gameName, score, level = 1, stats = {} }) {
  const rawScore = Math.max(0, parseInt(score || '0', 10) || 0);
  const rawLevel = Math.max(1, parseInt(level || '1', 10) || 1);
  const gameKey = normalizeGameKey(gameName);
  const runBestCandidate = Math.max(rawScore, parseInt(stats?.runBestScore || '0', 10) || 0);

  const profile = getLocalGameProfile();
  const entry = profile.gameStats[gameKey] || { bestScore: 0, maxLevel: 1, gamesPlayed: 0 };

  const prevBest = entry.bestScore || 0;
  const isNewPersonalBest = runBestCandidate > prevBest;
  entry.bestScore = Math.max(prevBest, runBestCandidate);
  entry.maxLevel = Math.max(entry.maxLevel || 1, rawLevel);
  if (!stats?.skipPlayIncrement) {
    entry.gamesPlayed = (entry.gamesPlayed || 0) + 1;
    profile.gamesPlayed = (profile.gamesPlayed || 0) + 1;
  }

  if (gameKey === 'arrow') {
    entry.currentLevel = rawLevel;
  } else if (gameKey === 'temple') {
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

  profile.gameStats[gameKey] = entry;
  profile.totalScore = Math.max(0, (profile.totalScore || 0) + rawScore);
  profile.maxLevel = Math.max(profile.maxLevel || 1, entry.maxLevel || 1);

  // Update local 7-day gaming streak cleanly on device
  const todayStr = new Date().toISOString().split('T')[0];
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  if (profile.dailyStreak.lastDate !== todayStr) {
    if (profile.dailyStreak.lastDate === yesterdayStr) {
      profile.dailyStreak.streakDays = Math.min(7, (profile.dailyStreak.streakDays || 0) + 1);
    } else {
      profile.dailyStreak.streakDays = 1;
    }
    profile.dailyStreak.lastDate = todayStr;
  }

  const submissionId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  profile.recentSubmissionIds = [...(profile.recentSubmissionIds || []), submissionId].slice(-60);
  saveLocalGameProfile(profile);

  // Enqueue into pending sync buffer for online real-time relay
  const submissionItem = {
    submissionId,
    gameKey,
    gameName: GAME_METADATA[gameKey]?.name || gameName,
    score: rawScore,
    level: rawLevel,
    stats,
    completedAt: new Date().toISOString()
  };

  try {
    const queue = getPendingGameScores();
    queue.push(submissionItem);
    if (queue.length > 60) queue.shift();
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(queue));
  } catch (e) {
    console.warn('gameStorage: Error queueing pending score:', e);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pulsechat_local_score_updated', {
      detail: {
        gameKey,
        score: rawScore,
        level: rawLevel,
        isNewPersonalBest,
        submissionId,
        profile
      }
    }));
  }

  return {
    submissionId,
    isNewPersonalBest,
    localTotalScore: profile.totalScore,
    maxLevel: profile.maxLevel,
    gameKey,
    profile
  };
}

/**
 * Retrieve all pending un-synchronized game score submissions
 */
export function getPendingGameScores() {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Remove specific submission IDs after live relay confirmation
 */
export function removePendingScores(syncedIds = []) {
  if (!Array.isArray(syncedIds) || syncedIds.length === 0) return;
  try {
    const syncedSet = new Set(syncedIds.map(String));
    const queue = getPendingGameScores();
    const remaining = queue.filter(item => !syncedSet.has(String(item.submissionId)));
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(remaining));
  } catch (e) {
    console.warn('gameStorage: Error removing pending scores:', e);
  }
}

/**
 * Relay local mobile storage gaming profile to the live RAM leaderboard (zero DB write).
 */
export async function syncLocalProfileToLiveRelay(token) {
  if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) return null;
  const profile = getLocalGameProfile();
  try {
    const res = await fetch(`${BACKEND_URL}/api/zone/sync-local-profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        totalScore: profile.totalScore,
        gamesPlayed: profile.gamesPlayed,
        maxLevel: profile.maxLevel,
        streakDays: profile.dailyStreak?.streakDays || 0,
        gameStats: profile.gameStats
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.leaderboard)) {
        cacheLeaderboard('all', data.leaderboard);
      }
      return data;
    }
  } catch {}
  return null;
}

/**
 * Sync pending local queue + local profile to live RAM leaderboard when back online.
 */
export async function syncPendingScores(token) {
  if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { syncedCount: 0, pendingRemaining: getPendingGameScores().length, isOffline: true };
  }

  const pendingQueue = getPendingGameScores();
  const profile = getLocalGameProfile();

  try {
    const res = await fetch(`${BACKEND_URL}/api/zone/sync-offline-scores`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        submissions: pendingQueue,
        localProfile: {
          totalScore: profile.totalScore,
          gamesPlayed: profile.gamesPlayed,
          maxLevel: profile.maxLevel,
          streakDays: profile.dailyStreak?.streakDays || 0,
          gameStats: profile.gameStats
        }
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        const processedIds = pendingQueue.map(p => p.submissionId);
        removePendingScores(processedIds);

        if (Array.isArray(data.leaderboard)) {
          cacheLeaderboard('all', data.leaderboard);
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('pulsechat_scores_synced_success', { detail: data }));
        }

        return {
          success: true,
          syncedCount: data.syncedCount || pendingQueue.length,
          pendingRemaining: getPendingGameScores().length,
          leaderboard: data.leaderboard
        };
      }
    }
  } catch (err) {
    console.warn('gameStorage: Live relay sync retry queued:', err.message);
  }

  return { syncedCount: 0, pendingRemaining: getPendingGameScores().length, failed: true };
}

/**
 * Build a live leaderboard row from the current user's mobile localStorage profile
 * and merge/re-rank cleanly against any server/cached entries for zero-latency updates.
 */
export function mergeSelfAndLiveLeaderboard(list = [], category = 'all', currentUser = null, profileOverride = null) {
  const safeList = Array.isArray(list) ? list.filter(Boolean) : [];
  const profile = profileOverride || getLocalGameProfile();
  const myId = currentUser?.id || currentUser?._id;
  const myName = currentUser?.displayName || currentUser?.username || 'You';

  const getScoreAndLevelForCat = (statsObj, rootTotal, rootLvl) => {
    if (category === 'temple') {
      const t = statsObj?.temple || {};
      return {
        score: Number(t.bestScore) || 0,
        level: Math.max(1, Number(t.maxLevel) || 1),
        detail: `${Number(t.bestDistance || t.bestScore || 0)}m run`
      };
    }
    if (category === 'arrow') {
      const a = statsObj?.arrow || {};
      return {
        score: Number(a.bestScore) || 0,
        level: Math.max(1, Number(a.maxLevel) || 1),
        detail: `Level ${Math.max(1, Number(a.maxLevel) || 1)}`
      };
    }
    if (category === 'candy') {
      const c = statsObj?.candy || {};
      return {
        score: Number(c.bestScore) || 0,
        level: Math.max(1, Number(c.maxLevel) || 1),
        detail: `Level ${Math.max(1, Number(c.maxLevel) || 1)}`
      };
    }
    if (category === 'blocks') {
      const b = statsObj?.blocks || {};
      return {
        score: Number(b.bestScore) || 0,
        level: Math.max(1, Number(b.maxLevel) || 1),
        detail: `Level ${Math.max(1, Number(b.maxLevel) || 1)}`
      };
    }
    if (category === 'tapper') {
      const tp = statsObj?.tapper || {};
      return {
        score: Number(tp.bestScore) || 0,
        level: Math.max(1, Number(tp.maxLevel) || 1),
        detail: `${Number(tp.bestScore) || 0} taps/15s`
      };
    }
    if (category === 'tictactoe') {
      const ttt = statsObj?.tictactoe || {};
      const wins = Number(ttt.wins) || 0;
      return {
        score: Number(ttt.bestScore) || (wins * 25),
        level: Math.max(1, Number(ttt.maxLevel) || wins + 1),
        detail: `${wins} Wins`
      };
    }
    if (category === 'chess') {
      const ch = statsObj?.chess || {};
      const wins = Number(ch.wins) || 0;
      return {
        score: Number(ch.bestScore) || (wins * 100),
        level: Math.max(1, Number(ch.maxLevel) || 1),
        detail: `Level ${Math.max(1, Number(ch.maxLevel) || 1)} • ${wins}W`
      };
    }

    const derivedMaxLevel = Math.max(
      1,
      Number(rootLvl) || 1,
      Number(statsObj?.arrow?.maxLevel) || 1,
      Number(statsObj?.candy?.maxLevel) || 1,
      Number(statsObj?.blocks?.maxLevel) || 1,
      Number(statsObj?.temple?.maxLevel) || 1,
      Number(statsObj?.chess?.maxLevel) || 1
    );
    return {
      score: Math.max(0, Number(rootTotal) || 0),
      level: derivedMaxLevel,
      detail: `Level ${derivedMaxLevel}`
    };
  };

  const mergedMap = new Map();
  safeList.forEach((item, idx) => {
    const key = String(item.userId || item.id || `row_${idx}`);
    mergedMap.set(key, { ...item });
  });

  if (myId) {
    const myKey = String(myId);
    const existingSelf = mergedMap.get(myKey) || {};
    const myMetrics = getScoreAndLevelForCat(profile.gameStats, profile.totalScore, profile.maxLevel);
    const hasProgress = myMetrics.score > 0 || myMetrics.level > 1 || (profile.gamesPlayed || 0) > 0;

    if (hasProgress || existingSelf.userId) {
      mergedMap.set(myKey, {
        ...existingSelf,
        id: myKey,
        userId: myKey,
        displayName: existingSelf.displayName || myName,
        username: existingSelf.username || currentUser?.username || '',
        avatar: existingSelf.avatar || currentUser?.avatar || '',
        score: Math.max(Number(existingSelf.score) || 0, myMetrics.score),
        totalScore: Math.max(Number(existingSelf.totalScore) || 0, profile.totalScore || 0),
        level: Math.max(Number(existingSelf.level) || 1, myMetrics.level),
        detail: myMetrics.score >= (Number(existingSelf.score) || 0) ? myMetrics.detail : (existingSelf.detail || myMetrics.detail),
        gamesPlayed: Math.max(Number(existingSelf.gamesPlayed) || 0, profile.gamesPlayed || 0),
        gameStats: profile.gameStats,
        hasStreakCrown: Boolean((profile.dailyStreak?.streakDays || 0) >= 7 || existingSelf.hasStreakCrown),
        timestamp: new Date().toISOString()
      });
    }
  }

  const finalRows = Array.from(mergedMap.values())
    .filter((row) => category === 'all' || (Number(row.score) || 0) > 0 || (Number(row.level) || 1) > 1)
    .sort((a, b) => {
      const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
      if (scoreDiff !== 0) return scoreDiff;
      const lvlDiff = (Number(b.level) || 1) - (Number(a.level) || 1);
      if (lvlDiff !== 0) return lvlDiff;
      return (Number(b.gamesPlayed) || 0) - (Number(a.gamesPlayed) || 0);
    })
    .slice(0, 30)
    .map((row, idx) => ({
      ...row,
      hasKingCrown: idx === 0,
      hasSilverCrown: idx === 1
    }));

  return finalRows;
}

/**
 * Cache leaderboard list locally with timestamp for offline viewing
 */
export function cacheLeaderboard(category = 'all', list = []) {
  if (!Array.isArray(list)) return;
  try {
    const payload = {
      category,
      cachedAt: Date.now(),
      list
    };
    localStorage.setItem(`${LEADERBOARD_CACHE_PREFIX}${category}`, JSON.stringify(payload));
  } catch (_) {}
}

/**
 * Read cached leaderboard from local storage
 */
export function getCachedLeaderboard(category = 'all') {
  try {
    const raw = localStorage.getItem(`${LEADERBOARD_CACHE_PREFIX}${category}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      list: parsed.list || [],
      cachedAt: parsed.cachedAt || Date.now(),
      ageMs: Date.now() - (parsed.cachedAt || 0)
    };
  } catch {
    return null;
  }
}

/**
 * Format relative time for offline leaderboard indicator (e.g., "5m ago")
 */
export function formatCacheAge(cachedAt) {
  if (!cachedAt) return 'Offline cache';
  const diffSec = Math.floor((Date.now() - cachedAt) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
