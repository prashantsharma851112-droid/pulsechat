import React, { useState, useContext, useRef, useEffect, useCallback } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { 
  X, Camera, SwitchCamera, Image as ImageIcon, Music, Palette, Sparkles, 
  Send, Loader2, Type, Trash2, Smile, Disc, Check, FlipHorizontal,
  RotateCcw, Volume2, VolumeX, Clock, Play, Pause, ChevronRight, Layers, AlertCircle,
  SlidersHorizontal
} from 'lucide-react';
import { BACKEND_URL } from '../../utils/config';
import { registerGlobalMusicAudio, stopGlobalMusicAudio, playSound } from '../../utils/audio';
import { isPlayableAudioUrl } from '../../utils/musicApi';
import { STORY_IMAGE_FILTERS as IMAGE_FILTERS, STORY_FONTS, getStoryFontConfig } from '../../utils/storyStyles';
import { uploadMediaDirect, compressImageOnDevice } from '../../utils/mediaUpload';
import ChatLiveWallpaper from '../chat/ChatLiveWallpaper';
import { lazyWithRetry, ModalLoadingFallback } from '../../utils/lazyRetry';
const MusicPickerModal = lazyWithRetry(() => import('./MusicPickerModal'));
const SnapCameraModal = lazyWithRetry(() => import('../chat/SnapCameraModal'));
import InstagramMusicSticker from './InstagramMusicSticker';
import { EMOJI_CATEGORIES, ALL_EMOJIS } from '../chat/EmojiPicker';
import { useBackHandler } from '../../utils/backNavigation';

const formatTimeStr = (secs) => {
  const s = Math.max(0, Math.floor(secs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
};

const GRADIENTS = [
  { id: 'g0', name: 'Dark Void', value: '#000000' },
  { id: 'g1', name: 'Pulse Purple', value: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)' },
  { id: 'g2', name: 'Cyber Gold', value: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)' },
  { id: 'g3', name: 'Mint Emerald', value: 'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)' },
  { id: 'g4', name: 'Neon Rose', value: 'linear-gradient(135deg, #ec4899 0%, #f43f5e 100%)' },
  { id: 'g5', name: 'Sunset Crimson', value: 'linear-gradient(135deg, #ff4e50 0%, #f9d423 100%)' },
  { id: 'g6', name: 'Midnight Blue', value: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)' },
  { id: 'g7', name: 'Cosmic Obsidian', value: 'linear-gradient(135deg, #0f0c29 0%, #24243e 100%)' }
];

const TEXT_STYLES_3D = [
  { id: 'none', label: 'Classic' },
  { id: 'text-3d-neon', label: '⚡ Neon' },
  { id: 'text-3d-gold', label: '👑 Gold' },
  { id: 'text-3d-flame', label: '🔥 Flame' },
  { id: 'text-3d-cosmic', label: '🔮 Cosmic' },
  { id: 'text-3d-candy', label: '🍭 Candy' }
];

const LIVE_WALLPAPERS = [
  { id: 'none', label: 'Off', icon: '🚫' },
  { id: 'starry_galaxy_live', label: 'Galaxy', icon: '🌌' },
  { id: 'matrix_code_live', label: 'Matrix', icon: '🟢' },
  { id: 'cyber_grid_live', label: 'Cyber', icon: '⚡' },
  { id: 'love_hearts_live', label: 'Hearts', icon: '💖' },
  { id: 'nature_forest_live', label: 'Nature', icon: '🍃' },
  { id: 'ocean_waves_live', label: 'Ocean', icon: '🌊' },
  { id: 'firefly_night_live', label: 'Fireflies', icon: '✨' }
];

// =========================================================================
// ATOMIC ISOLATED VIBE STORY COMPONENTS (React.memo + 0ms GPU Hardware Tap Physics)
// =========================================================================

export const VibeTopCircleButton = React.memo(function VibeTopCircleButton({
  onClick,
  title,
  isActive = false,
  activeBg,
  activeBorder,
  activeShadow,
  defaultBg = 'rgba(0, 0, 0, 0.45)',
  defaultBorder = '1px solid rgba(255, 255, 255, 0.15)',
  size = 38,
  children,
  style = {}
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="interactive-tap vibe-action-btn"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        background: isActive ? (activeBg || 'rgba(99, 102, 241, 0.45)') : defaultBg,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: isActive ? (activeBorder || '1.5px solid #818cf8') : defaultBorder,
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        boxShadow: isActive && activeShadow ? activeShadow : 'none',
        padding: 0,
        ...style
      }}
    >
      {children}
    </button>
  );
});

export const VibeShutterButton = React.memo(function VibeShutterButton({
  onCapture
}) {
  return (
    <button
      type="button"
      onClick={onCapture}
      title="Take Photo"
      className="interactive-tap vibe-shutter-btn"
      style={{
        width: '74px',
        height: '74px',
        borderRadius: '50%',
        background: 'transparent',
        border: '4px solid #ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        padding: '4px'
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          background: '#ffffff'
        }}
      />
    </button>
  );
});

export const VibeCancelButton = React.memo(function VibeCancelButton({
  onCancel
}) {
  return (
    <button
      type="button"
      onClick={onCancel}
      className="interactive-tap vibe-cancel-btn"
      style={{
        padding: '12px 22px',
        borderRadius: '24px',
        background: 'rgba(255, 255, 255, 0.16)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: 'none',
        color: '#ffffff',
        fontWeight: 700,
        fontSize: '0.94rem',
        cursor: 'pointer'
      }}
    >
      Cancel
    </button>
  );
});

export const VibeSendButton = React.memo(function VibeSendButton({
  onSubmit,
  submitting,
  user
}) {
  return (
    <button
      type="button"
      onClick={onSubmit}
      disabled={submitting}
      className="interactive-tap vibe-send-btn"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '7px 18px 7px 7px',
        borderRadius: '30px',
        background: 'linear-gradient(90deg, #ec4899 0%, #f43f5e 50%, #f59e0b 100%)',
        boxShadow: '0 6px 24px rgba(236, 72, 153, 0.55)',
        border: 'none',
        color: '#ffffff',
        cursor: submitting ? 'wait' : 'pointer',
        transform: submitting ? 'scale(0.96)' : 'scale(1)'
      }}
    >
      {/* User Avatar Circle */}
      {user?.avatar ? (
        <img
          src={user.avatar}
          alt=""
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            objectFit: 'cover',
            border: '2px solid #ffffff'
          }}
        />
      ) : (
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: '#ffffff',
            color: '#ec4899',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 900,
            fontSize: '0.9rem'
          }}
        >
          {(user?.displayName || user?.username || 'U')[0].toUpperCase()}
        </div>
      )}

      {/* Text & Icon */}
      <span style={{ fontSize: '0.96rem', fontWeight: 800, letterSpacing: '0.2px' }}>
        {submitting ? 'Sharing...' : 'Your Vibe ⚡'}
      </span>

      {/* Send Arrow / Paper plane icon */}
      {submitting ? (
        <Loader2 size={16} className="animate-spin" />
      ) : (
        <Send size={16} fill="#ffffff" style={{ transform: 'rotate(15deg)' }} />
      )}
    </button>
  );
});

export const VibeFilterPill = React.memo(function VibeFilterPill({
  filter,
  isSelected,
  onSelect
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(filter.id)}
      className="interactive-tap vibe-action-btn"
      style={{
        padding: '8px 14px',
        borderRadius: '16px',
        background: isSelected ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'rgba(255, 255, 255, 0.1)',
        border: isSelected ? '1.5px solid #c084fc' : 'none',
        color: '#fff',
        fontSize: '0.8rem',
        fontWeight: 800,
        whiteSpace: 'nowrap',
        cursor: 'pointer'
      }}
    >
      {filter.label}
    </button>
  );
});

export const VibeWallpaperPill = React.memo(function VibeWallpaperPill({
  wallpaper,
  isSelected,
  onSelect
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(wallpaper.id)}
      className="interactive-tap vibe-action-btn"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '5px',
        padding: '7px 12px',
        borderRadius: '16px',
        background: isSelected ? 'linear-gradient(135deg, #06b6d4, #3b82f6)' : 'rgba(255, 255, 255, 0.1)',
        border: isSelected ? '1.5px solid #38bdf8' : '1px solid rgba(255, 255, 255, 0.15)',
        color: '#fff',
        fontSize: '0.8rem',
        fontWeight: 700,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        flexShrink: 0
      }}
    >
      <span>{wallpaper.icon}</span>
      <span>{wallpaper.label}</span>
    </button>
  );
});

export const VibeGradientSwatch = React.memo(function VibeGradientSwatch({
  gradient,
  isSelected,
  onSelect
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(gradient.value)}
      className="interactive-tap vibe-swatch-btn"
      style={{
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        background: gradient.value,
        border: isSelected ? '2.5px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.3)',
        boxShadow: isSelected ? '0 0 12px rgba(255, 255, 255, 0.8)' : 'none',
        cursor: 'pointer',
        flexShrink: 0
      }}
    />
  );
});

