import React, { useState, useEffect, useContext, Suspense, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { X, Trophy, Gamepad2, Flame, Clock, Play, RotateCcw, Sparkles, Award, ArrowLeft, Loader2, WifiOff, RefreshCw, Heart } from 'lucide-react';
import { BACKEND_URL } from '../../utils/config';
import { playSound } from '../../utils/audio';
import { lazyWithRetry } from '../../utils/lazyRetry';
import { useBackHandler } from '../../utils/backNavigation';
import PlayerProfileModal from './PlayerProfileModal';
import {
  recordLocalGameScore,
  syncPendingScores,
  syncLocalProfileToLiveRelay,
  mergeSelfAndLiveLeaderboard,
  removePendingScores,
  cacheLeaderboard,
  getCachedLeaderboard,
  formatCacheAge,
  getGamePersonalBest,
  getLocalGameBests,
  getLocalGameProfile
} from '../../utils/gameStorage';

// Core arcade games imported directly for instant offline gameplay
import ArrowPuzzleGame from './ArrowPuzzleGame';
import TicTacToeAIGame from './TicTacToeAIGame';
import OfflineWhiteboardGame from './OfflineWhiteboardGame';
const TempleRunGame = lazyWithRetry(() => import('./TempleRunGame'));
const CandyCrushGame = lazyWithRetry(() => import('./CandyCrushGame'));
const PulseChessGame = lazyWithRetry(() => import('./PulseChessGame'));
const PulseBlockPuzzleGame = lazyWithRetry(() => import('./PulseBlockPuzzleGame'));
const CoupleGamesHub = lazyWithRetry(() => import('./CoupleGamesHub'));
// =========================================================================
// ATOMIC ISOLATED ARCADE & LEADERBOARD COMPONENTS (React.memo + 0ms GPU Tap Feedback)
// =========================================================================

export const ZoneGameLauncherCard = React.memo(function ZoneGameLauncherCard({
  icon,
  iconBg,
  title,
  subtitle,
  badge,
  variant = 'row',
  cardBg,
  cardBorder,
  cardShadow,
  onPlay
}) {
  if (variant === 'tile') {
    return (
      <div
        onClick={onPlay}
        className="interactive-tap"
        style={{
          background: cardBg,
          border: cardBorder,
          borderRadius: '18px',
          padding: '13px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '10px',
          minHeight: '142px',
          cursor: 'pointer',
          transform: 'translateZ(0)',
          willChange: 'transform',
          transition: 'transform 0.12s cubic-bezier(0.2, 0, 0, 1), opacity 0.12s ease',
          boxShadow: cardShadow
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: iconBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
              boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
              flexShrink: 0
            }}>
              {icon}
            </div>
            {badge && (
              <span style={{
                fontSize: '0.58rem',
                fontWeight: 800,
                letterSpacing: '0.4px',
                color: '#cbd5e1',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                padding: '2px 7px',
                borderRadius: '999px',
                whiteSpace: 'nowrap'
              }}>
                {badge}
              </span>
            )}
          </div>
          <div style={{
            fontWeight: 800,
            fontSize: '0.9rem',
            color: '#f8fafc',
            marginTop: '10px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {title}
          </div>
          {subtitle && (
            <div style={{
              fontSize: '0.68rem',
              color: '#94a3b8',
              marginTop: '2px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {subtitle}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onPlay(); }}
          className="interactive-tap"
          style={{
            width: '100%',
            background: iconBg,
            color: '#fff',
            border: 'none',
            borderRadius: '10px',
            padding: '7px 10px',
            fontWeight: 900,
            fontSize: '0.74rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
            willChange: 'transform',
            transform: 'translateZ(0)'
          }}
        >
          <Play size={12} fill="#fff" /> PLAY
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={onPlay}
      className="interactive-tap"
      style={{
        background: cardBg,
        border: cardBorder,
        borderRadius: '18px',
        padding: '13px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        cursor: 'pointer',
        transform: 'translateZ(0)',
        willChange: 'transform',
        transition: 'transform 0.12s cubic-bezier(0.2, 0, 0, 1), opacity 0.12s ease',
        boxShadow: cardShadow
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
        <div style={{
          width: '46px',
          height: '46px',
          borderRadius: '13px',
          background: iconBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.55rem',
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          flexShrink: 0
        }}>
          {icon}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{
            fontWeight: 900,
            fontSize: '0.96rem',
            color: '#fff',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {title}
          </div>
          {(badge || subtitle) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
              {badge && (
                <span style={{
                  fontSize: '0.56rem',
                  fontWeight: 800,
                  background: 'rgba(251, 191, 36, 0.2)',
                  color: '#fcd34d',
                  border: '1px solid rgba(251, 191, 36, 0.4)',
                  padding: '1px 6px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}>
                  {badge}
                </span>
              )}
              {subtitle && (
                <span style={{
                  fontSize: '0.68rem',
                  color: '#cbd5e1',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {subtitle}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onPlay(); }}
        className="interactive-tap"
        style={{
          background: iconBg,
          color: '#fff',
          border: 'none',
          borderRadius: '11px',
          padding: '8px 15px',
          fontWeight: 900,
          fontSize: '0.78rem',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          willChange: 'transform',
          transform: 'translateZ(0)',
          whiteSpace: 'nowrap',
          flexShrink: 0
        }}
      >
        <Play size={12} fill="#fff" /> PLAY
      </button>
    </div>
  );
});

export const ZoneLeaderboardRow = React.memo(function ZoneLeaderboardRow({
  item,
  idx,
  onSelectPlayer
}) {
  const handleClick = useCallback(() => {
    const targetId = item.userId || item.id;
    if (targetId && onSelectPlayer) {
      onSelectPlayer(targetId);
    }
  }, [item.userId, item.id, onSelectPlayer]);

  const rawDetail = String(item.detail || item.gameName || '').trim();
  const levelDetailMatch = rawDetail.match(/^Level\s+(\d+)(?:\s*•\s*(.+))?$/i);
  const displayLevel = levelDetailMatch ? Number(levelDetailMatch[1]) : (item.level || 1);
  const detailText = levelDetailMatch ? (levelDetailMatch[2] || '').trim() : rawDetail;

  return (
    <div
      onClick={handleClick}
      role="button"
      tabIndex={0}
      aria-label={`View gaming profile for ${item.displayName || 'player'}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className="interactive-tap cursor-pointer"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 12px',
        borderRadius: '16px',
        background: idx === 0
          ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(234, 179, 8, 0.1) 100%)'
          : idx === 1
          ? 'linear-gradient(135deg, rgba(203, 213, 225, 0.2) 0%, rgba(148, 163, 184, 0.1) 100%)'
          : 'var(--hover-bg)',
        contain: 'content',
        transform: 'translateZ(0)',
        willChange: 'transform',
        border: idx === 0
          ? '1.5px solid rgba(245, 158, 11, 0.6)'
          : idx === 1
          ? '1.5px solid rgba(203, 213, 225, 0.6)'
          : '1px solid var(--border)',
        boxShadow: idx === 0
          ? '0 4px 18px rgba(245, 158, 11, 0.25)'
          : idx === 1
          ? '0 4px 18px rgba(203, 213, 225, 0.25)'
          : 'none',
        gap: '10px',
        cursor: 'pointer',
        transition: 'transform 0.12s ease, background 0.12s ease'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
        <span style={{
          fontSize: '0.92rem',
          fontWeight: 900,
          color: idx === 0 ? '#f59e0b' : (idx === 1 ? '#cbd5e1' : (idx === 2 ? '#cd7f32' : 'var(--text-muted)')),
          width: '24px',
          flexShrink: 0,
          textAlign: 'center'
        }}>
          #{idx + 1}
        </span>

        {/* Avatar with King Crown (Gold) or Silver Crown Overlay */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          {(item.hasKingCrown || idx === 0) ? (
            <div style={{
              position: 'absolute',
              top: -12,
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: '1.05rem',
              filter: 'drop-shadow(0 2px 4px rgba(245, 158, 11, 0.95))',
              zIndex: 5
            }} title="👑 #1 Gold Champion">
              👑
            </div>
          ) : (item.hasSilverCrown || idx === 1) ? (
            <div style={{
              position: 'absolute',
              top: -12,
              left: '50%',
              transform: 'translateX(-50%)',
              fontSize: '1.05rem',
              filter: 'drop-shadow(0 2px 4px rgba(203, 213, 225, 0.95))',
              zIndex: 5
            }} title="👑 #2 Silver Champion">
              👑
            </div>
          ) : null}
          <img
            src={item.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${item.displayName}`}
            alt={item.displayName}
            loading="lazy"
            decoding="async"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: (item.hasKingCrown || idx === 0)
                ? '2px solid #fbbf24'
                : (item.hasSilverCrown || idx === 1)
                ? '2px solid #cbd5e1'
                : '1px solid rgba(255,255,255,0.2)'
            }}
          />
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{
            fontSize: '0.88rem',
            fontWeight: 800,
            color: 'var(--text-main)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {item.displayName}
          </div>
          <div style={{
            fontSize: '0.68rem',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginTop: '2px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            <span style={{ color: '#38bdf8', fontWeight: 800, background: 'rgba(56, 189, 248, 0.15)', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
              Lv {displayLevel}
            </span>
            {detailText && (
              <span style={{ color: '#fbbf24', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                • {detailText}
              </span>
            )}
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'right', flexShrink: 0, paddingLeft: '8px' }}>
        <span style={{ fontSize: '0.94rem', fontWeight: 900, color: '#10b981', display: 'block', whiteSpace: 'nowrap' }}>
          {(item.score || 0).toLocaleString()} <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#34d399' }}>pts</span>
        </span>
      </div>
    </div>
  );
});

const PulseZoneModal = React.memo(function PulseZoneModal({ onClose, inlineMode = false }) {
  const { user, token, updateUserProfile } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);
  const [activeTab, setActiveTab] = useState('couples');
  const [isCoupleGameActive, setIsCoupleGameActive] = useState(false);
  const [selectedGame, setSelectedGame] = useState(null); // null = games launcher hub, 'racer' | 'arrow' | 'tapper'
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);

  useBackHandler(() => onClose?.(), !inlineMode);
  useBackHandler(() => setSelectedPlayerId(null), Boolean(selectedPlayerId));
  useBackHandler(() => setSelectedGame(null), Boolean(selectedGame));

  // Speed Tapper Game State
  const [tapperState, setTapperState] = useState('idle'); // 'idle' | 'playing' | 'ended'
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(15);
  const [targetPos, setTargetPos] = useState({ top: '40%', left: '40%' });
  const [gameResult, setGameResult] = useState(null);

  // Leaderboard State & Mobile Local Profile
  const [leaderboard, setLeaderboard] = useState([]);
  const [dailyTask, setDailyTask] = useState(null);
  const [leaderboardCategory, setLeaderboardCategory] = useState('all');
  const [cacheInfo, setCacheInfo] = useState({ cachedAt: null, ageMs: 0 });
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [localBests, setLocalBests] = useState(() => getLocalGameBests());
  const [localProfile, setLocalProfile] = useState(() => getLocalGameProfile());

  const leaderboardCategoryRef = useRef(leaderboardCategory);
  leaderboardCategoryRef.current = leaderboardCategory;
  const localProfileRef = useRef(localProfile);
  localProfileRef.current = localProfile;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const userRef = useRef(user);
  userRef.current = user;

  const fetchDailyTask = async () => {
    const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('pulsechat_token')) : null);
    if (!authToken) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/zone/daily-task`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDailyTask(data);
        if (data.pulseSparks !== undefined && user && updateUserProfile) {
          if (data.pulseSparks !== user.pulseSparks) {
            updateUserProfile({ ...user, pulseSparks: data.pulseSparks });
          }
        }
      }
    } catch (e) {}
  };

  const fetchLeaderboard = useCallback(async (cat = leaderboardCategoryRef.current) => {
    // 1. Instant local-first display (cached leaderboard merged with phone's live localStorage progress)
    const cached = getCachedLeaderboard(cat);
    const initialMerged = mergeSelfAndLiveLeaderboard(cached?.list || [], cat, userRef.current, localProfileRef.current);
    setLeaderboard(initialMerged);
    if (cached) {
      setCacheInfo({ cachedAt: cached.cachedAt, ageMs: cached.ageMs });
    }

    // 2. Fetch live RAM leaderboard from server & merge smoothly
    const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('pulsechat_token')) : null);
    if (authToken && (typeof navigator === 'undefined' || navigator.onLine)) {
      setIsRefreshing(true);
      try {
        const res = await fetch(`${BACKEND_URL}/api/zone/leaderboard?game=${cat}`, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (res.ok) {
          const serverList = await res.json();
          if (Array.isArray(serverList)) {
            const merged = mergeSelfAndLiveLeaderboard(serverList, cat, userRef.current, localProfileRef.current);
            setLeaderboard(merged);
            cacheLeaderboard(cat, merged);
            setCacheInfo({ cachedAt: Date.now(), ageMs: 0 });
          }
        }
      } catch (e) {
        console.warn('Leaderboard fetch network notice, using local cache:', e.message);
      } finally {
        setIsRefreshing(false);
      }
    }
  }, [token]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('pulsechat_token')) : null);
      if (authToken) {
        syncPendingScores(authToken).catch(() => {});
      }
      fetchLeaderboard(leaderboardCategoryRef.current);
    };
    const handleOffline = () => setIsOnline(false);
    const handleScoreUpdated = (e) => {
      const nextProf = e?.detail?.profile || getLocalGameProfile();
      setLocalBests(getLocalGameBests());
      setLocalProfile(nextProf);
      localProfileRef.current = nextProf;
      const cat = leaderboardCategoryRef.current;
      setLeaderboard(prev => {
        const merged = mergeSelfAndLiveLeaderboard(prev, cat, userRef.current, nextProf);
        cacheLeaderboard(cat, merged);
        return merged;
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pulsechat_local_score_updated', handleScoreUpdated);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pulsechat_local_score_updated', handleScoreUpdated);
    };
  }, [token, fetchLeaderboard]);

  useEffect(() => {
    const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('pulsechat_token')) : null);
    if (authToken) {
      syncLocalProfileToLiveRelay(authToken).then((syncRes) => {
        if (syncRes && Array.isArray(syncRes.leaderboard) && leaderboardCategoryRef.current === 'all') {
          const merged = mergeSelfAndLiveLeaderboard(syncRes.leaderboard, 'all', userRef.current, localProfileRef.current);
          setLeaderboard(merged);
          cacheLeaderboard('all', merged);
        }
      }).catch(() => {});
    }
    fetchDailyTask();
    fetchLeaderboard(leaderboardCategory);

    if (socket) {
      const handleSocketLbUpdate = (data) => {
        const currentCat = leaderboardCategoryRef.current;
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          if (currentCat === 'all' && Array.isArray(data.leaderboard)) {
            const merged = mergeSelfAndLiveLeaderboard(data.leaderboard, 'all', userRef.current, localProfileRef.current);
            setLeaderboard(merged);
            cacheLeaderboard('all', merged);
          } else if (data.gameCategory === currentCat && Array.isArray(data.categoryLeaderboard)) {
            const merged = mergeSelfAndLiveLeaderboard(data.categoryLeaderboard, currentCat, userRef.current, localProfileRef.current);
            setLeaderboard(merged);
            cacheLeaderboard(currentCat, merged);
          } else {
            fetchLeaderboard(currentCat);
          }
        } else if (Array.isArray(data)) {
          if (currentCat === 'all') {
            const merged = mergeSelfAndLiveLeaderboard(data, 'all', userRef.current, localProfileRef.current);
            setLeaderboard(merged);
            cacheLeaderboard('all', merged);
          } else {
            fetchLeaderboard(currentCat);
          }
        }
      };
      socket.on('leaderboard_updated', handleSocketLbUpdate);

      return () => {
        socket.off('leaderboard_updated', handleSocketLbUpdate);
      };
    }
  }, [token, user?.id || user?._id, socket, fetchLeaderboard]);

  // Speed Tapper Game Loop
  useEffect(() => {
    let timer = null;
    if (tapperState === 'playing') {
      timer = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            endTapperGame();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => { if (timer) clearInterval(timer); };
  }, [tapperState]);

  const startTapperGame = () => {
    scoreRef.current = 0;
    setScore(0);
    setTimeLeft(15);
    setGameResult(null);
    setTapperState('playing');
    moveTarget();
    playSound('pop');
  };

  const moveTarget = () => {
    const top = Math.floor(Math.random() * 65 + 15) + '%';
    const left = Math.floor(Math.random() * 65 + 15) + '%';
    setTargetPos({ top, left });
  };

  const handleTargetTap = () => {
    if (tapperState !== 'playing') return;
    setScore(s => {
      const next = s + 10;
      scoreRef.current = next;
      return next;
    });
    playSound('pop');
    moveTarget();
  };

  const endTapperGame = async () => {
    const finalTapScore = scoreRef.current || 0;
    const tapperLevel = Math.max(1, Math.floor(finalTapScore / 50) + 1);
    setTapperState('ended');
    playSound('success');

    const localRes = recordLocalGameScore({
      gameName: 'Pulse Speed Tapper',
      score: finalTapScore,
      level: tapperLevel,
      stats: { bestScore: finalTapScore }
    });
    setLocalBests(getLocalGameBests());
    setLocalProfile(localRes.profile);
    localProfileRef.current = localRes.profile;

    const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('pulsechat_token')) : null);
    if (authToken && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/zone/game-score`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({
            submissionId: localRes.submissionId,
            gameName: 'Pulse Speed Tapper',
            score: finalTapScore,
            level: tapperLevel,
            stats: { bestScore: finalTapScore },
            localProfile: localRes.profile
          })
        });
        const data = await res.json();
        if (data.success) {
          removePendingScores([localRes.submissionId]);
          setGameResult({
            rewardSparks: 0,
            score: finalTapScore,
            unlockedKingCrown: data.hasKingCrown
          });
          if (Array.isArray(data.leaderboard)) {
            cacheLeaderboard('all', data.leaderboard);
          }
        }
      } catch (e) {}
    }
    fetchLeaderboard(leaderboardCategoryRef.current);
  };

  const handleGameScoreUpdate = useCallback(async (gameName, pts, lvl = 1, stats = {}) => {
    // 1. Save strictly in mobile localStorage & dispatch immediate local leaderboard update
    const localRes = recordLocalGameScore({
      gameName,
      score: pts,
      level: lvl,
      stats
    });
    setLocalBests(getLocalGameBests());
    setLocalProfile(localRes.profile);
    localProfileRef.current = localRes.profile;

    // 2. Relay snapshot in real time to server RAM & broadcast over Socket.IO (Zero MongoDB write)
    const authToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('pulsechat_token')) : null);
    if (authToken && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/zone/game-score`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({
            submissionId: localRes.submissionId,
            gameName,
            score: pts,
            level: lvl,
            stats,
            localProfile: {
              totalScore: localRes.profile.totalScore,
              gamesPlayed: localRes.profile.gamesPlayed,
              maxLevel: localRes.profile.maxLevel,
              streakDays: localRes.profile.dailyStreak?.streakDays || 0,
              gameStats: localRes.profile.gameStats
            }
          })
        });
        const data = await res.json();
        if (data.success) {
          removePendingScores([localRes.submissionId]);
          const activeCat = leaderboardCategoryRef.current;
          const rawTargetList = activeCat === 'all'
            ? data.leaderboard
            : (data.gameCategory === activeCat || activeCat === localRes.gameKey ? data.categoryLeaderboard : null);
          if (Array.isArray(rawTargetList)) {
            const merged = mergeSelfAndLiveLeaderboard(rawTargetList, activeCat, userRef.current, localRes.profile);
            setLeaderboard(merged);
            cacheLeaderboard(activeCat, merged);
          }
          if (Array.isArray(data.leaderboard)) {
            cacheLeaderboard('all', mergeSelfAndLiveLeaderboard(data.leaderboard, 'all', userRef.current, localRes.profile));
          }
          if (Array.isArray(data.categoryLeaderboard)) {
            cacheLeaderboard(localRes.gameKey, mergeSelfAndLiveLeaderboard(data.categoryLeaderboard, localRes.gameKey, userRef.current, localRes.profile));
          }
        }
      } catch (e) {
        console.warn('Game score queued in localStorage for live sync:', e.message);
      }
    }
  }, [token]);

  const handleBackFromGame = useCallback(() => {
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      }
    } catch (_) {}
    setSelectedGame(null);
  }, []);

  const isInlineContainer = inlineMode && !selectedGame && !selectedPlayerId;
  const isAnyGameActive = Boolean(selectedGame);

  const zoneNode = (
    <div
      className={isAnyGameActive || isInlineContainer ? '' : 'modal-overlay'}
      onClick={isAnyGameActive || isInlineContainer ? undefined : onClose}
      onTouchStart={(isAnyGameActive || selectedPlayerId) ? (e) => e.stopPropagation() : undefined}
      onTouchMove={(isAnyGameActive || selectedPlayerId) ? (e) => e.stopPropagation() : undefined}
      onTouchEnd={(isAnyGameActive || selectedPlayerId) ? (e) => e.stopPropagation() : undefined}
      style={isAnyGameActive ? {
        position: 'fixed',
        inset: 0,
        padding: 0,
        margin: 0,
        width: '100%',
        height: '100dvh',
        zIndex: 99990,
        background: '#090d16',
        overflow: 'hidden',
        overscrollBehavior: 'contain'
      } : isInlineContainer ? {
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: 'auto',
        overflow: 'visible'
      } : { zIndex: 1300 }}
    >
      <div
        className={isAnyGameActive || isInlineContainer ? '' : 'modal-card modal-responsive'}
        onClick={(e) => e.stopPropagation()}
        style={isAnyGameActive ? {
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100dvh',
          maxHeight: '100dvh',
          maxWidth: '100%',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 0,
          margin: 0,
          padding: 0,
          border: 'none',
          background: '#090d16',
          zIndex: 9999
        } : isInlineContainer ? {
          width: '100%',
          height: 'auto',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'visible',
          background: 'var(--bg-sidebar)'
        } : {
          maxWidth: (activeTab === 'couples' || selectedPlayerId) ? '960px' : '540px',
          width: '100%',
          maxHeight: '94dvh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '24px',
          overflow: 'hidden',
          background: 'var(--bg-card)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.6), 0 0 30px rgba(245, 158, 11, 0.18)'
        }}
      >
        {/* Banner Header & 3 Tabs - Hidden whenever ANY solo or couple game is open */}
        {!isAnyGameActive && (
          <div style={{
            padding: isInlineContainer ? '12px 14px 10px 14px' : '18px 18px 14px 18px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #311042 100%)',
            borderBottom: '1px solid rgba(255, 215, 0, 0.2)',
            color: '#fff',
            flexShrink: 0
          }}>
            {!isInlineContainer && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #2563eb, #3b82f6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 15px rgba(37, 99, 235, 0.5)'
                  }}>
                    <Gamepad2 size={22} color="#fff" />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      Pulse Zone <span style={{ color: '#fbbf24' }}>🎮</span>
                    </h2>
                  </div>
                </div>
                <button className="icon-btn-ghost" onClick={onClose} style={{ color: '#fff', background: 'rgba(0,0,0,0.3)', borderRadius: '50%' }}>
                  <X size={18} />
                </button>
              </div>
            )}

            {/* Navigation Tabs */}
            <div style={{
              display: 'flex',
              gap: '6px',
              background: 'rgba(0,0,0,0.35)',
              padding: '4px',
              borderRadius: '14px'
            }}>
              <button
                type="button"
                onClick={() => { setActiveTab('couples'); setSelectedPlayerId(null); setSelectedGame(null); }}
                title="Couples"
                aria-label="Couples"
                style={{
                  flex: 1,
                  padding: '9px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'couples' ? 'linear-gradient(90deg, #f43f5e, #ec4899)' : 'transparent',
                  color: activeTab === 'couples' ? '#fff' : 'rgba(255,255,255,0.7)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Heart size={19} color={activeTab === 'couples' ? '#fff' : '#f43f5e'} fill={activeTab === 'couples' ? '#fff' : '#f43f5e'} />
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('games'); setSelectedPlayerId(null); }}
                title="Mini-Games"
                aria-label="Mini-Games"
                style={{
                  flex: 1,
                  padding: '9px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'games' ? 'linear-gradient(90deg, #2563eb, #3b82f6)' : 'transparent',
                  color: activeTab === 'games' ? '#fff' : 'rgba(255,255,255,0.7)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Gamepad2 size={19} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('leaderboard');
                  setSelectedPlayerId(null);
                  fetchLeaderboard(leaderboardCategoryRef.current);
                }}
                title="Leaderboard"
                aria-label="Leaderboard"
                style={{
                  flex: 1,
                  padding: '9px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'leaderboard' ? 'linear-gradient(90deg, #6366f1, #a855f7)' : 'transparent',
                  color: activeTab === 'leaderboard' ? '#fff' : 'rgba(255,255,255,0.7)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Trophy size={19} />
              </button>
            </div>
          </div>
        )}

        {/* Tab Body */}
        <div style={{
          padding: isAnyGameActive ? 0 : '14px',
          flex: isInlineContainer ? 'none' : 1,
          minHeight: 0,
          overflowY: isAnyGameActive ? 'hidden' : (isInlineContainer ? 'visible' : 'auto'),
          overflowX: isInlineContainer ? 'visible' : 'hidden',
          WebkitOverflowScrolling: 'touch',
          willChange: (isAnyGameActive || isInlineContainer) ? 'auto' : 'scroll-position',
          transform: (isAnyGameActive || isInlineContainer) ? 'none' : 'translateZ(0)',
          display: isAnyGameActive ? 'flex' : 'block',
          flexDirection: isAnyGameActive ? 'column' : undefined
        }}>
          {/* Daily Task & 7-Day Gaming Streak Card - only shown on hub, never inside an open game */}
          {!selectedPlayerId && activeTab !== 'couples' && !isAnyGameActive && (
            <div style={{
              background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.92) 0%, rgba(120, 53, 15, 0.28) 100%)',
              borderRadius: '18px',
              border: '1px solid rgba(245, 158, 11, 0.32)',
              padding: '13px',
              marginBottom: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              boxShadow: '0 8px 22px rgba(0, 0, 0, 0.24)'
            }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, flex: 1 }}>
                <Flame size={17} color="#f59e0b" style={{ flexShrink: 0 }} />
                <span style={{
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  color: 'var(--text-main)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  7-Day Gaming Streak
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <span style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  color: '#34d399',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap'
                }}>
                  {(localProfile?.totalScore || 0).toLocaleString()} pts · Lv {localProfile?.maxLevel || 1}
                </span>
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: '#fbbf24',
                  background: 'rgba(251, 191, 36, 0.16)',
                  border: '1px solid rgba(251, 191, 36, 0.3)',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}>
                  Day {Math.max(dailyTask?.streakDays || 0, localProfile?.dailyStreak?.streakDays || 0)}/7 🔥
                </span>
              </div>
            </div>

            {/* 7 Streak Day Badges */}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '4px', margin: '1px 0' }}>
              {[1, 2, 3, 4, 5, 6, 7].map(day => {
                const isDone = Math.max(dailyTask?.streakDays || 0, localProfile?.dailyStreak?.streakDays || 0) >= day;
                const isDay7 = day === 7;
                return (
                  <div key={day} style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <div style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '50%',
                      background: isDone
                        ? (isDay7 ? 'linear-gradient(135deg, #fbbf24, #f59e0b)' : 'linear-gradient(135deg, #10b981, #059669)')
                        : 'rgba(255,255,255,0.07)',
                      border: isDay7 ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.16)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: isDay7 ? '1rem' : '0.78rem',
                      fontWeight: 900,
                      color: '#fff',
                      boxShadow: isDone ? (isDay7 ? '0 0 12px rgba(251, 191, 36, 0.7)' : '0 0 8px rgba(16, 185, 129, 0.45)') : 'none'
                    }}>
                      {isDay7 ? '👑' : (isDone ? '✓' : day)}
                    </div>
                    <span style={{ fontSize: '0.6rem', color: isDone ? '#10b981' : 'var(--text-muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Day {day}
                    </span>
                  </div>
                );
              })}
            </div>

            {dailyTask?.hasKingCrown && (
              <div style={{
                fontSize: '0.76rem',
                color: '#fbbf24',
                fontWeight: 800,
                background: 'rgba(0,0,0,0.3)',
                padding: '6px 12px',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}>
                👑 King Crown Active!
              </div>
            )}
          </div>
          )}

          {activeTab === 'games' && (
            <div style={isAnyGameActive ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%', height: '100%' } : { display: 'flex', flexDirection: 'column', gap: '12px' }}>

              {/* When no game is selected: Featured 3D Runner + 2-Column Clean Arcade Bento Grid */}
              {selectedGame === null ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '96px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase', color: '#94a3b8' }}>
                      Arcade &amp; Skill Games
                    </span>
                    <span style={{ fontSize: '0.66rem', fontWeight: 600, color: '#64748b' }}>
                      8 playable modes
                    </span>
                  </div>

                  {/* Featured Full-Width Hero Card: Pulse Runner 3D */}
                  <ZoneGameLauncherCard
                    icon="🗿"
                    iconBg="linear-gradient(135deg, #f59e0b, #ea580c)"
                    title="Pulse Runner"
                    subtitle="3D endless run"
                    badge="PRO 3D"
                    cardBg="linear-gradient(135deg, rgba(180, 83, 9, 0.28) 0%, rgba(15, 23, 42, 0.92) 70%)"
                    cardBorder="1px solid rgba(245, 158, 11, 0.42)"
                    cardShadow="0 8px 20px rgba(245, 158, 11, 0.14)"
                    onPlay={() => setSelectedGame('temple')}
                  />

                  {/* 2-Column Bento Tile Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                    <ZoneGameLauncherCard
                      variant="tile"
                      icon="🎯"
                      iconBg="linear-gradient(135deg, #3b82f6, #6366f1)"
                      title="Arrow Puzzle"
                      subtitle="Directional logic"
                      badge="PUZZLE"
                      cardBg="linear-gradient(160deg, rgba(37, 99, 235, 0.22) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(59, 130, 246, 0.36)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('arrow')}
                    />

                    <ZoneGameLauncherCard
                      variant="tile"
                      icon="🧩"
                      iconBg="linear-gradient(135deg, #06b6d4, #3b82f6)"
                      title="Pulse Blocks"
                      subtitle="8×8 block puzzle"
                      badge="PUZZLE"
                      cardBg="linear-gradient(160deg, rgba(6, 182, 212, 0.22) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(34, 211, 238, 0.36)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('blocks')}
                    />

                    <ZoneGameLauncherCard
                      variant="tile"
                      icon="💎"
                      iconBg="linear-gradient(135deg, #ec4899, #f43f5e)"
                      title="Gem Rush"
                      subtitle="Cascade match-3"
                      badge="POP"
                      cardBg="linear-gradient(160deg, rgba(219, 39, 119, 0.22) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(236, 72, 153, 0.36)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('candy')}
                    />

                    <ZoneGameLauncherCard
                      variant="tile"
                      icon="♟️"
                      iconBg="linear-gradient(135deg, #f59e0b, #b45309)"
                      title="3D Chess"
                      subtitle="Smart AI duel"
                      badge="STRATEGY"
                      cardBg="linear-gradient(160deg, rgba(180, 83, 9, 0.22) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(245, 158, 11, 0.36)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('chess')}
                    />

                    <ZoneGameLauncherCard
                      variant="tile"
                      icon="⚡"
                      iconBg="linear-gradient(135deg, #f97316, #ef4444)"
                      title="Speed Tapper"
                      subtitle="10s reflex sprint"
                      badge="REFLEX"
                      cardBg="linear-gradient(160deg, rgba(234, 88, 12, 0.2) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(249, 115, 22, 0.34)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('tapper')}
                    />

                    <ZoneGameLauncherCard
                      variant="tile"
                      icon={(
                        <svg width="24" height="24" viewBox="0 0 36 36" fill="none">
                          <line x1="7" y1="9" x2="19" y2="27" stroke="#e0f2fe" strokeWidth="4.2" strokeLinecap="round" />
                          <line x1="19" y1="9" x2="7" y2="27" stroke="#e0f2fe" strokeWidth="4.2" strokeLinecap="round" />
                          <circle cx="27" cy="18" r="7.2" stroke="#fbcfe8" strokeWidth="4.2" />
                        </svg>
                      )}
                      iconBg="linear-gradient(135deg, #8b5cf6, #6366f1)"
                      title="Tic-Tac-Toe"
                      subtitle="Arena 3-in-row"
                      badge="CLASSIC"
                      cardBg="linear-gradient(160deg, rgba(139, 92, 246, 0.2) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(168, 85, 247, 0.36)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('tictactoe')}
                    />

                    <ZoneGameLauncherCard
                      variant="tile"
                      icon="🎨"
                      iconBg="linear-gradient(135deg, #0ea5e9, #6366f1)"
                      title="Whiteboard"
                      subtitle="Sketch & export"
                      badge="STUDIO"
                      cardBg="linear-gradient(160deg, rgba(14, 165, 233, 0.2) 0%, rgba(15, 23, 42, 0.92) 100%)"
                      cardBorder="1px solid rgba(56, 189, 248, 0.36)"
                      cardShadow="0 6px 16px rgba(0, 0, 0, 0.22)"
                      onPlay={() => setSelectedGame('draw')}
                    />
                  </div>
                </div>
              ) : (
                /* When a game is selected: Full-Page / Full-Screen Game Only */
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%', width: '100%', overflow: 'hidden', background: '#090d16' }}>
                  {selectedGame !== 'temple' && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 14px',
                      borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                      background: 'rgba(15, 23, 42, 0.96)',
                      flexShrink: 0
                    }}>
                      <button
                        onClick={handleBackFromGame}
                        style={{
                          background: 'rgba(255, 255, 255, 0.08)',
                          border: '1px solid rgba(255, 255, 255, 0.15)',
                          borderRadius: '20px',
                          color: '#fff',
                          padding: '6px 14px',
                          fontSize: '0.8rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <ArrowLeft size={15} /> All Games
                      </button>
                      <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {selectedGame === 'candy' && <span>💎 Gem Rush Pop</span>}
                        {selectedGame === 'blocks' && <span>🧩 Pulse Blocks 8×8</span>}
                        {selectedGame === 'chess' && <span>♟️ 3D Chess</span>}
                        {selectedGame === 'arrow' && <span>🎯 Arrow Puzzle</span>}
                        {selectedGame === 'tapper' && <span>⚡ Speed Tapper</span>}
                        {selectedGame === 'tictactoe' && <span>❌⭕ Tic-Tac-Toe Arena</span>}
                        {selectedGame === 'draw' && <span>🎨 Whiteboard Studio (Offline)</span>}
                      </div>
                    </div>
                  )}

                  <div style={{
                    flex: 1,
                    minHeight: 0,
                    overflowY: selectedGame === 'temple' ? 'hidden' : 'auto',
                    overflowX: 'hidden',
                    padding: selectedGame === 'temple' ? 0 : '8px 8px calc(12px + env(safe-area-inset-bottom, 0px)) 8px',
                    WebkitOverflowScrolling: 'touch',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                  <Suspense fallback={
                    <div style={{ textAlign: 'center', padding: '60px 20px', color: '#fff', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', flex: 1 }}>
                      <Loader2 size={28} className="animate-spin" color="#38bdf8" />
                      <span>Loading Game Engine...</span>
                    </div>
                  }>
                    {selectedGame === 'candy' && (
                      <CandyCrushGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}

                    {selectedGame === 'chess' && (
                      <PulseChessGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}

                    {selectedGame === 'tictactoe' && (
                      <TicTacToeAIGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}

                    {selectedGame === 'draw' && (
                      <OfflineWhiteboardGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}

                    {selectedGame === 'arrow' && (
                      <ArrowPuzzleGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}

                    {selectedGame === 'blocks' && (
                      <PulseBlockPuzzleGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}

                    {selectedGame === 'temple' && (
                      <TempleRunGame
                        onScoreUpdate={handleGameScoreUpdate}
                        onBack={handleBackFromGame}
                      />
                    )}
                  </Suspense>

                  {selectedGame === 'tapper' && (
                <div style={{
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(239, 68, 68, 0.08))',
                  borderRadius: '18px',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Flame size={18} color="#f59e0b" />
                      <span>Pulse Speed Tapper</span>
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#38bdf8', fontWeight: 700 }}>
                      Compete for #1 Rank & Crown!
                    </span>
                  </div>

                  {/* Game Canvas Box */}
                  <div style={{
                    position: 'relative',
                    height: '220px',
                    borderRadius: '16px',
                    background: 'rgba(0,0,0,0.4)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {tapperState === 'idle' && (
                      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                        <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                          Tap the glowing pulses as fast as you can in 15 seconds!
                        </p>
                        <button
                          onClick={startTapperGame}
                          className="btn-primary"
                          style={{
                            padding: '10px 24px',
                            borderRadius: '14px',
                            fontWeight: 800,
                            fontSize: '0.9rem',
                            background: 'linear-gradient(90deg, #f59e0b, #ef4444)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                        >
                          <Play size={16} /> Start Game
                        </button>
                      </div>
                    )}

                    {tapperState === 'playing' && (
                      <>
                        <div style={{
                          position: 'absolute',
                          top: 10,
                          left: 12,
                          right: 12,
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.84rem',
                          fontWeight: 800,
                          color: '#fff',
                          zIndex: 5
                        }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#f59e0b' }}>
                            <Clock size={14} /> {timeLeft}s
                          </span>
                          <span style={{ color: '#10b981' }}>Score: {score} pts</span>
                        </div>

                        <button
                          type="button"
                          onClick={handleTargetTap}
                          style={{
                            position: 'absolute',
                            top: targetPos.top,
                            left: targetPos.left,
                            width: '46px',
                            height: '46px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                            border: '2px solid #fff',
                            boxShadow: '0 0 20px rgba(245, 158, 11, 0.8)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.2rem',
                            transform: 'translate(-50%, -50%)',
                            animation: 'pulseGlow 1s infinite alternate'
                          }}
                        >
                          ⚡
                        </button>
                      </>
                    )}

                    {tapperState === 'ended' && (
                      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                        <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#10b981', fontWeight: 900 }}>
                          🎉 Time's Up! Final Score: {score}
                        </h3>
                        {gameResult && (
                          <div style={{ fontSize: '0.84rem', color: '#38bdf8', fontWeight: 800 }}>
                            🏆 Score Submitted to Global Leaderboard!
                          </div>
                        )}
                        <button
                          onClick={startTapperGame}
                          className="btn-primary"
                          style={{
                            marginTop: '6px',
                            padding: '8px 20px',
                            borderRadius: '12px',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            background: 'linear-gradient(90deg, #f59e0b, #ef4444)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                        >
                          <RotateCcw size={15} /> Play Again
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      )}

          {activeTab === 'leaderboard' && (
            selectedPlayerId ? (
              <PlayerProfileModal
                userId={selectedPlayerId}
                onClose={() => setSelectedPlayerId(null)}
                onBack={() => setSelectedPlayerId(null)}
                token={token}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Trophy size={16} color="#f59e0b" />
                    <span>Pulse Champions</span>
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.7rem',
                    color: !isOnline ? '#f87171' : '#10b981',
                    background: !isOnline ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.1)',
                    padding: '3px 9px',
                    borderRadius: '10px',
                    border: !isOnline ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(16, 185, 129, 0.3)'
                  }}>
                    {!isOnline ? (
                      <>
                        <WifiOff size={12} />
                        <span>Offline (Cached)</span>
                      </>
                    ) : (
                      <>
                        <span style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          background: '#10b981',
                          boxShadow: '0 0 6px #10b981',
                          display: 'inline-block'
                        }} />
                        <span style={{ fontWeight: 700 }}>Live Rankings</span>
                        <button
                          onClick={() => fetchLeaderboard(leaderboardCategoryRef.current)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#38bdf8',
                            cursor: 'pointer',
                            padding: '0 0 0 4px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                          title="Refresh Rankings"
                        >
                          <RefreshCw size={11} className={isRefreshing ? 'animate-spin' : ''} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Game Filter Pills */}
                <div
                  className="no-tab-swipe"
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchMove={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px', scrollbarWidth: 'none' }}
                >
                  {[
                    { id: 'all', label: 'All Games' },
                    { id: 'temple', label: '🗿 Runner' },
                    { id: 'chess', label: '♟️ Chess' },
                    { id: 'arrow', label: '🎯 Arrow' },
                    { id: 'blocks', label: '🧩 Blocks' },
                    { id: 'candy', label: '💎 Gem Rush' },
                    { id: 'tapper', label: '⚡ Tapper' },
                    { id: 'tictactoe', label: '❌ Tic-Tac-Toe' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setLeaderboardCategory(tab.id);
                        fetchLeaderboard(tab.id);
                      }}
                      style={{
                        background: leaderboardCategory === tab.id ? 'linear-gradient(135deg, #f59e0b, #ea580c)' : 'rgba(255, 255, 255, 0.06)',
                        border: leaderboardCategory === tab.id ? '1px solid #fbbf24' : '1px solid rgba(255, 255, 255, 0.1)',
                        color: leaderboardCategory === tab.id ? '#fff' : 'var(--text-muted)',
                        borderRadius: '16px',
                        padding: '5px 12px',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.12s ease'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {leaderboard.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 15px', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                    🏆 No scores yet for this category! Play to claim the #1 spot!
                  </div>
                ) : (
                  leaderboard.map((item, idx) => (
                    <ZoneLeaderboardRow
                      key={item.id || item.userId || idx}
                      item={item}
                      idx={idx}
                      onSelectPlayer={(id) => setSelectedPlayerId(id)}
                    />
                  ))
                )}
              </div>
            )
          )}

          {activeTab === 'couples' && (
            <Suspense fallback={
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#fff', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                <Loader2 size={32} className="animate-spin" />
                <span>Loading Couples Zone...</span>
              </div>
            }>
              <CoupleGamesHub onGameActiveChange={setIsCoupleGameActive} />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );

  if (!isInlineContainer && typeof document !== 'undefined') {
    return createPortal(zoneNode, document.body);
  }
  return zoneNode;
});

export default PulseZoneModal;
