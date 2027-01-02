import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { playSound } from '../../utils/audio';

const GRID_SIZE = 8;
const SAVE_STATE_KEY = 'pulsechat_blocks_puzzle_state_v1';
const BEST_SCORE_KEY = 'pulsechat_blocks_puzzle_best_v1';

const BLOCK_COLORS = [
  { id: 'cyan', fill: '#06b6d4', glow: 'rgba(6, 182, 212, 0.55)', border: '#67e8f9' },
  { id: 'violet', fill: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.55)', border: '#c4b5fd' },
  { id: 'pink', fill: '#ec4899', glow: 'rgba(236, 72, 153, 0.55)', border: '#f9a8d4' },
  { id: 'amber', fill: '#f59e0b', glow: 'rgba(245, 158, 11, 0.55)', border: '#fde68a' },
  { id: 'emerald', fill: '#10b981', glow: 'rgba(16, 185, 129, 0.55)', border: '#6ee7b7' },
  { id: 'blue', fill: '#3b82f6', glow: 'rgba(59, 130, 246, 0.55)', border: '#93c5fd' }
];

// Balanced polyomino library (rows x cols matrices)
const SHAPE_POOL = [
  { weight: 5, cells: [[1]] },
  { weight: 7, cells: [[1, 1]] },
  { weight: 7, cells: [[1], [1]] },
  { weight: 8, cells: [[1, 1, 1]] },
  { weight: 8, cells: [[1], [1], [1]] },
  { weight: 6, cells: [[1, 1, 1, 1]] },
  { weight: 6, cells: [[1], [1], [1], [1]] },
  { weight: 9, cells: [[1, 1], [1, 1]] },
  { weight: 6, cells: [[1, 0], [1, 1]] },
  { weight: 6, cells: [[0, 1], [1, 1]] },
  { weight: 6, cells: [[1, 1], [1, 0]] },
  { weight: 6, cells: [[1, 1], [0, 1]] },
  { weight: 5, cells: [[1, 1, 1], [0, 1, 0]] },
  { weight: 5, cells: [[1, 0, 0], [1, 0, 0], [1, 1, 1]] },
  { weight: 5, cells: [[0, 0, 1], [0, 0, 1], [1, 1, 1]] },
  { weight: 4, cells: [[1, 1, 1], [1, 1, 1], [1, 1, 1]] }
];

const createEmptyGrid = () => Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));

function pickWeightedShape() {
  const totalWeight = SHAPE_POOL.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * totalWeight;
  for (const item of SHAPE_POOL) {
    r -= item.weight;
    if (r <= 0) return item.cells;
  }
  return SHAPE_POOL[0].cells;
}

function generateTrayBatch() {
  return [0, 1, 2].map((slot) => ({
    id: `p_${Date.now()}_${slot}_${Math.random().toString(36).slice(2, 6)}`,
    matrix: pickWeightedShape(),
    color: BLOCK_COLORS[Math.floor(Math.random() * BLOCK_COLORS.length)]
  }));
}

function canPlaceMatrix(grid, matrix, startRow, startCol) {
  if (!matrix || !Array.isArray(matrix)) return false;
  const rows = matrix.length;
  const cols = matrix[0]?.length || 0;
  if (startRow < 0 || startCol < 0 || startRow + rows > GRID_SIZE || startCol + cols > GRID_SIZE) {
    return false;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (matrix[r][c] && grid[startRow + r][startCol + c] !== null) {
        return false;
      }
    }
  }
  return true;
}

function hasAnyValidMove(grid, tray) {
  for (const piece of tray) {
    if (!piece) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlaceMatrix(grid, piece.matrix, r, c)) {
          return true;
        }
      }
    }
  }
  return false;
}

function countMatrixCells(matrix) {
  let count = 0;
  for (const row of matrix) {
    for (const val of row) if (val) count++;
  }
  return count;
}