export const VibeStickerEmojiItem = React.memo(function VibeStickerEmojiItem({
  emoji,
  onSelect
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(emoji)}
      className="interactive-tap vibe-action-btn"
      style={{
        fontSize: '1.6rem',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        padding: '4px'
      }}
    >
      {emoji}
    </button>
  );
});

export default function CreateVibeModal({ onClose, onCreated }) {
  const { user, token } = useContext(AuthContext);

  // View Mode: 'camera' | 'media' | 'canvas'
  const [viewMode, setViewMode] = useState('camera');
  const [facingMode, setFacingMode] = useState('user'); // 'user' | 'environment'
  const [cameraActive, setCameraActive] = useState(false);

  // Active floating drawer: null | 'text' | 'bg_color' | 'stickers' | 'filters' | 'live_bg'
  const [activePanel, setActivePanel] = useState(null);

  // Text & Typography
  const [caption, setCaption] = useState('');
  const [isEditingText, setIsEditingText] = useState(false);
  const [textStyle3D, setTextStyle3D] = useState('none');
  const [textBgStyle, setTextBgStyle] = useState('box'); // 'none' | 'box' | 'neon'
  const [textColor, setTextColor] = useState('#ffffff');
  const [textSize, setTextSize] = useState(1.4);
  const [textAlign, setTextAlign] = useState('center');
  const [textFont, setTextFont] = useState('modern');
  const currentFontCfg = getStoryFontConfig(textFont);

  // Media
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState('image'); // 'image' | 'video'
  const [selectedMediaFile, setSelectedMediaFile] = useState(null);
  const [imageFilter, setImageFilter] = useState('none');
  const [imageZoom, setImageZoom] = useState(1.0);
  const [imageOpacity, setImageOpacity] = useState(1.0);
  const [imagePos, setImagePos] = useState({ x: 50, y: 50 });

  // Canvas styling
  const [selectedGradient, setSelectedGradient] = useState(GRADIENTS[0].value);
  const [animatedBg, setAnimatedBg] = useState('none');

  // Music & Sound
  const [selectedSong, setSelectedSong] = useState(null);
  const [songStartTime, setSongStartTime] = useState(0);
  const [storyDuration, setStoryDuration] = useState(15);
  const [showMusicPicker, setShowMusicPicker] = useState(false);
  const [showMusicAdjuster, setShowMusicAdjuster] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [songTotalDuration, setSongTotalDuration] = useState(180);
  const [musicScale, setMusicScale] = useState(1.0);
  const [musicStyle, setMusicStyle] = useState('card');
  const [musicStyleToast, setMusicStyleToast] = useState(null);
  const [isStickerTapPopped, setIsStickerTapPopped] = useState(false);
  const [isStoryMusicMuted, setIsStoryMusicMuted] = useState(false);

  // Interactive Hand Gestures & Draggable Elements
  const [stickersList, setStickersList] = useState([]); // [{ id, emoji, x, y, scale }]
  const [textPos, setTextPos] = useState({ x: 50, y: 48 });
  const [musicPos, setMusicPos] = useState({ x: 50, y: 22 });
  const [draggingElement, setDraggingElement] = useState(null); // 'text' | 'music' | 'image' | stickerId
  const [selectedElement, setSelectedElement] = useState(null);
  const [isOverTrash, setIsOverTrash] = useState(false);

  // Touch gesture tracking for pinch-to-scale
  const touchStartDistRef = useRef(null);
  const initialPinchScaleRef = useRef(1.0);

  // Status
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Refs
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const previewVideoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const fileInputRef = useRef(null);
  const textInputRef = useRef(null);
  const previewAudioRef = useRef(null);
  const mediaDataUrlRef = useRef(null);
  const dragStartCoordRef = useRef({ x: 0, y: 0, startPos: { x: 50, y: 50 } });

  // Video Sound & Autoplay Management (Starts muted to strictly respect Android WebView autoplay policies)
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [showUnmuteHint, setShowUnmuteHint] = useState(false);

  const toggleVideoMute = useCallback((e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setIsVideoMuted(prev => {
      const next = !prev;
      if (previewVideoRef.current) {
        previewVideoRef.current.muted = next;
        previewVideoRef.current.volume = 1.0;
        if (!next) previewVideoRef.current.play().catch(() => {});
      }
      return next;
    });
    setShowUnmuteHint(false);
  }, []);

  // Instagram-Style Story Music Preview Engine (loops trimmed segment in Adjuster AND while editing Story)
  useEffect(() => {
    if (!selectedSong || isStoryMusicMuted) {
      if (previewAudioRef.current) {
        try {
          previewAudioRef.current.pause();
          previewAudioRef.current.src = '';
          previewAudioRef.current = null;
        } catch (e) {}
      }
      setIsPlayingPreview(false);
      stopGlobalMusicAudio();
      return;
    }

    if (selectedSong.duration && Number(selectedSong.duration) > 0) {
      setSongTotalDuration(Number(selectedSong.duration));
    }

    if (isPlayableAudioUrl(selectedSong.audioUrl)) {
      const audio = new Audio(selectedSong.audioUrl);
      previewAudioRef.current = audio;
      registerGlobalMusicAudio(audio);

      audio.onloadedmetadata = () => {
        const realDur = audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)
          ? Math.floor(audio.duration)
          : (Number(selectedSong.duration) || 180);
        if (realDur > 0) {
          setSongTotalDuration(realDur);
        }
        try {
          const maxAllowed = Math.max(0, realDur - storyDuration);
          const seekTo = Math.min(songStartTime, maxAllowed);
          audio.currentTime = seekTo;
          audio.play().then(() => setIsPlayingPreview(true)).catch(() => setIsPlayingPreview(false));
        } catch (e) {}
      };

      audio.ontimeupdate = () => {
        const maxTime = songStartTime + storyDuration;
        if (audio.currentTime >= maxTime || audio.currentTime < songStartTime) {
          try {
            audio.currentTime = songStartTime;
          } catch (e) {}
        }
      };

      audio.onended = () => {
        try {
          audio.currentTime = songStartTime;
          audio.play().catch(() => {});
        } catch (e) {}
      };

      audio.onerror = () => {
        setIsPlayingPreview(false);
      };

      return () => {
        try {
          audio.pause();
          audio.src = '';
        } catch (e) {}
        previewAudioRef.current = null;
        stopGlobalMusicAudio();
      };
    } else {
      setIsPlayingPreview(true);
    }
  }, [selectedSong?.audioUrl, selectedSong?.songTitle, isStoryMusicMuted, songStartTime, storyDuration]);

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        try {
          previewAudioRef.current.pause();
          previewAudioRef.current.src = '';
          previewAudioRef.current = null;
        } catch (e) {}
      }
      stopGlobalMusicAudio();
    };
  }, []);

  const handleSeekMusic = (newStartTime) => {
    const val = Number(newStartTime);
    setSongStartTime(val);
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.currentTime = val;
        if (previewAudioRef.current.paused) {
          previewAudioRef.current.play().then(() => setIsPlayingPreview(true)).catch(() => {});
        }
      } catch (e) {}
    }
  };

  const togglePreviewAudio = () => {
    setIsStoryMusicMuted(false);
    if (previewAudioRef.current) {
      if (previewAudioRef.current.paused) {
        try {
          previewAudioRef.current.currentTime = songStartTime;
          previewAudioRef.current.play().then(() => setIsPlayingPreview(true)).catch(() => {});
        } catch (e) {}
      } else {
        previewAudioRef.current.pause();
        setIsPlayingPreview(false);
      }
    } else {
      setIsPlayingPreview(prev => !prev);
    }
  };

  const handleWaveformScrub = (e) => {
    const rect = e.currentTarget?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const clientX = e.touches?.[0]?.clientX ?? e.clientX;
    if (typeof clientX !== 'number') return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const maxStart = Math.max(0, songTotalDuration - storyDuration);
    handleSeekMusic(Math.round(ratio * maxStart));
  };

  // Hardware Back Handler
  useBackHandler(() => setShowMusicPicker(false), showMusicPicker);
  useBackHandler(() => setShowMusicAdjuster(false), !showMusicPicker && showMusicAdjuster);
  useBackHandler(() => setActivePanel(null), !showMusicPicker && !showMusicAdjuster && Boolean(activePanel));
  useBackHandler(() => setIsEditingText(false), !showMusicPicker && !showMusicAdjuster && !activePanel && isEditingText);
  useBackHandler(onClose, !showMusicPicker && !showMusicAdjuster && !activePanel && !isEditingText);

  // Camera Teardown
  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      try {
        cameraStreamRef.current.getTracks().forEach(t => t.stop());
      } catch (e) {}
      cameraStreamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  // Camera Launch
  const startCamera = useCallback(async (facing = facingMode) => {
    stopCameraStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setViewMode('canvas');
      return;
    }
    try {
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facing,
            width: { ideal: 720, max: 1280 },
            height: { ideal: 1280, max: 1920 },
            frameRate: { ideal: 30, max: 30 }
          },
          audio: false
        });
      } catch (err1) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false
        });
      }

      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try { await videoRef.current.play(); } catch (e) {}
      }
      setCameraActive(true);
      setViewMode('camera');
    } catch (err) {
      console.warn('Camera failed:', err);
      setViewMode('canvas');
    }
  }, [facingMode, stopCameraStream]);

  // Unified Snap Camera manages the live camera in camera mode (no duplicate stream on mount)
  useEffect(() => {
    return () => {
      stopCameraStream();
      stopGlobalMusicAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flip Camera
  const handleToggleCameraFacing = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    startCamera(next);
  };

  // Capture Photo from Camera
  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 1280;
    const ctx = canvas.getContext('2d');

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setMediaType('image');
    setSelectedMediaFile(null);
    setMediaUrl(dataUrl);
    stopCameraStream();
    setViewMode('media');
    playSound('pop');
  };

  // Select Photo / Video from Device Gallery
  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (file.size > 80 * 1024 * 1024) {
      setError('File size exceeds 80MB limit.');
      return;
    }

    stopCameraStream();
    setError('');
    setIsVideoMuted(true);
    setShowUnmuteHint(true);
    setImagePos({ x: 50, y: 50 });
    setImageZoom(1.0);

    // Reliable video detection across Android WebView and browsers
    const isVidMime = Boolean(file.type && (
      file.type.startsWith('video/') ||
      file.type.includes('video') ||
      file.type.includes('mp4') ||
      file.type.includes('quicktime') ||
      file.type.includes('webm')
    ));
    const isVidExt = Boolean(file.name && file.name.match(/\.(mp4|webm|mov|ogg|m4v|3gp|mkv)($|\?)/i));
    const isVid = isVidMime || isVidExt;

    setMediaType(isVid ? 'video' : 'image');
    setSelectedMediaFile(file);

    try {
      const objectUrl = URL.createObjectURL(file);
      setMediaUrl(objectUrl);
      setViewMode('media');

      if (isVid) {
        // Fallback data URL if Android WebView has issues with object URL stream
        const reader = new FileReader();
        reader.onload = () => {
          mediaDataUrlRef.current = reader.result;
        };
        reader.readAsDataURL(file);
      } else if (!file.type || !file.type.startsWith('image/')) {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = objectUrl;
        probe.onloadedmetadata = () => {
          setMediaType('video');
        };
        probe.onerror = () => {
          setMediaType('image');
        };
      }

      playSound('pop');
    } catch (err) {
      setError('Could not load media preview.');
    }
  };

  // Add Emoji Sticker
  const handleAddEmojiSticker = (emoji) => {
    const newSticker = {
      id: 'st_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      emoji,
      x: 50 + (Math.random() * 12 - 6),
      y: 40 + (Math.random() * 12 - 6),
      scale: 1.3
    };
    setStickersList(prev => [...prev, newSticker]);
    setSelectedElement(newSticker.id);
    setActivePanel(null);
    playSound('pop');
  };

  // Direct Hand Drag & Touch Gesture Handlers
  const handleElementTouchStart = (elementId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedElement(elementId);

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    // Multi-touch pinch check
    if (e.touches && e.touches.length >= 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartDistRef.current = dist;
      if (elementId === 'music') initialPinchScaleRef.current = musicScale;
      else if (elementId === 'text') initialPinchScaleRef.current = textSize;
      else if (elementId === 'image') initialPinchScaleRef.current = imageZoom;
      else if (typeof elementId === 'string' && elementId.startsWith('st_')) {
        const st = stickersList.find(s => s.id === elementId);
        initialPinchScaleRef.current = st ? (st.scale || 1.0) : 1.0;
      }
      setDraggingElement(null);
      return;
    }

    if (elementId === 'image') {
      dragStartCoordRef.current = { x: clientX, y: clientY, startPos: { ...imagePos } };
    } else if (elementId === 'text') {
      dragStartCoordRef.current = { x: clientX, y: clientY, startPos: { ...textPos } };
    } else if (elementId === 'music') {
      dragStartCoordRef.current = { x: clientX, y: clientY, startPos: { ...musicPos } };
    } else if (typeof elementId === 'string' && elementId.startsWith('st_')) {
      const st = stickersList.find(s => s.id === elementId);
      dragStartCoordRef.current = { x: clientX, y: clientY, startPos: { x: st?.x || 50, y: st?.y || 50 } };
    }

    setDraggingElement(elementId);
  };

  const handlePointerMove = (e) => {
    if (!stageRef.current) return;

    // 1. Multi-touch pinch-to-scale (works for Emoji Stickers, Text, Music, Photo/Video)
    if (e.touches && e.touches.length >= 2) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );

      // Lazily initialize touch start distance on the first multi-touch frame
      if (!touchStartDistRef.current || touchStartDistRef.current <= 0) {
        touchStartDistRef.current = currentDist;
        const targetEl = selectedElement || draggingElement;
        if (targetEl === 'music') initialPinchScaleRef.current = musicScale;
        else if (targetEl === 'text') initialPinchScaleRef.current = textSize;
        else if (targetEl === 'image') initialPinchScaleRef.current = imageZoom;
        else if (typeof targetEl === 'string' && targetEl.startsWith('st_')) {
          const st = stickersList.find(s => s.id === targetEl);
          initialPinchScaleRef.current = st ? (st.scale || 1.3) : 1.3;
        } else {
          initialPinchScaleRef.current = imageZoom;
        }
        setDraggingElement(null);
        return;
      }

      const ratio = currentDist / touchStartDistRef.current;
      const target = selectedElement || draggingElement;

      if (target === 'music') {
        const nextScale = Number((initialPinchScaleRef.current * ratio).toFixed(2));
        setMusicScale(Math.min(3.0, Math.max(0.4, nextScale)));
      } else if (target === 'text') {
        const nextScale = Number((initialPinchScaleRef.current * ratio).toFixed(2));
        setTextSize(Math.min(3.5, Math.max(0.6, nextScale)));
      } else if (typeof target === 'string' && target.startsWith('st_')) {
        const nextScale = Number((initialPinchScaleRef.current * ratio).toFixed(2));
        setStickersList(prev => prev.map(s => s.id === target ? { ...s, scale: Math.min(4.0, Math.max(0.4, nextScale)) } : s));
      } else {
        const nextZoom = Number((initialPinchScaleRef.current * ratio).toFixed(2));
        setImageZoom(Math.min(4.0, Math.max(0.35, nextZoom)));
      }
      return;
    } else {
      touchStartDistRef.current = null;
    }

    // 2. Single-finger drag with relative smooth displacement
    if (!draggingElement) return;
    const rect = stageRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const deltaX = ((clientX - dragStartCoordRef.current.x) / rect.width) * 100;
    const deltaY = ((clientY - dragStartCoordRef.current.y) / rect.height) * 100;

    // Trash can detection (bottom center: screenY > 76, screenX between 30 and 70)
    const screenX = Math.round(((clientX - rect.left) / rect.width) * 100);
    const screenY = Math.round(((clientY - rect.top) / rect.height) * 100);
    if (screenY > 76 && screenX >= 30 && screenX <= 70) {
      setIsOverTrash(true);
    } else {
      setIsOverTrash(false);
    }

    const startPos = dragStartCoordRef.current.startPos;
    if (draggingElement === 'text') {
      const x = Math.max(5, Math.min(95, Math.round(startPos.x + deltaX)));
      const y = Math.max(5, Math.min(95, Math.round(startPos.y + deltaY)));
      setTextPos({ x, y });
    } else if (draggingElement === 'music') {
      const x = Math.max(5, Math.min(95, Math.round(startPos.x + deltaX)));
      const y = Math.max(5, Math.min(95, Math.round(startPos.y + deltaY)));
      setMusicPos({ x, y });
    } else if (draggingElement === 'image') {
      // Photo/video repositioning across wide boundaries
      const x = Math.max(-50, Math.min(150, Math.round(startPos.x + deltaX)));
      const y = Math.max(-50, Math.min(150, Math.round(startPos.y + deltaY)));
      setImagePos({ x, y });
    } else if (typeof draggingElement === 'string' && draggingElement.startsWith('st_')) {
      const x = Math.max(5, Math.min(95, Math.round(startPos.x + deltaX)));
      const y = Math.max(5, Math.min(95, Math.round(startPos.y + deltaY)));
      setStickersList(prev => prev.map(s => s.id === draggingElement ? { ...s, x, y } : s));
    }
  };

  const handlePointerUp = () => {
    if (isOverTrash && draggingElement) {
      if (draggingElement === 'text') {
        setCaption('');
      } else if (draggingElement === 'music') {
        setSelectedSong(null);
      } else if (typeof draggingElement === 'string' && draggingElement.startsWith('st_')) {
        setStickersList(prev => prev.filter(s => s.id !== draggingElement));
      } else if (draggingElement === 'image') {
        setMediaUrl('');
        setSelectedMediaFile(null);
        setViewMode('camera');
      }
      playSound('pop');
    }

    setDraggingElement(null);
    setIsOverTrash(false);
    touchStartDistRef.current = null;
  };

  // Submit & Publish Vibe Story
  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (submitting) return;

    if (!caption.trim() && !mediaUrl && !selectedSong && stickersList.length === 0) {
      setError('Please add a photo, video, text or music to publish!');
      return;
    }

    setSubmitting(true);
    setError('');

    let finalMediaUrl = (mediaUrl && (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://'))) ? mediaUrl : '';
    const isVideo = (mediaType === 'video') ||
      Boolean(selectedMediaFile && (selectedMediaFile.type?.startsWith('video/') || selectedMediaFile.type?.includes('video') || selectedMediaFile.name?.match(/\.(mp4|webm|mov|ogg|m4v|3gp|mkv)($|\?)/i))) ||
      Boolean(mediaUrl && (mediaUrl.includes('/video/') || mediaUrl.match(/\.(mp4|webm|mov|ogg|m4v|3gp|mkv)($|\?)/i) || mediaUrl.startsWith('data:video')));

    // Direct Cloudinary Edge Upload (zero load on Render backend!)
    const payloadToUpload = selectedMediaFile || mediaUrl;
    if (payloadToUpload) {
      try {
        const cdnUrl = await uploadMediaDirect(payloadToUpload, 'pulsechat_vibes', token, isVideo);
        if (cdnUrl && (cdnUrl.startsWith('http://') || cdnUrl.startsWith('https://') || cdnUrl.startsWith('data:'))) {
          finalMediaUrl = cdnUrl;
        }
      } catch (err) {
        console.warn('Direct media upload fallback error:', err);
      }
    }

    // Client-side fallback compression if cloud upload failed or was offline
    if (!finalMediaUrl && selectedMediaFile) {
      try {
        if (!isVideo) {
          finalMediaUrl = await compressImageOnDevice(selectedMediaFile, 1280, 0.82);
        }
      } catch (compErr) {
        console.warn('Fallback local compression error:', compErr);
      }
    }

    // STRICT GUARD: Local blob: URLs must NEVER be saved to server database
    if (finalMediaUrl && finalMediaUrl.startsWith('blob:')) {
      finalMediaUrl = '';
    }

    if ((selectedMediaFile || (mediaUrl && (mediaUrl.startsWith('blob:') || mediaUrl.startsWith('data:')))) && !finalMediaUrl) {
      setError(isVideo ? 'Video upload failed. Please check your internet connection and try again.' : 'Photo upload failed. Please try again.');
      setSubmitting(false);
      return;
    }

    const calculatedMediaType = isVideo ? 'video' : 'image';
    const vibeId = 'vibe_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);

    const createdVibe = {
      id: vibeId,
      userId: user?.id || user?._id || 'local_user',
      username: user?.username || 'you',
      displayName: user?.displayName || user?.username || 'You',
      avatar: user?.avatar,
      caption: caption.trim(),
      mediaUrl: finalMediaUrl || null,
      mediaType: calculatedMediaType,
      textBgStyle,
      textColor,
      soundtrack: selectedSong ? 'music_track' : (isVideo ? 'original' : 'none'),
      songTitle: selectedSong ? selectedSong.songTitle : '',
      artistName: selectedSong ? selectedSong.artistName : '',
      albumArt: selectedSong ? selectedSong.albumArt : '',
      audioUrl: selectedSong ? selectedSong.audioUrl : '',
      youtubeId: selectedSong ? selectedSong.youtubeId : '',
      songStartTime: selectedSong ? (songStartTime || 0) : 0,
      storyDuration: Number(storyDuration) || 15,
      bgGradient: selectedGradient,
      textStyle3D,
      textFont,
      animatedBg,
      textPos,
      musicPos,
      musicScale: Number(musicScale) || 1.0,
      musicStyle: musicStyle || 'pill',
      imagePos: { x: imagePos.x, y: imagePos.y },
      imageFit: 'cover',
      imageZoom,
      imageOpacity: Number(imageOpacity) || 1.0,
      imageFilter,
      textSize,
      textAlign,
      selectedStickers: stickersList.map(s => s.emoji),
      stickersData: stickersList,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      views: [],
      sparksEarned: 0
    };

    const effectiveToken = token || (typeof window !== 'undefined' ? localStorage.getItem('pulsechat_token') : '');
    if (effectiveToken) {
      try {
        await fetch(`${BACKEND_URL}/api/vibes/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${effectiveToken}`
          },
          body: JSON.stringify(createdVibe)
        });
      } catch (err) {
        console.warn('Server vibe post error:', err);
      }
    }

    // Save to local cache
    try {
      const rawLocal = localStorage.getItem('pulsechat_local_vibes');
      const localList = rawLocal ? JSON.parse(rawLocal) : [];
      localList.unshift(createdVibe);
      localStorage.setItem('pulsechat_local_vibes', JSON.stringify(localList));
    } catch (e) {}

    window.dispatchEvent(new CustomEvent('pulsechat_vibes_updated'));
    window.dispatchEvent(new CustomEvent('pulsechat_navigate_home'));
    setSubmitting(false);
    stopCameraStream();
    if (onCreated) onCreated();
    onClose();
  };

  const hasContent = Boolean(caption.trim() || mediaUrl || selectedSong || stickersList.length > 0);

  return (
    <div
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseUp={handlePointerUp}
      onTouchStart={(e) => {
        if (e.touches && e.touches.length >= 2) {
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          touchStartDistRef.current = dist;
          const targetEl = selectedElement || draggingElement;
          if (targetEl === 'music') initialPinchScaleRef.current = musicScale;
          else if (targetEl === 'text') initialPinchScaleRef.current = textSize;
          else if (targetEl === 'image') initialPinchScaleRef.current = imageZoom;
          else if (typeof targetEl === 'string' && targetEl.startsWith('st_')) {
            const st = stickersList.find(s => s.id === targetEl);
            initialPinchScaleRef.current = st ? (st.scale || 1.3) : 1.3;
          } else {
            initialPinchScaleRef.current = imageZoom;
          }
        }
      }}
      onTouchMove={handlePointerMove}
      onTouchEnd={handlePointerUp}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 1400,
        background: '#000000',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        userSelect: 'none',
        WebkitUserSelect: 'none'
      }}
    >
      {error && (
        <div
          onClick={() => setError('')}
          style={{
            position: 'absolute',
            top: '70px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(239, 68, 68, 0.94)',
            color: '#ffffff',
            padding: '9px 18px',
            borderRadius: '24px',
            fontSize: '0.84rem',
            fontWeight: 700,
            zIndex: 9999,
            boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backdropFilter: 'blur(10px)',
            maxWidth: '90%',
            textAlign: 'center',
            cursor: 'pointer'
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
          <X size={14} style={{ opacity: 0.8, marginLeft: '4px', flexShrink: 0 }} />
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onClick={(e) => { e.target.value = null; }}
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      {/* =========================================================================
          BACKGROUND / MEDIA / CAMERA SURFACE (Full Screen Edge-to-Edge)
      ========================================================================= */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: selectedGradient,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
        onClick={() => {
          if (!caption.trim() && !isEditingText) {
            setIsEditingText(true);
            setTimeout(() => textInputRef.current?.focus(), 50);
          }
        }}
      >
        {/* Live Camera View is handled seamlessly by SnapCameraModal (mode="vibe") */}

        {/* Uploaded Media View (Photo or Video with sound and full touch drag + pinch zoom) */}
        {viewMode === 'media' && mediaUrl && (
          <div
            onMouseDown={(e) => handleElementTouchStart('image', e)}
            onTouchStart={(e) => handleElementTouchStart('image', e)}
            style={{
              position: 'absolute',
              left: `${imagePos.x}%`,
              top: `${imagePos.y}%`,
              transform: `translate(-50%, -50%) scale(${imageZoom})`,
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'grab',
              touchAction: 'none',
              zIndex: 10,
              filter: IMAGE_FILTERS.find(f => f.id === imageFilter)?.css || 'none',
              opacity: imageOpacity,
              transition: 'opacity 0.15s ease'
            }}
          >
            {mediaType === 'video' ? (
              <video
                ref={(el) => {
                  previewVideoRef.current = el;
                  if (el) {
                    el.defaultMuted = isVideoMuted;
                    el.muted = isVideoMuted;
                    el.playsInline = true;
                    const p = el.play();
                    if (p !== undefined) {
                      p.catch(() => {
                        el.muted = true;
                        setIsVideoMuted(true);
                        el.play().catch(() => {});
                      });
                    }
                  }
                }}
                key={`preview_vid_${mediaUrl}`}
                src={mediaUrl}
                autoPlay
                loop
                playsInline
                webkit-playsinline="true"
                preload="auto"
                muted={isVideoMuted}
                onError={(e) => {
                  console.warn('Video failed to load via object URL, switching to fallback data URL', e);
                  if (mediaDataUrlRef.current && e.target.src !== mediaDataUrlRef.current) {
                    e.target.src = mediaDataUrlRef.current;
                    e.target.play().catch(() => {});
                  }
                }}
                onLoadedMetadata={(e) => {
                  const vid = e.target;
                  vid.muted = isVideoMuted;
                  vid.volume = 1.0;
                  const p = vid.play();
                  if (p !== undefined) {
                    p.catch(() => {
                      vid.muted = true;
                      setIsVideoMuted(true);
                      setShowUnmuteHint(true);
                      vid.play().catch(() => {});
                    });
                  }
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  pointerEvents: 'none'
                }}
              />
            ) : (
              <img
                src={mediaUrl}
                alt=""
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  pointerEvents: 'none'
                }}
              />
            )}
          </div>
        )}

        {/* Animated Wallpaper if selected */}
        {animatedBg !== 'none' && <ChatLiveWallpaper wallpaperId={animatedBg} />}
      </div>

      {/* =========================================================================
          TOP ROW (Exact Layout Matching Screenshot 1)
          - Left: [X] Close/Discard, Camera Switch
          - Right: [Aa] Text, [🎵] Music, [🎨] Palette, [✨] Filters, [😊] Stickers
      ========================================================================= */}
      <div
        style={{
          position: 'absolute',
          top: 'max(16px, env(safe-area-inset-top))',
          left: '16px',
          right: '16px',
          zIndex: 60,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: isEditingText ? 'none' : 'auto',
          opacity: isEditingText ? 0 : 1,
          transition: 'opacity 0.2s ease'
        }}
      >
        {/* Left Side: Close and Flip Camera (Removed duplicate top gallery button) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <VibeTopCircleButton
            onClick={onClose}
            size={40}
            title="Close"
          >
            <X size={20} />
          </VibeTopCircleButton>

          {viewMode === 'camera' && (
            <VibeTopCircleButton
              onClick={handleToggleCameraFacing}
              size={40}
              title="Flip Camera"
            >
              <SwitchCamera size={19} />
            </VibeTopCircleButton>
          )}
        </div>

        {/* Right Side: Circular Tools Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Sound / Volume Mute Toggle (Shown when a video is loaded, identical to Instagram Stories) */}
          {viewMode === 'media' && mediaType === 'video' && (
            <VibeTopCircleButton
              onClick={toggleVideoMute}
              size={38}
              isActive={!isVideoMuted}
              activeBg="rgba(16, 185, 129, 0.45)"
              activeBorder="1.5px solid #34d399"
              activeShadow="0 0 12px rgba(16, 185, 129, 0.5)"
              defaultBg="rgba(239, 68, 68, 0.45)"
              defaultBorder="1.5px solid #f87171"
              title={isVideoMuted ? 'Unmute Story Video' : 'Mute Story Video'}
            >
              {isVideoMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </VibeTopCircleButton>
          )}

          {/* Aa (Text) */}
          <VibeTopCircleButton
            onClick={() => {
              setIsEditingText(true);
              setTimeout(() => textInputRef.current?.focus(), 50);
            }}
            size={38}
            isActive={Boolean(caption)}
            activeBg="rgba(99, 102, 241, 0.45)"
            activeBorder="1.5px solid #818cf8"
            title="Add Text"
            style={{ fontWeight: 800, fontSize: '1rem' }}
          >
            Aa
          </VibeTopCircleButton>

          {/* Story Music Mute / Unmute Toggle when song is attached */}
          {selectedSong && (
            <VibeTopCircleButton
              onClick={() => setIsStoryMusicMuted(prev => !prev)}
              size={38}
              isActive={!isStoryMusicMuted}
              activeBg="rgba(16, 185, 129, 0.38)"
              activeBorder="1.5px solid #34d399"
              defaultBg="rgba(239, 68, 68, 0.4)"
              defaultBorder="1.5px solid #f87171"
              title={isStoryMusicMuted ? 'Unmute Story Music' : 'Mute Story Music'}
            >
              {isStoryMusicMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </VibeTopCircleButton>
          )}

          {/* 🎵 (Music) */}
          <VibeTopCircleButton
            onClick={() => {
              if (selectedSong) {
                setShowMusicAdjuster(true);
              } else {
                setShowMusicPicker(true);
              }
            }}
            size={38}
            isActive={Boolean(selectedSong)}
            activeBg="rgba(16, 185, 129, 0.45)"
            activeBorder="1.5px solid #34d399"
            title={selectedSong ? "Adjust / Trim Music" : "Add Music"}
          >
            <Music size={18} />
          </VibeTopCircleButton>

          {/* 🎨 (Palette / Gradients) */}
          <VibeTopCircleButton
            onClick={() => setActivePanel(activePanel === 'bg_color' ? null : 'bg_color')}
            size={38}
            isActive={activePanel === 'bg_color'}
            activeBg="rgba(249, 115, 22, 0.45)"
            activeBorder="1.5px solid #fb923c"
            title="Colors & Gradients"
          >
            <Palette size={18} />
          </VibeTopCircleButton>

          {/* ✨ (Filters / Effects) */}
          <VibeTopCircleButton
            onClick={() => setActivePanel(activePanel === 'filters' ? null : 'filters')}
            size={38}
            isActive={imageFilter !== 'none' || activePanel === 'filters'}
            activeBg="linear-gradient(135deg, #6366f1, #8b5cf6)"
            activeBorder="2px solid #c084fc"
            activeShadow="0 0 16px rgba(139, 92, 246, 0.65)"
            title="Filters & Effects"
          >
            <Sparkles size={18} />
          </VibeTopCircleButton>

          {/* 😊 (Stickers / Emojis) */}
          <VibeTopCircleButton
            onClick={() => setActivePanel(activePanel === 'stickers' ? null : 'stickers')}
            size={38}
            isActive={activePanel === 'stickers'}
            activeBg="rgba(245, 158, 11, 0.45)"
            activeBorder="1.5px solid #fbbf24"
            title="Add Stickers"
          >
            <Smile size={18} />
          </VibeTopCircleButton>

          {/* 🌌 (3D Live Animated Wallpaper & Opacity) */}
          <VibeTopCircleButton
            onClick={() => setActivePanel(activePanel === 'live_bg' ? null : 'live_bg')}
            size={38}
            isActive={animatedBg !== 'none' || activePanel === 'live_bg'}
            activeBg="linear-gradient(135deg, #06b6d4, #3b82f6)"
            activeBorder="2px solid #38bdf8"
            activeShadow="0 0 16px rgba(56, 189, 248, 0.65)"
            title="3D Live Animated Wallpaper & Opacity"
          >
            <Layers size={18} />
          </VibeTopCircleButton>
        </div>
      </div>

      {/* =========================================================================
          INTERACTIVE ON-SCREEN ELEMENTS (Hand Dragged & Pinched)
      ========================================================================= */}

      {/* 1. Main Text (Draggable formatted text - rendered ONLY when caption has text, zero placeholder) */}
      {!isEditingText && caption.trim() && (
        <div
          onMouseDown={(e) => handleElementTouchStart('text', e)}
          onTouchStart={(e) => handleElementTouchStart('text', e)}
          onClick={(e) => {
            e.stopPropagation();
            setIsEditingText(true);
            setTimeout(() => textInputRef.current?.focus(), 50);
          }}
          style={{
            position: 'absolute',
            left: `${textPos.x}%`,
            top: `${textPos.y}%`,
            transform: 'translate(-50%, -50%)',
            zIndex: 45,
            cursor: 'grab',
            touchAction: 'none',
            maxWidth: '85vw',
            textAlign
          }}
        >
          {textStyle3D && textStyle3D !== 'none' ? (
            <div className={`animated-3d-stage ${textStyle3D}`} style={{ position: 'relative', zIndex: 4, maxWidth: '100%' }}>
              <div
                className="animated-3d-card"
                style={{
                  padding: textBgStyle === 'box' ? '10px 18px' : '4px',
                  background: textBgStyle === 'box' ? 'rgba(0, 0, 0, 0.65)' : 'transparent',
                  backdropFilter: textBgStyle === 'box' ? 'blur(10px)' : 'none',
                  borderRadius: '16px',
                  border: textBgStyle === 'box' ? '1px solid rgba(255, 255, 255, 0.18)' : 'none'
                }}
              >
                <span
                  className="text-3d-content"
                  style={{
                    fontSize: `${textSize}rem`,
                    fontFamily: currentFontCfg.css,
                    fontWeight: currentFontCfg.weight,
                    fontStyle: currentFontCfg.style,
                    textAlign,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    display: 'inline-block'
                  }}
                >
                  {caption}
                </span>
                <div className="text-3d-shadow" />
              </div>
            </div>
          ) : (
            <div
              style={{
                fontSize: `${textSize}rem`,
                fontFamily: currentFontCfg.css,
                fontWeight: currentFontCfg.weight,
                fontStyle: currentFontCfg.style,
                color: textColor,
                lineHeight: 1.35,
                whiteSpace: 'pre-wrap',
                background: textBgStyle === 'box' ? 'rgba(0, 0, 0, 0.65)' : 'transparent',
                backdropFilter: textBgStyle === 'box' ? 'blur(10px)' : 'none',
                padding: textBgStyle === 'box' ? '10px 18px' : '4px 8px',
                borderRadius: '16px',
                textShadow: '0 2px 14px rgba(0, 0, 0, 0.85)',
                wordBreak: 'break-word',
                border: textBgStyle === 'box' ? '1px solid rgba(255, 255, 255, 0.18)' : 'none'
              }}
            >
              {caption}
            </div>
          )}
        </div>
      )}

      {/* Floating Unmute Hint if autoplay blocked audio */}
      {viewMode === 'media' && mediaType === 'video' && isVideoMuted && showUnmuteHint && (
        <div
          onClick={toggleVideoMute}
          style={{
            position: 'absolute',
            bottom: '100px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 65,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            color: '#ffffff',
            padding: '7px 16px',
            borderRadius: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.82rem',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)'
          }}
        >
          <VolumeX size={15} color="#f87171" />
          <span>Tap for sound 🔊</span>
        </div>
      )}

      {/* 2. Draggable Instagram Interactive Music Sticker */}
      {selectedSong && !isEditingText && (
        <div
          onMouseDown={(e) => handleElementTouchStart('music', e)}
          onTouchStart={(e) => handleElementTouchStart('music', e)}
          onClick={(e) => {
            e.stopPropagation();
            const styles = ['card', 'pill', 'vinyl', 'square', 'banner'];
            const nextIdx = (styles.indexOf(musicStyle) + 1) % styles.length;
            const next = styles[nextIdx];
            setMusicStyle(next);
            setIsStickerTapPopped(true);
            setTimeout(() => setIsStickerTapPopped(false), 220);
            try { playSound('pop'); } catch (_) {}
            const labels = {
              card: '🎵 Classic Glass Card',
              pill: '💊 Compact Pill',
              vinyl: '💿 Spinning Vinyl Record',
              square: '🖼️ Album Cover Poster',
              banner: '⚡ Neon Gradient Banner'
            };
            setMusicStyleToast(labels[next] || next);
            setTimeout(() => setMusicStyleToast(null), 1400);
          }}
          style={{
            position: 'absolute',
            left: `${musicPos.x}%`,
            top: `${musicPos.y}%`,
            transform: `translate(-50%, -50%) scale(${musicScale}) ${isStickerTapPopped ? 'scale(0.92)' : 'scale(1)'}`,
            transition: 'transform 0.15s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
            zIndex: 45,
            cursor: 'grab',
            touchAction: 'none'
          }}
        >
          {/* Micro-hint tooltip shown when tapped to cycle style */}
          {musicStyleToast && (
            <div
              style={{
                position: 'absolute',
                top: '-32px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'rgba(0, 0, 0, 0.88)',
                backdropFilter: 'blur(10px)',
                color: '#ffffff',
                padding: '3px 10px',
                borderRadius: '12px',
                fontSize: '0.68rem',
                fontWeight: 800,
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
                boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
                border: '1px solid rgba(255,255,255,0.25)',
                animation: 'pulseFadeIn 0.15s ease'
              }}
            >
              {musicStyleToast}
            </div>
          )}

          <InstagramMusicSticker
            songTitle={selectedSong.songTitle}
            artistName={selectedSong.artistName}
            albumArt={selectedSong.albumArt || selectedSong.image}
            styleType={musicStyle}
            isPlaying={true}
            isEditable={true}
            onTrimClick={() => setShowMusicAdjuster(true)}
          />
        </div>
      )}

      {/* 3. Draggable Emojis / Stickers */}
      {!isEditingText && stickersList.map((st) => (
        <div
          key={st.id}
          onMouseDown={(e) => handleElementTouchStart(st.id, e)}
          onTouchStart={(e) => handleElementTouchStart(st.id, e)}
          style={{
            position: 'absolute',
            left: `${st.x}%`,
            top: `${st.y}%`,
            transform: `translate(-50%, -50%) scale(${st.scale || 1.3})`,
            fontSize: '2.8rem',
            zIndex: 45,
            cursor: 'grab',
            touchAction: 'none',
            filter: 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.6))'
          }}
        >
          {st.emoji}
        </div>
      ))}

      {/* =========================================================================
          FULL-SCREEN TEXT EDITING OVERLAY (Direct On-Screen Keyboard Mode)
      ========================================================================= */}
      {isEditingText && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 80,
            background: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(20px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '24px 20px'
          }}
          onClick={() => setIsEditingText(false)}
        >
          {/* Top Options Bar */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {/* Box highlight toggle */}
              <button
                type="button"
                onClick={() => setTextBgStyle(textBgStyle === 'box' ? 'none' : 'box')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '16px',
                  background: textBgStyle === 'box' ? '#ffffff' : 'rgba(255, 255, 255, 0.15)',
                  color: textBgStyle === 'box' ? '#000000' : '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                Highlight
              </button>

              {/* Alignment cycle button */}
              <button
                type="button"
                onClick={() => setTextAlign(prev => prev === 'center' ? 'left' : prev === 'left' ? 'right' : 'center')}
                style={{
                  padding: '6px 12px',
                  borderRadius: '16px',
                  background: 'rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  textTransform: 'capitalize'
                }}
                title="Cycle Text Alignment"
              >
                {textAlign}
              </button>
            </div>

            {/* Done button */}
            <button
              type="button"
              onClick={() => setIsEditingText(false)}
              style={{
                padding: '8px 20px',
                borderRadius: '20px',
                background: '#ffffff',
                color: '#000000',
                border: 'none',
                fontWeight: 900,
                fontSize: '0.92rem',
                cursor: 'pointer'
              }}
            >
              Done
            </button>
          </div>

          {/* Center Text Area */}
          <textarea
            ref={textInputRef}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="Type your vibe..."
            rows={4}
            style={{
              width: '90%',
              maxWidth: '380px',
              background: textBgStyle === 'box' ? 'rgba(0, 0, 0, 0.7)' : 'transparent',
              border: 'none',
              outline: 'none',
              color: textColor,
              fontSize: '1.6rem',
              fontFamily: currentFontCfg.css,
              fontWeight: currentFontCfg.weight,
              fontStyle: currentFontCfg.style,
              textAlign,
              lineHeight: 1.35,
              resize: 'none',
              padding: textBgStyle === 'box' ? '12px 18px' : '4px',
              borderRadius: '18px'
            }}
          />

          {/* Live 3D Text Preview if 3D style is selected */}
          {textStyle3D && textStyle3D !== 'none' && caption.trim() && (
            <div
              className={`animated-3d-stage ${textStyle3D}`}
              style={{
                margin: '8px 0',
                pointerEvents: 'none',
                maxWidth: '90%'
              }}
            >
              <div
                className="animated-3d-card"
                style={{
                  padding: textBgStyle === 'box' ? '8px 16px' : '4px',
                  background: textBgStyle === 'box' ? 'rgba(0, 0, 0, 0.65)' : 'transparent',
                  backdropFilter: textBgStyle === 'box' ? 'blur(10px)' : 'none',
                  borderRadius: '14px',
                  border: textBgStyle === 'box' ? '1px solid rgba(255, 255, 255, 0.18)' : 'none'
                }}
              >
                <span
                  className="text-3d-content"
                  style={{
                    fontSize: '1.6rem',
                    fontFamily: currentFontCfg.css,
                    fontWeight: currentFontCfg.weight,
                    fontStyle: currentFontCfg.style,
                    textAlign,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    display: 'inline-block'
                  }}
                >
                  {caption}
                </span>
                <div className="text-3d-shadow" />
              </div>
            </div>
          )}

          {/* Bottom 3D Typography, Fonts & Colors Selector */}
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Instagram-style Font Selector Pills */}
            <div style={{ display: 'flex', gap: '7px', overflowX: 'auto', scrollbarWidth: 'none', padding: '2px' }}>
              {STORY_FONTS.map((f) => {
                const activeFont = textFont === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTextFont(f.id)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '14px',
                      background: activeFont ? '#ffffff' : 'rgba(255, 255, 255, 0.12)',
                      border: activeFont ? '1.5px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.16)',
                      color: activeFont ? '#000000' : '#ffffff',
                      fontSize: '0.78rem',
                      fontFamily: f.css,
                      fontWeight: f.weight,
                      fontStyle: f.style,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer'
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            {/* 3D Typography styles */}
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', scrollbarWidth: 'none', padding: '6px 2px' }}>
              {TEXT_STYLES_3D.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTextStyle3D(t.id)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '16px',
                    background: textStyle3D === t.id ? 'linear-gradient(135deg, #6366f1, #a855f7)' : 'rgba(255, 255, 255, 0.12)',
                    border: textStyle3D === t.id ? '1.5px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.15)',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    boxShadow: textStyle3D === t.id ? '0 0 14px rgba(168, 85, 247, 0.65)' : 'none'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Color circles */}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              {['#ffffff', '#f59e0b', '#ec4899', '#10b981', '#3b82f6', '#ef4444', '#a855f7'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTextColor(c)}
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    background: c,
                    border: textColor === c ? '2.5px solid #ffffff' : '1px solid rgba(0, 0, 0, 0.4)',
                    boxShadow: textColor === c ? '0 0 10px rgba(255, 255, 255, 0.8)' : 'none',
                    cursor: 'pointer'
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TRASH BIN (Instagram Drop to Delete)
      ========================================================================= */}
      {draggingElement && (
        <div
          style={{
            position: 'absolute',
            bottom: '90px',
            left: '50%',
            transform: `translateX(-50%) scale(${isOverTrash ? 1.25 : 1})`,
            zIndex: 70,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
            transition: 'transform 0.15s ease',
            pointerEvents: 'none'
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              background: isOverTrash ? '#ef4444' : 'rgba(0, 0, 0, 0.65)',
              backdropFilter: 'blur(12px)',
              border: isOverTrash ? '2px solid #fecaca' : '1.5px solid rgba(255, 255, 255, 0.3)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: isOverTrash ? '0 0 24px rgba(239, 68, 68, 0.8)' : '0 4px 16px rgba(0, 0, 0, 0.5)'
            }}
          >
            <Trash2 size={22} />
          </div>
          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#ffffff', textShadow: '0 2px 6px rgba(0,0,0,0.8)' }}>
            Drag here to delete
          </span>
        </div>
      )}

      {/* =========================================================================
          FLOATING TOOL DRAWERS (Filters, Palette, Stickers)
      ========================================================================= */}
      {activePanel === 'filters' && (
        <div
          style={{
            position: 'absolute',
            top: '80px',
            left: '16px',
            right: '16px',
            zIndex: 65,
            background: 'rgba(10, 10, 15, 0.88)',
            backdropFilter: 'blur(20px)',
            borderRadius: '20px',
            padding: '12px 16px',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            display: 'flex',
            gap: '10px',
            overflowX: 'auto',
            scrollbarWidth: 'none'
          }}
        >
          {IMAGE_FILTERS.map((f) => (
            <VibeFilterPill
              key={f.id}
              filter={f}
              isSelected={imageFilter === f.id}
              onSelect={setImageFilter}
            />
          ))}
        </div>
      )}

      {/* 🌌 3D Live Animated Background & Opacity Drawer */}
      {activePanel === 'live_bg' && (
        <div
          style={{
            position: 'absolute',
            top: '80px',
            left: '16px',
            right: '16px',
            zIndex: 65,
            background: 'rgba(10, 10, 15, 0.92)',
            backdropFilter: 'blur(24px)',
            borderRadius: '22px',
            padding: '16px',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: '0 16px 36px rgba(0,0,0,0.6)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.86rem', fontWeight: 800, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Layers size={16} /> 3D Live Animated Background
            </span>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Wallpapers Horizontal Selector */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: '4px' }}>
            {LIVE_WALLPAPERS.map((w) => (
              <VibeWallpaperPill
                key={w.id}
                wallpaper={w}
                isSelected={animatedBg === w.id}
                onSelect={(id) => {
                  setAnimatedBg(id);
                  if (viewMode === 'camera') {
                    stopCameraStream();
                    setViewMode('canvas');
                  }
                }}
              />
            ))}
          </div>

          {/* Photo / Video Opacity Slider (Lets 3D live background shine through) */}
          <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.12)', paddingTop: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#cbd5e1' }}>Photo / Video Transparency</span>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#38bdf8' }}>{Math.round(imageOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.15"
              max="1.0"
              step="0.05"
              value={imageOpacity}
              onChange={(e) => setImageOpacity(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
              Opacity kam karke photo/video ke peeche se 3D animated live wallpaper floating dekhein!
            </div>
          </div>
        </div>
      )}

      {activePanel === 'bg_color' && (
        <div
          style={{
            position: 'absolute',
            top: '80px',
            left: '16px',
            right: '16px',
            zIndex: 65,
            background: 'rgba(10, 10, 15, 0.88)',
            backdropFilter: 'blur(20px)',
            borderRadius: '20px',
            padding: '12px 16px',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            display: 'flex',
            gap: '10px',
            overflowX: 'auto',
            scrollbarWidth: 'none'
          }}
        >
          {GRADIENTS.map((g) => (
            <VibeGradientSwatch
              key={g.id}
              gradient={g}
              isSelected={selectedGradient === g.value}
              onSelect={(val) => {
                setSelectedGradient(val);
                if (viewMode === 'camera') {
                  stopCameraStream();
                  setViewMode('canvas');
                }
              }}
            />
          ))}
        </div>
      )}

      {activePanel === 'stickers' && (
        <div
          style={{
            position: 'absolute',
            bottom: '100px',
            left: '16px',
            right: '16px',
            maxHeight: '260px',
            zIndex: 65,
            background: 'rgba(10, 10, 15, 0.92)',
            backdropFilter: 'blur(24px)',
            borderRadius: '22px',
            padding: '14px',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff' }}>✨ Tap emoji to stick</span>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
            >
              <X size={18} />
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: '8px',
              overflowY: 'auto',
              maxHeight: '190px'
            }}
          >
            {ALL_EMOJIS.slice(0, 42).map((emoji, idx) => (
              <VibeStickerEmojiItem
                key={idx}
                emoji={emoji}
                onSelect={handleAddEmojiSticker}
              />
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          BOTTOM BAR (Exact Match to Screenshot 1)
          - Left: Cancel Pill Button
          - Right: Glowing Instagram "Your Vibe ⚡ ▷" Pill Button with Avatar
      ========================================================================= */}
      <div
        style={{
          position: 'absolute',
          bottom: 'max(24px, env(safe-area-inset-bottom))',
          left: '20px',
          right: '20px',
          zIndex: 60,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: isEditingText ? 'none' : 'auto',
          opacity: isEditingText ? 0 : 1,
          transition: 'opacity 0.2s ease'
        }}
      >
        {/* If Camera is active and no media captured yet, show camera shutter in center */}
        {viewMode === 'camera' && !mediaUrl ? (
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            {/* Gallery icon */}
            <VibeTopCircleButton
              onClick={() => fileInputRef.current?.click()}
              size={46}
              title="Gallery"
              defaultBorder="1px solid rgba(255, 255, 255, 0.2)"
            >
              <ImageIcon size={22} />
            </VibeTopCircleButton>

            {/* Instagram Shutter Button */}
            <VibeShutterButton onCapture={handleCapturePhoto} />

            {/* Flip Camera */}
            <VibeTopCircleButton
              onClick={handleToggleCameraFacing}
              size={46}
              title="Flip Camera"
              defaultBorder="1px solid rgba(255, 255, 255, 0.2)"
            >
              <SwitchCamera size={22} />
            </VibeTopCircleButton>
          </div>
        ) : (
          /* Normal State (Matching Screenshot 1): Cancel on left, Your Vibe ⚡ on right */
          <>
            {/* Left: Button Group (Cancel + Gallery) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <VibeCancelButton
                onCancel={() => {
                  if (mediaUrl || caption) {
                    setMediaUrl('');
                    setSelectedMediaFile(null);
                    setCaption('');
                    setStickersList([]);
                    setSelectedSong(null);
                    setViewMode('camera');
                  } else {
                    onClose();
                  }
                }}
              />

              <VibeTopCircleButton
                onClick={() => fileInputRef.current?.click()}
                size={44}
                defaultBg="rgba(255, 255, 255, 0.18)"
                defaultBorder="1px solid rgba(255, 255, 255, 0.25)"
                title="Choose from Gallery"
              >
                <ImageIcon size={20} />
              </VibeTopCircleButton>
            </div>

            {/* Right: Instagram Story Pill ("Your Vibe ⚡ ▷") */}
            <VibeSendButton
              onSubmit={handleSubmit}
              submitting={submitting}
              user={user}
            />
          </>
        )}
      </div>

      {/* Music Picker Modal */}
      <React.Suspense fallback={<ModalLoadingFallback />}><MusicPickerModal
        isOpen={showMusicPicker}
        onClose={() => setShowMusicPicker(false)}
        onSelectSong={(song) => {
          setSelectedSong(song);
          setShowMusicPicker(false);
          setIsStoryMusicMuted(false);
          setSongStartTime(0);
          setShowMusicAdjuster(true);
          playSound('pop');
        }}
        selectedSong={selectedSong}
      /></React.Suspense>

      {/* =========================================================================
          INSTAGRAM-STYLE MUSIC ADJUSTER & TRIMMER BOTTOM SHEET
      ========================================================================= */}
      {showMusicAdjuster && selectedSong && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(14px)',
            zIndex: 1100,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            animation: 'pulseFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
          onClick={() => setShowMusicAdjuster(false)}
        >
          {/* YouTube Audio Preview Fallback (when no direct audioUrl) */}
          {!selectedSong.audioUrl && selectedSong.youtubeId && (
            <iframe
              key={`adj_yt_${selectedSong.youtubeId}_${songStartTime}_${isPlayingPreview}`}
              src={`https://www.youtube-nocookie.com/embed/${selectedSong.youtubeId}?autoplay=${isPlayingPreview ? 1 : 0}&enablejsapi=1&start=${Math.floor(songStartTime)}`}
              allow="autoplay; encrypted-media; fullscreen"
              style={{ position: 'absolute', width: '1px', height: '1px', opacity: 0, pointerEvents: 'none' }}
            />
          )}

          <div
            style={{
              width: '100%',
              maxWidth: '520px',
              margin: '0 auto',
              background: 'linear-gradient(180deg, rgba(28, 28, 35, 0.98) 0%, rgba(15, 15, 20, 1) 100%)',
              borderTop: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '26px 26px 0 0',
              padding: '16px 20px max(24px, env(safe-area-inset-bottom, 24px)) 20px',
              boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.8)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              animation: 'pulseSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Sheet Handle */}
            <div style={{ width: '38px', height: '4px', background: 'rgba(255, 255, 255, 0.3)', borderRadius: '2px', alignSelf: 'center' }} />

            {/* Header: Remove / Title / Done */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedSong(null);
                  setSongStartTime(0);
                  setShowMusicAdjuster(false);
                  playSound('pop');
                }}
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#ef4444',
                  borderRadius: '16px',
                  padding: '6px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={14} /> Remove
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#ffffff', fontWeight: 800, fontSize: '0.95rem' }}>
                <Music size={16} color="#10b981" />
                <span>Adjust Music</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowMusicAdjuster(false);
                  playSound('pop');
                }}
                style={{
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  border: 'none',
                  color: '#ffffff',
                  borderRadius: '16px',
                  padding: '6px 16px',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                  boxShadow: '0 2px 10px rgba(16, 185, 129, 0.4)'
                }}
              >
                <Check size={15} /> Done
              </button>
            </div>

            {/* Song Meta Card */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                background: 'rgba(255, 255, 255, 0.05)',
                padding: '10px 14px',
                borderRadius: '16px',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}
            >
              <img
                src={selectedSong.albumArt || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(selectedSong.songTitle)}`}
                alt=""
                style={{ width: '44px', height: '44px', borderRadius: '10px', objectFit: 'cover' }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedSong.songTitle}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedSong.artistName || 'Artist'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowMusicAdjuster(false);
                  setShowMusicPicker(true);
                }}
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '5px 10px',
                  borderRadius: '10px',
                  cursor: 'pointer'
                }}
              >
                Change
              </button>
            </div>

            {/* Sticker Display Style Pills (Instagram Style) */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'rgba(255, 255, 255, 0.7)' }}>
                  Sticker Style
                </span>
              </div>
              <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', scrollbarWidth: 'none' }}>
                {[
                  { id: 'card', label: '🎵 Card' },
                  { id: 'pill', label: '💊 Pill' },
                  { id: 'vinyl', label: '💿 Vinyl' },
                  { id: 'square', label: '🖼️ Cover' },
                  { id: 'banner', label: '⚡ Banner' }
                ].map(st => {
                  const isActiveSt = musicStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setMusicStyle(st.id)}
                      style={{
                        padding: '6px 11px',
                        borderRadius: '12px',
                        background: isActiveSt ? 'rgba(16, 185, 129, 0.24)' : 'rgba(255, 255, 255, 0.07)',
                        border: isActiveSt ? '1.5px solid #10b981' : '1px solid rgba(255, 255, 255, 0.1)',
                        color: isActiveSt ? '#34d399' : '#e2e8f0',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        whiteSpace: 'nowrap',
                        cursor: 'pointer'
                      }}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Selector (Instagram Clip Length Pills) */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'rgba(255, 255, 255, 0.7)' }}>
                  Clip Duration
                </span>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#10b981' }}>
                  {storyDuration} seconds
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {[15, 30, 45, 60].map((dur) => {
                  const isActive = Number(storyDuration) === dur;
                  return (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => {
                        setStoryDuration(dur);
                        const maxAllowed = Math.max(0, songTotalDuration - dur);
                        if (songStartTime > maxAllowed) {
                          handleSeekMusic(maxAllowed);
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '7px 0',
                        borderRadius: '12px',
                        background: isActive ? 'linear-gradient(135deg, #10b981, #06b6d4)' : 'rgba(255, 255, 255, 0.08)',
                        border: isActive ? '1.5px solid #34d399' : '1px solid rgba(255, 255, 255, 0.1)',
                        color: '#ffffff',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {dur}s
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Instagram Waveform & Scrubber Slider */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'rgba(255, 255, 255, 0.7)' }}>
                  Selected Segment
                </span>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f59e0b', fontFamily: 'monospace' }}>
                  {formatTimeStr(songStartTime)} - {formatTimeStr(songStartTime + storyDuration)} <span style={{ color: 'rgba(255, 255, 255, 0.4)' }}>/ {formatTimeStr(songTotalDuration)}</span>
                </span>
              </div>

              {/* Interactive Waveform Visualizer (tap or drag anywhere to jump segment) */}
              <div
                onClick={handleWaveformScrub}
                onTouchMove={handleWaveformScrub}
                style={{
                  height: '52px',
                  background: 'rgba(0, 0, 0, 0.45)',
                  borderRadius: '14px',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 8px',
                  gap: '3px',
                  cursor: 'pointer',
                  touchAction: 'none'
                }}
              >
                {/* Visual Audio Wave Bars */}
                {Array.from({ length: 48 }).map((_, i) => {
                  const pct = i / 48;
                  const startPct = songStartTime / songTotalDuration;
                  const endPct = (songStartTime + storyDuration) / songTotalDuration;
                  const isInRange = pct >= startPct && pct <= endPct;
                  const barHeight = 12 + Math.abs(Math.sin(i * 1.3) * 26 + Math.cos(i * 0.7) * 8);

                  return (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        height: `${barHeight}px`,
                        borderRadius: '3px',
                        background: isInRange ? 'linear-gradient(180deg, #10b981, #06b6d4)' : 'rgba(255, 255, 255, 0.18)',
                        transition: 'background 0.12s ease'
                      }}
                    />
                  );
                })}

                {/* Range Overlay Box */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${Math.min(100, Math.max(0, (songStartTime / songTotalDuration) * 100))}%`,
                    width: `${Math.min(100, Math.max(4, (storyDuration / songTotalDuration) * 100))}%`,
                    border: '2px solid #10b981',
                    borderRadius: '8px',
                    background: 'rgba(16, 185, 129, 0.18)',
                    pointerEvents: 'none',
                    boxShadow: '0 0 12px rgba(16, 185, 129, 0.4)'
                  }}
                />
              </div>

              {/* Range Input Slider for Seeking */}
              <div style={{ marginTop: '10px' }}>
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, songTotalDuration - storyDuration)}
                  step="1"
                  value={songStartTime}
                  onChange={(e) => handleSeekMusic(Number(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: '#10b981',
                    cursor: 'pointer'
                  }}
                />
              </div>
            </div>

            {/* Playback Controls & Precision Step Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '18px', paddingTop: '4px' }}>
              {/* -5s step */}
              <button
                type="button"
                onClick={() => handleSeekMusic(Math.max(0, songStartTime - 5))}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  borderRadius: '50%',
                  width: '38px',
                  height: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 800
                }}
                title="-5 seconds"
              >
                -5s
              </button>

              {/* Main Play / Pause preview */}
              <button
                type="button"
                onClick={togglePreviewAudio}
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #10b981, #06b6d4)',
                  border: 'none',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 4px 18px rgba(16, 185, 129, 0.5)'
                }}
                title={isPlayingPreview ? "Pause Preview" : "Play Preview"}
              >
                {isPlayingPreview ? <Pause size={24} /> : <Play size={24} style={{ marginLeft: '3px' }} />}
              </button>

              {/* +5s step */}
              <button
                type="button"
                onClick={() => handleSeekMusic(Math.min(Math.max(0, songTotalDuration - storyDuration), songStartTime + 5))}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  borderRadius: '50%',
                  width: '38px',
                  height: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 800
                }}
                title="+5 seconds"
              >
                +5s
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Unified In-App Snap Camera + Multi-Face Filters for Add Vibe (Same UI as Chat Camera) */}
      {viewMode === 'camera' && !mediaUrl && !isEditingText && !activePanel && !showMusicPicker && (
        <React.Suspense fallback={null}>
          <SnapCameraModal
            mode="vibe"
            isOpen={true}
            onClose={onClose}
            onFallbackGallery={() => fileInputRef.current?.click()}
            onSendSnap={(snapPayload) => {
              stopCameraStream();
              setError('');
              setImagePos({ x: 50, y: 50 });
              setImageZoom(1.0);
              setMediaType('image');
              setSelectedMediaFile(snapPayload?.rawFile || null);
              setMediaUrl(snapPayload?.mediaUrl || '');
              setViewMode('media');
              try { playSound('pop'); } catch (_) {}
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
}
