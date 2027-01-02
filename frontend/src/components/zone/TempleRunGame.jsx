import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import {
  createShadowTexture,
  createGlowTexture,
  createDustTexture,
  createStonePathwayTextures,
  createCarvedMasonryTextures,
  createWoodBarkTextures,
  createCliffRockTextures,
  createWaterNormalTexture,
  createSkyDomeMesh,
  createProceduralEnvMap
} from './temple/templeAssets';
import {
  buildExplorerHero,
  buildDemonGuardian,
  createTempleSceneBuilders
} from './temple/templeModels';

// =========================================================================
// NATIVE WEB AUDIO ENGINE: TEMPLE RUN JUNGLE & TRIBAL DRUMS SYNTHESIZER
// =========================================================================
const createTempleAudio = () => {
  let ctx = null;
  let drumTimer = null;
  let isMuted = false;

  const init = () => {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {}
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  const playDrumStep = (freq = 85, decay = 0.14, gainVal = 0.09) => {
    if (isMuted || !ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + decay);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + decay);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + decay);
    } catch (e) {}
  };

  const playShaker = (decay = 0.05, gainVal = 0.025) => {
    if (isMuted || !ctx) return;
    try {
      const bufferSize = Math.floor(ctx.sampleRate * decay);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3500;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + decay);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    } catch (e) {}
  };

  const startTribalMusic = (tempo = 148) => {
    init();
    stopTribalMusic();
    let step = 0;
    const interval = (60 / tempo) * 1000 / 2;
    drumTimer = setInterval(() => {
      if (step % 4 === 0) playDrumStep(96, 0.16, 0.1);
      else if (step % 4 === 2) playDrumStep(74, 0.12, 0.075);
      if (step % 2 === 1) playShaker(0.045, 0.025);
      step = (step + 1) % 16;
    }, interval);
  };

  const stopTribalMusic = () => {
    if (drumTimer) {
      clearInterval(drumTimer);
      drumTimer = null;
    }
  };

  const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
  let coinStreak = 0;
  let lastCoinTime = 0;

  const playCoinDing = () => {
    init();
    if (isMuted || !ctx) return { streak: 1 };
    try {
      const now = ctx.currentTime;
      if (now - lastCoinTime > 1.8) coinStreak = 0;
      lastCoinTime = now;
      const noteIdx = Math.min(coinStreak, PENTATONIC_SCALE.length - 1);
      const freq = PENTATONIC_SCALE[noteIdx];
      coinStreak++;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.48, now + 0.07);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);

      if (coinStreak >= 5) {
        const overtone = ctx.createOscillator();
        const overGain = ctx.createGain();
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, now);
        overGain.gain.setValueAtTime(0.06, now);
        overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        overtone.connect(overGain);
        overGain.connect(ctx.destination);
        overtone.start(now);
        overtone.stop(now + 0.3);
      }
      return { streak: coinStreak };
    } catch (e) {
      return { streak: 1 };
    }
  };

  const playHeartbeat = () => {
    init();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const thump = (start, f0, f1, v) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, start);
        o.frequency.exponentialRampToValueAtTime(f1, start + 0.12);
        g.gain.setValueAtTime(v, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(start);
        o.stop(start + 0.14);
      };
      thump(now, 66, 32, 0.2);
      thump(now + 0.15, 52, 28, 0.16);
    } catch (e) {}
  };

  const playTurnWhoosh = () => {
    init();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.26);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    } catch (e) {}
  };

  const playJumpWhoosh = () => {
    init();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch (e) {}
  };

  const playSlideSwoosh = () => {
    init();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.24);
      gain.gain.setValueAtTime(0.095, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch (e) {}
  };

  const playDemonRoar = () => {
    init();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(155, now);
      osc1.frequency.exponentialRampToValueAtTime(52, now + 0.45);
      osc2.frequency.setValueAtTime(240, now);
      osc2.frequency.exponentialRampToValueAtTime(68, now + 0.45);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.48);
      osc2.stop(now + 0.48);
    } catch (e) {}
  };

  const playStumble = () => {
    init();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch (e) {}
  };

  const playGameOver = () => {
    init();
    stopTribalMusic();
    if (isMuted || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.68);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.72);
    } catch (e) {}
  };

  return {
    init,
    startTribalMusic,
    stopTribalMusic,
    playCoinDing,
    playHeartbeat,
    playTurnWhoosh,
    playJumpWhoosh,
    playSlideSwoosh,
    playDemonRoar,
    playStumble,
    playGameOver,
    setMuted: (val) => {
      isMuted = val;
      if (val) stopTribalMusic();
    }
  };
};

// Custom Vector Emblems (Zero flat emoji HUD)
const AztecIdolIcon = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
    <defs>
      <linearGradient id="idolGold" x1="0" y1="0" x2="36" y2="36">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
    </defs>
    <path d="M18 3L31 10V26L18 33L5 26V10L18 3Z" fill="url(#idolGold)" stroke="#78350f" strokeWidth="1.6" />
    <path d="M18 7L27 12V24L18 29L9 24V12L18 7Z" fill="#451a03" opacity="0.55" />
    <circle cx="14" cy="16" r="2.2" fill="#34d399" />
    <circle cx="22" cy="16" r="2.2" fill="#34d399" />
    <path d="M13 22H23L21 25H15L13 22Z" fill="#fef08a" />
  </svg>
);

const RunnerTotemIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
    <circle cx="17" cy="6" r="2.6" fill="#34d399" />
    <path d="M11 11L16 9.5L21 12.5M14.5 10.5L12.5 16.5L8 21.5M13.8 16L17.5 18.5L16.2 24" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const DiamondCoinIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M12 2L21 12L12 22L3 12L12 2Z" fill="#facc15" stroke="#b45309" strokeWidth="1.5" />
    <path d="M12 6.5L16.5 12L12 17.5L7.5 12L12 6.5Z" fill="#fef08a" />
  </svg>
);

