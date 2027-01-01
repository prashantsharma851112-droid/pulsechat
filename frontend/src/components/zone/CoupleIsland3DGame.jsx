import React, { useState, useEffect, useRef, useContext } from 'react';
import * as THREE from 'three';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { playSound } from '../../utils/audio';
import GameVoiceChat from '../chat/GameVoiceChat';
import {
  createShadowTexture,
  createGlowTexture,
  createDustTexture,
  createCarvedMasonryTextures,
  createWoodBarkTextures,
  createCliffRockTextures,
  createWaterNormalTexture,
  createSkyDomeMesh,
  createProceduralEnvMap
} from './temple/templeAssets';
import {
  getIslandHeightAt,
  createAdventureIslandGeometry,
  createIslandTerrainTextures,
  createWaterfallTexture
} from './couple/coupleIslandAssets';
import {
  buildAdventureAvatar,
  buildIslandAdventureWorld
} from './couple/coupleIslandModels';
import {
  ArrowLeft,
  Heart,
  Compass,
  Users,
  Smile,
  Share2,
  MessageSquare,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  X,
  RotateCw,
  Gem,
  Zap,
  Sparkles
} from 'lucide-react';

// =========================================================================
// PROCEDURAL AUDIO SYNTHESIZER (0 external audio files required)
// =========================================================================
const createIslandAudio = () => {
  let ctx = null;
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

  const playChime = (freq = 660, type = 'sine', duration = 0.45) => {
    if (isMuted) return;
    init();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.48, ctx.currentTime + duration * 0.4);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  };

  const playCrystalCollect = () => {
    playChime(784, 'triangle', 0.35);
    setTimeout(() => playChime(1046.5, 'sine', 0.45), 90);
    setTimeout(() => playChime(1318.5, 'sine', 0.5), 180);
  };

  const playPadActive = () => {
    playChime(523.25, 'sine', 0.35);
    setTimeout(() => playChime(659.25, 'sine', 0.4), 90);
    setTimeout(() => playChime(783.99, 'sine', 0.5), 180);
    setTimeout(() => playChime(1046.5, 'triangle', 0.6), 270);
  };

  const playGeyserBoost = () => {
    playChime(320, 'triangle', 0.4);
    setTimeout(() => playChime(640, 'sine', 0.45), 80);
  };

  const playHeartPop = () => {
    playChime(880, 'sine', 0.25);
  };

  return {
    init,
    playChime,
    playCrystalCollect,
    playPadActive,
    playGeyserBoost,
    playHeartPop,
    setMuted: (m) => { isMuted = m; }
  };
};