const PulseBlockPuzzleGame = React.memo(function PulseBlockPuzzleGame({ onScoreUpdate, onBack }) {
  const [grid, setGrid] = useState(() => createEmptyGrid());
  const [tray, setTray] = useState(() => generateTrayBatch());
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    try {
      return Math.max(0, parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10) || 0);
    } catch {
      return 0;
    }
  });
  const [linesCleared, setLinesCleared] = useState(0);
  const [comboStreak, setComboStreak] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hoverAnchor, setHoverAnchor] = useState(null); // { row, col }
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [dragPointer, setDragPointer] = useState(null); // { x, y }
  const [clearingMask, setClearingMask] = useState(null); // Set of 'r,c' strings
  const [floatingNotice, setFloatingNotice] = useState(null);
  const [undoState, setUndoState] = useState(null);
  const [undoRemaining, setUndoRemaining] = useState(2);
  const [gameOver, setGameOver] = useState(false);

  const boardRef = useRef(null);
  const submittedFinalRef = useRef(false);
  const reportedRunScoreRef = useRef(0);
  const noticeTimerRef = useRef(null);

  const level = Math.max(1, Math.floor(linesCleared / 5) + 1);

  // Restore saved run cleanly on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVE_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          Array.isArray(parsed?.grid) &&
          parsed.grid.length === GRID_SIZE &&
          Array.isArray(parsed?.tray) &&
          parsed.tray.length === 3 &&
          !parsed.gameOver
        ) {
          setGrid(parsed.grid);
          setTray(parsed.tray);
          setScore(Number(parsed.score) || 0);
          setLinesCleared(Number(parsed.linesCleared) || 0);
          setComboStreak(Number(parsed.comboStreak) || 0);
          setUndoRemaining(parsed.undoRemaining ?? 2);
          reportedRunScoreRef.current = Number(parsed.score) || 0;
          const firstAvail = parsed.tray.findIndex(Boolean);
          setSelectedIndex(firstAvail >= 0 ? firstAvail : 0);
        }
      }
    } catch {}
  }, []);

  // Persist current board locally for instant offline continuity
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_STATE_KEY, JSON.stringify({
        grid,
        tray,
        score,
        linesCleared,
        comboStreak,
        undoRemaining,
        gameOver
      }));
    } catch {}
  }, [grid, tray, score, linesCleared, comboStreak, undoRemaining, gameOver]);

  const showNotice = useCallback((text, color = '#38bdf8') => {
    setFloatingNotice({ text, color });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setFloatingNotice(null), 1500);
  }, []);

  const submitScoreIfNeeded = useCallback((runScore, finalLevel, totalLines = 0, isFinalGameOver = false) => {
    if (!onScoreUpdate) return;
    const delta = Math.max(0, runScore - reportedRunScoreRef.current);
    if (delta > 0 || isFinalGameOver) {
      reportedRunScoreRef.current = runScore;
      onScoreUpdate('Pulse Blocks', delta, finalLevel, {
        runBestScore: runScore,
        linesCleared: totalLines,
        skipPlayIncrement: !isFinalGameOver
      });
    }
  }, [onScoreUpdate]);

  const activePieceIndex = useMemo(() => {
    if (draggingIndex !== null && tray[draggingIndex]) return draggingIndex;
    if (selectedIndex !== null && tray[selectedIndex]) return selectedIndex;
    return tray.findIndex(Boolean);
  }, [draggingIndex, selectedIndex, tray]);

  const activePiece = activePieceIndex >= 0 ? tray[activePieceIndex] : null;

  // Preview coordinates computed from hoverAnchor + activePiece
  const previewState = useMemo(() => {
    if (!hoverAnchor || !activePiece) return { cells: new Set(), valid: false };
    const { row, col } = hoverAnchor;
    const valid = canPlaceMatrix(grid, activePiece.matrix, row, col);
    const cells = new Set();
    for (let r = 0; r < activePiece.matrix.length; r++) {
      for (let c = 0; c < (activePiece.matrix[r]?.length || 0); c++) {
        if (activePiece.matrix[r][c]) {
          const gr = row + r;
          const gc = col + c;
          if (gr >= 0 && gr < GRID_SIZE && gc >= 0 && gc < GRID_SIZE) {
            cells.add(`${gr},${gc}`);
          }
        }
      }
    }
    return { cells, valid };
  }, [hoverAnchor, activePiece, grid]);

  const placePieceAt = useCallback((pieceIdx, anchorRow, anchorCol) => {
    if (gameOver || clearingMask) return false;
    const piece = tray[pieceIdx];
    if (!piece) return false;
    if (!canPlaceMatrix(grid, piece.matrix, anchorRow, anchorCol)) {
      playSound('error');
      return false;
    }

    // Save undo snapshot before mutating
    setUndoState({
      grid: grid.map(row => [...row]),
      tray: tray.map(p => (p ? { ...p } : null)),
      score,
      linesCleared,
      comboStreak
    });

    const nextGrid = grid.map(row => [...row]);
    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[r].length; c++) {
        if (piece.matrix[r][c]) {
          nextGrid[anchorRow + r][anchorCol + c] = piece.color;
        }
      }
    }

    // Detect full rows and full columns
    const fullRows = [];
    const fullCols = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      if (nextGrid[r].every(cell => cell !== null)) fullRows.push(r);
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (nextGrid[r][c] === null) {
          full = false;
          break;
        }
      }
      if (full) fullCols.push(c);
    }

    const totalClearedLines = fullRows.length + fullCols.length;
    const placedCells = countMatrixCells(piece.matrix);
    const nextCombo = totalClearedLines > 0 ? comboStreak + 1 : 0;
    const lineBonus = totalClearedLines > 0
      ? totalClearedLines * 100 * Math.max(1, totalClearedLines) * Math.min(4, nextCombo)
      : 0;
    const earnedPoints = placedCells * 10 + lineBonus;
    const nextScore = score + earnedPoints;
    const nextLinesTotal = linesCleared + totalClearedLines;
    const prevLevel = Math.max(1, Math.floor(linesCleared / 5) + 1);
    const nextLevel = Math.max(1, Math.floor(nextLinesTotal / 5) + 1);

    setScore(nextScore);
    setLinesCleared(nextLinesTotal);
    setComboStreak(nextCombo);

    if (nextScore > bestScore) {
      setBestScore(nextScore);
      try { localStorage.setItem(BEST_SCORE_KEY, String(nextScore)); } catch {}
    }

    const updatedTray = tray.map((item, idx) => (idx === pieceIdx ? null : item));
    const finalTray = updatedTray.every(item => item === null) ? generateTrayBatch() : updatedTray;

    if (totalClearedLines > 0) {
      const mask = new Set();
      fullRows.forEach(r => { for (let c = 0; c < GRID_SIZE; c++) mask.add(`${r},${c}`); });
      fullCols.forEach(c => { for (let r = 0; r < GRID_SIZE; r++) mask.add(`${r},${c}`); });
      setGrid(nextGrid);
      setClearingMask(mask);

      if (nextLevel > prevLevel) {
        playSound('levelUp');
        showNotice(`LEVEL ${nextLevel}! +${earnedPoints} pts`, '#fbbf24');
        submitScoreIfNeeded(nextScore, nextLevel, nextLinesTotal, false);
      } else if (totalClearedLines >= 2 || nextCombo >= 2) {
        playSound('coin');
        showNotice(`${totalClearedLines}x CLEAR · COMBO x${nextCombo}! +${earnedPoints}`, '#10b981');
        submitScoreIfNeeded(nextScore, nextLevel, nextLinesTotal, false);
      } else {
        playSound('coin');
        showNotice(`+${earnedPoints} pts`, '#38bdf8');
        submitScoreIfNeeded(nextScore, nextLevel, nextLinesTotal, false);
      }

      setTimeout(() => {
        const clearedGrid = nextGrid.map(row => [...row]);
        fullRows.forEach(r => {
          for (let c = 0; c < GRID_SIZE; c++) clearedGrid[r][c] = null;
        });
        fullCols.forEach(c => {
          for (let r = 0; r < GRID_SIZE; r++) clearedGrid[r][c] = null;
        });

        setGrid(clearedGrid);
        setClearingMask(null);
        setTray(finalTray);
        const nextIdx = finalTray.findIndex(Boolean);
        setSelectedIndex(nextIdx >= 0 ? nextIdx : 0);

        if (!hasAnyValidMove(clearedGrid, finalTray)) {
          setGameOver(true);
          playSound('error');
          if (!submittedFinalRef.current) {
            submittedFinalRef.current = true;
            submitScoreIfNeeded(nextScore, nextLevel, nextLinesTotal, true);
          }
        }
      }, 210);
    } else {
      playSound('pop');
      setGrid(nextGrid);
      setTray(finalTray);
      const nextIdx = finalTray.findIndex(Boolean);
      setSelectedIndex(nextIdx >= 0 ? nextIdx : 0);

      if (!hasAnyValidMove(nextGrid, finalTray)) {
        setGameOver(true);
        playSound('error');
        if (!submittedFinalRef.current) {
          submittedFinalRef.current = true;
          submitScoreIfNeeded(nextScore, nextLevel, nextLinesTotal, true);
        }
      }
    }

    setHoverAnchor(null);
    return true;
  }, [gameOver, clearingMask, tray, grid, score, linesCleared, comboStreak, bestScore, showNotice, submitScoreIfNeeded]);

  // Compute grid anchor centered under pointer (with slight touch offset above finger)
  const getAnchorFromPointer = useCallback((clientX, clientY, piece, isTouchPointer) => {
    const boardEl = boardRef.current;
    if (!boardEl || !piece) return null;
    const rect = boardEl.getBoundingClientRect();
    const yOffset = isTouchPointer ? -44 : 0;
    const px = clientX - rect.left;
    const py = clientY + yOffset - rect.top;
    if (px < -12 || py < -12 || px > rect.width + 12 || py > rect.height + 12) {
      return null;
    }
    const cellW = rect.width / GRID_SIZE;
    const cellH = rect.height / GRID_SIZE;
    const rows = piece.matrix.length;
    const cols = piece.matrix[0]?.length || 1;
    const rawCol = Math.round((px / cellW) - cols / 2);
    const rawRow = Math.round((py / cellH) - rows / 2);
    return { row: rawRow, col: rawCol };
  }, []);

  // Global drag tracking when dragging a tray piece
  useEffect(() => {
    if (draggingIndex === null) return;
    const piece = tray[draggingIndex];
    if (!piece) {
      setDraggingIndex(null);
      return;
    }

    const handleMove = (e) => {
      const isTouch = e.pointerType === 'touch';
      setDragPointer({ x: e.clientX, y: e.clientY + (isTouch ? -44 : 0) });
      setHoverAnchor(getAnchorFromPointer(e.clientX, e.clientY, piece, isTouch));
    };

    const handleUp = (e) => {
      const isTouch = e.pointerType === 'touch';
      const anchor = getAnchorFromPointer(e.clientX, e.clientY, piece, isTouch);
      if (anchor) {
        placePieceAt(draggingIndex, anchor.row, anchor.col);
      }
      setDraggingIndex(null);
      setDragPointer(null);
      setHoverAnchor(null);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [draggingIndex, tray, getAnchorFromPointer, placePieceAt]);

  const handleRestart = () => {
    if (score > 0 && !submittedFinalRef.current) {
      submitScoreIfNeeded(score, level, linesCleared, true);
    }
    submittedFinalRef.current = false;
    reportedRunScoreRef.current = 0;
    setGrid(createEmptyGrid());
    setTray(generateTrayBatch());
    setScore(0);
    setLinesCleared(0);
    setComboStreak(0);
    setSelectedIndex(0);
    setHoverAnchor(null);
    setUndoState(null);
    setUndoRemaining(2);
    setGameOver(false);
    setFloatingNotice(null);
    playSound('pop');
  };

  const handleUndo = () => {
    if (!undoState || undoRemaining <= 0 || gameOver) return;
    setGrid(undoState.grid);
    setTray(undoState.tray);
    setScore(undoState.score);
    setLinesCleared(undoState.linesCleared);
    setComboStreak(undoState.comboStreak);
    setUndoState(null);
    setUndoRemaining(prev => prev - 1);
    const nextIdx = undoState.tray.findIndex(Boolean);
    setSelectedIndex(nextIdx >= 0 ? nextIdx : 0);
    playSound('pop');
    showNotice('Move Undone!', '#a78bfa');
  };

  const draggedPiece = draggingIndex !== null ? tray[draggingIndex] : null;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      maxWidth: '430px',
      margin: '0 auto',
      padding: '4px 6px 10px 6px',
      gap: '10px',
      userSelect: 'none',
      WebkitUserSelect: 'none',
      touchAction: 'none',
      flex: 1,
      boxSizing: 'border-box'
    }}>
      {/* Top Score & Controls Strip */}
      <div style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.85), rgba(15, 23, 42, 0.95))',
        border: '1px solid rgba(56, 189, 248, 0.28)',
        borderRadius: '16px',
        padding: '9px 12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              Score · Lvl {level}
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff', lineHeight: 1.1 }}>
              {score.toLocaleString()}
            </div>
          </div>

          <div style={{ width: '1px', height: '26px', background: 'rgba(255,255,255,0.1)' }} />

          <div>
            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#fbbf24', letterSpacing: '0.6px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '3px' }}>
              <Trophy size={10} /> Best
            </div>
            <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#fde68a', lineHeight: 1.2 }}>
              {bestScore.toLocaleString()}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={handleUndo}
            disabled={!undoState || undoRemaining <= 0 || gameOver}
            title="Undo last move"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 9px',
              borderRadius: '10px',
              background: undoState && undoRemaining > 0 && !gameOver ? 'rgba(139, 92, 246, 0.22)' : 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(139, 92, 246, 0.35)',
              color: undoState && undoRemaining > 0 && !gameOver ? '#ddd6fe' : 'rgba(255,255,255,0.3)',
              fontSize: '0.72rem',
              fontWeight: 800,
              cursor: undoState && undoRemaining > 0 && !gameOver ? 'pointer' : 'not-allowed'
            }}
          >
            <Undo2 size={13} />
            <span>{undoRemaining}</span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            title="New Puzzle Game"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 10px',
              borderRadius: '10px',
              background: 'rgba(56, 189, 248, 0.16)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              color: '#7dd3fc',
              fontSize: '0.72rem',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 8x8 Neon Puzzle Grid */}
      <div style={{ position: 'relative', width: '100%', maxWidth: '356px', aspectRatio: '1 / 1' }}>
        <div
          ref={boardRef}
          onMouseLeave={() => { if (draggingIndex === null) setHoverAnchor(null); }}
          style={{
            width: '100%',
            height: '100%',
            display: 'grid',
            gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)`,
            gridTemplateRows: `repeat(${GRID_SIZE}, 1fr)`,
            gap: '4px',
            padding: '8px',
            borderRadius: '20px',
            background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.96), rgba(9, 13, 22, 0.98))',
            border: '1.5px solid rgba(99, 102, 241, 0.35)',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55), inset 0 0 24px rgba(56, 189, 248, 0.08)',
            boxSizing: 'border-box',
            touchAction: 'none'
          }}
        >
          {grid.map((rowArr, rIdx) =>
            rowArr.map((cellColor, cIdx) => {
              const key = `${rIdx},${cIdx}`;
              const isClearing = clearingMask?.has(key);
              const isPreview = previewState.cells.has(key);
              const previewColor = activePiece?.color;

              let bg = 'rgba(255, 255, 255, 0.045)';
              let border = '1px solid rgba(255, 255, 255, 0.05)';
              let shadow = 'none';

              if (isClearing) {
                bg = '#ffffff';
                border = '1px solid #fde68a';
                shadow = '0 0 14px rgba(255, 255, 255, 0.95)';
              } else if (cellColor) {
                bg = `linear-gradient(135deg, ${cellColor.fill}, ${cellColor.border}aa)`;
                border = `1px solid ${cellColor.border}`;
                shadow = `0 0 8px ${cellColor.glow}, inset 0 1px 2px rgba(255,255,255,0.45)`;
              } else if (isPreview) {
                if (previewState.valid && previewColor) {
                  bg = `${previewColor.fill}66`;
                  border = `1.5px dashed ${previewColor.border}`;
                } else {
                  bg = 'rgba(239, 68, 68, 0.3)';
                  border = '1.5px dashed #f87171';
                }
              }

              return (
                <div
                  key={key}
                  onMouseEnter={() => {
                    if (draggingIndex === null && activePiece) {
                      setHoverAnchor({ row: rIdx, col: cIdx });
                    }
                  }}
                  onClick={() => {
                    if (draggingIndex === null && activePieceIndex >= 0) {
                      placePieceAt(activePieceIndex, rIdx, cIdx);
                    }
                  }}
                  style={{
                    borderRadius: '7px',
                    background: bg,
                    border,
                    boxShadow: shadow,
                    cursor: activePiece && !gameOver ? 'pointer' : 'default',
                    transition: isClearing ? 'all 0.16s ease' : 'background 0.1s ease, transform 0.1s ease',
                    transform: isClearing ? 'scale(1.08)' : 'scale(1)'
                  }}
                />
              );
            })
          )}
        </div>

        {/* Floating Combo / Level Banner */}
        {floatingNotice && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'rgba(9, 13, 22, 0.92)',
            border: `1.5px solid ${floatingNotice.color}`,
            color: floatingNotice.color,
            padding: '7px 14px',
            borderRadius: '999px',
            fontSize: '0.88rem',
            fontWeight: 900,
            boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            zIndex: 10
          }}>
            {floatingNotice.text}
          </div>
        )}

        {/* Game Over Overlay */}
        {gameOver && (
          <div style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '20px',
            background: 'rgba(9, 13, 22, 0.92)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            textAlign: 'center',
            gap: '10px',
            zIndex: 15
          }}>
            <div style={{ fontSize: '2rem' }}>🧩</div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: '#fff' }}>
              No Moves Left!
            </h3>
            <div style={{ fontSize: '0.88rem', color: '#cbd5e1' }}>
              Score: <strong style={{ color: '#38bdf8' }}>{score.toLocaleString()}</strong> · Clears: <strong style={{ color: '#10b981' }}>{linesCleared}</strong>
            </div>
            <div style={{ fontSize: '0.76rem', color: '#fbbf24', fontWeight: 700 }}>
              🏆 Score saved to Pulse Champions Leaderboard
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={handleRestart}
                style={{
                  padding: '9px 18px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #06b6d4, #6366f1)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  cursor: 'pointer'
                }}
              >
                Play Again
              </button>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '12px',
                    border: '1px solid rgba(255,255,255,0.18)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#e2e8f0',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer'
                  }}
                >
                  All Games
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3-Shape Bottom Tray */}
      <div style={{
        width: '100%',
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gap: '8px',
        background: 'rgba(15, 23, 42, 0.85)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '18px',
        padding: '10px 8px',
        minHeight: '94px',
        alignItems: 'center',
        boxSizing: 'border-box'
      }}>
        {tray.map((piece, idx) => {
          const isSelected = activePieceIndex === idx && draggingIndex === null;
          const isBeingDragged = draggingIndex === idx;
          const fitsAnywhere = piece ? (() => {
            for (let r = 0; r < GRID_SIZE; r++) {
              for (let c = 0; c < GRID_SIZE; c++) {
                if (canPlaceMatrix(grid, piece.matrix, r, c)) return true;
              }
            }
            return false;
          })() : false;

          return (
            <div
              key={piece ? piece.id : `empty_${idx}`}
              onPointerDown={(e) => {
                if (!piece || gameOver || clearingMask) return;
                setSelectedIndex(idx);
                setDraggingIndex(idx);
                const isTouch = e.pointerType === 'touch';
                setDragPointer({ x: e.clientX, y: e.clientY + (isTouch ? -44 : 0) });
                setHoverAnchor(getAnchorFromPointer(e.clientX, e.clientY, piece, isTouch));
              }}
              onClick={() => {
                if (!piece || gameOver) return;
                setSelectedIndex(idx);
                playSound('pop');
              }}
              style={{
                height: '76px',
                borderRadius: '12px',
                background: isSelected
                  ? 'rgba(99, 102, 241, 0.18)'
                  : 'rgba(255, 255, 255, 0.03)',
                border: isSelected
                  ? '1.5px solid rgba(129, 140, 248, 0.85)'
                  : '1px solid rgba(255, 255, 255, 0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: piece && !gameOver ? 'grab' : 'default',
                opacity: !piece || isBeingDragged ? 0.25 : (fitsAnywhere ? 1 : 0.4),
                transition: 'all 0.15s ease',
                touchAction: 'none'
              }}
            >
              {piece && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${piece.matrix[0]?.length || 1}, 16px)`,
                  gridTemplateRows: `repeat(${piece.matrix.length}, 16px)`,
                  gap: '2px'
                }}>
                  {piece.matrix.map((row, r) =>
                    row.map((val, c) => (
                      <div
                        key={`${r}_${c}`}
                        style={{
                          width: '16px',
                          height: '16px',
                          borderRadius: '4px',
                          background: val ? piece.color.fill : 'transparent',
                          border: val ? `1px solid ${piece.color.border}` : 'none',
                          boxShadow: val ? `0 0 6px ${piece.color.glow}` : 'none'
                        }}
                      />
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Tiny Tip Bar */}
      <div style={{ fontSize: '0.7rem', color: '#94a3b8', textAlign: 'center', fontWeight: 600 }}>
        Drag or tap a block, then tap any spot on the 8×8 grid • Clear full rows or columns!
      </div>

      {/* Live Dragged Ghost Under/Above Finger */}
      {draggedPiece && dragPointer && (
        <div
          style={{
            position: 'fixed',
            left: dragPointer.x,
            top: dragPointer.y,
            transform: 'translate(-50%, -50%) scale(1.18)',
            pointerEvents: 'none',
            zIndex: 99999,
            opacity: 0.9,
            display: 'grid',
            gridTemplateColumns: `repeat(${draggedPiece.matrix[0]?.length || 1}, 24px)`,
            gridTemplateRows: `repeat(${draggedPiece.matrix.length}, 24px)`,
            gap: '3px'
          }}
        >
          {draggedPiece.matrix.map((row, r) =>
            row.map((val, c) => (
              <div
                key={`drag_${r}_${c}`}
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '6px',
                  background: val ? draggedPiece.color.fill : 'transparent',
                  border: val ? `1px solid ${draggedPiece.color.border}` : 'none',
                  boxShadow: val ? `0 0 10px ${draggedPiece.color.glow}` : 'none'
                }}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
});

export default PulseBlockPuzzleGame;