const TempleRunGame = React.memo(function TempleRunGame({ onScoreUpdate, onBack }) {
  const containerRef = useRef(null);
  const audioRef = useRef(null);

  const [gameState, setGameState] = useState('menu'); // 'menu' | 'playing' | 'paused' | 'gameover'
  const [distance, setDistance] = useState(0);
  const [coins, setCoins] = useState(0);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    try {
      return parseInt(localStorage.getItem('pulsechat_temple_highscore') || '0', 10);
    } catch (e) {
      return 0;
    }
  });
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => (typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false));
  const [graphicsQuality, setGraphicsQuality] = useState(() => {
    try {
      return localStorage.getItem('pulsechat_temple_graphics') || 'balanced';
    } catch (_) {
      return 'balanced';
    }
  });

  const enterFullscreenMobile = useCallback(() => {
    try {
      if (typeof document === 'undefined') return;
      const rootEl = document.documentElement;
      if (!document.fullscreenElement && rootEl.requestFullscreen && window.innerWidth < 900) {
        rootEl.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
      }
    } catch (_) {}
  }, []);

  const toggleFullscreen = useCallback((e) => {
    if (e) e.stopPropagation();
    try {
      if (typeof document === 'undefined') return;
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
      } else {
        document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
      }
    } catch (_) {}
  }, []);

  // High-frequency DOM refs (Zero React state re-renders inside 60 FPS loop)
  const scoreTextRef = useRef(null);
  const distTextRef = useRef(null);
  const coinsTextRef = useRef(null);
  const powerCircleRef = useRef(null);
  const powerFillRef = useRef(null);
  const powerMultRef = useRef(null);
  const dangerOverlayRef = useRef(null);
  const turnWarningRef = useRef(null);
  const turnWarningArrowRef = useRef(null);
  const turnWarningTextRef = useRef(null);
  const actionHintRef = useRef(null);
  const popupsContainerRef = useRef(null);

  const touchStartRef = useRef({ x: 0, y: 0, time: 0 });
  const isDraggingRef = useRef(false);

  const gameRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    sunLight: null,
    skyDome: null,
    swampWater: null,
    waterNormalTex: null,
    playerObj: null,
    monkeyObj: null,
    builders: null,

    trackChunks: [],
    obstacles: [],
    coinsList: [],
    mistPlanes: [],
    speedLines: [],
    sparkParticles: [],
    dustParticles: [],
    emberParticles: [],

    upcomingCorner: null,
    lastCornerDist: 0,
    trauma: 0,
    heartbeatTimer: 0,
    turnAnimProgress: 0,
    lastTurnDir: null,
    stepPhaseAccum: 0,

    speed: 42,
    distance: 0,
    coins: 0,
    score: 0,
    powerMeter: 0,

    playerLane: 1,
    targetX: 0,
    currentX: 0,

    isJumping: false,
    jumpY: 0,
    jumpVelocity: 0,

    isSliding: false,
    slideTimer: 0,

    stumbleTimer: 0,
    monkeyDist: 90,

    runAnimTime: 0,
    lastTime: 0
  });

  const handleQualityChange = useCallback((newQ) => {
    setGraphicsQuality(newQ);
    try {
      localStorage.setItem('pulsechat_temple_graphics', newQ);
    } catch (_) {}
    const g = gameRef.current;
    if (g.renderer) {
      const dpr = window.devicePixelRatio || 1;
      const ratio = newQ === 'performance' ? 1.0 : (newQ === 'ultra' ? Math.min(dpr, 1.85) : Math.min(dpr, 1.35));
      g.renderer.setPixelRatio(ratio);
      g.renderer.shadowMap.enabled = newQ !== 'performance';
      if (g.sunLight) {
        g.sunLight.castShadow = newQ !== 'performance';
      }
      if (g.scene) {
        g.scene.environmentIntensity = newQ === 'performance' ? 0.55 : (newQ === 'ultra' ? 0.95 : 0.78);
      }
    }
  }, []);

  const addPopup = useCallback((text, color = '#fbbf24') => {
    if (!popupsContainerRef.current) return;
    const el = document.createElement('div');
    el.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    el.style.fontSize = '1.35rem';
    el.style.fontWeight = '900';
    el.style.letterSpacing = '0.6px';
    el.style.color = color;
    el.style.textShadow = '0 3px 12px rgba(0,0,0,0.95), 0 0 18px currentColor';
    el.style.animation = 'templeFloatUp 0.85s ease-out forwards';
    el.textContent = text;
    popupsContainerRef.current.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 850);
  }, []);

  useEffect(() => {
    audioRef.current = createTempleAudio();
    return () => {
      if (audioRef.current) audioRef.current.stopTribalMusic();
    };
  }, []);

  const toggleSound = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.setMuted(next);
      return next;
    });
  };

  // Particle Spawners (Zero Runtime GC Allocation)
  const triggerSparkBurst = (x, y, z) => {
    const sparks = gameRef.current.sparkParticles;
    if (!sparks) return;
    let spawned = 0;
    for (let i = 0; i < sparks.length && spawned < 12; i++) {
      const sp = sparks[i];
      if (!sp.visible) {
        sp.visible = true;
        sp.position.set(x, y, z);
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI;
        const s = 4.5 + Math.random() * 5.5;
        sp.userData.vx = Math.cos(theta) * Math.cos(phi) * s;
        sp.userData.vy = Math.sin(phi) * s + 3.0;
        sp.userData.vz = Math.sin(theta) * Math.cos(phi) * s;
        sp.userData.life = 0.4;
        sp.scale.setScalar(1);
        spawned++;
      }
    }
  };

  const spawnDustPuff = (x, y, z, count = 1, spread = 0.4) => {
    const pool = gameRef.current.dustParticles;
    if (!pool) return;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      const dp = pool[i];
      if (!dp.visible) {
        dp.visible = true;
        dp.position.set(x + (Math.random() - 0.5) * spread, y + 0.12, z + (Math.random() - 0.5) * 0.3);
        dp.userData.vx = (Math.random() - 0.5) * 1.4;
        dp.userData.vy = 0.8 + Math.random() * 1.2;
        dp.userData.vz = 3 + Math.random() * 3;
        dp.userData.life = 0.38;
        dp.userData.maxLife = 0.38;
        dp.scale.setScalar(0.35 + Math.random() * 0.25);
        dp.material.opacity = 0.52;
        spawned++;
      }
    }
  };

  // =========================================================================
  // FINGER SWIPE CONTROLS & 90-DEGREE CORNER TURNS
  // =========================================================================
  const moveLeft = useCallback(() => {
    const g = gameRef.current;
    if (g.upcomingCorner && !g.upcomingCorner.handled && g.upcomingCorner.direction === 'left') {
      const zDist = g.upcomingCorner.mesh.position.z;
      if (zDist > -9.5 && zDist < 5.0) {
        g.upcomingCorner.handled = true;
        g.turnAnimProgress = 1.0;
        g.lastTurnDir = 'left';
        g.playerLane = 1;
        g.targetX = 0;
        g.currentX = 0;
        g.score += 50;
        if (scoreTextRef.current) scoreTextRef.current.textContent = g.score;
        if (turnWarningRef.current) turnWarningRef.current.style.display = 'none';
        addPopup('PERFECT TURN! +50', '#34d399');
        spawnDustPuff(g.currentX, 0, 0, 5, 1.0);
        if (audioRef.current) audioRef.current.playTurnWhoosh();
        return;
      }
    }
    if (g.playerLane > 0) {
      g.playerLane -= 1;
      g.targetX = (g.playerLane - 1) * 1.85;
      if (audioRef.current) audioRef.current.playSlideSwoosh();
    }
  }, [addPopup]);

  const moveRight = useCallback(() => {
    const g = gameRef.current;
    if (g.upcomingCorner && !g.upcomingCorner.handled && g.upcomingCorner.direction === 'right') {
      const zDist = g.upcomingCorner.mesh.position.z;
      if (zDist > -9.5 && zDist < 5.0) {
        g.upcomingCorner.handled = true;
        g.turnAnimProgress = 1.0;
        g.lastTurnDir = 'right';
        g.playerLane = 1;
        g.targetX = 0;
        g.currentX = 0;
        g.score += 50;
        if (scoreTextRef.current) scoreTextRef.current.textContent = g.score;
        if (turnWarningRef.current) turnWarningRef.current.style.display = 'none';
        addPopup('PERFECT TURN! +50', '#34d399');
        spawnDustPuff(g.currentX, 0, 0, 5, 1.0);
        if (audioRef.current) audioRef.current.playTurnWhoosh();
        return;
      }
    }
    if (g.playerLane < 2) {
      g.playerLane += 1;
      g.targetX = (g.playerLane - 1) * 1.85;
      if (audioRef.current) audioRef.current.playSlideSwoosh();
    }
  }, [addPopup]);

  const jump = useCallback(() => {
    const g = gameRef.current;
    if (!g.isJumping && !g.isSliding) {
      g.isJumping = true;
      g.jumpVelocity = 18.8;
      spawnDustPuff(g.currentX, 0, 0.2, 4, 0.7);
      if (audioRef.current) audioRef.current.playJumpWhoosh();
    }
  }, []);

  const slide = useCallback(() => {
    const g = gameRef.current;
    if (!g.isSliding) {
      if (g.isJumping) {
        g.jumpY = 0;
        g.jumpVelocity = 0;
        g.isJumping = false;
      }
      g.isSliding = true;
      g.slideTimer = 0.85;
      spawnDustPuff(g.currentX, 0, 0.2, 4, 0.7);
      if (audioRef.current) audioRef.current.playSlideSwoosh();
    }
  }, []);

  // Touch & Pointer Handlers
  const handleTouchStart = useCallback((e) => {
    if (e.touches && e.touches.length > 0) {
      const t = e.touches[0];
      touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
      isDraggingRef.current = true;
    }
  }, []);

  const handleTouchMove = useCallback((e) => {
    if (!isDraggingRef.current || !e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    const minSwipe = 18;
    if (Math.abs(dx) > minSwipe || Math.abs(dy) > minSwipe) {
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) moveRight();
        else moveLeft();
      } else {
        if (dy > 0) slide();
        else jump();
      }
      touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
      isDraggingRef.current = false;
    }
  }, [moveRight, moveLeft, slide, jump]);

  const handlePointerDown = useCallback((e) => {
    if (e.pointerType === 'touch') return;
    touchStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    isDraggingRef.current = true;
  }, []);

  const handlePointerMove = useCallback((e) => {
    if (e.pointerType === 'touch' || !isDraggingRef.current) return;
    const dx = e.clientX - touchStartRef.current.x;
    const dy = e.clientY - touchStartRef.current.y;
    const minSwipe = 18;
    if (Math.abs(dx) > minSwipe || Math.abs(dy) > minSwipe) {
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) moveRight();
        else moveLeft();
      } else {
        if (dy > 0) slide();
        else jump();
      }
      touchStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
      isDraggingRef.current = false;
    }
  }, [moveRight, moveLeft, slide, jump]);

  const handleTouchEnd = useCallback(() => {
    isDraggingRef.current = false;
  }, []);

  // =========================================================================
  // THREE.JS AAA PBR SCENE INITIALIZATION + COMPLETE GPU DISPOSAL
  // =========================================================================
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;

    const disposables = [];
    const track = (obj) => {
      if (obj) disposables.push(obj);
      return obj;
    };

    // 1. Scene, 360 Sky Dome & Atmospheric Jungle Fog
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x274c3c, 0.011);

    const skyDome = createSkyDomeMesh();
    track(skyDome.geometry);
    track(skyDome.material);
    scene.add(skyDome);

    // 2. Third-Person Dynamic Action Camera
    const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 380);
    camera.position.set(0, 4.15, 7.4);
    camera.lookAt(0, 2.1, -16);

    // 3. Renderer with ACESFilmic ToneMapping + Shadows
    const qPref = (() => {
      try {
        return localStorage.getItem('pulsechat_temple_graphics') || 'balanced';
      } catch (_) {
        return 'balanced';
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: (window.devicePixelRatio || 1) <= 1.6 || qPref === 'ultra',
      powerPreference: 'high-performance',
      stencil: false,
      depth: true
    });
    renderer.setSize(width, height);
    const dpr = window.devicePixelRatio || 1;
    const dynamicRatio = qPref === 'performance' ? 1.0 : (qPref === 'ultra' ? Math.min(dpr, 1.85) : Math.min(dpr, 1.35));
    renderer.setPixelRatio(dynamicRatio);
    renderer.shadowMap.enabled = qPref !== 'performance';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Procedural HDR-like Environment Map for Realistic Specular & Metallic Gold/Water Reflections
    const envTarget = createProceduralEnvMap(renderer);
    if (envTarget) {
      track(envTarget);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = qPref === 'performance' ? 0.55 : (qPref === 'ultra' ? 0.95 : 0.78);
    }

    // 4. Three-Point Sunlit Jungle Canyon Lighting
    const hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x064e3b, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1c9, 1.85);
    sunLight.position.set(14, 28, 12);
    sunLight.castShadow = qPref !== 'performance';
    const smSize = qPref === 'ultra' ? 1024 : 512;
    sunLight.shadow.mapSize.set(smSize, smSize);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 70;
    sunLight.shadow.camera.left = -9;
    sunLight.shadow.camera.right = 9;
    sunLight.shadow.camera.top = 12;
    sunLight.shadow.camera.bottom = -28;
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Rim Fill Light for crisp character contours
    const rimLight = new THREE.DirectionalLight(0x34d399, 0.55);
    rimLight.position.set(-16, 12, -24);
    scene.add(rimLight);

    // 5. Generate PBR Procedural Textures
    const shadowTex = track(createShadowTexture());
    const fireGlowTex = track(createGlowTexture('rgba(255, 245, 200, 1)', 'rgba(249, 115, 22, 0.65)'));
    const greenGlowTex = track(createGlowTexture('rgba(209, 250, 229, 1)', 'rgba(16, 185, 129, 0.6)'));
    const dustTex = track(createDustTexture());
    const stoneTex = createStonePathwayTextures();
    track(stoneTex.map);
    track(stoneTex.bumpMap);
    track(stoneTex.roughnessMap);

    const masonryTex = createCarvedMasonryTextures();
    track(masonryTex.map);
    track(masonryTex.bumpMap);

    const barkTex = createWoodBarkTextures();
    track(barkTex.map);
    track(barkTex.bumpMap);

    const cliffTex = createCliffRockTextures();
    track(cliffTex.map);
    track(cliffTex.bumpMap);

    const waterNormalTex = track(createWaterNormalTexture());

    // 6. Hero Runner & Demon Guardian
    const playerObj = buildExplorerHero(shadowTex, greenGlowTex, track);
    scene.add(playerObj.group);

    const monkeyObj = buildDemonGuardian(greenGlowTex, track);
    monkeyObj.group.position.set(0, 0, 5.4);
    scene.add(monkeyObj.group);

    // 7. Flowing Canyon River Water Below the Broken Stone Bridge
    const swampWaterGeo = track(new THREE.PlaneGeometry(260, 460, 1, 1));
    swampWaterGeo.rotateX(-Math.PI / 2);
    const swampWaterMat = track(new THREE.MeshStandardMaterial({
      color: 0x053a33,
      normalMap: waterNormalTex,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughness: 0.22,
      metalness: 0.78,
      transparent: true,
      opacity: 0.94
    }));
    const swampWater = new THREE.Mesh(swampWaterGeo, swampWaterMat);
    swampWater.position.set(0, -4.9, -120);
    scene.add(swampWater);

    // 8. Soft Drifting Canyon Mist Billboards (Replaced blocky mist spheres!)
    const mistPlanes = [];
    const mistGeo = track(new THREE.PlaneGeometry(24, 10));
    const mistMat = track(new THREE.MeshBasicMaterial({
      map: dustTex,
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.16,
      depthWrite: false
    }));
    for (let c = 0; c < 14; c++) {
      const m = new THREE.Mesh(mistGeo, mistMat);
      m.position.set((Math.random() - 0.5) * 65, -2.5 - Math.random() * 1.5, -Math.random() * 210);
      scene.add(m);
      mistPlanes.push(m);
    }

    // 9. Procedural Track Chunks + Obstacles + Coins Builder
    const builders = createTempleSceneBuilders(
      { stoneTex, masonryTex, barkTex, cliffTex, fireGlowTex },
      qPref,
      track
    );
    const CHUNK_COUNT = 14;
    const trackChunks = [];
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = builders.createTrackChunk(-i * builders.CHUNK_LENGTH, i);
      scene.add(chunk);
      trackChunks.push(chunk);
    }

    // 10. Speed Warp Rush Streaks
    const speedLines = [];
    const speedMat = track(new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.55
    }));
    const speedLineGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 5.2, 4));
    speedLineGeo.rotateX(Math.PI / 2);
    for (let s = 0; s < 20; s++) {
      const lineMesh = new THREE.Mesh(speedLineGeo, speedMat);
      const angle = (s / 20) * Math.PI * 2;
      const radius = 3.7 + Math.random() * 2.5;
      lineMesh.position.set(Math.cos(angle) * radius, 2.5 + Math.sin(angle) * (radius * 0.68), -Math.random() * 30);
      lineMesh.visible = false;
      scene.add(lineMesh);
      speedLines.push(lineMesh);
    }

    // 11. Pre-Allocated Zero-GC Particle Pools (Coin Sparks + Footstep Dust)
    const sparkParticles = [];
    const sparkMat = track(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95 }));
    const sparkGeo = track(new THREE.OctahedronGeometry(0.085, 0));
    for (let p = 0; p < 36; p++) {
      const sp = new THREE.Mesh(sparkGeo, sparkMat);
      sp.visible = false;
      sp.userData = { vx: 0, vy: 0, vz: 0, life: 0 };
      scene.add(sp);
      sparkParticles.push(sp);
    }

    const dustParticles = [];
    const dustGeo = track(new THREE.PlaneGeometry(0.95, 0.95));
    for (let d = 0; d < 24; d++) {
      const dMat = track(new THREE.MeshBasicMaterial({
        map: dustTex,
        color: 0xe7d5b5,
        transparent: true,
        opacity: 0.5,
        depthWrite: false
      }));
      const dp = new THREE.Mesh(dustGeo, dMat);
      dp.visible = false;
      dp.userData = { vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.38 };
      scene.add(dp);
      dustParticles.push(dp);
    }

    // Assign scene state to gameRef
    const g = gameRef.current;
    g.scene = scene;
    g.camera = camera;
    g.renderer = renderer;
    g.sunLight = sunLight;
    g.skyDome = skyDome;
    g.swampWater = swampWater;
    g.waterNormalTex = waterNormalTex;
    g.playerObj = playerObj;
    g.monkeyObj = monkeyObj;
    g.builders = builders;
    g.trackChunks = trackChunks;
    g.mistPlanes = mistPlanes;
    g.speedLines = speedLines;
    g.sparkParticles = sparkParticles;
    g.dustParticles = dustParticles;

    const handleResize = () => {
      if (!containerRef.current || !renderer || !camera) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
    };

    window.addEventListener('resize', handleResize, { passive: true });
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    }
    const rafResize = requestAnimationFrame(handleResize);

    const onTouchStart = (e) => handleTouchStart(e);
    const onTouchMove = (e) => handleTouchMove(e);
    const onTouchEnd = (e) => handleTouchEnd(e);
    container.addEventListener('touchstart', onTouchStart, { passive: false });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: false });

    return () => {
      cancelAnimationFrame(rafResize);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) resizeObserver.disconnect();
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);

      disposables.forEach((res) => {
        try {
          if (typeof res.dispose === 'function') res.dispose();
        } catch (_) {}
      });
      renderer.dispose();
      if (container) container.innerHTML = '';
    };
  }, [handleTouchStart, handleTouchMove, handleTouchEnd]);

  // =========================================================================
  // GAME START / RESET
  // =========================================================================
  const startGame = useCallback(() => {
    const g = gameRef.current;
    g.distance = 0;
    g.speed = 42;
    g.coins = 0;
    g.score = 0;
    g.powerMeter = 0;
    g.playerLane = 1;
    g.targetX = 0;
    g.currentX = 0;
    g.isJumping = false;
    g.jumpY = 0;
    g.jumpVelocity = 0;
    g.isSliding = false;
    g.slideTimer = 0;
    g.stumbleTimer = 0;
    g.monkeyDist = 90;
    g.trauma = 0;
    g.heartbeatTimer = 0;
    g.turnAnimProgress = 0;
    g.lastTurnDir = null;
    g.lastCornerDist = 0;
    g.stepPhaseAccum = 0;

    // Reset all chunks to solid bridge & align starting track cleanly
    if (g.trackChunks && g.builders) {
      g.trackChunks.forEach((chunk, idx) => {
        chunk.position.z = -idx * g.builders.CHUNK_LENGTH;
        if (chunk.userData?.setHasChasm) chunk.userData.setHasChasm(false);
      });
    }

    if (g.upcomingCorner && g.upcomingCorner.mesh) {
      g.scene.remove(g.upcomingCorner.mesh);
      g.upcomingCorner = null;
    }
    g.obstacles.forEach((o) => g.scene.remove(o.mesh));
    g.obstacles = [];
    g.coinsList.forEach((c) => g.scene.remove(c.mesh));
    g.coinsList = [];
    g.dustParticles?.forEach((dp) => { dp.visible = false; });
    g.sparkParticles?.forEach((sp) => { sp.visible = false; });
    if (g.playerObj?.feverAura) g.playerObj.feverAura.material.opacity = 0;

    setDistance(0);
    setCoins(0);
    setScore(0);

    if (scoreTextRef.current) scoreTextRef.current.textContent = '0';
    if (distTextRef.current) distTextRef.current.textContent = '0m';
    if (coinsTextRef.current) coinsTextRef.current.textContent = '0';
    if (powerCircleRef.current) powerCircleRef.current.setAttribute('stroke-dashoffset', '163');
    if (powerFillRef.current) powerFillRef.current.style.height = '0%';
    if (powerMultRef.current) powerMultRef.current.textContent = '1X';
    if (dangerOverlayRef.current) dangerOverlayRef.current.style.display = 'none';
    if (turnWarningRef.current) turnWarningRef.current.style.display = 'none';
    if (actionHintRef.current) actionHintRef.current.style.display = 'block';
    if (popupsContainerRef.current) popupsContainerRef.current.innerHTML = '';

    setGameState('playing');
    enterFullscreenMobile();

    if (audioRef.current) {
      audioRef.current.init();
      audioRef.current.startTribalMusic(148);
    }
  }, [enterFullscreenMobile]);

  // Keyboard controls (depends cleanly on startGame)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (gameState !== 'playing') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startGame();
        }
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        moveLeft();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        moveRight();
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        jump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        slide();
      } else if (e.code === 'KeyP') {
        setGameState((prev) => (prev === 'playing' ? 'paused' : 'playing'));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState, moveLeft, moveRight, jump, slide, startGame]);

  // =========================================================================
  // GAME OVER HANDLER (Preserves exact leaderboard & GameScore scoring contract)
  // =========================================================================
  const triggerGameOver = () => {
    const g = gameRef.current;
    const finalScore = g.score;
    const finalDist = Math.floor(g.distance);
    const finalCoins = g.coins;
    setScore(finalScore);
    setDistance(finalDist);
    setCoins(finalCoins);
    setGameState('gameover');

    if (audioRef.current) {
      audioRef.current.playGameOver();
    }
    if (finalScore > highScore) {
      setHighScore(finalScore);
      try {
        localStorage.setItem('pulsechat_temple_highscore', String(finalScore));
      } catch (e) {}
    }

    if (onScoreUpdate) {
      const levelEarned = Math.max(1, Math.floor(g.distance / 100) + 1);
      onScoreUpdate('Pulse Runner 3D', finalScore, levelEarned, {
        distance: g.distance,
        coins: g.coins,
        bestDistance: g.distance,
        totalCoins: g.coins
      });
    }
  };

  // =========================================================================
  // OBSTACLE, COIN & CORNER SPAWNER
  // =========================================================================
  const spawnChunkElements = (chunk) => {
    const g = gameRef.current;
    if (!g.scene || !g.builders || !chunk) return;
    const zPos = chunk.position.z;

    if (chunk.userData?.setHasChasm) {
      chunk.userData.setHasChasm(false);
    }

    // 90-Degree Sanctuary Corner Turns (~every 220m)
    if (g.distance > 80 && (g.distance - g.lastCornerDist > 220) && !g.upcomingCorner) {
      const dir = Math.random() < 0.5 ? 'left' : 'right';
      const cornerMesh = g.builders.buildCornerTurn(dir);
      cornerMesh.position.set(0, 0, zPos);
      g.scene.add(cornerMesh);
      g.upcomingCorner = { mesh: cornerMesh, direction: dir, handled: false };
      g.lastCornerDist = g.distance;
      return;
    }

    // Obstacles (38% chance)
    if (Math.random() < 0.38) {
      const types = ['log', 'spikes', 'fire_ring', 'broken_gap'];
      const chosenType = types[Math.floor(Math.random() * types.length)];
      const lane = (chosenType === 'fire_ring' || chosenType === 'broken_gap') ? 'all' : Math.floor(Math.random() * 3);
      const laneX = lane === 'all' ? 0 : (lane - 1) * 1.85;

      const mesh = g.builders.buildObstacle(chosenType);
      if (chosenType === 'log') {
        mesh.position.set(laneX, 0.36, zPos);
      } else if (chosenType === 'spikes') {
        mesh.position.set(laneX, 0, zPos);
      } else if (chosenType === 'fire_ring') {
        mesh.position.set(0, 0, zPos);
      } else if (chosenType === 'broken_gap') {
        mesh.position.set(0, 0, zPos);
        if (chunk.userData?.setHasChasm) {
          chunk.userData.setHasChasm(true); // Opens real gap revealing shimmering canyon water below!
        }
      }

      if (mesh) {
        g.scene.add(mesh);
        g.obstacles.push({ mesh, type: chosenType, lane, laneX, hit: false });
        return;
      }
    }

    // 3D Sculpted Aztec Gold Medallions
    if (Math.random() < 0.55) {
      const lane = Math.floor(Math.random() * 3);
      const laneX = (lane - 1) * 1.85;
      const isArch = Math.random() < 0.42;

      for (let c = 0; c < 5; c++) {
        const cMesh = g.builders.createAztecCoin();
        const archY = isArch ? (0.8 + Math.sin((c / 4) * Math.PI) * 1.75) : 0.8;
        cMesh.position.set(laneX, archY, zPos + (c * 2.35));
        g.scene.add(cMesh);
        g.coinsList.push({ mesh: cMesh, value: 1 });
      }
    }
  };

  // =========================================================================
  // MAIN REAL-TIME PHYSICS, ANIMATION & VFX LOOP
  // =========================================================================
  const updateGame = (dt, elapsedSec) => {
    const g = gameRef.current;
    if (!g.playerObj) return;

    const currentSpeed = g.speed;
    g.distance += currentSpeed * dt;
    g.speed = Math.min(88, 42 + g.distance * 0.035);

    const computedScore = Math.floor(g.distance * 2 + g.coins * 15);
    g.score = computedScore;
    if (scoreTextRef.current) scoreTextRef.current.textContent = computedScore;
    if (distTextRef.current) distTextRef.current.textContent = `${Math.floor(g.distance)}m`;
    if (actionHintRef.current && g.distance >= 25 && actionHintRef.current.style.display !== 'none') {
      actionHintRef.current.style.display = 'none';
    }

    // Smooth Sky Dome & Flowing Water Shimmer
    if (g.skyDome?.material?.uniforms?.uTime) {
      g.skyDome.material.uniforms.uTime.value = elapsedSec;
    }
    if (g.waterNormalTex) {
      g.waterNormalTex.offset.y -= dt * (0.28 + currentSpeed * 0.008);
      g.waterNormalTex.offset.x += dt * 0.06;
    }

    // Flickering Fire Braziers on Track Pillars
    if (g.builders?.animatedFlames) {
      const flames = g.builders.animatedFlames;
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const flick = 0.85 + Math.sin(elapsedSec * 17 + f.phase) * 0.22 + Math.cos(elapsedSec * 29 + f.phase) * 0.1;
        f.outerF.scale.set(0.95 + (flick - 1) * 0.25, flick, 0.95);
        f.innerF.scale.set(1, 0.82 + flick * 0.2, 1);
        f.halo.scale.setScalar(0.9 + flick * 0.16);
      }
    }

    // Lateral Lane Banking
    g.currentX += (g.targetX - g.currentX) * Math.min(1, dt * 26);
    g.playerObj.group.position.x = g.currentX;
    const laneBank = (g.targetX - g.currentX) * -0.28;
    const cornerBank = g.turnAnimProgress > 0 ? (g.lastTurnDir === 'left' ? -0.45 : 0.45) * Math.sin(g.turnAnimProgress * Math.PI) : 0;
    g.playerObj.group.rotation.z = laneBank + cornerBank;

    // Jump Parabolic Arc + Landing Dust Burst
    if (g.isJumping) {
      g.jumpY += g.jumpVelocity * dt;
      g.jumpVelocity -= 46 * dt;
      if (g.jumpY <= 0) {
        g.jumpY = 0;
        g.jumpVelocity = 0;
        g.isJumping = false;
        spawnDustPuff(g.currentX, 0, 0.15, 5, 0.9);
      }
    }
    g.playerObj.group.position.y = g.jumpY;

    // Slide Physics
    if (g.isSliding) {
      g.slideTimer -= dt;
      g.playerObj.group.rotation.x = 0.44;
      g.playerObj.group.position.y = -0.62;
      if (Math.random() < 0.45) {
        spawnDustPuff(g.currentX, 0.05, 0.25, 1, 0.45);
      }
      if (g.slideTimer <= 0) {
        g.isSliding = false;
        g.playerObj.group.rotation.x = 0;
        g.playerObj.group.position.y = 0;
      }
    } else {
      g.playerObj.group.rotation.x = 0;
    }

    // Explorer Kinematics + Footstep Dust + Wind-Fluttering Bandana
    g.runAnimTime += dt * (currentSpeed * 0.35);
    const { leftLeg, rightLeg, leftArm, rightArm, torso, head, bandanaL, bandanaR, shadow, feverAura } = g.playerObj;

    if (!g.isJumping && !g.isSliding) {
      const legAngle = Math.sin(g.runAnimTime) * 0.88;
      leftLeg.hip.rotation.x = legAngle;
      rightLeg.hip.rotation.x = -legAngle;
      leftLeg.knee.rotation.x = Math.max(0, -legAngle * 1.18);
      rightLeg.knee.rotation.x = Math.max(0, legAngle * 1.18);

      leftArm.shoulder.rotation.x = -legAngle * 0.88;
      rightArm.shoulder.rotation.x = legAngle * 0.88;
      leftArm.elbow.rotation.x = -0.5;
      rightArm.elbow.rotation.x = -0.5;

      // Subtle forward sprint lean & organic torso twist
      if (torso) {
        torso.position.y = 1.36 + Math.abs(Math.sin(g.runAnimTime)) * 0.075;
        torso.rotation.y = Math.sin(g.runAnimTime) * 0.085;
        torso.rotation.x = 0.12;
      }
      if (head) {
        head.rotation.y = -Math.sin(g.runAnimTime) * 0.06;
      }
      if (shadow) {
        shadow.scale.set(1, 1, 1);
        shadow.material.opacity = 0.72;
      }

      // Rhythmic Foot-Strike Dust Puff
      const prevStep = Math.floor(g.stepPhaseAccum / Math.PI);
      g.stepPhaseAccum += dt * (currentSpeed * 0.35);
      if (Math.floor(g.stepPhaseAccum / Math.PI) > prevStep) {
        const footX = prevStep % 2 === 0 ? -0.18 : 0.18;
        spawnDustPuff(g.currentX + footX, 0, 0.25, 1, 0.15);
      }
    } else if (g.isJumping) {
      leftLeg.hip.rotation.x = -0.82;
      rightLeg.hip.rotation.x = -0.82;
      leftLeg.knee.rotation.x = 1.25;
      rightLeg.knee.rotation.x = 1.25;
      leftArm.shoulder.rotation.x = -2.1;
      rightArm.shoulder.rotation.x = -2.1;
      if (torso) torso.rotation.x = -0.05;
      if (shadow) {
        const shadowScale = Math.max(0.35, 1 - g.jumpY * 0.16);
        shadow.scale.set(shadowScale, shadowScale, 1);
        shadow.material.opacity = Math.max(0.12, 0.72 - g.jumpY * 0.18);
      }
    } else if (g.isSliding) {
      leftLeg.hip.rotation.x = -1.15;
      rightLeg.hip.rotation.x = 0.42;
      leftLeg.knee.rotation.x = 1.35;
      rightLeg.knee.rotation.x = 0.3;
      leftArm.shoulder.rotation.x = 0.35;
      rightArm.shoulder.rotation.x = -0.55;
      if (torso) torso.rotation.x = 0.18;
      if (shadow) {
        shadow.scale.set(1.22, 0.9, 1);
        shadow.material.opacity = 0.78;
      }
    }

    // Wind-fluttering crimson bandana ribbons
    if (bandanaL && bandanaR) {
      const flutter = Math.sin(elapsedSec * (12 + currentSpeed * 0.25)) * 0.28;
      bandanaL.rotation.x = 1.0 + flutter;
      bandanaR.rotation.x = 1.15 - flutter * 0.9;
      bandanaL.rotation.z = -0.22 + flutter * 0.3;
      bandanaR.rotation.z = 0.25 - flutter * 0.3;
    }

    // Fever Multiplier Ground Aura (Glows warmly when 3X/4X active)
    if (feverAura) {
      const feverOpacity = g.powerMeter >= 50 ? 0.32 + Math.sin(elapsedSec * 9) * 0.12 : 0;
      feverAura.material.opacity = feverOpacity;
      feverAura.rotation.z += dt * 1.6;
    }

    // Shadow Frustum Tracks Player Cleanly
    if (g.sunLight) {
      g.sunLight.position.set(g.currentX + 14, 28, 12);
      g.sunLight.target.position.set(g.currentX, 0, -10);
      g.sunLight.target.updateMatrixWorld();
    }

    // Demon Guardian Pursuit + Bounding Legs + Jaw Roar
    if (g.stumbleTimer > 0) {
      g.stumbleTimer -= dt;
      g.monkeyDist = 28;
    } else {
      g.monkeyDist += (90 - g.monkeyDist) * (dt * 0.75);
    }

    const danger = Math.max(0, Math.min(1, (52 - g.monkeyDist) / 42));
    if (dangerOverlayRef.current) {
      if (danger > 0.05) {
        dangerOverlayRef.current.style.display = 'block';
        dangerOverlayRef.current.style.boxShadow = `inset 0 0 ${Math.floor(danger * 115)}px rgba(220, 38, 38, ${danger * 0.88})`;
        dangerOverlayRef.current.style.border = `${Math.floor(danger * 5)}px solid rgba(239, 68, 68, ${danger * 0.75})`;
      } else if (dangerOverlayRef.current.style.display !== 'none') {
        dangerOverlayRef.current.style.display = 'none';
      }
    }

    if (g.monkeyDist < 52) {
      g.heartbeatTimer = (g.heartbeatTimer || 0) - dt;
      const hbInterval = Math.max(0.35, (g.monkeyDist / 52) * 0.85);
      if (g.heartbeatTimer <= 0) {
        g.heartbeatTimer = hbInterval;
        if (audioRef.current) audioRef.current.playHeartbeat();
      }
    }

    if (g.monkeyObj) {
      const targetMonkeyZ = 2.55 + g.monkeyDist * 0.052;
      g.monkeyObj.group.position.z += (targetMonkeyZ - g.monkeyObj.group.position.z) * (dt * 5);
      g.monkeyObj.group.position.x = g.currentX * 0.86;
      const apeCycle = Math.sin(g.runAnimTime * 1.35) * 0.9;
      g.monkeyObj.leftArm.rotation.x = apeCycle;
      g.monkeyObj.rightArm.rotation.x = -apeCycle;
      if (g.monkeyObj.leftLeg && g.monkeyObj.rightLeg) {
        g.monkeyObj.leftLeg.rotation.x = -apeCycle * 0.75;
        g.monkeyObj.rightLeg.rotation.x = apeCycle * 0.75;
      }
      if (g.monkeyObj.jaw) {
        g.monkeyObj.jaw.rotation.x = danger > 0.2 ? 0.25 + Math.abs(Math.sin(elapsedSec * 14)) * 0.3 : 0.08;
      }
    }

    // Track Recycling
    const CHUNK_LENGTH = g.builders ? g.builders.CHUNK_LENGTH : 24;
    g.trackChunks.forEach((chunk) => {
      chunk.position.z += currentSpeed * dt;
    });

    if (g.trackChunks[0].position.z > 16) {
      const first = g.trackChunks.shift();
      const lastZ = g.trackChunks[g.trackChunks.length - 1].position.z;
      first.position.z = lastZ - CHUNK_LENGTH;
      g.trackChunks.push(first);
      spawnChunkElements(first);
    }

    // 90-Degree Corner Turn Dynamics
    if (g.upcomingCorner) {
      g.upcomingCorner.mesh.position.z += currentSpeed * dt;
      const cz = g.upcomingCorner.mesh.position.z;
      if (cz > -26 && cz < 5.0 && !g.upcomingCorner.handled) {
        if (turnWarningRef.current && turnWarningRef.current.style.display !== 'flex') {
          turnWarningRef.current.style.display = 'flex';
          if (turnWarningArrowRef.current) turnWarningArrowRef.current.textContent = g.upcomingCorner.direction === 'left' ? '←' : '→';
          if (turnWarningTextRef.current) turnWarningTextRef.current.textContent = g.upcomingCorner.direction === 'left' ? 'SWIPE LEFT TO TURN' : 'SWIPE RIGHT TO TURN';
        }
      } else if (turnWarningRef.current && turnWarningRef.current.style.display !== 'none') {
        turnWarningRef.current.style.display = 'none';
      }

      if (cz >= 5.0 && !g.upcomingCorner.handled) {
        g.trauma = 1.0;
        triggerGameOver();
        return;
      }

      if (cz > 16) {
        g.scene.remove(g.upcomingCorner.mesh);
        g.upcomingCorner = null;
      }
    }

    if (g.turnAnimProgress > 0) {
      g.turnAnimProgress = Math.max(0, g.turnAnimProgress - dt * 2.8);
    }

    // Move Mist Billboards
    g.mistPlanes?.forEach((m) => {
      m.position.z += currentSpeed * dt * 0.35;
      if (m.position.z > 18) m.position.z = -185 - Math.random() * 40;
    });

    // High-Velocity Speed Streaks
    if (g.speedLines?.length) {
      const isHighSpeed = currentSpeed > 52;
      g.speedLines.forEach((line) => {
        line.visible = isHighSpeed;
        if (isHighSpeed) {
          line.position.z += currentSpeed * dt * 1.85;
          if (line.position.z > 8) line.position.z = -35 - Math.random() * 25;
        }
      });
    }

    // Update Spark Particles
    if (g.sparkParticles?.length) {
      g.sparkParticles.forEach((sp) => {
        if (sp.visible) {
          sp.position.x += sp.userData.vx * dt;
          sp.position.y += sp.userData.vy * dt;
          sp.position.z += sp.userData.vz * dt;
          sp.userData.vy -= 18 * dt;
          sp.userData.life -= dt;
          if (sp.userData.life <= 0) sp.visible = false;
        }
      });
    }

    // Update Footstep Dust Particles
    if (g.dustParticles?.length) {
      g.dustParticles.forEach((dp) => {
        if (dp.visible) {
          dp.position.x += dp.userData.vx * dt;
          dp.position.y += dp.userData.vy * dt;
          dp.position.z += dp.userData.vz * dt;
          dp.userData.life -= dt;
          const frac = Math.max(0, dp.userData.life / dp.userData.maxLife);
          dp.material.opacity = frac * 0.48;
          dp.scale.setScalar(0.4 + (1 - frac) * 0.85);
          if (dp.userData.life <= 0) dp.visible = false;
        }
      });
    }

    // Move & Collide Obstacles
    for (let i = g.obstacles.length - 1; i >= 0; i--) {
      const obs = g.obstacles[i];
      obs.mesh.position.z += currentSpeed * dt;

      if (obs.type === 'fire_ring' && obs.mesh.userData?.outerFlame) {
        obs.mesh.userData.outerFlame.rotation.z += dt * 4.5;
        const fScale = 0.94 + Math.sin(elapsedSec * 22) * 0.08;
        obs.mesh.userData.outerFlame.scale.setScalar(fScale);
      }

      if (obs.mesh.position.z > -1.2 && obs.mesh.position.z < 1.2 && !obs.hit) {
        const laneMatches = obs.lane === 'all' || Math.abs(obs.laneX - g.currentX) < 1.1;
        if (laneMatches) {
          let dodged = false;
          if (obs.type === 'log' || obs.type === 'spikes') {
            if (g.isJumping && g.jumpY > 1.1) dodged = true;
          } else if (obs.type === 'fire_ring') {
            if (g.isSliding) dodged = true;
          } else if (obs.type === 'broken_gap') {
            if (g.isJumping && g.jumpY > 0.85) dodged = true;
          }

          if (!dodged) {
            obs.hit = true;
            g.trauma = 0.85;
            if (obs.type === 'broken_gap' || g.monkeyDist < 35) {
              triggerGameOver();
              return;
            } else {
              g.stumbleTimer = 4.0;
              g.monkeyDist = 28;
              if (audioRef.current) {
                audioRef.current.playStumble();
                audioRef.current.playDemonRoar();
              }
              addPopup('STUMBLE!', '#ef4444');
            }
          }
        }
      }

      if (obs.mesh.position.z > 16) {
        g.scene.remove(obs.mesh);
        g.obstacles.splice(i, 1);
      }
    }

    // Move & Collect Sculpted 3D Coins
    for (let i = g.coinsList.length - 1; i >= 0; i--) {
      const c = g.coinsList[i];
      c.mesh.position.z += currentSpeed * dt;
      c.mesh.rotation.y += dt * 4.2;

      const inZ = Math.abs(c.mesh.position.z) < 1.4;
      const inX = Math.abs(c.mesh.position.x - g.currentX) < 1.0;
      const inY = Math.abs(c.mesh.position.y - (g.jumpY + 0.8)) < 1.5;

      if (inZ && inX && inY) {
        g.coins += 1;
        if (coinsTextRef.current) coinsTextRef.current.textContent = g.coins;
        g.powerMeter = Math.min(100, g.powerMeter + 2.5);
        if (powerCircleRef.current) {
          powerCircleRef.current.setAttribute('stroke-dashoffset', `${163 - (163 * g.powerMeter) / 100}`);
        }
        if (powerFillRef.current) {
          powerFillRef.current.style.height = `${Math.min(100, g.powerMeter)}%`;
        }
        if (powerMultRef.current) {
          const mult = g.powerMeter >= 80 ? '4X' : g.powerMeter >= 50 ? '3X' : g.powerMeter >= 25 ? '2X' : '1X';
          if (powerMultRef.current.textContent !== mult) powerMultRef.current.textContent = mult;
        }

        let streak = 1;
        if (audioRef.current) {
          const res = audioRef.current.playCoinDing();
          if (res) streak = res.streak;
        }
        triggerSparkBurst(c.mesh.position.x, c.mesh.position.y, c.mesh.position.z);

        if (streak >= 5) {
          addPopup(`STREAK x${streak}! +${streak * 5}`, '#f59e0b');
          g.score += streak * 5;
        } else {
          addPopup('+15', '#fbbf24');
        }

        g.scene.remove(c.mesh);
        g.coinsList.splice(i, 1);
        continue;
      }

      if (c.mesh.position.z > 16) {
        g.scene.remove(c.mesh);
        g.coinsList.splice(i, 1);
      }
    }

    // Dynamic AAA Action Camera Kinematics
    if (g.camera) {
      const targetCamX = g.currentX * 0.72;
      const headBob = (!g.isJumping && !g.isSliding) ? Math.sin(g.runAnimTime * 2) * 0.065 : 0;
      const targetCamY = (g.isSliding ? 3.75 : (4.2 + g.jumpY * 0.45)) + headBob;
      const targetCamZ = (g.isSliding ? 8.1 : 7.45) + (currentSpeed > 65 ? 0.65 : 0);

      let shakeX = 0;
      let shakeY = 0;
      if (g.trauma > 0) {
        g.trauma = Math.max(0, g.trauma - dt * 2.2);
        const sq = g.trauma * g.trauma;
        shakeX = (Math.random() - 0.5) * sq * 1.05;
        shakeY = (Math.random() - 0.5) * sq * 1.05;
      }

      g.camera.position.x += (targetCamX + shakeX - g.camera.position.x) * (dt * 12);
      g.camera.position.y += (targetCamY + shakeY - g.camera.position.y) * (dt * 12);
      g.camera.position.z += (targetCamZ - g.camera.position.z) * (dt * 8);

      const targetFov = 62 + ((currentSpeed - 42) / 46) * 11 + (g.isSliding ? 8 : 0);
      if (Math.abs(g.camera.fov - targetFov) > 0.05) {
        g.camera.fov += (targetFov - g.camera.fov) * (dt * 6);
        g.camera.updateProjectionMatrix();
      }

      const turnCameraRoll = g.turnAnimProgress > 0 ? (g.lastTurnDir === 'left' ? -0.15 : 0.15) * Math.sin(g.turnAnimProgress * Math.PI) : 0;
      g.camera.rotation.z = (g.targetX - g.currentX) * -0.04 + turnCameraRoll;
      g.camera.lookAt(g.currentX * 0.35, 2.05 + g.jumpY * 0.3, -16);
    }
  };

  // =========================================================================
  // ZERO-CPU LIFECYCLE ANIMATION LOOP (Halts cleanly on document.hidden)
  // =========================================================================
  useEffect(() => {
    let animId = null;
    let isLoopActive = false;

    const renderFrame = (timestamp) => {
      if (!isLoopActive || document.hidden) return;
      const g = gameRef.current;
      if (!g.lastTime) g.lastTime = timestamp;
      const dt = Math.min((timestamp - g.lastTime) / 1000, 0.1);
      g.lastTime = timestamp;

      if (gameState === 'playing') {
        updateGame(dt, timestamp * 0.001);
      }

      if (g.renderer && g.scene && g.camera) {
        g.renderer.render(g.scene, g.camera);
      }

      animId = requestAnimationFrame(renderFrame);
    };

    const startAnimation = () => {
      if (isLoopActive || document.hidden) return;
      isLoopActive = true;
      gameRef.current.lastTime = 0;
      animId = requestAnimationFrame(renderFrame);
    };

    const stopAnimation = () => {
      isLoopActive = false;
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopAnimation();
        if (gameState === 'playing') setGameState('paused');
      } else {
        if (gameState === 'playing') {
          startAnimation();
        } else {
          const g = gameRef.current;
          if (g.renderer && g.scene && g.camera) g.renderer.render(g.scene, g.camera);
        }
      }
    };

    if (gameState === 'playing') {
      startAnimation();
    } else {
      const g = gameRef.current;
      if (g.renderer && g.scene && g.camera) g.renderer.render(g.scene, g.camera);
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stopAnimation();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [gameState]);

  const panelGlassStyle = {
    background: 'linear-gradient(180deg, rgba(36, 30, 24, 0.92) 0%, rgba(20, 17, 14, 0.95) 100%)',
    border: '1.5px solid rgba(217, 119, 6, 0.55)',
    boxShadow: 'inset 0 1px 0 rgba(254, 240, 138, 0.16), 0 6px 20px rgba(0,0,0,0.65)'
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        flex: 1,
        minHeight: 0,
        margin: 0,
        borderRadius: 0,
        overflow: 'hidden',
        background: '#061510',
        display: 'flex',
        flexDirection: 'column',
        border: 'none',
        userSelect: 'none',
        touchAction: 'none'
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handleTouchEnd}
    >
      {/* FLOATING ALL GAMES BACK & FULLSCREEN PILLS (Menu / Playing) */}
      {onBack && gameState !== 'playing' && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onBack(); }}
          style={{
            position: 'absolute',
            top: 'calc(12px + env(safe-area-inset-top, 0px))',
            left: '14px',
            zIndex: 55,
            background: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(251, 191, 36, 0.45)',
            color: '#fff',
            borderRadius: '20px',
            padding: '7px 14px',
            fontSize: '0.78rem',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backdropFilter: 'blur(8px)'
          }}
        >
          ← All Games
        </button>
      )}

      {/* TOP LEFT: Runner Power Medallion */}
      <div style={{ position: 'absolute', top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 14, zIndex: 25, display: gameState === 'playing' ? 'flex' : 'none', alignItems: 'center', gap: '8px' }}>
        <div style={{
          ...panelGlassStyle,
          width: '54px',
          height: '54px',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative'
        }}>
          <RunnerTotemIcon size={26} />
          <svg style={{ position: 'absolute', inset: -3, width: '60px', height: '60px', transform: 'rotate(-90deg)' }}>
            <circle
              ref={powerCircleRef}
              cx="30"
              cy="30"
              r="26"
              fill="transparent"
              stroke="#10b981"
              strokeWidth="3.5"
              strokeDasharray="163"
              strokeDashoffset="163"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* TOP CENTER: Carved Gold Pause & Sound Controls */}
      {gameState === 'playing' && (
        <div style={{
          position: 'absolute',
          top: 14,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 25,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              const g = gameRef.current;
              setScore(g.score);
              setDistance(Math.floor(g.distance));
              setCoins(g.coins);
              setGameState('paused');
            }}
            style={{
              ...panelGlassStyle,
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px'
            }}
            aria-label="Pause"
          >
            <div style={{ width: '4px', height: '14px', background: '#fbbf24', borderRadius: '2px' }} />
            <div style={{ width: '4px', height: '14px', background: '#fbbf24', borderRadius: '2px' }} />
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); toggleSound(); }}
            style={{
              ...panelGlassStyle,
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              cursor: 'pointer',
              color: isMuted ? '#94a3b8' : '#fbbf24',
              fontSize: '0.78rem',
              fontWeight: 900,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? 'MUTE' : 'SFX'}
          </button>

          <button
            onClick={toggleFullscreen}
            style={{
              ...panelGlassStyle,
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              cursor: 'pointer',
              color: isFullscreen ? '#34d399' : '#fbbf24',
              fontSize: '0.9rem',
              fontWeight: 900,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? '✕' : '⛶'}
          </button>
        </div>
      )}

      {/* TOP RIGHT: Carved Score, Distance & Gold Coins Tablets */}
      <div style={{ position: 'absolute', top: 14, right: 14, zIndex: 25, display: 'flex', flexDirection: 'column', gap: '7px', alignItems: 'flex-end' }}>
        <div style={{
          ...panelGlassStyle,
          borderRadius: '14px',
          padding: '4px 13px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <span ref={distTextRef} style={{ fontSize: '0.76rem', fontWeight: 800, color: '#34d399', letterSpacing: '0.4px' }}>0m</span>
          <span style={{ width: '1px', height: '14px', background: 'rgba(255,255,255,0.2)' }} />
          <span ref={scoreTextRef} style={{ fontFamily: 'system-ui, sans-serif', fontSize: '1.22rem', fontWeight: 900, color: '#fbbf24', letterSpacing: '0.8px' }}>
            {score}
          </span>
        </div>

        <div style={{
          ...panelGlassStyle,
          borderRadius: '14px',
          padding: '3px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '7px'
        }}>
          <DiamondCoinIcon size={16} />
          <span ref={coinsTextRef} style={{ fontFamily: 'system-ui, sans-serif', fontSize: '1.08rem', fontWeight: 900, color: '#fef08a' }}>
            {coins}
          </span>
        </div>
      </div>

      {/* LEFT SIDE: Vertical Golden Idol Multiplier Bar */}
      <div style={{
        position: 'absolute',
        top: 78,
        left: 19,
        zIndex: 25,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '5px',
        pointerEvents: 'none'
      }}>
        <AztecIdolIcon size={32} />
        <div style={{
          width: '12px',
          height: '132px',
          borderRadius: '8px',
          background: 'rgba(15, 14, 12, 0.78)',
          border: '1.5px solid rgba(168, 130, 82, 0.55)',
          boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.85)',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end'
        }}>
          <div
            ref={powerFillRef}
            style={{
              width: '100%',
              height: '0%',
              background: 'linear-gradient(180deg, #34d399 0%, #10b981 55%, #047857 100%)',
              boxShadow: '0 0 10px #10b981',
              borderRadius: '6px',
              transition: 'height 0.15s ease'
            }}
          />
        </div>
        <span ref={powerMultRef} style={{ fontSize: '0.74rem', fontWeight: 900, color: '#fbbf24', fontFamily: 'monospace', textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
          1X
        </span>
      </div>

      {/* DEMON DANGER VIGNETTE */}
      {gameState === 'playing' && (
        <div
          ref={dangerOverlayRef}
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 20,
            display: 'none',
            borderRadius: '22px',
            transition: 'box-shadow 0.12s ease'
          }}
        />
      )}

      {/* 90-DEGREE TURN ALERT BANNER */}
      {gameState === 'playing' && (
        <div
          ref={turnWarningRef}
          style={{
            position: 'absolute',
            top: 72,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 30,
            background: 'linear-gradient(135deg, rgba(6, 78, 59, 0.94) 0%, rgba(4, 47, 46, 0.98) 100%)',
            border: '2px solid #34d399',
            borderRadius: '22px',
            padding: '7px 20px',
            display: 'none',
            alignItems: 'center',
            gap: '10px',
            boxShadow: '0 0 24px rgba(16, 185, 129, 0.85), 0 4px 16px rgba(0,0,0,0.8)',
            animation: 'templeTurnPulse 0.4s infinite alternate',
            color: '#fff',
            fontWeight: 900,
            fontSize: '0.96rem',
            letterSpacing: '0.8px'
          }}
        >
          <span ref={turnWarningArrowRef} style={{ fontSize: '1.25rem' }}>←</span>
          <span ref={turnWarningTextRef}>SWIPE LEFT TO TURN</span>
        </div>
      )}

      {/* INITIAL SWIPE HINT */}
      {gameState === 'playing' && (
        <div
          ref={actionHintRef}
          style={{
            position: 'absolute',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 25,
            pointerEvents: 'none',
            background: 'rgba(10, 14, 12, 0.78)',
            border: '1px solid rgba(251, 191, 36, 0.55)',
            borderRadius: '18px',
            padding: '7px 20px',
            color: '#fef08a',
            fontSize: '0.8rem',
            fontWeight: 800,
            letterSpacing: '0.5px',
            boxShadow: '0 4px 15px rgba(0,0,0,0.6)',
            animation: 'templeTurnPulse 0.8s infinite alternate'
          }}
        >
          SWIPE UP TO JUMP · DOWN TO SLIDE · LEFT / RIGHT TO STEER
        </div>
      )}

      {/* FLOATING POPUPS */}
      <div
        ref={popupsContainerRef}
        style={{
          position: 'absolute',
          top: '36%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: 35,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '6px'
        }}
      />

      <style>{`
        @keyframes templeFloatUp {
          0% { opacity: 0; transform: translateY(14px) scale(0.8); }
          25% { opacity: 1; transform: translateY(0px) scale(1.12); }
          75% { opacity: 1; transform: translateY(-20px) scale(1.0); }
          100% { opacity: 0; transform: translateY(-38px) scale(0.85); }
        }
        @keyframes templeTurnPulse {
          0% { transform: translateX(-50%) scale(1.0); }
          100% { transform: translateX(-50%) scale(1.05); }
        }
      `}</style>

      {/* 3D WebGL Canvas Mount */}
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />

      {/* START MENU OVERLAY */}
      {gameState === 'menu' && (
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(6, 18, 13, 0.45) 0%, rgba(16, 12, 7, 0.92) 100%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          zIndex: 40,
          textAlign: 'center',
          backdropFilter: 'blur(5px)'
        }}>
          <div style={{ marginBottom: '10px', filter: 'drop-shadow(0 8px 20px rgba(245, 158, 11, 0.75))' }}>
            <AztecIdolIcon size={64} />
          </div>

          <h1 style={{
            fontSize: '2.25rem',
            fontWeight: 900,
            margin: '0 0 6px 0',
            background: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 48%, #ea580c 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            letterSpacing: '2px'
          }}>
            PULSE RUNNER 3D
          </h1>
          <p style={{ color: '#e7e5e4', fontSize: '0.9rem', margin: '0 0 18px 0', maxWidth: '390px', fontWeight: 500 }}>
            Outrun the Temple Guardian across sunlit canyon bridges, crumbling chasms, and roaring flame traps.
          </p>

          <div style={{
            ...panelGlassStyle,
            display: 'flex',
            gap: '20px',
            marginBottom: '18px',
            padding: '12px 24px',
            borderRadius: '18px'
          }}>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#a8a29e', fontWeight: 700, letterSpacing: '0.5px' }}>PERSONAL BEST</span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fbbf24' }}>{highScore}</div>
            </div>
            <div style={{ width: '1px', background: 'rgba(255,255,255,0.16)' }} />
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#a8a29e', fontWeight: 700, letterSpacing: '0.5px' }}>CONTROLS</span>
              <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#34d399', marginTop: '3px' }}>Swipe / Arrow Keys</div>
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '20px',
            background: 'rgba(0,0,0,0.55)',
            padding: '5px 12px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.15)'
          }}>
            <span style={{ fontSize: '0.72rem', color: '#a8a29e', fontWeight: 800 }}>GRAPHICS:</span>
            {['performance', 'balanced', 'ultra'].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleQualityChange(q)}
                style={{
                  background: graphicsQuality === q ? 'linear-gradient(135deg, #f59e0b, #ea580c)' : 'rgba(255,255,255,0.06)',
                  border: graphicsQuality === q ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                  color: graphicsQuality === q ? '#fff' : '#94a3b8',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: '12px',
                  cursor: 'pointer'
                }}
              >
                {q === 'performance' ? 'Fast 60FPS' : q === 'balanced' ? 'Balanced' : 'Ultra PBR'}
              </button>
            ))}
          </div>

          <button
            onClick={startGame}
            style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
              border: '2px solid #fef08a',
              color: '#fff',
              fontSize: '1.12rem',
              fontWeight: 900,
              padding: '13px 46px',
              borderRadius: '26px',
              cursor: 'pointer',
              letterSpacing: '1px',
              boxShadow: '0 8px 30px rgba(234, 88, 12, 0.7)'
            }}
          >
            START RUN
          </button>
        </div>
      )}

      {/* PAUSED OVERLAY */}
      {gameState === 'paused' && (
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(8, 12, 10, 0.78)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 40,
          backdropFilter: 'blur(8px)'
        }}>
          <h2 style={{ color: '#fbbf24', fontSize: '1.9rem', fontWeight: 900, marginBottom: '16px', letterSpacing: '1.5px' }}>RUN PAUSED</h2>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '18px',
            background: 'rgba(0,0,0,0.45)',
            padding: '5px 12px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.15)'
          }}>
            <span style={{ fontSize: '0.72rem', color: '#a8a29e', fontWeight: 800 }}>GRAPHICS:</span>
            {['performance', 'balanced', 'ultra'].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleQualityChange(q)}
                style={{
                  background: graphicsQuality === q ? 'linear-gradient(135deg, #f59e0b, #ea580c)' : 'rgba(255,255,255,0.06)',
                  border: graphicsQuality === q ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                  color: graphicsQuality === q ? '#fff' : '#94a3b8',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: '12px',
                  cursor: 'pointer'
                }}
              >
                {q === 'performance' ? 'Fast 60FPS' : q === 'balanced' ? 'Balanced' : 'Ultra PBR'}
              </button>
            ))}
          </div>
          <button
            onClick={() => setGameState('playing')}
            style={{
              background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
              border: '2px solid #fef08a',
              color: '#fff',
              fontSize: '1.02rem',
              fontWeight: 900,
              padding: '12px 36px',
              borderRadius: '22px',
              cursor: 'pointer',
              marginBottom: '12px'
            }}
          >
            RESUME RUN
          </button>
          {onBack && (
            <button
              onClick={onBack}
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.28)',
                color: '#fff',
                fontSize: '0.9rem',
                fontWeight: 800,
                padding: '10px 24px',
                borderRadius: '20px',
                cursor: 'pointer'
              }}
            >
              Exit to Games
            </button>
          )}
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {gameState === 'gameover' && (
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.86) 0%, rgba(55, 10, 10, 0.95) 100%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          zIndex: 40,
          textAlign: 'center',
          backdropFilter: 'blur(9px)'
        }}>
          <div style={{ marginBottom: '10px' }}>
            <AztecIdolIcon size={54} />
          </div>

          <h2 style={{ fontSize: '2rem', fontWeight: 900, margin: '0 0 6px 0', color: '#f87171', letterSpacing: '1px' }}>
            CAUGHT BY THE GUARDIAN
          </h2>

          <div style={{
            ...panelGlassStyle,
            borderRadius: '20px',
            padding: '16px 26px',
            display: 'flex',
            gap: '24px',
            margin: '16px 0 22px 0'
          }}>
            <div>
              <span style={{ fontSize: '0.72rem', color: '#a8a29e', fontWeight: 800 }}>DISTANCE</span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#34d399' }}>{distance}m</div>
            </div>
            <div>
              <span style={{ fontSize: '0.72rem', color: '#a8a29e', fontWeight: 800 }}>COINS</span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fbbf24' }}>{coins}</div>
            </div>
            <div>
              <span style={{ fontSize: '0.72rem', color: '#a8a29e', fontWeight: 800 }}>FINAL SCORE</span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#38bdf8' }}>{score}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              onClick={startGame}
              style={{
                background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                border: '2px solid #fef08a',
                color: '#fff',
                fontSize: '1.02rem',
                fontWeight: 900,
                padding: '12px 34px',
                borderRadius: '22px',
                cursor: 'pointer',
                boxShadow: '0 6px 28px rgba(234, 88, 12, 0.65)'
              }}
            >
              RUN AGAIN
            </button>
            {onBack && (
              <button
                onClick={onBack}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.25)',
                  color: '#fff',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  padding: '12px 24px',
                  borderRadius: '22px',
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
  );
});

export default TempleRunGame;