export default function CoupleIsland3DGame({
  roomCode: initialRoomCode = null,
  role: initialRole = 'host',
  partnerData: initialPartner = null,
  onBack
}) {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const containerRef = useRef(null);
  const minimapCanvasRef = useRef(null);
  const audioRef = useRef(null);

  // Ephemeral Room State (Zero DB Persistence)
  const [roomCode, setRoomCode] = useState(initialRoomCode || '');
  const [role, setRole] = useState(initialRole || 'host');
  const [partner, setPartner] = useState(initialPartner || null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inputCode, setInputCode] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [isPortrait, setIsPortrait] = useState(() => {
    return typeof window !== 'undefined' ? (window.innerHeight > window.innerWidth && window.innerWidth < 900) : false;
  });

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);

  // Adventure Quest States (Ephemeral Co-op)
  const [crystalsCount, setCrystalsCount] = useState(0);
  const [isHoldingHands, setIsHoldingHands] = useState(false);
  const [carryState, setCarryState] = useState({ active: false, carrierRole: '' });
  const [isClimbing, setIsClimbing] = useState(false);
  const [inBoat, setInBoat] = useState(false);
  const [nearInteract, setNearInteract] = useState(''); // '' | 'climb_rope' | 'ring_bell' | 'ride_boat'
  const [isSprinting, setIsSprinting] = useState(false);
  const [padsActivated, setPadsActivated] = useState(false);
  const [activeEmote, setActiveEmote] = useState(null);
  const [partnerEmote, setPartnerEmote] = useState(null);
  const [showEmotePicker, setShowEmotePicker] = useState(false);

  // Real-time Sync Refs
  const partnerInitX = initialRole === 'host' ? 2.0 : -2.0;
  const remotePosRef = useRef({
    x: partnerInitX,
    y: getIslandHeightAt(partnerInitX, 22),
    z: 22,
    rot: Math.PI,
    isMoving: false,
    isClimbing: false,
    inBoat: false
  });
  const partnerAvatarRef = useRef(null);
  const rebuildPartnerRef = useRef(null);
  const remotePlayersMapRef = useRef(new Map());
  const lastSyncTimeRef = useRef(0);
  const roomCodeRef = useRef(roomCode);
  const roleRef = useRef(role);
  const partnerNameRef = useRef(partner?.name || '');
  const partnerGenderRef = useRef(partner?.gender || '');
  const isHoldingHandsRef = useRef(isHoldingHands);
  const carryStateRef = useRef(carryState);
  const isClimbingRef = useRef(isClimbing);
  const inBoatRef = useRef(inBoat);
  const boatLeaderRef = useRef('');
  const isSprintingRef = useRef(isSprinting);
  const padsActivatedRef = useRef(padsActivated);
  const zoomDistRef = useRef(13);
  const joystickKnobRef = useRef(null);
  const joystickPointerIdRef = useRef(null);
  const autoFsAttemptedRef = useRef(false);
  const climbHoldRef = useRef(false);

  useEffect(() => { roomCodeRef.current = roomCode; }, [roomCode]);
  useEffect(() => { roleRef.current = role; }, [role]);
  useEffect(() => {
    partnerNameRef.current = partner?.name || '';
    const nextGender = partner?.gender || '';
    if (partner && nextGender !== partnerGenderRef.current) {
      partnerGenderRef.current = nextGender;
      if (rebuildPartnerRef.current) {
        rebuildPartnerRef.current(`💖 ${partner?.name || 'Partner'}`, nextGender);
      }
    } else {
      partnerGenderRef.current = nextGender;
    }
  }, [partner]);
  useEffect(() => { isHoldingHandsRef.current = isHoldingHands; }, [isHoldingHands]);
  useEffect(() => { carryStateRef.current = carryState; }, [carryState]);
  useEffect(() => { isClimbingRef.current = isClimbing; }, [isClimbing]);
  useEffect(() => { inBoatRef.current = inBoat; }, [inBoat]);
  useEffect(() => { isSprintingRef.current = isSprinting; }, [isSprinting]);
  useEffect(() => { padsActivatedRef.current = padsActivated; }, [padsActivated]);

  useEffect(() => {
    const handleResize = () => {
      if (typeof window === 'undefined') return;
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 900);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.unlock) {
          screen.orientation.unlock();
        }
      } catch (_) {}
    };
  }, []);

  const toggleOrientationMode = async () => {
    const targetLandscape = isPortrait;
    try {
      if (typeof document !== 'undefined' && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
      }
      if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock(targetLandscape ? 'landscape' : 'portrait');
        showToast(targetLandscape ? 'Landscape Mode' : 'Vertical Mode');
        return;
      }
    } catch (_) {}
    showToast(targetLandscape ? 'Rotate phone sideways for Landscape' : 'Rotate phone upright for Vertical');
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? '' : prev)), 3000);
  };

  const getShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}?coupleRoom=${roomCode}`;
  };

  const handleShareLink = async () => {
    if (!roomCode) return;
    const url = getShareUrl();
    const text = `🎮 Join my Couple Adventure on PulseChat!\nRoom Code: ${roomCode}\n👉 ${url}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'PulseChat Couple Adventure', text, url });
        showToast('Shared successfully!');
      } catch (e) {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url);
          showToast('Direct join link copied!');
        }
      }
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url);
      showToast('Direct join link copied!');
    }
  };

  const handleShareInChat = () => {
    if (!roomCode) return;
    const url = getShareUrl();
    const inviteMsg = `🎮 Join my Couple Adventure in PulseChat!\nRoom Code: ${roomCode}\n👉 ${url}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(inviteMsg);
      showToast('Chat invite copied! Paste in any chat 💬');
    }
  };

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        setIsFullscreen(true);
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      }).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleZoomIn = () => { zoomDistRef.current = Math.max(6, zoomDistRef.current - 3); };
  const handleZoomOut = () => { zoomDistRef.current = Math.min(28, zoomDistRef.current + 3); };

  useEffect(() => {
    audioRef.current = createIslandAudio();
    return () => { audioRef.current = null; };
  }, []);

  // Room Creation / Joining Lifecycle
  useEffect(() => {
    if (!socket) return;

    const myUser = {
      id: user?.id || user?._id || (initialRole === 'host' ? 'host' : 'partner'),
      name: user?.displayName || user?.username || (initialRole === 'host' ? 'Partner 1' : 'Partner 2'),
      avatar: user?.avatar || '',
      gender: user?.gender || '',
      color: initialRole === 'host' ? '#38bdf8' : '#ec4899'
    };

    const targetCode = roomCode || initialRoomCode || ('LOVE-' + Math.floor(1000 + Math.random() * 9000));
    setRoomCode(targetCode);

    const joinCoupleRoom = () => {
      const codeNow = roomCodeRef.current || targetCode;
      if (initialRole === 'host') {
        socket.emit('couple_room_create', {
          roomCode: codeNow,
          gameType: 'island3d',
          user: myUser
        }, (res) => {
          if (res && res.success) {
            setRoomCode(res.roomCode);
            setRole('host');
            if (res.roomData?.partner) {
              setPartner(res.roomData.partner);
              if (partnerAvatarRef.current) partnerAvatarRef.current.group.visible = true;
            }
          }
        });
      } else {
        socket.emit('couple_room_join', {
          roomCode: codeNow,
          user: myUser
        }, (res) => {
          if (res && res.success) {
            setRoomCode(res.roomCode);
            setRole('partner');
            if (res.roomData?.host) {
              setPartner(res.roomData.host);
              if (partnerAvatarRef.current) partnerAvatarRef.current.group.visible = true;
            }
            playSound('success');
          }
        });
      }
    };

    joinCoupleRoom();

    let partnerLeaveTimer = null;

    const handleRoomReady = (data) => {
      if (partnerLeaveTimer) { clearTimeout(partnerLeaveTimer); partnerLeaveTimer = null; }
      if (data.state) {
        if (data.state.isHoldingHands !== undefined) {
          setIsHoldingHands(Boolean(data.state.isHoldingHands));
        }
        if (data.state.carryState) {
          setCarryState({
            active: Boolean(data.state.carryState.active),
            carrierRole: data.state.carryState.active ? (data.state.carryState.carrierRole || '') : ''
          });
        }
        if (data.state.boatState && !inBoatRef.current) {
          window.__coupleRemoteBoatSync = data.state.boatState;
        }
        const partnerBoatFlag = initialRole === 'host' ? data.state.partnerInBoat : data.state.hostInBoat;
        if (partnerBoatFlag !== undefined) {
          remotePosRef.current.inBoat = Boolean(partnerBoatFlag);
        }
      }
      if (data.host && data.partner) {
        const other = initialRole === 'host' ? data.partner : data.host;
        setPartner(other);
        partnerNameRef.current = other?.name || 'Partner';
        if (partnerAvatarRef.current) {
          partnerAvatarRef.current.group.visible = true;
        }
        playSound('success');
        if (audioRef.current) audioRef.current.playChime(880, 'sine', 0.8);
        showToast(`Connected with ${other?.name || 'Partner'}!`);
      }
    };

    const handlePlayerUpdated = ({ senderRole, playerState }) => {
      if (partnerLeaveTimer) { clearTimeout(partnerLeaveTimer); partnerLeaveTimer = null; }
      if (playerState) {
        remotePosRef.current = { ...remotePosRef.current, ...playerState };
        if (partnerAvatarRef.current) partnerAvatarRef.current.group.visible = true;
        setPartner((prev) => prev || {
          id: senderRole === 'host' ? 'host' : 'partner',
          name: senderRole === 'host' ? 'Partner 1' : 'Partner 2',
          gender: partnerGenderRef.current || ''
        });
      }
    };

    const handleActionReceived = ({ actionType, payload }) => {
      if (actionType === 'crystal_collect') {
        setCrystalsCount(payload.count);
        if (audioRef.current) audioRef.current.playCrystalCollect();
        showToast(`Heart Relic Found! (${payload.count}/7)`);
      } else if (actionType === 'dual_pads') {
        setPadsActivated(payload.active);
        if (payload.active) {
          if (audioRef.current) audioRef.current.playPadActive();
          showToast('Sun Sanctuary Beacon Ignited!');
        }
      } else if (actionType === 'hold_hands') {
        setIsHoldingHands(Boolean(payload.active));
        if (payload.active && audioRef.current) audioRef.current.playHeartPop();
      } else if (actionType === 'carry_partner') {
        setCarryState({
          active: Boolean(payload.active),
          carrierRole: payload.active ? (payload.carrierRole || '') : ''
        });
        if (payload.active && audioRef.current) audioRef.current.playHeartPop();
      } else if (actionType === 'boat_sync') {
        if (payload && typeof payload.x === 'number' && typeof payload.z === 'number') {
          window.__coupleRemoteBoatSync = payload;
        }
        if (payload?.inBoat !== undefined) {
          remotePosRef.current.inBoat = Boolean(payload.inBoat);
          if (partnerAvatarRef.current) partnerAvatarRef.current.group.visible = true;
        }
        if (payload?.boardTogether && !inBoatRef.current && !isClimbingRef.current) {
          setCarryState({ active: false, carrierRole: '' });
          boatLeaderRef.current = 'partner';
          setInBoat(true);
          showToast('Joined partner in the Lagoon Boat! 🛶💖');
        }
      } else if (actionType === 'bell_ring') {
        window.__coupleBellTrigger = true;
        if (audioRef.current) audioRef.current.playPadActive();
        showToast('Summit Bell Rung! 🔔✨');
      } else if (actionType === 'emote') {
        setPartnerEmote(payload.emote);
        setTimeout(() => setPartnerEmote(null), 3500);
      }
    };

    const handlePartnerLeft = () => {
      if (partnerLeaveTimer) clearTimeout(partnerLeaveTimer);
      partnerLeaveTimer = setTimeout(() => {
        setPartner(null);
        setIsHoldingHands(false);
        setCarryState({ active: false, carrierRole: '' });
        if (partnerAvatarRef.current) partnerAvatarRef.current.group.visible = false;
        showToast('Partner left the room');
      }, 1600);
    };

    socket.on('couple_room_ready', handleRoomReady);
    socket.on('couple_player_updated', handlePlayerUpdated);
    socket.on('couple_action_received', handleActionReceived);
    socket.on('couple_partner_left', handlePartnerLeft);
    socket.on('connect', joinCoupleRoom);

    return () => {
      if (partnerLeaveTimer) clearTimeout(partnerLeaveTimer);
      socket.off('couple_room_ready', handleRoomReady);
      socket.off('couple_player_updated', handlePlayerUpdated);
      socket.off('couple_action_received', handleActionReceived);
      socket.off('couple_partner_left', handlePartnerLeft);
      socket.off('connect', joinCoupleRoom);
    };
  }, [socket, initialRole]);

  useEffect(() => {
    return () => {
      if (socket && roomCodeRef.current) {
        socket.emit('couple_room_leave', { roomCode: roomCodeRef.current });
      }
    };
  }, [socket]);

  const handleJoinByCode = () => {
    if (!socket || !inputCode.trim()) return;
    setIsConnecting(true);
    setConnectionError('');

    socket.emit('couple_room_join', {
      roomCode: inputCode.trim(),
      user: {
        id: user?.id || user?._id || 'partner',
        name: user?.displayName || user?.username || 'Partner 2',
        avatar: user?.avatar || '',
        color: '#ec4899'
      }
    }, (res) => {
      setIsConnecting(false);
      if (res && res.success) {
        setRoomCode(res.roomCode);
        setRole('partner');
        setPartner(res.roomData?.host || null);
        if (partnerAvatarRef.current) partnerAvatarRef.current.group.visible = true;
        playSound('success');
        showToast('Joined partner successfully!');
        setShowInviteModal(false);
      } else {
        setConnectionError(res?.message || 'Failed to join room. Verify code.');
        playSound('error');
      }
    });
  };

  const copyRoomCode = () => {
    if (!roomCode) return;
    navigator.clipboard.writeText(roomCode);
    setCopiedCode(true);
    playSound('pop');
    showToast('Room Code copied!');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // =========================================================================
  // AAA PBR 3D ADVENTURE ENGINE (60 FPS + ZERO GPU LEAKS + REAL CO-OP SYNC)
  // =========================================================================
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let animId = null;
    let isDisposed = false;
    let frameCount = 0;
    let lastSentSync = { x: 999, y: 999, z: 999, rot: 999, isMoving: false, inBoat: false, isClimbing: false };

    const disposables = [];
    const track = (res) => {
      if (res) disposables.push(res);
      return res;
    };

    const isMobile = window.innerWidth < 900;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Scene, 360 Golden-Hour Sky Dome & Misty Horizon Fog
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x1f493e, 0.0085);

    const skyDome = createSkyDomeMesh();
    track(skyDome.geometry);
    track(skyDome.material);
    scene.add(skyDome);

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 380);
    camera.position.set(0, 9.5, 36);

    // 2. Renderer (ACESFilmic ToneMapping + Soft Sun Shadows on capable GPUs)
    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile || (window.devicePixelRatio || 1) <= 1.6,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isMobile ? Math.min(window.devicePixelRatio || 1, 1.25) : Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const envTarget = createProceduralEnvMap(renderer);
    if (envTarget) {
      track(envTarget);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.85;
    }

    // 3. Three-Point Sunlit Tropical Lighting
    const hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x065f46, 0.9);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1c9, 1.75);
    sunLight.position.set(22, 36, 18);
    sunLight.castShadow = true;
    const smSize = isMobile ? 512 : 1024;
    sunLight.shadow.mapSize.set(smSize, smSize);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 95;
    sunLight.shadow.camera.left = -26;
    sunLight.shadow.camera.right = 26;
    sunLight.shadow.camera.top = 26;
    sunLight.shadow.camera.bottom = -26;
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const rimLight = new THREE.DirectionalLight(0xf43f5e, 0.32);
    rimLight.position.set(-20, 14, -28);
    scene.add(rimLight);

    // 4. Procedural PBR Textures & Assets
    const shadowTex = track(createShadowTexture());
    const fireGlowTex = track(createGlowTexture('rgba(255, 245, 200, 1)', 'rgba(249, 115, 22, 0.65)'));
    const roseGlowTex = track(createGlowTexture('rgba(254, 205, 211, 1)', 'rgba(244, 63, 94, 0.65)'));
    const dustTex = track(createDustTexture());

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
    const waterfallTex = track(createWaterfallTexture());

    const islandTerrainTex = createIslandTerrainTextures();
    track(islandTerrainTex.map);
    track(islandTerrainTex.bumpMap);
    track(islandTerrainTex.roughnessMap);

    // 5. Flowing Turquoise Ocean Surface & Sculpted Contoured Island Terrain
    const oceanGeo = track(new THREE.PlaneGeometry(340, 340, 1, 1));
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = track(new THREE.MeshStandardMaterial({
      color: 0x064e52,
      normalMap: waterNormalTex,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.16,
      metalness: 0.84,
      transparent: true,
      opacity: 0.94
    }));
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = 0.0;
    scene.add(ocean);

    const islandGeo = track(createAdventureIslandGeometry());
    const islandMat = track(new THREE.MeshStandardMaterial({
      map: islandTerrainTex.map,
      bumpMap: islandTerrainTex.bumpMap,
      bumpScale: 0.08,
      roughnessMap: islandTerrainTex.roughnessMap,
      roughness: 0.82,
      metalness: 0.06
    }));
    const island = new THREE.Mesh(islandGeo, islandMat);
    island.receiveShadow = true;
    scene.add(island);

    // 6. Build Multi-Zone Adventure Island (Beach Pier, Campfire Gazebo, Waterfall Canyon, Rope Bridge, Sun Sanctuary, Geysers, 7 Crystals)
    const world = buildIslandAdventureWorld(
      scene,
      { masonryTex, cliffTex, barkTex, fireGlowTex, waterNormalTex, waterfallTex },
      getIslandHeightAt,
      track
    );

    // 7. Zero-GC Spark & Footstep Dust Particle Pool
    const sparkParticles = [];
    const sparkMat = track(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95 }));
    const sparkGeo = track(new THREE.OctahedronGeometry(0.11, 0));
    for (let i = 0; i < 36; i++) {
      const sp = new THREE.Mesh(sparkGeo, sparkMat);
      sp.visible = false;
      sp.userData = { vx: 0, vy: 0, vz: 0, life: 0 };
      scene.add(sp);
      sparkParticles.push(sp);
    }

    const dustParticles = [];
    const dustGeo = track(new THREE.PlaneGeometry(0.9, 0.9));
    for (let d = 0; d < 20; d++) {
      const dp = new THREE.Mesh(dustGeo, track(new THREE.MeshBasicMaterial({
        map: dustTex,
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.48,
        depthWrite: false
      })));
      dp.visible = false;
      dp.userData = { vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 };
      scene.add(dp);
      dustParticles.push(dp);
    }

    const spawnBurst = (x, y, z, count = 14) => {
      let n = 0;
      for (let i = 0; i < sparkParticles.length && n < count; i++) {
        const sp = sparkParticles[i];
        if (!sp.visible) {
          sp.visible = true;
          sp.position.set(x, y, z);
          const th = Math.random() * Math.PI * 2;
          const ph = Math.random() * Math.PI * 0.6;
          const spd = 4 + Math.random() * 6;
          sp.userData.vx = Math.cos(th) * Math.cos(ph) * spd;
          sp.userData.vy = Math.sin(ph) * spd + 3.5;
          sp.userData.vz = Math.sin(th) * Math.cos(ph) * spd;
          sp.userData.life = 0.65;
          n++;
        }
      }
    };

    const spawnDust = (x, y, z) => {
      for (let i = 0; i < dustParticles.length; i++) {
        const dp = dustParticles[i];
        if (!dp.visible) {
          dp.visible = true;
          dp.position.set(x + (Math.random() - 0.5) * 0.3, y + 0.14, z + (Math.random() - 0.5) * 0.3);
          dp.userData.vx = (Math.random() - 0.5) * 1.2;
          dp.userData.vy = 0.7 + Math.random() * 0.9;
          dp.userData.vz = (Math.random() - 0.5) * 1.2;
          dp.userData.life = 0.4;
          dp.userData.maxLife = 0.4;
          dp.scale.setScalar(0.35);
          break;
        }
      }
    };

    // 8. Sculpted Explorer Avatars (Host / Partner / Other Explorers)
    const startX = initialRole === 'host' ? -2.0 : 2.0;
    const startZ = 22.0;
    const localAvatar = buildAdventureAvatar({
      name: user?.displayName || user?.username || 'You',
      variant: initialRole === 'host' ? 'host' : 'partner',
      gender: user?.gender || '',
      shadowTex,
      glowTex: roseGlowTex
    }, track);
    localAvatar.group.position.set(startX, getIslandHeightAt(startX, startZ), startZ);
    localAvatar.group.rotation.y = Math.PI;
    scene.add(localAvatar.group);

    const pStartX = initialRole === 'host' ? 2.0 : -2.0;
    let partnerAvatar = buildAdventureAvatar({
      name: `💖 ${partnerNameRef.current || 'Partner'}`,
      variant: initialRole === 'host' ? 'partner' : 'host',
      gender: partnerGenderRef.current || '',
      shadowTex,
      glowTex: roseGlowTex
    }, track);
    partnerAvatar.group.position.set(pStartX, getIslandHeightAt(pStartX, startZ), startZ);
    partnerAvatar.group.rotation.y = Math.PI;
    partnerAvatar.group.visible = Boolean(partner);
    partnerAvatarRef.current = partnerAvatar;
    scene.add(partnerAvatar.group);

    rebuildPartnerRef.current = (newName, newGender) => {
      if (isDisposed) return;
      const oldPos = partnerAvatar.group.position.clone();
      const oldRot = partnerAvatar.group.rotation.y;
      const wasVisible = partnerAvatar.group.visible;
      scene.remove(partnerAvatar.group);
      partnerAvatar = buildAdventureAvatar({
        name: newName,
        variant: initialRole === 'host' ? 'partner' : 'host',
        gender: newGender,
        shadowTex,
        glowTex: roseGlowTex
      }, track);
      partnerAvatar.group.position.copy(oldPos);
      partnerAvatar.group.rotation.y = oldRot;
      partnerAvatar.group.visible = wasVisible;
      partnerAvatarRef.current = partnerAvatar;
      scene.add(partnerAvatar.group);
    };

    // Multiplayer World Explorers Sync
    const spawnOtherPlayer = (playerInfo) => {
      const sId = playerInfo.socketId;
      if (!sId || sId === socket?.id || remotePlayersMapRef.current.has(sId)) return;
      if (roomCode && playerInfo.roomCode === roomCode) {
        if (playerInfo.gender && playerInfo.gender !== partnerGenderRef.current) {
          partnerGenderRef.current = playerInfo.gender;
          rebuildPartnerRef.current?.(`💖 ${playerInfo.name || partnerNameRef.current || 'Partner'}`, playerInfo.gender);
        }
        partnerAvatar.group.visible = true;
        return;
      }
      const otherAvatar = buildAdventureAvatar({
        name: playerInfo.name || 'Explorer',
        variant: 'other',
        gender: playerInfo.gender || '',
        shadowTex,
        glowTex: roseGlowTex
      }, track);
      const ox = playerInfo.x || 0;
      const oz = playerInfo.z || 20;
      otherAvatar.group.position.set(ox, playerInfo.y || getIslandHeightAt(ox, oz), oz);
      scene.add(otherAvatar.group);

      remotePlayersMapRef.current.set(sId, {
        ...otherAvatar,
        targetPos: { x: ox, y: otherAvatar.group.position.y, z: oz, rot: playerInfo.rot || 0, isMoving: false }
      });
    };

    const handleIslandWorldPlayers = (players) => {
      if (Array.isArray(players)) players.forEach((p) => spawnOtherPlayer(p));
    };

    const handleIslandPlayerJoined = (playerInfo) => {
      spawnOtherPlayer(playerInfo);
      if (roomCode && playerInfo.roomCode === roomCode) partnerAvatar.group.visible = true;
    };

    const handleIslandPlayerMoved = ({ socketId, roomCode: senderRoom, playerState }) => {
      if (roomCode && senderRoom === roomCode) {
        remotePosRef.current = { ...remotePosRef.current, ...playerState };
        partnerAvatar.group.visible = true;
        return;
      }
      const remote = remotePlayersMapRef.current.get(socketId);
      if (remote && playerState) {
        remote.targetPos.x = playerState.x;
        remote.targetPos.y = playerState.y;
        remote.targetPos.z = playerState.z;
        remote.targetPos.rot = playerState.rot;
        remote.targetPos.isMoving = Boolean(playerState.isMoving);
      }
    };

    const handleIslandPlayerLeft = ({ socketId }) => {
      const remote = remotePlayersMapRef.current.get(socketId);
      if (remote) {
        scene.remove(remote.group);
        remotePlayersMapRef.current.delete(socketId);
      }
    };

    const emitIslandWorldJoin = () => {
      if (!socket) return;
      socket.emit('island_world_join', {
        user: {
          id: user?.id || user?._id || 'user',
          name: user?.displayName || user?.username || 'Explorer',
          avatar: user?.avatar || '',
          gender: user?.gender || ''
        },
        roomCode,
        role
      });
    };

    if (socket) {
      emitIslandWorldJoin();
      socket.on('island_world_players', handleIslandWorldPlayers);
      socket.on('island_player_joined', handleIslandPlayerJoined);
      socket.on('island_player_moved', handleIslandPlayerMoved);
      socket.on('island_player_left', handleIslandPlayerLeft);
      socket.on('connect', emitIslandWorldJoin);
    }

    // 9. Keyboard, Orbit Drag & Pinch Zoom Controls
    const keys = { w: false, a: false, s: false, d: false, space: false, shift: false };
    const handleKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.w = true;
      if (k === 's' || k === 'arrowdown') keys.s = true;
      if (k === 'a' || k === 'arrowleft') keys.a = true;
      if (k === 'd' || k === 'arrowright') keys.d = true;
      if (e.code === 'Space') keys.space = true;
      if (e.key === 'Shift') keys.shift = true;
    };
    const handleKeyUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.w = false;
      if (k === 's' || k === 'arrowdown') keys.s = false;
      if (k === 'a' || k === 'arrowleft') keys.a = false;
      if (k === 'd' || k === 'arrowright') keys.d = false;
      if (e.code === 'Space') keys.space = false;
      if (e.key === 'Shift') keys.shift = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    let isDragging = false;
    let prevMouseX = 0;
    let cameraAngle = 0;
    const handleMouseDown = (e) => { isDragging = true; prevMouseX = e.clientX; };
    const handleMouseMove = (e) => {
      if (!isDragging) return;
      cameraAngle += (e.clientX - prevMouseX) * 0.005;
      prevMouseX = e.clientX;
    };
    const handleMouseUp = () => { isDragging = false; };
    container.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    const handleWheel = (e) => {
      e.preventDefault();
      zoomDistRef.current = Math.max(6, Math.min(28, zoomDistRef.current + e.deltaY * 0.02));
    };
    container.addEventListener('wheel', handleWheel, { passive: false });

    let initialPinch = null;
    const handleTouchStart = (e) => {
      if (e.touches.length === 2) {
        initialPinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
    };
    const handleTouchMove = (e) => {
      if (e.touches.length === 2 && initialPinch) {
        const cur = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        zoomDistRef.current = Math.max(6, Math.min(28, zoomDistRef.current + (initialPinch - cur) * 0.04));
        initialPinch = cur;
      }
    };
    const handleTouchEnd = () => { initialPinch = null; };
    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: true });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });

    let isVisible = !document.hidden;
    const handleVisibilityChange = () => {
      isVisible = !document.hidden;
      if (isVisible && !animId && !isDisposed) {
        lastTime = performance.now();
        animId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 10. Real-Time 60 FPS Adventure Loop
    let lastTime = performance.now();
    let walkCycle = 0;
    let velocityY = 0;
    let dustTimer = 0;
    let bellSwingTimer = 0;
    let boatX = world.boat.startX;
    let boatZ = world.boat.startZ;
    let boatRot = -Math.PI * 0.65;
    let lastNearMode = '';
    let climbStepTimer = 0;

    const animate = (currentTime) => {
      if (isDisposed) return;
      if (!isVisible) {
        animId = null;
        return;
      }

      const dt = Math.min((currentTime - lastTime) / 1000, 0.1);
      lastTime = currentTime;
      const elapsedSec = currentTime * 0.001;
      frameCount++;

      // Animate Sky, Water Ripples, Waterfall & Fire Torches
      if (skyDome.material.uniforms?.uTime) skyDome.material.uniforms.uTime.value = elapsedSec;
      waterNormalTex.offset.y -= dt * 0.045;
      waterNormalTex.offset.x += dt * 0.025;
      waterfallTex.offset.y += dt * 1.4;

      if (window.__coupleBellTrigger) {
        window.__coupleBellTrigger = false;
        bellSwingTimer = 2.6;
        spawnBurst(world.climbTower.x, world.climbTower.topY + 1.8, world.climbTower.z, 24);
      }
      if (bellSwingTimer > 0) {
        bellSwingTimer = Math.max(0, bellSwingTimer - dt);
        world.climbTower.summitBell.rotation.z = Math.sin(elapsedSec * 18) * 0.45 * (bellSwingTimer / 2.6);
      } else {
        world.climbTower.summitBell.rotation.z *= 0.9;
      }

      for (let i = 0; i < world.animatedFlames.length; i++) {
        const f = world.animatedFlames[i];
        const fl = 0.85 + Math.sin(elapsedSec * 16 + f.phase) * 0.22;
        f.outerF.scale.set(0.95 + (fl - 1) * 0.2, fl, 0.95);
        f.innerF.scale.set(1, 0.8 + fl * 0.2, 1);
        f.halo.scale.setScalar(0.9 + fl * 0.15);
      }

      // Movement Input
      let moveX = 0;
      let moveZ = 0;
      if (keys.w) moveZ -= 1;
      if (keys.s) moveZ += 1;
      if (keys.a) moveX -= 1;
      if (keys.d) moveX += 1;
      if (window.__coupleJoystick) {
        moveX += window.__coupleJoystick.x;
        moveZ += window.__coupleJoystick.y;
      }

      const inputLen = Math.hypot(moveX, moveZ);
      const isMoving = inputLen > 0.05;
      const sprinting = keys.shift || isSprintingRef.current;
      const moveSpeed = sprinting ? 11.5 : 7.6;

      const curCarry = carryStateRef.current;
      const isBeingCarried = Boolean(curCarry.active && curCarry.carrierRole && curCarry.carrierRole !== roleRef.current && partnerAvatar.group.visible);
      const isCarryingPartner = Boolean(curCarry.active && curCarry.carrierRole === roleRef.current && partnerAvatar.group.visible);

      localAvatar.leftArm.rotation.z = 0;
      localAvatar.rightArm.rotation.z = 0;
      partnerAvatar.leftArm.rotation.z = 0;
      partnerAvatar.rightArm.rotation.z = 0;

      // Apply any direct remote boat snap ONLY when not actively captain/steering the boat
      if (window.__coupleRemoteBoatSync) {
        const rb = window.__coupleRemoteBoatSync;
        window.__coupleRemoteBoatSync = null;
        if (!inBoatRef.current || (!isMoving && remotePosRef.current.inBoat && remotePosRef.current.isMoving)) {
          boatX = rb.x;
          boatZ = rb.z;
          if (typeof rb.rot === 'number') boatRot = rb.rot;
        }
      }

      if (isBeingCarried) {
        // Carried in partner's arms (Godi pose!): lock seamlessly onto carrier's chest cradle
        const cPos = partnerAvatar.group.position;
        const cRot = partnerAvatar.group.rotation.y;
        localAvatar.group.position.set(cPos.x + Math.sin(cRot) * 0.56, cPos.y + 1.15, cPos.z + Math.cos(cRot) * 0.56);
        localAvatar.group.rotation.y = cRot + Math.PI * 0.5;
        localAvatar.rig.rotation.z = Math.PI * 0.44;
        localAvatar.leftLeg.hip.rotation.x = -0.35;
        localAvatar.rightLeg.hip.rotation.x = -0.35;
        localAvatar.leftLeg.knee.rotation.x = 0.72;
        localAvatar.rightLeg.knee.rotation.x = 0.72;
        localAvatar.leftArm.rotation.x = -0.65;
        localAvatar.rightArm.rotation.x = -0.65;
        velocityY = 0;
      } else {
        localAvatar.rig.rotation.z = 0;

        if (isClimbingRef.current) {
          // 🧗 Rope Climb Mode (vertical hand-over-hand climb on cliff watchtower rope!)
          const ct = world.climbTower;
          const ropeGroundY = getIslandHeightAt(ct.ropeX, ct.ropeZ);
          if (window.__coupleClimbMount) {
            window.__coupleClimbMount = false;
            localAvatar.group.position.y = Math.max(localAvatar.group.position.y, ropeGroundY + 0.85);
            climbStepTimer = 0.65;
          }
          if (window.__coupleJumpTrigger) {
            window.__coupleJumpTrigger = false;
            climbStepTimer = 0.55;
          }
          if (climbStepTimer > 0) climbStepTimer = Math.max(0, climbStepTimer - dt);

          localAvatar.group.position.x = ct.ropeX + 0.18;
          localAvatar.group.position.z = ct.ropeZ;
          localAvatar.group.rotation.y = -Math.PI / 2;

          const joyY = window.__coupleJoystick?.y || 0;
          const upHeld = keys.w || keys.space || climbHoldRef.current || joyY < -0.15 || climbStepTimer > 0;
          const downHeld = !upHeld && (keys.s || joyY > 0.2);
          const climbVel = upHeld ? 5.4 : (downHeld ? -4.4 : 0);
          localAvatar.group.position.y += climbVel * dt;
          velocityY = 0;

          if (climbVel !== 0) {
            walkCycle += dt * 16;
            const cSwing = Math.sin(walkCycle);
            localAvatar.leftArm.rotation.x = -2.15 + cSwing * 0.55;
            localAvatar.rightArm.rotation.x = -2.15 - cSwing * 0.55;
            localAvatar.leftLeg.hip.rotation.x = -cSwing * 0.45;
            localAvatar.rightLeg.hip.rotation.x = cSwing * 0.45;
            localAvatar.leftLeg.knee.rotation.x = 0.55;
            localAvatar.rightLeg.knee.rotation.x = 0.55;
          } else {
            localAvatar.leftArm.rotation.x = -1.95;
            localAvatar.rightArm.rotation.x = -1.95;
            localAvatar.leftLeg.knee.rotation.x = 0.35;
            localAvatar.rightLeg.knee.rotation.x = 0.35;
          }

          if (localAvatar.group.position.y >= ct.topY) {
            // Arrived cleanly onto Lookout Summit Deck!
            localAvatar.group.position.set(ct.x + 0.8, ct.topY + 0.14, ct.z);
            isClimbingRef.current = false;
            climbHoldRef.current = false;
            climbStepTimer = 0;
            setIsClimbing(false);
            if (audioRef.current) audioRef.current.playCrystalCollect();
            showToast('Reached Cliff Lookout Deck! 🔔');
          } else if (downHeld && localAvatar.group.position.y <= ropeGroundY + 0.12) {
            localAvatar.group.position.set(ct.ropeX + 0.9, ropeGroundY, ct.ropeZ);
            isClimbingRef.current = false;
            climbHoldRef.current = false;
            climbStepTimer = 0;
            setIsClimbing(false);
          }
        } else if (inBoatRef.current) {
          // 🛶 Couple Tandem Lagoon Boat Sailing Mode (360° around the island together!)
          const boatMoveSpeed = sprinting ? 14.5 : 10.5;
          if (isMoving) {
            boatLeaderRef.current = 'self';
            const normX = moveX / inputLen;
            const normZ = moveZ / inputLen;
            const worldX = normX * Math.cos(cameraAngle) + normZ * Math.sin(cameraAngle);
            const worldZ = -normX * Math.sin(cameraAngle) + normZ * Math.cos(cameraAngle);
            boatX += worldX * boatMoveSpeed * dt;
            boatZ += worldZ * boatMoveSpeed * dt;
            boatRot = Math.atan2(worldX, worldZ) + Math.PI;
            // Keep boat gliding cleanly in deep turquoise water all 360° around the island
            const boatR = Math.hypot(boatX, boatZ);
            if (boatR < 37.5) {
              const push = 37.5 / (boatR || 1);
              boatX *= push;
              boatZ *= push;
            } else if (boatR > 92) {
              const pull = 92 / boatR;
              boatX *= pull;
              boatZ *= pull;
            }
            // Steer clear of Sunrise Pier deck pilings (x: -2.4..2.4, z: 27..40.4)
            if (Math.abs(boatX) < 2.6 && boatZ > 27 && boatZ < 40.4) {
              if (boatZ > 38.2) boatZ = 40.4;
              else boatX = boatX >= 0 ? 2.6 : -2.6;
            }
            dustTimer -= dt;
            if (dustTimer <= 0) {
              dustTimer = 0.2;
              spawnDust(boatX, 0.2, boatZ);
            }
          } else if (remotePosRef.current.inBoat && remotePosRef.current.boat && (remotePosRef.current.isMoving || boatLeaderRef.current === 'partner')) {
            if (remotePosRef.current.isMoving) boatLeaderRef.current = 'partner';
            // Partner is driving (or last captained)! Ride smoothly alongside in the same boat
            const rb = remotePosRef.current.boat;
            boatX += (rb.x - boatX) * Math.min(1, dt * 12);
            boatZ += (rb.z - boatZ) * Math.min(1, dt * 12);
            let dRot = rb.rot - boatRot;
            while (dRot > Math.PI) dRot -= Math.PI * 2;
            while (dRot < -Math.PI) dRot += Math.PI * 2;
            boatRot += dRot * Math.min(1, dt * 12);
          }

          const bobY = 0.34 + Math.sin(elapsedSec * 2.4) * 0.06;
          world.boat.group.position.set(boatX, bobY, boatZ);
          world.boat.group.rotation.y = boatRot;

          const seatOffset = roleRef.current === 'host' ? -0.56 : 0.56;
          localAvatar.group.position.set(
            boatX + Math.sin(boatRot) * seatOffset,
            bobY + 0.06,
            boatZ + Math.cos(boatRot) * seatOffset
          );
          localAvatar.group.rotation.y = boatRot + Math.PI;
          localAvatar.leftLeg.hip.rotation.x = -1.2;
          localAvatar.rightLeg.hip.rotation.x = -1.2;
          localAvatar.leftLeg.knee.rotation.x = 1.1;
          localAvatar.rightLeg.knee.rotation.x = 1.1;
          const boatMovingNow = isMoving || (remotePosRef.current.inBoat && remotePosRef.current.isMoving);
          localAvatar.leftArm.rotation.x = -0.35 + (boatMovingNow ? Math.sin(elapsedSec * 6) * 0.35 : 0);
          localAvatar.rightArm.rotation.x = -0.35 - (boatMovingNow ? Math.sin(elapsedSec * 6) * 0.35 : 0);
          velocityY = 0;
        } else {
          // If partner is moving the boat while we're ashore, mirror live boat position in the lagoon
          if (remotePosRef.current.inBoat && remotePosRef.current.boat) {
            const rb = remotePosRef.current.boat;
            boatX += (rb.x - boatX) * Math.min(1, dt * 10);
            boatZ += (rb.z - boatZ) * Math.min(1, dt * 10);
            let dRot = rb.rot - boatRot;
            while (dRot > Math.PI) dRot -= Math.PI * 2;
            while (dRot < -Math.PI) dRot += Math.PI * 2;
            boatRot += dRot * Math.min(1, dt * 10);
          }
          world.boat.group.position.set(boatX, 0.34 + Math.sin(elapsedSec * 2.4) * 0.05, boatZ);
          world.boat.group.rotation.y = boatRot;

          const pairDistOnFoot = partnerAvatar.group.visible
            ? localAvatar.group.position.distanceTo(partnerAvatar.group.position)
            : 999;
          const canHoldNow = Boolean(
            isHoldingHandsRef.current &&
            partnerAvatar.group.visible &&
            !isCarryingPartner &&
            !remotePosRef.current.isClimbing &&
            !remotePosRef.current.inBoat &&
            pairDistOnFoot < 26
          );

          if (isMoving) {
            const normX = moveX / inputLen;
            const normZ = moveZ / inputLen;
            const worldX = normX * Math.cos(cameraAngle) + normZ * Math.sin(cameraAngle);
            const worldZ = -normX * Math.sin(cameraAngle) + normZ * Math.cos(cameraAngle);

            localAvatar.group.position.x += worldX * moveSpeed * dt;
            localAvatar.group.position.z += worldZ * moveSpeed * dt;
            localAvatar.group.rotation.y = Math.atan2(worldX, worldZ);

            walkCycle += dt * (sprinting ? 18 : 13);
            const legSwing = Math.sin(walkCycle) * 0.72;
            localAvatar.leftLeg.hip.rotation.x = legSwing;
            localAvatar.rightLeg.hip.rotation.x = -legSwing;
            localAvatar.leftLeg.knee.rotation.x = Math.max(0, -legSwing * 0.9);
            localAvatar.rightLeg.knee.rotation.x = Math.max(0, legSwing * 0.9);
            if (isCarryingPartner) {
              localAvatar.leftArm.rotation.x = -1.35;
              localAvatar.rightArm.rotation.x = -1.35;
            } else if (canHoldNow) {
              if (roleRef.current === 'host') {
                localAvatar.rightArm.rotation.x = -0.48;
                localAvatar.rightArm.rotation.z = 0.24;
                localAvatar.leftArm.rotation.x = -legSwing * 0.75;
              } else {
                localAvatar.leftArm.rotation.x = -0.48;
                localAvatar.leftArm.rotation.z = -0.24;
                localAvatar.rightArm.rotation.x = legSwing * 0.75;
              }
            } else {
              localAvatar.leftArm.rotation.x = -legSwing * 0.75;
              localAvatar.rightArm.rotation.x = legSwing * 0.75;
            }

            dustTimer -= dt;
            if (dustTimer <= 0 && velocityY === 0) {
              dustTimer = sprinting ? 0.14 : 0.28;
              spawnDust(localAvatar.group.position.x, localAvatar.group.position.y, localAvatar.group.position.z);
            }
          } else if (canHoldNow) {
            // 🤝 Real Hand-in-Hand! Partner glides cleanly beside Host (+localX) & clasp hands directly!
            const pPos = partnerAvatar.group.position;
            const pRot = partnerAvatar.group.rotation.y;
            const targetSideSign = roleRef.current === 'host' ? -1 : 1;
            const shouldFollowPartner =
              remotePosRef.current.isMoving ||
              (roleRef.current === 'partner' && pairDistOnFoot > 0.96);

            if (shouldFollowPartner) {
              const sideX = pPos.x + Math.cos(pRot) * (0.86 * targetSideSign);
              const sideZ = pPos.z - Math.sin(pRot) * (0.86 * targetSideSign);
              const dx = sideX - localAvatar.group.position.x;
              const dz = sideZ - localAvatar.group.position.z;
              const stepDist = Math.hypot(dx, dz);
              localAvatar.group.position.x += dx * Math.min(1, dt * 10);
              localAvatar.group.position.z += dz * Math.min(1, dt * 10);
              let dRot = pRot - localAvatar.group.rotation.y;
              while (dRot > Math.PI) dRot -= Math.PI * 2;
              while (dRot < -Math.PI) dRot += Math.PI * 2;
              localAvatar.group.rotation.y += dRot * Math.min(1, dt * 10);

              if (stepDist > 0.12 || remotePosRef.current.isMoving) {
                walkCycle += dt * 13;
                const legSwing = Math.sin(walkCycle) * 0.65;
                localAvatar.leftLeg.hip.rotation.x = legSwing;
                localAvatar.rightLeg.hip.rotation.x = -legSwing;
                localAvatar.leftLeg.knee.rotation.x = Math.max(0, -legSwing * 0.9);
                localAvatar.rightLeg.knee.rotation.x = Math.max(0, legSwing * 0.9);
              } else {
                localAvatar.leftLeg.hip.rotation.x = 0;
                localAvatar.rightLeg.hip.rotation.x = 0;
                localAvatar.leftLeg.knee.rotation.x = 0;
                localAvatar.rightLeg.knee.rotation.x = 0;
              }
            } else {
              localAvatar.leftLeg.hip.rotation.x = 0;
              localAvatar.rightLeg.hip.rotation.x = 0;
              localAvatar.leftLeg.knee.rotation.x = 0;
              localAvatar.rightLeg.knee.rotation.x = 0;
            }

            if (roleRef.current === 'host') {
              localAvatar.rightArm.rotation.x = -0.48;
              localAvatar.rightArm.rotation.z = 0.24;
              localAvatar.leftArm.rotation.x = 0;
            } else {
              localAvatar.leftArm.rotation.x = -0.48;
              localAvatar.leftArm.rotation.z = -0.24;
              localAvatar.rightArm.rotation.x = 0;
            }
          } else {
            localAvatar.leftLeg.hip.rotation.x = 0;
            localAvatar.rightLeg.hip.rotation.x = 0;
            localAvatar.leftLeg.knee.rotation.x = 0;
            localAvatar.rightLeg.knee.rotation.x = 0;
            if (isCarryingPartner) {
              localAvatar.leftArm.rotation.x = -1.35;
              localAvatar.rightArm.rotation.x = -1.35;
            } else {
              localAvatar.leftArm.rotation.x = 0;
              localAvatar.rightArm.rotation.x = 0;
            }
          }
        }
      }

      // Wind-fluttering explorer bandana tails & female ponytail sway
      const flutter = Math.sin(elapsedSec * (isMoving ? 14 : 5)) * 0.24;
      localAvatar.bandanaL.rotation.x = 0.95 + flutter;
      localAvatar.bandanaR.rotation.x = 1.05 - flutter * 0.85;
      if (localAvatar.ponytail) {
        localAvatar.ponytail.rotation.x = 0.12 + flutter * 0.7;
      }

      // Keep local player grounded on terrain + Sunrise Pier deck + Watchtower Summit Deck
      const px = localAvatar.group.position.x;
      const pz = localAvatar.group.position.z;
      let groundY = getIslandHeightAt(px, pz);
      if (Math.abs(px) < 1.9 && pz >= 27.5 && pz <= 40.6) {
        groundY = Math.max(groundY, 1.03); // Sunrise Beach Pier deck
      }
      const ctFloor = world.climbTower;
      if (Math.abs(px - ctFloor.x) < 2.35 && Math.abs(pz - ctFloor.z) < 2.35 && localAvatar.group.position.y >= ctFloor.topY - 1.2) {
        groundY = Math.max(groundY, ctFloor.topY);
      }

      if (!isClimbingRef.current && !inBoatRef.current && !isBeingCarried) {
        // Jump & Ancient Wind Geyser Super-Launch!
        if ((keys.space || window.__coupleJumpTrigger) && localAvatar.group.position.y <= groundY + 0.12) {
          velocityY = 9.8;
          window.__coupleJumpTrigger = false;
          spawnDust(px, groundY, pz);
          if (audioRef.current) audioRef.current.playChime(440, 'triangle', 0.2);
        }

        // Check Wind Geyser Launch Pads
        for (let gIdx = 0; gIdx < world.geyserMeshes.length; gIdx++) {
          const gp = world.geyserMeshes[gIdx];
          gp.ring.rotation.z += dt * 1.8;
          if (Math.hypot(px - gp.x, pz - gp.z) < 1.4 && localAvatar.group.position.y <= gp.y + 0.6 && velocityY <= 2) {
            velocityY = 17.5;
            spawnBurst(gp.x, gp.y + 0.5, gp.z, 12);
            if (audioRef.current) audioRef.current.playGeyserBoost();
          }
        }

        velocityY += -25 * dt;
        localAvatar.group.position.y += velocityY * dt;
        if (localAvatar.group.position.y <= groundY) {
          localAvatar.group.position.y = groundY;
          velocityY = 0;
        }

        // Island Radial Clamp (allows walking right along Sunrise Pier & beach shallows)
        const inPier = Math.abs(px) < 1.9 && pz > 27 && pz <= 40.5;
        if (!inPier) {
          const distFromCenter = Math.hypot(px, pz);
          if (distFromCenter > 35.0) {
            const ratio = 35.0 / distFromCenter;
            localAvatar.group.position.x *= ratio;
            localAvatar.group.position.z *= ratio;
          }
        }
      }

      // Context Interaction Proximity (Rope Climb, Summit Bell, Lagoon Boat — zero render spam!)
      if (!isBeingCarried) {
        let nextNear = '';
        if (isClimbingRef.current) {
          nextNear = 'exit_rope';
        } else if (inBoatRef.current) {
          nextNear = 'exit_boat';
        } else if (Math.hypot(px - world.climbTower.ropeX, pz - world.climbTower.ropeZ) < 2.8 && localAvatar.group.position.y < world.climbTower.topY - 0.5) {
          nextNear = 'climb_rope';
        } else if (Math.hypot(px - world.climbTower.x, pz - world.climbTower.z) < 2.4 && localAvatar.group.position.y >= world.climbTower.topY - 0.6) {
          nextNear = 'ring_bell';
        } else if (partnerAvatar.group.visible && remotePosRef.current.inBoat) {
          nextNear = 'join_boat';
        } else if (Math.hypot(px - boatX, pz - boatZ) < 5.5) {
          nextNear = 'ride_boat';
        }
        if (nextNear !== lastNearMode) {
          lastNearMode = nextNear;
          setNearInteract(nextNear);
        }
      }

      // Store live state & tower/boat coordinates
      window.__coupleWorldLive = {
        boatX,
        boatZ,
        boatRot,
        inBoat: inBoatRef.current,
        isClimbing: isClimbingRef.current,
        holdVisible: world.holdRibbon.visible,
        localPos: { x: px, y: localAvatar.group.position.y, z: pz },
        partnerPos: {
          x: partnerAvatar.group.position.x,
          y: partnerAvatar.group.position.y,
          z: partnerAvatar.group.position.z
        },
        tower: world.climbTower
      };

      // Floating Heart Crests & Sun Sanctuary Crystal
      localAvatar.floatingHeart.rotation.y = elapsedSec * 2.2;
      partnerAvatar.floatingHeart.rotation.y = -elapsedSec * 2.2;
      world.beaconCrystal.rotation.y = elapsedSec * 1.6;
      world.beaconCrystal.position.y = 2.65 + Math.sin(elapsedSec * 2.5) * 0.18;

      // Collectible Heart Relics (7 total)
      world.crystalMeshes.forEach((c) => {
        if (!c.userData.collected) {
          c.rotation.y += dt * 2.2;
          c.position.y = c.userData.baseY + Math.sin(elapsedSec * 3 + c.userData.id) * 0.16;
          if (localAvatar.group.position.distanceTo(c.position) < 2.2) {
            c.userData.collected = true;
            c.visible = false;
            spawnBurst(c.position.x, c.position.y, c.position.z, 14);
            setCrystalsCount((prev) => {
              const next = prev + 1;
              if (socket && roomCode) {
                socket.emit('couple_action_sync', {
                  roomCode,
                  actionType: 'crystal_collect',
                  payload: { count: next }
                });
              }
              return next;
            });
            if (audioRef.current) audioRef.current.playCrystalCollect();
          }
        }
      });

      // Dual Co-op Harmony Pads Quest in Sun Sanctuary (-2.8,-14.5) & (2.8,-14.5)
      if (!padsActivatedRef.current) {
        const onPad1 = Math.hypot(px - world.pad1.position.x, pz - world.pad1.position.z) < 2.0;
        const onPad2 = Math.hypot(px - world.pad2.position.x, pz - world.pad2.position.z) < 2.0;
        const pOnPad1 = partnerAvatar.group.visible && Math.hypot(partnerAvatar.group.position.x - world.pad1.position.x, partnerAvatar.group.position.z - world.pad1.position.z) < 2.2;
        const pOnPad2 = partnerAvatar.group.visible && Math.hypot(partnerAvatar.group.position.x - world.pad2.position.x, partnerAvatar.group.position.z - world.pad2.position.z) < 2.2;
        if ((onPad1 && pOnPad2) || (onPad2 && pOnPad1)) {
          padsActivatedRef.current = true;
          setPadsActivated(true);
          spawnBurst(0, getIslandHeightAt(0, -21) + 2.5, -21, 20);
          if (audioRef.current) audioRef.current.playPadActive();
          showToast('Sun Sanctuary Beacon Ignited!');
          if (socket && roomCode) {
            socket.emit('couple_action_sync', { roomCode, actionType: 'dual_pads', payload: { active: true } });
          }
        }
      }
      world.beaconBeam.material.opacity += ((padsActivatedRef.current ? 0.45 : 0) - world.beaconBeam.material.opacity) * 0.08;
      if (padsActivatedRef.current) world.beaconBeam.rotation.y += dt * 1.4;

      // Update Sparks & Dust Particles
      sparkParticles.forEach((sp) => {
        if (sp.visible) {
          sp.position.x += sp.userData.vx * dt;
          sp.position.y += sp.userData.vy * dt;
          sp.position.z += sp.userData.vz * dt;
          sp.userData.vy -= 14 * dt;
          sp.userData.life -= dt;
          if (sp.userData.life <= 0) sp.visible = false;
        }
      });
      dustParticles.forEach((dp) => {
        if (dp.visible) {
          dp.position.x += dp.userData.vx * dt;
          dp.position.y += dp.userData.vy * dt;
          dp.position.z += dp.userData.vz * dt;
          dp.userData.life -= dt;
          const frac = Math.max(0, dp.userData.life / dp.userData.maxLife);
          dp.material.opacity = frac * 0.45;
          dp.scale.setScalar(0.35 + (1 - frac) * 0.65);
          if (dp.userData.life <= 0) dp.visible = false;
        }
      });

      // Keep sun shadow frustum centered near player
      sunLight.position.set(px + 22, 36, pz + 18);
      sunLight.target.position.set(px, groundY, pz - 4);
      sunLight.target.updateMatrixWorld();

      // Smooth Camera Orbit Follow
      const curZoom = zoomDistRef.current;
      const camHeight = (curZoom / 14) * 7.2;
      const targetCamX = px + Math.sin(cameraAngle) * curZoom;
      const targetCamZ = pz + Math.cos(cameraAngle) * curZoom;
      camera.position.x += (targetCamX - camera.position.x) * 0.14;
      camera.position.y += (localAvatar.group.position.y + camHeight - camera.position.y) * 0.14;
      camera.position.z += (targetCamZ - camera.position.z) * 0.14;
      camera.lookAt(px, localAvatar.group.position.y + 1.4, pz);

      // Smooth Partner Interpolation, Carry Cradle Pose & Glowing Hold-Hands Ribbon
      const syncLerp = Math.min(1, dt * 14);
      if (partnerAvatar.group.visible) {
        if (isCarryingPartner) {
          const lPos = localAvatar.group.position;
          const lRot = localAvatar.group.rotation.y;
          partnerAvatar.group.position.set(lPos.x + Math.sin(lRot) * 0.56, lPos.y + 1.15, lPos.z + Math.cos(lRot) * 0.56);
          partnerAvatar.group.rotation.y = lRot + Math.PI * 0.5;
          partnerAvatar.rig.rotation.z = Math.PI * 0.44;
          partnerAvatar.leftLeg.hip.rotation.x = -0.35;
          partnerAvatar.rightLeg.hip.rotation.x = -0.35;
          partnerAvatar.leftLeg.knee.rotation.x = 0.72;
          partnerAvatar.rightLeg.knee.rotation.x = 0.72;
          partnerAvatar.leftArm.rotation.x = -0.65;
          partnerAvatar.rightArm.rotation.x = -0.65;
        } else if (remotePosRef.current.inBoat) {
          // Partner is sitting in the tandem Lagoon Boat! Snap cleanly to partner's boat seat
          partnerAvatar.rig.rotation.z = 0;
          const bY = world.boat.group.position.y;
          const pSeatOffset = roleRef.current === 'host' ? 0.56 : -0.56;
          partnerAvatar.group.position.set(
            boatX + Math.sin(boatRot) * pSeatOffset,
            bY + 0.06,
            boatZ + Math.cos(boatRot) * pSeatOffset
          );
          partnerAvatar.group.rotation.y = boatRot + Math.PI;
          partnerAvatar.leftLeg.hip.rotation.x = -1.2;
          partnerAvatar.rightLeg.hip.rotation.x = -1.2;
          partnerAvatar.leftLeg.knee.rotation.x = 1.1;
          partnerAvatar.rightLeg.knee.rotation.x = 1.1;
          const boatMoving = isMoving || remotePosRef.current.isMoving;
          partnerAvatar.leftArm.rotation.x = -0.35 + (boatMoving ? Math.sin(elapsedSec * 6) * 0.35 : 0);
          partnerAvatar.rightArm.rotation.x = -0.35 - (boatMoving ? Math.sin(elapsedSec * 6) * 0.35 : 0);
        } else {
          partnerAvatar.rig.rotation.z = 0;
          partnerAvatar.leftLeg.knee.rotation.x = 0;
          partnerAvatar.rightLeg.knee.rotation.x = 0;

          const pDistCheck = localAvatar.group.position.distanceTo(partnerAvatar.group.position);
          const pHoldActive = Boolean(
            isHoldingHandsRef.current &&
            !isClimbingRef.current &&
            !inBoatRef.current &&
            !remotePosRef.current.isClimbing &&
            pDistCheck < 26
          );

          if (pHoldActive && roleRef.current === 'host' && !remotePosRef.current.isMoving) {
            // Mirror Partner standing/walking cleanly alongside Host's right hand (+localX)
            const hPos = localAvatar.group.position;
            const hRot = localAvatar.group.rotation.y;
            const tx = hPos.x + Math.cos(hRot) * 0.86;
            const tz = hPos.z - Math.sin(hRot) * 0.86;
            const ty = Math.max(getIslandHeightAt(tx, tz), hPos.y);
            partnerAvatar.group.position.x += (tx - partnerAvatar.group.position.x) * Math.min(1, dt * 12);
            partnerAvatar.group.position.y += (ty - partnerAvatar.group.position.y) * Math.min(1, dt * 12);
            partnerAvatar.group.position.z += (tz - partnerAvatar.group.position.z) * Math.min(1, dt * 12);
            let dRot = hRot - partnerAvatar.group.rotation.y;
            while (dRot > Math.PI) dRot -= Math.PI * 2;
            while (dRot < -Math.PI) dRot += Math.PI * 2;
            partnerAvatar.group.rotation.y += dRot * Math.min(1, dt * 12);
          } else {
            partnerAvatar.group.position.x += (remotePosRef.current.x - partnerAvatar.group.position.x) * syncLerp;
            partnerAvatar.group.position.y += (remotePosRef.current.y - partnerAvatar.group.position.y) * syncLerp;
            partnerAvatar.group.position.z += (remotePosRef.current.z - partnerAvatar.group.position.z) * syncLerp;
            partnerAvatar.group.rotation.y += (remotePosRef.current.rot - partnerAvatar.group.rotation.y) * syncLerp;
          }

          const pMoveAnim = remotePosRef.current.isMoving || (pHoldActive && roleRef.current === 'host' && isMoving);
          if (pMoveAnim) {
            const pSwing = Math.sin(walkCycle) * 0.7;
            partnerAvatar.leftLeg.hip.rotation.x = pSwing;
            partnerAvatar.rightLeg.hip.rotation.x = -pSwing;
            if (pHoldActive) {
              if (roleRef.current === 'host') {
                // Partner is 'partner': holds with leftArm
                partnerAvatar.leftArm.rotation.x = -0.48;
                partnerAvatar.leftArm.rotation.z = -0.24;
                partnerAvatar.rightArm.rotation.x = pSwing * 0.7;
              } else {
                // Partner is 'host': holds with rightArm
                partnerAvatar.rightArm.rotation.x = -0.48;
                partnerAvatar.rightArm.rotation.z = 0.24;
                partnerAvatar.leftArm.rotation.x = -pSwing * 0.7;
              }
            } else {
              partnerAvatar.leftArm.rotation.x = -pSwing * 0.7;
              partnerAvatar.rightArm.rotation.x = pSwing * 0.7;
            }
          } else {
            partnerAvatar.leftLeg.hip.rotation.x = 0;
            partnerAvatar.rightLeg.hip.rotation.x = 0;
            partnerAvatar.leftArm.rotation.x = 0;
            partnerAvatar.rightArm.rotation.x = 0;
            if (pHoldActive) {
              if (roleRef.current === 'host') {
                partnerAvatar.leftArm.rotation.x = -0.48;
                partnerAvatar.leftArm.rotation.z = -0.24;
              } else {
                partnerAvatar.rightArm.rotation.x = -0.48;
                partnerAvatar.rightArm.rotation.z = 0.24;
              }
            }
          }
          if (isBeingCarried) {
            partnerAvatar.leftArm.rotation.x = -1.35;
            partnerAvatar.rightArm.rotation.x = -1.35;
          }
        }
        if (partnerAvatar.ponytail) {
          partnerAvatar.ponytail.rotation.x = 0.12 + Math.sin(elapsedSec * 6) * 0.14;
        }

        const pDist = localAvatar.group.position.distanceTo(partnerAvatar.group.position);
        if (
          isHoldingHandsRef.current &&
          !isClimbingRef.current &&
          !inBoatRef.current &&
          !remotePosRef.current.isClimbing &&
          !remotePosRef.current.inBoat &&
          pDist < 2.4
        ) {
          world.holdRibbon.visible = true;
          const pA = localAvatar.group.position;
          const pB = partnerAvatar.group.position;
          const claspRot = localAvatar.group.rotation.y;
          world.holdRibbon.position.set(
            (pA.x + pB.x) * 0.5 + Math.sin(claspRot) * 0.26,
            (pA.y + pB.y) * 0.5 + 1.08,
            (pA.z + pB.z) * 0.5 + Math.cos(claspRot) * 0.26
          );
          world.holdRibbon.rotation.y += dt * 2.5;
          world.holdRibbon.scale.setScalar(1 + Math.sin(elapsedSec * 5.5) * 0.12);
        } else {
          world.holdRibbon.visible = false;
        }
      } else {
        world.holdRibbon.visible = false;
      }

      // Remote Island Explorers Interpolation
      remotePlayersMapRef.current.forEach((remote) => {
        remote.group.position.x += (remote.targetPos.x - remote.group.position.x) * syncLerp;
        remote.group.position.y += (remote.targetPos.y - remote.group.position.y) * syncLerp;
        remote.group.position.z += (remote.targetPos.z - remote.group.position.z) * syncLerp;
        remote.group.rotation.y += (remote.targetPos.rot - remote.group.rotation.y) * syncLerp;
        if (remote.targetPos.isMoving) {
          const rSwing = Math.sin(walkCycle) * 0.7;
          remote.leftLeg.hip.rotation.x = rSwing;
          remote.rightLeg.hip.rotation.x = -rSwing;
        } else {
          remote.leftLeg.hip.rotation.x = 0;
          remote.rightLeg.hip.rotation.x = 0;
        }
      });

      // Emit Real-Time Sync (20Hz when moving, 1Hz lightweight heartbeat when stationary — prevents flooding mobile/WS)
      const curState = localAvatar.group.position;
      const stateChanged =
        Math.hypot(curState.x - lastSentSync.x, curState.y - lastSentSync.y, curState.z - lastSentSync.z) > 0.015 ||
        Math.abs(localAvatar.group.rotation.y - lastSentSync.rot) > 0.02 ||
        isMoving !== lastSentSync.isMoving ||
        inBoatRef.current !== lastSentSync.inBoat ||
        isClimbingRef.current !== lastSentSync.isClimbing;
      const minInterval = stateChanged ? 45 : 1200;

      if (socket && currentTime - lastSyncTimeRef.current >= minInterval) {
        lastSyncTimeRef.current = currentTime;
        const pState = {
          x: curState.x,
          y: curState.y,
          z: curState.z,
          rot: localAvatar.group.rotation.y,
          isMoving,
          inBoat: inBoatRef.current,
          isClimbing: isClimbingRef.current,
          boat: inBoatRef.current ? { x: boatX, z: boatZ, rot: boatRot } : null
        };
        lastSentSync = pState;
        if (roomCode) socket.emit('couple_player_sync', { roomCode, playerState: pState });
        socket.emit('island_player_sync', { playerState: pState });
      }

      // Minimap Radar (Throttled every 6th frame)
      if (frameCount % 6 === 0) {
        const minimap = minimapCanvasRef.current;
        if (minimap) {
          const mCtx = minimap.getContext('2d');
          const mw = minimap.width;
          const mh = minimap.height;
          const center = mw / 2;
          const scale = (mw / 2 - 4) / 38;

          mCtx.clearRect(0, 0, mw, mh);
          mCtx.beginPath();
          mCtx.arc(center, center, 36 * scale, 0, Math.PI * 2);
          mCtx.fillStyle = 'rgba(16, 185, 129, 0.35)';
          mCtx.fill();
          mCtx.lineWidth = 2;
          mCtx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
          mCtx.stroke();

          // Sanctuary & Waterfall markers
          mCtx.fillStyle = '#f59e0b';
          mCtx.beginPath();
          mCtx.arc(center, center + (-21 * scale), 3.2, 0, Math.PI * 2);
          mCtx.fill();

          mCtx.fillStyle = '#38bdf8';
          mCtx.beginPath();
          mCtx.arc(center + (11.5 * scale), center + (-11.5 * scale), 3.2, 0, Math.PI * 2);
          mCtx.fill();

          if (partnerAvatar.group.visible) {
            mCtx.beginPath();
            mCtx.arc(center + partnerAvatar.group.position.x * scale, center + partnerAvatar.group.position.z * scale, 4.8, 0, Math.PI * 2);
            mCtx.fillStyle = '#ec4899';
            mCtx.fill();
            mCtx.lineWidth = 1.5;
            mCtx.strokeStyle = '#ffffff';
            mCtx.stroke();
          }

          remotePlayersMapRef.current.forEach((remote) => {
            mCtx.beginPath();
            mCtx.arc(center + remote.group.position.x * scale, center + remote.group.position.z * scale, 3, 0, Math.PI * 2);
            mCtx.fillStyle = '#8b5cf6';
            mCtx.fill();
          });

          mCtx.beginPath();
          mCtx.arc(center + px * scale, center + pz * scale, 4.5, 0, Math.PI * 2);
          mCtx.fillStyle = '#38bdf8';
          mCtx.fill();
          mCtx.lineWidth = 1.5;
          mCtx.strokeStyle = '#ffffff';
          mCtx.stroke();
        }
      }

      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    };

    animId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };
    window.addEventListener('resize', handleResize, { passive: true });
    let resizeObs = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(handleResize);
      resizeObs.observe(container);
    }

    return () => {
      isDisposed = true;
      window.__coupleJoystick = null;
      window.__coupleWorldLive = null;
      rebuildPartnerRef.current = null;
      if (animId) cancelAnimationFrame(animId);
      if (resizeObs) resizeObs.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      container.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (socket) {
        socket.emit('island_world_leave');
        socket.off('island_world_players', handleIslandWorldPlayers);
        socket.off('island_player_joined', handleIslandPlayerJoined);
        socket.off('island_player_moved', handleIslandPlayerMoved);
        socket.off('island_player_left', handleIslandPlayerLeft);
        socket.off('connect', emitIslandWorldJoin);
      }

      disposables.forEach((res) => {
        try {
          if (typeof res.dispose === 'function') res.dispose();
        } catch (_) {}
      });
      if (renderer.domElement && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [roomCode, initialRole, socket, user?.gender]);

  // Virtual Joystick Handlers
  const updateJoystickFromClient = (clientX, clientY, targetEl) => {
    const rect = targetEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2;
    const rawDx = (clientX - cx) / maxR;
    const rawDy = (clientY - cy) / maxR;
    const len = Math.hypot(rawDx, rawDy);
    const nx = len > 1 ? rawDx / len : rawDx;
    const ny = len > 1 ? rawDy / len : rawDy;
    window.__coupleJoystick = { x: nx, y: ny };
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.transform = `translate3d(${nx * maxR * 0.55}px, ${ny * maxR * 0.55}px, 0)`;
    }
  };

  const handleJoystickDown = (e) => {
    e.stopPropagation();
    joystickPointerIdRef.current = e.pointerId;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) {}
    updateJoystickFromClient(e.clientX, e.clientY, e.currentTarget);
  };

  const handleJoystickMove = (e) => {
    if (joystickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY, e.currentTarget);
  };

  const handleJoystickEnd = (e) => {
    if (joystickPointerIdRef.current !== null && e?.pointerId !== undefined && joystickPointerIdRef.current !== e.pointerId) return;
    e?.stopPropagation?.();
    joystickPointerIdRef.current = null;
    window.__coupleJoystick = null;
    if (joystickKnobRef.current) joystickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
  };

  const triggerJump = () => { window.__coupleJumpTrigger = true; };

  const toggleHoldHands = () => {
    const next = !isHoldingHands;
    setIsHoldingHands(next);
    if (next && carryState.active) {
      const offCarry = { active: false, carrierRole: '' };
      setCarryState(offCarry);
      if (socket && roomCode) {
        socket.emit('couple_action_sync', { roomCode, actionType: 'carry_partner', payload: offCarry });
      }
    }
    if (socket && roomCode) {
      socket.emit('couple_action_sync', { roomCode, actionType: 'hold_hands', payload: { active: next } });
    }
    if (next) showToast('Holding Hands! Walk together 💖');
  };

  const toggleCarryPartner = () => {
    if (!partner) {
      showToast('Pair with your partner first! 💖');
      return;
    }
    const nextActive = !carryState.active;
    const nextState = { active: nextActive, carrierRole: nextActive ? role : '' };
    setCarryState(nextState);
    if (nextActive && isHoldingHands) {
      setIsHoldingHands(false);
      if (socket && roomCode) {
        socket.emit('couple_action_sync', { roomCode, actionType: 'hold_hands', payload: { active: false } });
      }
    }
    if (audioRef.current) audioRef.current.playHeartPop();
    showToast(nextActive ? 'Picked partner up in arms! 🫶' : 'Set partner down gently');
    if (socket && roomCode) {
      socket.emit('couple_action_sync', {
        roomCode,
        actionType: 'carry_partner',
        payload: nextState
      });
    }
  };

  const releaseMutualCarryAndHold = (clearHold = false) => {
    if (carryState.active) {
      const offCarry = { active: false, carrierRole: '' };
      setCarryState(offCarry);
      if (socket && roomCode) {
        socket.emit('couple_action_sync', { roomCode, actionType: 'carry_partner', payload: offCarry });
      }
    }
    if (clearHold && isHoldingHands) {
      setIsHoldingHands(false);
      if (socket && roomCode) {
        socket.emit('couple_action_sync', { roomCode, actionType: 'hold_hands', payload: { active: false } });
      }
    }
  };

  const handleWorldInteract = () => {
    if (nearInteract === 'climb_rope') {
      releaseMutualCarryAndHold(true);
      window.__coupleClimbMount = true;
      setInBoat(false);
      setIsClimbing(true);
      showToast('Climbing Cliff Rope! Hold ⬆️ CLIMB or W / Joystick 🧗');
    } else if (nearInteract === 'exit_rope') {
      climbHoldRef.current = false;
      setIsClimbing(false);
    } else if (nearInteract === 'ring_bell') {
      window.__coupleBellTrigger = true;
      if (audioRef.current) audioRef.current.playPadActive();
      showToast('Summit Bell Rung! 🔔✨');
      if (socket && roomCode) {
        socket.emit('couple_action_sync', { roomCode, actionType: 'bell_ring', payload: {} });
      }
    } else if (nearInteract === 'ride_boat' || nearInteract === 'join_boat') {
      setIsClimbing(false);
      releaseMutualCarryAndHold(false);
      if (nearInteract === 'join_boat' && remotePosRef.current?.boat) {
        window.__coupleRemoteBoatSync = remotePosRef.current.boat;
        boatLeaderRef.current = 'partner';
      } else {
        boatLeaderRef.current = nearInteract === 'join_boat' ? 'partner' : 'self';
      }
      setInBoat(true);
      if (nearInteract === 'ride_boat' && socket && roomCode) {
        const liveBoat = window.__coupleWorldLive || {};
        socket.emit('couple_action_sync', {
          roomCode,
          actionType: 'boat_sync',
          payload: {
            x: liveBoat.boatX ?? 3.6,
            z: liveBoat.boatZ ?? 38.6,
            rot: liveBoat.boatRot,
            inBoat: true,
            boardTogether: isHoldingHandsRef.current
          }
        });
      }
      showToast(nearInteract === 'join_boat' ? 'Joined Partner on the Lagoon Boat! 🛶💖' : 'Sailing Couple Boat around the Island! 🛶');
    } else if (nearInteract === 'exit_boat') {
      boatLeaderRef.current = '';
      setInBoat(false);
      if (socket && roomCode) {
        const liveBoat = window.__coupleWorldLive || {};
        socket.emit('couple_action_sync', {
          roomCode,
          actionType: 'boat_sync',
          payload: { x: liveBoat.boatX ?? 3.6, z: liveBoat.boatZ ?? 38.6, rot: liveBoat.boatRot, inBoat: false }
        });
      }
      showToast('Stepped ashore safely');
    }
  };

  const handleFirstMobileTap = () => {
    if (autoFsAttemptedRef.current || typeof document === 'undefined' || typeof window === 'undefined') return;
    autoFsAttemptedRef.current = true;
    const isMobileTouch = window.innerWidth < 960 || (navigator.maxTouchPoints || 0) > 0;
    if (!isMobileTouch || document.fullscreenElement) return;
    try {
      document.documentElement.requestFullscreen?.().then(() => {
        setIsFullscreen(true);
        screen.orientation?.lock?.('landscape').catch(() => {});
      }).catch(() => {});
    } catch (_) {}
  };

  const sendEmote = (em) => {
    setActiveEmote(em);
    setShowEmotePicker(false);
    playSound('pop');
    if (socket && roomCode) {
      socket.emit('couple_action_sync', { roomCode, actionType: 'emote', payload: { emote: em } });
    }
    setTimeout(() => setActiveEmote(null), 3500);
  };

  return (
    <div
      onPointerDownCapture={handleFirstMobileTap}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        background: '#061510',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}
    >
      {/* 3D WebGL Canvas */}
      <div ref={containerRef} style={{ width: '100%', height: '100%', flex: 1, position: 'relative', cursor: 'grab' }} />

      {/* TOP HUD */}
      <div style={{
        position: 'absolute',
        top: '12px',
        left: '12px',
        right: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 50,
        pointerEvents: 'none'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', pointerEvents: 'auto', flexWrap: 'wrap', maxWidth: 'calc(100% - 54px)' }}>
          <button
            onClick={onBack}
            title="Exit Adventure"
            style={{
              background: 'rgba(15, 23, 42, 0.88)',
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
              color: '#fff',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
              backdropFilter: 'blur(8px)'
            }}
          >
            <ArrowLeft size={17} />
          </button>

          {roomCode && (
            <button
              onClick={() => setShowInviteModal(true)}
              title="Tap to Invite Partner / Enter Code"
              style={{
                background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.3) 0%, rgba(236, 72, 153, 0.3) 100%)',
                border: '1.5px solid rgba(244, 63, 94, 0.7)',
                color: '#fff',
                borderRadius: '20px',
                padding: '6px 10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.76rem',
                fontWeight: 900,
                backdropFilter: 'blur(8px)',
                boxShadow: '0 4px 14px rgba(244, 63, 94, 0.4)'
              }}
            >
              <Users size={13} color="#f43f5e" />
              <span>{roomCode.replace(/-(ISLAND|MAZE|HEARTS)$/, '')}</span>
            </button>
          )}

          {/* Compact Adventure Quest Counter Pill */}
          <div style={{
            background: 'rgba(15, 23, 42, 0.88)',
            border: '1.5px solid rgba(251, 191, 36, 0.45)',
            color: '#fef08a',
            borderRadius: '18px',
            height: '36px',
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.72rem',
            fontWeight: 800,
            backdropFilter: 'blur(8px)'
          }}>
            <Gem size={13} color="#f43f5e" />
            <span>{crystalsCount}/7</span>
            {padsActivated && <Sparkles size={13} color="#fbbf24" />}
          </div>

          <button
            onClick={toggleOrientationMode}
            title={isPortrait ? 'Switch to Landscape' : 'Switch to Vertical'}
            style={{
              background: 'rgba(15, 23, 42, 0.88)',
              border: '1.5px solid rgba(56, 189, 248, 0.5)',
              color: '#38bdf8',
              borderRadius: '18px',
              height: '36px',
              padding: '0 10px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              fontSize: '0.7rem',
              fontWeight: 800,
              backdropFilter: 'blur(8px)'
            }}
          >
            <RotateCw size={14} />
            <span>{isPortrait ? 'Landscape' : 'Vertical'}</span>
          </button>

          <button
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
            style={{
              background: 'rgba(15, 23, 42, 0.88)',
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
              color: '#fff',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)'
            }}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>

          <button
            onClick={() => setShowMinimap((prev) => !prev)}
            title="Toggle Minimap Radar"
            style={{
              background: showMinimap ? 'rgba(56, 189, 248, 0.25)' : 'rgba(15, 23, 42, 0.88)',
              border: showMinimap ? '1.5px solid #38bdf8' : '1.5px solid rgba(255, 255, 255, 0.25)',
              color: showMinimap ? '#38bdf8' : '#fff',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)'
            }}
          >
            <Compass size={16} />
          </button>
        </div>

        <div style={{ pointerEvents: 'auto' }}>
          {roomCode ? (
            <GameVoiceChat
              chatId={`couple_${roomCode}`}
              partnerName={partner?.name || (role === 'host' ? 'Partner 2' : 'Partner 1')}
              partnerId={partner?.id || null}
              iconOnly={true}
            />
          ) : null}
        </div>
      </div>

      {/* Live Emote Pill Banner */}
      {(activeEmote || partnerEmote) && (
        <div style={{
          position: 'absolute',
          top: '62px',
          left: '16px',
          zIndex: 45,
          display: 'flex',
          gap: '8px',
          pointerEvents: 'none'
        }}>
          {activeEmote && (
            <div style={{ background: 'rgba(15, 23, 42, 0.86)', border: '1px solid rgba(56,189,248,0.5)', borderRadius: '14px', padding: '4px 10px', color: '#fff', fontSize: '0.85rem', fontWeight: 700 }}>
              You {activeEmote}
            </div>
          )}
          {partnerEmote && (
            <div style={{ background: 'rgba(157, 23, 77, 0.88)', border: '1px solid rgba(244,63,94,0.6)', borderRadius: '14px', padding: '4px 10px', color: '#fff', fontSize: '0.85rem', fontWeight: 700 }}>
              {partner?.name || 'Partner'} {partnerEmote}
            </div>
          )}
        </div>
      )}

      {/* MINIMAP RADAR */}
      {showMinimap && (
        <div style={{
          position: 'absolute',
          top: '64px',
          right: '14px',
          width: '90px',
          height: '90px',
          borderRadius: '50%',
          overflow: 'hidden',
          background: 'rgba(15, 23, 42, 0.85)',
          border: '2px solid rgba(56, 189, 248, 0.6)',
          boxShadow: '0 4px 18px rgba(0,0,0,0.6)',
          backdropFilter: 'blur(6px)',
          zIndex: 40,
          pointerEvents: 'none'
        }}>
          <canvas ref={minimapCanvasRef} width={90} height={90} style={{ width: '100%', height: '100%', display: 'block' }} />
        </div>
      )}

      {/* ZOOM BUTTONS */}
      <div style={{ position: 'absolute', right: '14px', top: '168px', display: 'flex', flexDirection: 'column', gap: '8px', zIndex: 45 }}>
        <button
          onClick={handleZoomIn}
          title="Zoom In"
          style={{
            width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(15, 23, 42, 0.85)',
            border: '1.5px solid rgba(255, 255, 255, 0.3)', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', backdropFilter: 'blur(6px)'
          }}
        >
          <ZoomIn size={16} />
        </button>
        <button
          onClick={handleZoomOut}
          title="Zoom Out"
          style={{
            width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(15, 23, 42, 0.85)',
            border: '1.5px solid rgba(255, 255, 255, 0.3)', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', backdropFilter: 'blur(6px)'
          }}
        >
          <ZoomOut size={16} />
        </button>
      </div>

      {/* BOTTOM JOYSTICK & ADVENTURE CONTROLS */}
      <div style={{
        position: 'absolute',
        bottom: '12px',
        left: isPortrait ? '10px' : '16px',
        right: isPortrait ? '10px' : '16px',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        pointerEvents: 'none',
        zIndex: 50
      }}>
        <div
          onPointerDown={handleJoystickDown}
          onPointerMove={handleJoystickMove}
          onPointerUp={handleJoystickEnd}
          onPointerCancel={handleJoystickEnd}
          style={{
            width: isPortrait ? '86px' : '96px',
            height: isPortrait ? '86px' : '96px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.1)',
            border: '2px dashed rgba(255, 255, 255, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'auto',
            touchAction: 'none',
            userSelect: 'none'
          }}
        >
          <div
            ref={joystickKnobRef}
            style={{
              width: isPortrait ? '38px' : '42px',
              height: isPortrait ? '38px' : '42px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #38bdf8, #0284c7)',
              boxShadow: '0 0 12px rgba(56, 189, 248, 0.6)',
              pointerEvents: 'none',
              willChange: 'transform'
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: isPortrait ? '5px' : '9px', pointerEvents: 'auto' }}>
          {/* Context Adventure Interaction Button (Climb Rope / Ring Bell / Ride Boat) */}
          {nearInteract && (
            <button
              onClick={handleWorldInteract}
              style={{
                height: '44px',
                padding: '0 14px',
                borderRadius: '22px',
                background: 'linear-gradient(135deg, #f59e0b, #ea580c)',
                border: '2px solid #fef08a',
                color: '#fff',
                fontSize: '0.76rem',
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
                boxShadow: '0 0 18px rgba(245, 158, 11, 0.7)'
              }}
            >
              {nearInteract === 'climb_rope' && '🧗 Climb'}
              {nearInteract === 'exit_rope' && '⬇️ Drop'}
              {nearInteract === 'ring_bell' && '🔔 Ring Bell'}
              {nearInteract === 'ride_boat' && '🛶 Sail Boat'}
              {nearInteract === 'join_boat' && '🛶 Join Boat'}
              {nearInteract === 'exit_boat' && '🏝️ Shore'}
            </button>
          )}

          {/* Sprint Boost Button */}
          <button
            onClick={() => setIsSprinting((p) => !p)}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: isSprinting ? 'linear-gradient(135deg, #f59e0b, #ea580c)' : 'rgba(15, 23, 42, 0.85)',
              border: isSprinting ? '2px solid #fef08a' : '1.5px solid rgba(255, 255, 255, 0.3)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title="Toggle Sprint"
          >
            <Zap size={17} fill={isSprinting ? '#fff' : 'none'} />
          </button>

          {/* Carry / Godi Button */}
          <button
            onClick={toggleCarryPartner}
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              background: carryState.active ? 'linear-gradient(135deg, #a855f7, #ec4899)' : 'rgba(15, 23, 42, 0.85)',
              border: carryState.active ? '2px solid #f0abfc' : '1.5px solid rgba(255, 255, 255, 0.3)',
              color: '#fff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: carryState.active ? '0 0 16px rgba(236, 72, 153, 0.8)' : '0 4px 12px rgba(0,0,0,0.4)'
            }}
            title="Carry Partner in Arms (Godi)"
          >
            <span style={{ fontSize: '0.95rem', lineHeight: 1 }}>🫶</span>
            <span style={{ fontSize: '0.5rem', fontWeight: 900 }}>Carry</span>
          </button>

          <button
            onClick={toggleHoldHands}
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              background: isHoldingHands ? 'linear-gradient(135deg, #f43f5e, #be185d)' : 'rgba(15, 23, 42, 0.85)',
              border: isHoldingHands ? '2px solid #fda4af' : '1.5px solid rgba(255, 255, 255, 0.3)',
              color: '#fff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: isHoldingHands ? '0 0 16px rgba(244, 63, 94, 0.8)' : '0 4px 12px rgba(0,0,0,0.4)'
            }}
            title="Hold Hands & Walk Together"
          >
            <Heart size={18} fill={isHoldingHands ? '#fff' : 'none'} />
            <span style={{ fontSize: '0.52rem', fontWeight: 900 }}>Hold</span>
          </button>

          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowEmotePicker((prev) => !prev)}
              style={{
                width: '46px', height: '46px', borderRadius: '50%',
                background: 'rgba(15, 23, 42, 0.85)', border: '1.5px solid rgba(255, 255, 255, 0.3)',
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
              }}
            >
              <Smile size={19} />
            </button>

            {showEmotePicker && (
              <div style={{
                position: 'absolute', bottom: '56px', right: '0',
                background: 'rgba(15, 23, 42, 0.95)', border: '1.5px solid rgba(244, 63, 94, 0.5)',
                borderRadius: '16px', padding: '8px', display: 'flex', gap: '8px',
                boxShadow: '0 10px 25px rgba(0,0,0,0.6)', backdropFilter: 'blur(10px)', zIndex: 80
              }}>
                {['💖', '👋', '💃', '🥰', '🌹', '✨'].map((em) => (
                  <button
                    key={em}
                    onClick={() => sendEmote(em)}
                    style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', padding: '4px', borderRadius: '8px' }}
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={triggerJump}
            onPointerDown={() => { if (isClimbing) climbHoldRef.current = true; }}
            onPointerUp={() => { climbHoldRef.current = false; }}
            onPointerLeave={() => { climbHoldRef.current = false; }}
            onPointerCancel={() => { climbHoldRef.current = false; }}
            style={{
              width: '58px', height: '58px', borderRadius: '50%',
              background: isClimbing
                ? 'linear-gradient(135deg, #f59e0b, #ea580c)'
                : 'linear-gradient(135deg, #10b981, #059669)',
              border: isClimbing ? '2px solid #fef08a' : '2px solid #6ee7b7',
              color: '#fff', fontSize: isClimbing ? '0.68rem' : '0.82rem', fontWeight: 900,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              boxShadow: isClimbing ? '0 0 18px rgba(245, 158, 11, 0.7)' : '0 0 16px rgba(16, 185, 129, 0.6)'
            }}
          >
            {isClimbing ? '⬆️ CLIMB' : 'JUMP'}
          </button>
        </div>
      </div>

      {/* TOAST */}
      {toastMessage && (
        <div style={{
          position: 'absolute', top: '64px', left: '50%', transform: 'translateX(-50%)',
          background: 'linear-gradient(135deg, #059669, #10b981)', color: '#fff',
          padding: '8px 20px', borderRadius: '24px', fontWeight: 800, fontSize: '0.84rem',
          zIndex: 100, boxShadow: '0 8px 25px rgba(16, 185, 129, 0.6)', pointerEvents: 'none', whiteSpace: 'nowrap'
        }}>
          {toastMessage}
        </div>
      )}

      {/* INVITE / JOIN ROOM MODAL */}
      {showInviteModal && (
        <div style={{
          position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 90, padding: '16px'
        }}>
          <div style={{
            background: 'rgba(15, 23, 42, 0.96)', border: '1.5px solid rgba(244, 63, 94, 0.5)',
            borderRadius: '20px', padding: '20px', maxWidth: '380px', width: '100%',
            display: 'flex', flexDirection: 'column', gap: '12px', boxShadow: '0 20px 50px rgba(0,0,0,0.8)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '0.98rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Heart size={16} color="#f43f5e" fill="#f43f5e" /> Invite Your Partner
              </div>
              <button onClick={() => setShowInviteModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.4)', borderRadius: '12px', padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#fda4af', fontWeight: 700 }}>ROOM CODE</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#38bdf8' }}>{roomCode}</div>
              </div>
              <button
                onClick={copyRoomCode}
                style={{
                  background: 'rgba(56, 189, 248, 0.2)', border: '1px solid rgba(56, 189, 248, 0.5)',
                  color: '#38bdf8', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 800
                }}
              >
                {copiedCode ? 'Copied!' : 'Copy Code'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleShareLink}
                style={{
                  flex: 1, background: 'linear-gradient(135deg, #0284c7, #38bdf8)', border: 'none', color: '#fff',
                  borderRadius: '10px', padding: '8px', fontSize: '0.78rem', fontWeight: 900, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
                }}
              >
                <Share2 size={13} /> Share Link
              </button>
              <button
                onClick={handleShareInChat}
                style={{
                  flex: 1, background: 'linear-gradient(135deg, #7c3aed, #a855f7)', border: 'none', color: '#fff',
                  borderRadius: '10px', padding: '8px', fontSize: '0.78rem', fontWeight: 900, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
                }}
              >
                <MessageSquare size={13} /> In Chat
              </button>
            </div>

            {connectionError && (
              <div style={{ fontSize: '0.74rem', color: '#fca5a5', fontWeight: 700 }}>{connectionError}</div>
            )}

            <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
              <input
                type="text"
                placeholder="Join other Room Code..."
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                style={{
                  flex: 1, background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '10px', padding: '8px 10px', color: '#fff', fontSize: '0.78rem', fontWeight: 700, outline: 'none'
                }}
              />
              <button
                onClick={handleJoinByCode}
                disabled={isConnecting || !inputCode.trim()}
                style={{
                  background: 'linear-gradient(135deg, #f43f5e, #be185d)', border: 'none', color: '#fff',
                  borderRadius: '10px', padding: '8px 14px', fontSize: '0.78rem', fontWeight: 900, cursor: 'pointer'
                }}
              >
                Join
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
