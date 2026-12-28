import React, { useState, useContext, useMemo, useRef, useEffect, useCallback } from 'react';
import { ThemeContext } from '../../context/ThemeContext';
import { AuthContext } from '../../context/AuthContext';
import { SocketContext } from '../../context/SocketContext';
import { 
  X, Check, User, Plus, EyeOff, ShieldAlert, LogOut, Settings as SettingsIcon, 
  Sparkles, Bell, BellOff, Ban, Unlock, Users, ArrowRightLeft, UserCheck, Trash2, 
  Crown, Lock, Shield, FileText, HelpCircle, RefreshCw, AlertTriangle, Loader2,
  ChevronRight, ArrowLeft, HardDrive, Palette, Info, Mail, Compass, Send, CheckCircle2, MessageSquare,
  Ghost, Search, Volume2, VolumeX, Download, Upload, Database, CheckCircle, KeyRound, QrCode,
  Camera, Smartphone, Copy
} from 'lucide-react';
import { Fingerprint } from 'lucide-react';
import { requestNotificationPermission, showPushNotification } from '../../utils/notifications';
import { playSound } from '../../utils/audio';
import { BACKEND_URL } from '../../utils/config';
import { getCachedRecentChats, getCachedFriends, getCachedAllUsers } from '../../utils/offlineStorage';
import { createFullDeviceBackup, restoreFullDeviceBackup, getLocalDatabaseStats, isChatBackupEnabled, setChatBackupEnabled } from '../../utils/localDatabase';
import { startOldDeviceTransfer, startNewDeviceRecovery } from '../../utils/qrSyncManager';
import QrCodeView from '../common/QrCodeView';
import QrScannerModal from '../common/QrScannerModal';
import { lazyWithRetry, ModalLoadingFallback } from '../../utils/lazyRetry';
const PulseProModal = lazyWithRetry(() => import('../chat/PulseProModal'));
import PulseVipBadge from '../common/PulseVipBadge';
import AppFeatureTourModal from '../common/AppFeatureTourModal';
import LegalModal from '../common/LegalModal';
import ChangePasswordForm from './ChangePasswordForm';
import { getProAuraRingClass } from '../common/VibeAuraRing';
import { useBackHandler } from '../../utils/backNavigation';
import { DISGUISE_PRESETS, getAppDisguise, applyAppDisguise } from '../../utils/appDisguise';
import PinLockModal from '../common/PinLockModal';
import {
  isAppLockEnabled,
  setAppLockEnabled,
  getSecurityPin,
  isChatMuted,
  setChatMuted,
  getMutedChats,
  isBiometricSupported,
  isBiometricEnabled,
  registerBiometricCredential,
  disableBiometricUnlock
} from '../../utils/securityLock';

const THEMES = [
  { id: 'midnight_amoled', name: '🖤 Midnight AMOLED (Default)', color: '#000000', isPro: false },
  { id: 'dark', name: '🌙 Midnight Dark', color: '#6366f1' },
  { id: 'light', name: '☀️ Light Mode (Brightness)', color: '#4f46e5' },
  { id: 'aurora_borealis', name: '🌌 Aurora Borealis', color: '#00f2fe', isPro: true },
  { id: 'blood_moon', name: '🩸 Blood Moon', color: '#ff1744', isPro: true },
  { id: 'tokyo_synth', name: '🌆 Tokyo Synthwave', color: '#f72585', isPro: true },
  { id: 'royal_gold', name: '👑 Royal Gold Aura', color: '#f59e0b', isPro: true },
  { id: 'nebula', name: '🔮 Cosmic Nebula', color: '#a855f7', isPro: true },
  { id: 'cyber_glow', name: '⚡ Cyber Pulse', color: '#06b6d4', isPro: true },
  { id: 'emerald', name: '🌿 Emerald Pulse', color: '#10b981' },
  { id: 'neon', name: '⚡ Cyberpunk Neon', color: '#ec4899' },
  { id: 'sunset', name: '🌅 Sunset Rose', color: '#f43f5e' }
];

// =========================================================================
// ATOMIC ISOLATED SETTINGS COMPONENTS (React.memo + 0ms GPU Tap Feedback)
// =========================================================================

export const SettingsCategoryRow = React.memo(function SettingsCategoryRow({
  icon: Icon,
  iconBg,
  iconColor,
  title,
  badgeText,
  badgeBg,
  badgeColor,
  onClick,
  cardBg = 'var(--bg-card)',
  cardBorder = '1px solid var(--border)'
}) {
  return (
    <div
      onClick={onClick}
      className="user-select-card interactive-tap"
      style={{
        background: cardBg,
        border: cardBorder,
        padding: '12px 14px',
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        cursor: 'pointer',
        transition: 'background 0.15s ease',
        willChange: 'transform',
        transform: 'translateZ(0)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{
          width: '36px',
          height: '36px',
          borderRadius: '10px',
          background: iconBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}>
          <Icon size={18} color={iconColor} />
        </div>
        <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          {title}
          {badgeText && (
            <span style={{
              fontSize: '0.66rem',
              fontWeight: 800,
              padding: '1px 6px',
              borderRadius: '6px',
              background: badgeBg || 'rgba(255, 255, 255, 0.08)',
              color: badgeColor || 'var(--text-muted)'
            }}>
              {badgeText}
            </span>
          )}
        </div>
      </div>
      <ChevronRight size={18} color="var(--text-muted)" />
    </div>
  );
});

export const SettingsThemeOption = React.memo(function SettingsThemeOption({
  themeItem,
  isSelected,
  isLocked,
  onSelect
}) {
  return (
    <div
      onClick={onSelect}
      className="interactive-tap"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '11px 14px',
        borderRadius: '12px',
        background: isSelected ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-card)',
        border: isSelected ? '2px solid var(--accent)' : (themeItem.isPro ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--border)'),
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        willChange: 'transform',
        transform: 'translateZ(0)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{
          width: '20px',
          height: '20px',
          borderRadius: '50%',
          background: themeItem.color,
          border: '2px solid rgba(255,255,255,0.3)',
          flexShrink: 0
        }} />
        <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          {themeItem.name}
          {themeItem.isPro && <Crown size={12} color="#f59e0b" />}
        </span>
      </div>

      {isSelected ? (
        <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={14} color="#fff" />
        </div>
      ) : isLocked ? (
        <Lock size={15} color="#f59e0b" />
      ) : null}
    </div>
  );
});

export const SettingsDisguiseButton = React.memo(function SettingsDisguiseButton({
  preset,
  isSelected,
  onSelect
}) {
  const iconSrc = preset.id === 'default' ? '/icon-192.png' : (preset.iconUrl || `data:image/svg+xml;utf8,${encodeURIComponent(preset.iconSvg)}`);
  return (
    <button
      type="button"
      onClick={onSelect}
      className="interactive-tap"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '6px',
        padding: '10px 8px',
        borderRadius: '12px',
        border: isSelected ? `2px solid ${preset.accentColor || 'var(--accent)'}` : '1px solid var(--border)',
        background: isSelected ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.02)',
        cursor: 'pointer',
        position: 'relative',
        textAlign: 'center',
        transition: 'all 0.15s ease',
        willChange: 'transform',
        transform: 'translateZ(0)'
      }}
    >
      <div style={{ position: 'relative', width: '38px', height: '38px' }}>
        <img
          src={iconSrc}
          alt={preset.name}
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            boxShadow: isSelected ? `0 0 10px ${preset.accentColor}44` : 'none',
            display: 'block'
          }}
        />
        {isSelected && (
          <div style={{
            position: 'absolute',
            bottom: '-4px',
            right: '-4px',
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            background: preset.accentColor || 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 2px 4px rgba(0,0,0,0.4)'
          }}>
            <Check size={10} strokeWidth={3} />
          </div>
        )}
      </div>
      <div style={{ fontSize: '0.8rem', fontWeight: isSelected ? 700 : 500, color: isSelected ? 'var(--text-main)' : 'var(--text-muted)' }}>
        {preset.name}
      </div>
      <div style={{ fontSize: '0.65rem', color: isSelected ? preset.accentColor : 'var(--text-muted)', opacity: 0.8, lineHeight: 1.1 }}>
        {preset.badge}
      </div>
    </button>
  );
});

/**
 * Atomic Isolated Component: Device Chat Backup & Restore
 * Clean, compact UI with toggle (DEFAULT ON) and expandable action options.
 * No wordy descriptions, no server hits stats, 100% clean.
 */
export const ChatBackupSection = React.memo(function ChatBackupSection({ currentUser }) {
  const userId = currentUser?.id || currentUser?._id || '';
  const [backupEnabled, setBackupEnabled] = useState(() => isChatBackupEnabled(userId));
  const [isExpanded, setIsExpanded] = useState(false);
  const [stats, setStats] = useState({ count: 0, sizeEstimated: '0 KB' });
  const [lastBackup, setLastBackup] = useState(() => {
    try { return localStorage.getItem('pulse_last_backup_time'); } catch { return null; }
  });
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const handleSettingChange = (e) => {
      if (e.detail?.enabled !== undefined) {
        setBackupEnabled(Boolean(e.detail.enabled));
      }
    };
    window.addEventListener('pulsechat_backup_setting_changed', handleSettingChange);
    return () => window.removeEventListener('pulsechat_backup_setting_changed', handleSettingChange);
  }, []);

  const handleToggle = (e) => {
    e?.stopPropagation?.();
    const next = !backupEnabled;
    setBackupEnabled(next);
    setChatBackupEnabled(userId, next);
  };

  const loadStats = useCallback(() => {
    getLocalDatabaseStats().then((s) => {
      if (s) setStats(s);
    });
  }, []);

  const [backupPassword, setBackupPassword] = useState('');
  const [showBackupPasswordPrompt, setShowBackupPasswordPrompt] = useState(false);
  const [restorePassword, setRestorePassword] = useState('');
  const [pendingRestoreText, setPendingRestoreText] = useState(null);
  const [showRestorePasswordPrompt, setShowRestorePasswordPrompt] = useState(false);

  const { socket } = useContext(SocketContext) || {};
  const [qrDisplayData, setQrDisplayData] = useState(null);
  const [qrExpiresAt, setQrExpiresAt] = useState(null);
  const [qrCountdown, setQrCountdown] = useState(120);
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferProgress, setTransferProgress] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [approvalRequest, setApprovalRequest] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const cancelSessionRef = useRef(null);

  // Countdown timer for active QR code
  useEffect(() => {
    if (!qrExpiresAt) return;
    const interval = setInterval(() => {
      const remainingSec = Math.max(0, Math.floor((qrExpiresAt - Date.now()) / 1000));
      setQrCountdown(remainingSec);
      if (remainingSec <= 0) {
        clearInterval(interval);
        setQrDisplayData(null);
        setQrExpiresAt(null);
        setIsTransferring(false);
        setTransferProgress(null);
        setStatusMsg({ type: 'error', text: 'Transfer session expired. Please tap Transfer again.' });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [qrExpiresAt]);

  // 1. Old Phone: Transfer chats to new device
  const handleTransferToNewDevice = async () => {
    if (!socket) {
      setStatusMsg({ type: 'error', text: 'Connecting to network...' });
      return;
    }
    setIsTransferring(true);
    setTransferProgress('Generating secure pairing code...');
    setStatusMsg(null);

    try {
      const transferPromise = startOldDeviceTransfer(socket, currentUser, {
        onSessionReady: ({ qrPayload, expiresAt, cancel }) => {
          setQrDisplayData(qrPayload);
          setQrExpiresAt(expiresAt);
          setTransferProgress('Scan this QR code using PulseChat on your new phone');
          cancelSessionRef.current = cancel;
        },
        onPromptApproval: ({ deviceName, deviceId, sasCode, approve, reject }) => {
          setApprovalRequest({
            deviceName,
            deviceId,
            sasCode,
            approve: () => {
              setApprovalRequest(null);
              setTransferProgress(`Approved! Streaming chats to ${deviceName}...`);
              approve();
            },
            reject: () => {
              setApprovalRequest(null);
              setIsTransferring(false);
              setQrDisplayData(null);
              setQrExpiresAt(null);
              setTransferProgress(null);
              reject();
            }
          });
        },
        onProgress: (chunk, total, count, totalMsgs) => {
          setTransferProgress(`Streaming chats: ${count} / ${totalMsgs} messages (${chunk}/${total} chunks)...`);
        }
      });

      transferPromise.then((res) => {
        setStatusMsg({
          type: 'success',
          text: `Transferred ${res.transferredMessages} messages to new device!`
        });
        setQrDisplayData(null);
        setQrExpiresAt(null);
        setIsTransferring(false);
        setTransferProgress(null);
      }).catch((err) => {
        if (err?.message !== 'Transfer rejected by user.') {
          setStatusMsg({ type: 'error', text: err?.message || 'Transfer failed' });
        }
        setQrDisplayData(null);
        setQrExpiresAt(null);
        setIsTransferring(false);
        setTransferProgress(null);
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to initiate transfer' });
      setIsTransferring(false);
      setTransferProgress(null);
    }
  };

  // 2. New Phone: Transfer chats from old device via camera scanner
  const handleTransferFromOldDevice = () => {
    if (!socket) {
      setStatusMsg({ type: 'error', text: 'Connecting to network...' });
      return;
    }
    setShowScanner(true);
  };

  const handleScanSuccess = async (scannedPayload) => {
    setShowScanner(false);
    setIsTransferring(true);
    setTransferProgress('Connecting & requesting approval from your old phone...');
    setStatusMsg(null);

    try {
      const res = await startNewDeviceRecovery(socket, scannedPayload, currentUser, {
        onProgress: (chunk, total, count, meta) => {
          if (meta?.status === 'waiting_for_approval') {
            setTransferProgress(`Security Code: ${meta.sasCode || ''} — Waiting for approval on old device...`);
          } else {
            setTransferProgress(`Importing chats: ${count} messages (${chunk}/${total} chunks)...`);
          }
        }
      });

      setStatusMsg({
        type: 'success',
        text: `Recovered ${res.importedMessages} messages across ${res.importedChats} conversations!`
      });
      loadStats();
      window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
    } catch (err) {
      setStatusMsg({ type: 'error', text: err?.message || 'Recovery failed or was rejected.' });
    } finally {
      setIsTransferring(false);
      setTransferProgress(null);
    }
  };

  const handleCancelTransfer = () => {
    if (cancelSessionRef.current) {
      try { cancelSessionRef.current(); } catch (_) {}
    }
    setQrDisplayData(null);
    setQrExpiresAt(null);
    setIsTransferring(false);
    setTransferProgress(null);
    setApprovalRequest(null);
  };

  useEffect(() => {
    if (isExpanded) {
      loadStats();
    }
  }, [isExpanded, loadStats]);

  const handleBackupNowClick = (e) => {
    e?.stopPropagation?.();
    setShowBackupPasswordPrompt(true);
    setStatusMsg(null);
  };

  const handleConfirmBackup = async (e) => {
    e?.preventDefault?.();
    if (!backupPassword || backupPassword.length < 6) {
      setStatusMsg({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    setIsBackingUp(true);
    setStatusMsg(null);
    try {
      const res = await createFullDeviceBackup(currentUser, backupPassword);
      if (res?.success) {
        setLastBackup(res.backupTime);
        setStatusMsg({
          type: 'success',
          text: `Encrypted backup saved! ${res.totalMessages} messages (${res.size})`
        });
        loadStats();
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
        setShowBackupPasswordPrompt(false);
        setBackupPassword('');
      }
    } catch (err) {
      console.warn('Backup error:', err?.message || 'Backup failed');
      setStatusMsg({ type: 'error', text: err?.message || 'Backup failed. Please try again.' });
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    try {
      const text = await file.text();
      let isEncrypted = false;
      try {
        const parsed = JSON.parse(text);
        if (parsed.version === 2 || parsed.format === 'pulse_encrypted_backup' || parsed.ciphertext) {
          isEncrypted = true;
        }
      } catch (_) {}

      if (isEncrypted) {
        setPendingRestoreText(text);
        setShowRestorePasswordPrompt(true);
      } else {
        await executeRestore(text, '');
      }
    } catch (err) {
      console.warn('Restore file read error:', err?.message || 'File error');
      setStatusMsg({ type: 'error', text: err?.message || 'Failed to read backup file.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const executeRestore = async (text, pwd) => {
    setIsRestoring(true);
    setStatusMsg(null);
    try {
      const res = await restoreFullDeviceBackup(text, currentUser, pwd);
      if (res?.success) {
        setStatusMsg({
          type: 'success',
          text: `Restored ${res.restoredMessages} messages to device!`
        });
        loadStats();
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
        setShowRestorePasswordPrompt(false);
        setRestorePassword('');
        setPendingRestoreText(null);
        window.dispatchEvent(new CustomEvent('pulsechat_recent_updated'));
      }
    } catch (err) {
      console.warn('Restore error:', err?.message || 'Restore failed');
      setStatusMsg({ type: 'error', text: err?.message || 'Restore failed.' });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleConfirmRestore = async (e) => {
    e?.preventDefault?.();
    if (!restorePassword) {
      setStatusMsg({ type: 'error', text: 'Please enter the backup password.' });
      return;
    }
    if (pendingRestoreText) {
      await executeRestore(pendingRestoreText, restorePassword);
    }
  };

  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: '14px',
      overflow: 'hidden',
      transition: 'all 0.2s ease'
    }}>
      {/* Clean Main Row with Toggle */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="interactive-tap"
        style={{
          padding: '12px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          willChange: 'transform',
          transform: 'translateZ(0)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: backupEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Database size={18} color={backupEnabled ? '#10b981' : '#ef4444'} />
          </div>
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              Chat Backup
              <span style={{
                fontSize: '0.66rem',
                fontWeight: 800,
                padding: '1px 6px',
                borderRadius: '6px',
                background: backupEnabled ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                color: backupEnabled ? '#10b981' : '#ef4444'
              }}>
                {backupEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Auto-saves chats locally on phone (Default ON)
            </div>
          </div>
        </div>

        {/* Toggle Switch & Expand Chevron */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            onClick={handleToggle}
            className="interactive-tap"
            style={{
              width: '38px',
              height: '22px',
              borderRadius: '11px',
              background: backupEnabled ? '#10b981' : 'var(--border)',
              position: 'relative',
              transition: 'all 0.2s ease',
              flexShrink: 0,
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              background: '#fff',
              position: 'absolute',
              top: '2px',
              left: backupEnabled ? '18px' : '2px',
              transition: 'all 0.2s ease'
            }} />
          </div>
          <ChevronRight
            size={16}
            color="var(--text-muted)"
            style={{
              transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease'
            }}
          />
        </div>
      </div>

      {/* Expandable Options (Only shown when user taps the row) */}
      {isExpanded && (
        <div style={{
          borderTop: '1px solid var(--border)',
          padding: '14px',
          background: 'rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          {/* Compact Stats */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '8px',
            background: 'var(--bg-card)',
            padding: '10px',
            borderRadius: '10px',
            border: '1px solid var(--border)',
            textAlign: 'center'
          }}>
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Messages</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>{stats.count} msgs</div>
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Storage</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#10b981' }}>{stats.sizeEstimated}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Last Backup</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {lastBackup ? new Date(lastBackup).toLocaleDateString() : 'Never'}
              </div>
            </div>
          </div>

          {/* Password Prompt for Creating Backup */}
          {showBackupPasswordPrompt && (
            <form onSubmit={handleConfirmBackup} style={{
              background: 'var(--bg-card)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              borderRadius: '10px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <KeyRound size={15} /> Set Password to Encrypt Backup (AES-256-GCM)
              </div>
              <input
                type="password"
                placeholder="Enter password (min 6 chars)"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                autoFocus
                disabled={isBackingUp}
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: 'var(--text-main)',
                  fontSize: '0.84rem',
                  outline: 'none'
                }}
              />
              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => { setShowBackupPasswordPrompt(false); setBackupPassword(''); }}
                  disabled={isBackingUp}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    fontSize: '0.78rem',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBackingUp || backupPassword.length < 6}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#10b981',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: isBackingUp ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  {isBackingUp ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                  <span>{isBackingUp ? 'Encrypting...' : 'Export Backup'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Password Prompt for Decrypting / Restoring Backup */}
          {showRestorePasswordPrompt && (
            <form onSubmit={handleConfirmRestore} style={{
              background: 'var(--bg-card)',
              border: '1px solid rgba(99, 102, 241, 0.4)',
              borderRadius: '10px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <KeyRound size={15} /> Enter Password to Decrypt Backup
              </div>
              <input
                type="password"
                placeholder="Enter your backup password"
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                autoFocus
                disabled={isRestoring}
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: 'var(--text-main)',
                  fontSize: '0.84rem',
                  outline: 'none'
                }}
              />
              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => { setShowRestorePasswordPrompt(false); setRestorePassword(''); setPendingRestoreText(null); }}
                  disabled={isRestoring}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    fontSize: '0.78rem',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRestoring || !restorePassword}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'var(--accent)',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: isRestoring ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  {isRestoring ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  <span>{isRestoring ? 'Decrypting...' : 'Decrypt & Restore'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={handleBackupNowClick}
              disabled={isBackingUp || showBackupPasswordPrompt}
              className="interactive-tap"
              style={{
                border: 'none',
                outline: 'none',
                cursor: isBackingUp ? 'wait' : 'pointer',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#fff',
                background: 'var(--accent)',
                padding: '10px 12px',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)',
                willChange: 'transform',
                transform: 'translateZ(0)'
              }}
            >
              {isBackingUp ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              <span>{isBackingUp ? 'Backing Up...' : 'Backup Now'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isRestoring || showRestorePasswordPrompt}
              className="interactive-tap"
              style={{
                border: '1px solid var(--border)',
                outline: 'none',
                cursor: isRestoring ? 'wait' : 'pointer',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--text-main)',
                background: 'rgba(255, 255, 255, 0.06)',
                padding: '10px 12px',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                willChange: 'transform',
                transform: 'translateZ(0)'
              }}
            >
              {isRestoring ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              <span>Restore File</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              accept=".pulse,.json"
              style={{ display: 'none' }}
              onChange={handleFilePicked}
            />
          </div>

          {/* WhatsApp-Style Direct Device Linking & QR History Transfer */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '12px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <QrCode size={17} /> Direct Phone-to-Phone Chat Transfer
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Switching phones? Securely transfer your full chat history directly between your phones over an encrypted channel with zero cloud storage.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={handleTransferToNewDevice}
                disabled={isTransferring}
                className="interactive-tap"
                style={{
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                  background: 'rgba(16, 185, 129, 0.12)',
                  color: '#10b981',
                  borderRadius: '10px',
                  padding: '10px 8px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: isTransferring ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px'
                }}
              >
                <QrCode size={14} />
                <span>Transfer to New Phone</span>
              </button>

              <button
                type="button"
                onClick={handleTransferFromOldDevice}
                disabled={isTransferring}
                className="interactive-tap"
                style={{
                  border: '1px solid var(--border)',
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: 'var(--text-main)',
                  borderRadius: '10px',
                  padding: '10px 8px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: isTransferring ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px'
                }}
              >
                <Camera size={14} />
                <span>Transfer from Old Phone</span>
              </button>
            </div>

            {/* Old Phone: QR Code Display Card */}
            {qrDisplayData && (
              <div style={{
                background: 'rgba(0,0,0,0.4)',
                padding: '16px',
                borderRadius: '14px',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '12px'
              }}>
                <div style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 700 }}>
                  Scan on your new phone (Expires in {qrCountdown}s)
                </div>

                <QrCodeView value={qrDisplayData} size={200} />

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (qrDisplayData) {
                        try {
                          if (navigator.clipboard?.writeText) {
                            navigator.clipboard.writeText(qrDisplayData);
                          } else {
                            const ta = document.createElement('textarea');
                            ta.value = qrDisplayData;
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand('copy');
                            document.body.removeChild(ta);
                          }
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 2000);
                        } catch (_) {}
                      }
                    }}
                    className="interactive-tap"
                    style={{
                      background: copiedCode ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                      border: copiedCode ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.15)',
                      color: copiedCode ? '#10b981' : '#f8fafc',
                      borderRadius: '8px',
                      padding: '6px 12px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedCode ? 'Copied Code!' : 'Copy Pairing Code'}</span>
                  </button>
                </div>

                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', maxWidth: '240px' }}>
                  Open PulseChat on your new phone and tap <strong>"Transfer from Old Phone"</strong>
                </div>

                <button
                  type="button"
                  onClick={handleCancelTransfer}
                  className="interactive-tap"
                  style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#f87171',
                    borderRadius: '8px',
                    padding: '6px 14px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Cancel Session
                </button>
              </div>
            )}

            {/* Old Phone: Device Transfer Approval Request Prompt */}
            {approvalRequest && (
              <div style={{
                background: 'rgba(99, 102, 241, 0.15)',
                border: '1px solid rgba(99, 102, 241, 0.4)',
                borderRadius: '12px',
                padding: '14px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                animation: 'pulse 2s infinite'
              }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#a5b4fc', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <Smartphone size={16} /> Approve Chat Transfer?
                </div>
                <div style={{ fontSize: '0.75rem', color: '#e2e8f0' }}>
                  Device <strong>{approvalRequest.deviceName}</strong> is requesting to transfer your chat history.
                </div>
                {approvalRequest.sasCode && (
                  <div style={{
                    margin: '2px 0',
                    padding: '6px 12px',
                    background: 'rgba(0, 0, 0, 0.35)',
                    borderRadius: '8px',
                    border: '1px dashed rgba(165, 180, 252, 0.4)'
                  }}>
                    <span style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>Security Code (Compare with New Phone):</span>
                    <strong style={{ fontSize: '1.05rem', letterSpacing: '2px', color: '#38bdf8', fontFamily: 'monospace' }}>{approvalRequest.sasCode}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={approvalRequest.reject}
                    className="interactive-tap"
                    style={{
                      flex: 1,
                      padding: '8px',
                      borderRadius: '8px',
                      background: 'rgba(239, 68, 68, 0.2)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      color: '#f87171',
                      fontWeight: 600,
                      fontSize: '0.78rem',
                      cursor: 'pointer'
                    }}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={approvalRequest.approve}
                    className="interactive-tap"
                    style={{
                      flex: 2,
                      padding: '8px',
                      borderRadius: '8px',
                      background: '#10b981',
                      border: 'none',
                      color: '#000',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer'
                    }}
                  >
                    Approve Transfer
                  </button>
                </div>
              </div>
            )}

            {/* Live Progress Display */}
            {transferProgress && !approvalRequest && (
              <div style={{
                fontSize: '0.75rem',
                color: '#10b981',
                fontWeight: 600,
                textAlign: 'center',
                padding: '6px',
                background: 'rgba(16, 185, 129, 0.08)',
                borderRadius: '8px'
              }}>
                {transferProgress}
              </div>
            )}
          </div>

          {/* Camera QR Scanner Modal */}
          {showScanner && (
            <QrScannerModal
              isOpen={showScanner}
              onClose={() => setShowScanner(false)}
              onScanSuccess={handleScanSuccess}
              title="Scan QR on Old Phone"
            />
          )}

          {statusMsg && (
            <div style={{
              fontSize: '0.78rem',
              fontWeight: 600,
              color: statusMsg.type === 'success' ? '#10b981' : '#ef4444',
              background: statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              padding: '7px 10px',
              borderRadius: '8px',
              textAlign: 'center',
              border: statusMsg.type === 'success' ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)'
            }}>
              {statusMsg.text}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default function SettingsModal({
  onClose,
  openProfileModal,
  openCreateGroupModal,
  silentMode,
  setSilentMode,
  openPanicModal,
  onOpenFullDp,
  openAdminModal
}) {
  const { theme, changeTheme } = useContext(ThemeContext);
  const { 
    user, logout, deleteAccount, toggleHideReadReceipts, toggleHideOnlineStatus, 
    toggleAutoCleanup, runInstantCleanup, unblockUser, token, savedAccounts, 
    switchAccount, addAccount, removeSavedAccount 
  } = useContext(AuthContext);

  // Active Category Section: null (Main List) | 'notifications' | 'privacy' | 'storage' | 'themes' | 'about'
  const [activeSection, setActiveSection] = useState(null);

  // Sub-modal states
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const [blockedList, setBlockedList] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);
  const [showProModal, setShowProModal] = useState(false);
  const [showTourModal, setShowTourModal] = useState(false);
  const [legalViewTab, setLegalViewTab] = useState(null);

  // Storage Cleanup States
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [cleanupResult, setCleanupResult] = useState(null);
  const [cleanupDays, setCleanupDays] = useState('');
  const [isCustomCleanerOpen, setIsCustomCleanerOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const modalBodyRef = useRef(null);

  useEffect(() => {
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
    if (activeSection !== 'about') {
      setIsSupportOpen(false);
    }
  }, [activeSection]);

  // Notifications State
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => {
    return localStorage.getItem('pulsechat_notifications_enabled') !== 'false';
  });

  // Chat Sounds & Haptics State
  const [chatSoundsEnabled, setChatSoundsEnabled] = useState(() => {
    return localStorage.getItem('pulsechat_chat_sounds') !== 'false';
  });

  const handleToggleChatSounds = () => {
    const nextState = !chatSoundsEnabled;
    setChatSoundsEnabled(nextState);
    localStorage.setItem('pulsechat_chat_sounds', String(nextState));
    if (nextState) {
      playSound('sent');
      setTimeout(() => playSound('received'), 260);
    }
  };

  // Account Permanent Deletion States (Google Play & GDPR Policy compliant)
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteDetail, setDeleteDetail] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // In-App Support Message Query States
  const [supportSubject, setSupportSubject] = useState('General Query');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportEmail, setSupportEmail] = useState(user?.email || '');
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportSuccessMsg, setSupportSuccessMsg] = useState('');
  const [supportError, setSupportError] = useState('');

  // WhatsApp-Style Ghost Mode Controls (All chats or Specific chats)
  const [ghostModeType, setGhostModeType] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_ghost_mode_type');
      if (saved) return saved;
      if (user?.hideReadReceipts) return 'all';
      const chats = localStorage.getItem('pulsechat_ghost_chats');
      if (chats && JSON.parse(chats).length > 0) return 'specific';
      return 'none';
    } catch (e) {
      return user?.hideReadReceipts ? 'all' : 'none';
    }
  });

  const [ghostChatIds, setGhostChatIds] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_ghost_chats');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [ghostSearchQuery, setGhostSearchQuery] = useState('');
  const [showGhostChatPicker, setShowGhostChatPicker] = useState(false);
  const [currentDisguise, setCurrentDisguise] = useState(getAppDisguise);

  // Privacy accordion expanded states (collapsed by default to prevent clutter)
  const [isGhostModeExpanded, setIsGhostModeExpanded] = useState(false);
  const [isCamouflageExpanded, setIsCamouflageExpanded] = useState(false);
  const [isChangePasswordExpanded, setIsChangePasswordExpanded] = useState(false);

  // Specific Chat Notifications & Mute Manager
  const [notificationSearchQuery, setNotificationSearchQuery] = useState('');
  const [mutedChatIds, setMutedChatIds] = useState(() => getMutedChats());

  // App Lock (PIN & Biometric Security)
  const [appLockEnabledState, setAppLockEnabledState] = useState(() => isAppLockEnabled());
  const [showAppLockPinModal, setShowAppLockPinModal] = useState(false);
  const [appLockPinMode, setAppLockPinMode] = useState('setup');
  const [biometricSupportedState] = useState(() => isBiometricSupported());
  const [biometricEnabledState, setBiometricEnabledState] = useState(() => isBiometricEnabled());
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricStatusMsg, setBiometricStatusMsg] = useState('');

  const handleToggleBiometricUnlock = async () => {
    if (biometricBusy) return;
    setBiometricStatusMsg('');
    if (biometricEnabledState) {
      disableBiometricUnlock();
      setBiometricEnabledState(false);
      return;
    }
    setBiometricBusy(true);
    try {
      const result = await registerBiometricCredential(user?.displayName || user?.username || 'PulseChat User');
      if (result?.ok) {
        setBiometricEnabledState(true);
        setBiometricStatusMsg('Fingerprint / Face unlock enabled ✨');
      } else {
        setBiometricEnabledState(false);
        setBiometricStatusMsg(result?.message || 'Could not enable biometric unlock.');
      }
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleToggleChatMuteInSettings = (targetContact) => {
    if (!user?.id || !targetContact?.id) return;
    const cid = [user.id, targetContact.id].sort().join('_');
    const isCurrentlyMuted = isChatMuted(cid);
    const next = !isCurrentlyMuted;
    setChatMuted(cid, next);
    setMutedChatIds(getMutedChats());
    window.dispatchEvent(new CustomEvent('pulsechat_chat_mute_updated', { detail: { chatId: cid, muted: next } }));
  };

  const handleToggleAppLock = () => {
    if (appLockEnabledState) {
      setAppLockPinMode('verify');
      setShowAppLockPinModal(true);
    } else {
      const pin = getSecurityPin();
      if (!pin) {
        setAppLockPinMode('setup');
        setShowAppLockPinModal(true);
      } else {
        setAppLockEnabled(true);
        setAppLockEnabledState(true);
      }
    }
  };

  const handleAppLockPinSuccess = () => {
    if (appLockPinMode === 'verify') {
      setAppLockEnabled(false);
      setAppLockEnabledState(false);
    } else {
      setAppLockEnabled(true);
      setAppLockEnabledState(true);
    }
    setShowAppLockPinModal(false);
  };

  const handleSelectDisguise = (presetId) => {
    setCurrentDisguise(presetId);
    applyAppDisguise(presetId);
  };

  const availableGhostContacts = useMemo(() => {
    const map = new Map();
    if (user?.id) {
      const recent = getCachedRecentChats(user.id);
      if (Array.isArray(recent)) {
        recent.forEach(c => {
          const id = c.id || c.chatId || c.userId || c._id;
          if (id && !map.has(id)) {
            map.set(id, {
              id,
              name: c.displayName || c.name || c.username || 'User',
              username: c.username || '',
              avatar: c.avatar || ''
            });
          }
        });
      }
      const friends = getCachedFriends(user.id);
      if (Array.isArray(friends)) {
        friends.forEach(f => {
          const id = f.id || f._id;
          if (id && !map.has(id)) {
            map.set(id, {
              id,
              name: f.displayName || f.username || 'Friend',
              username: f.username || '',
              avatar: f.avatar || ''
            });
          }
        });
      }
      const allUsers = getCachedAllUsers(user.id) || [];
      if (Array.isArray(allUsers)) {
        allUsers.forEach(u => {
          const id = u.id || u._id;
          if (id && id !== user.id && !map.has(id)) {
            map.set(id, {
              id,
              name: u.displayName || u.username || 'User',
              username: u.username || '',
              avatar: u.avatar || ''
            });
          }
        });
      }
    }
    return Array.from(map.values());
  }, [user?.id]);

  const filteredGhostContacts = useMemo(() => {
    const q = ghostSearchQuery.trim().toLowerCase();
    if (!q) return availableGhostContacts;
    return availableGhostContacts.filter(c => 
      c.name.toLowerCase().includes(q) || (c.username && c.username.toLowerCase().includes(q))
    );
  }, [availableGhostContacts, ghostSearchQuery]);

  const filteredNotificationContacts = useMemo(() => {
    const q = notificationSearchQuery.trim().toLowerCase();
    if (!q) return availableGhostContacts;
    return availableGhostContacts.filter(c => 
      c.name.toLowerCase().includes(q) || (c.username && c.username.toLowerCase().includes(q))
    );
  }, [availableGhostContacts, notificationSearchQuery]);

  const handleSelectGhostModeType = (type) => {
    setGhostModeType(type);
    localStorage.setItem('pulsechat_ghost_mode_type', type);

    if (type === 'all') {
      localStorage.setItem('pulsechat_ghost_global', 'true');
      toggleHideReadReceipts(true);
      if (token) {
        fetch(`${BACKEND_URL}/api/users/privacy`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ hideReadReceipts: true, ghostChats: [] })
        }).catch(() => {});
      }
    } else if (type === 'specific') {
      localStorage.removeItem('pulsechat_ghost_global');
      toggleHideReadReceipts(false);
      setShowGhostChatPicker(true);
      if (token) {
        fetch(`${BACKEND_URL}/api/users/privacy`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ hideReadReceipts: false, ghostChats: ghostChatIds })
        }).catch(() => {});
      }
    } else {
      localStorage.removeItem('pulsechat_ghost_global');
      toggleHideReadReceipts(false);
      localStorage.removeItem('pulsechat_ghost_chats');
      setGhostChatIds([]);
      if (token) {
        fetch(`${BACKEND_URL}/api/users/privacy`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ hideReadReceipts: false, ghostChats: [] })
        }).catch(() => {});
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_ghost_mode_updated', {
        detail: { type, ghostChatIds }
      }));
    }
  };

  const toggleChatInGhostMode = (targetId) => {
    setGhostChatIds(prev => {
      const contact = availableGhostContacts.find(c => c.id === targetId || c.username === targetId || c.chatId === targetId);
      const allTargetKeys = [targetId];
      if (contact) {
        if (contact.id) allTargetKeys.push(contact.id);
        if (contact.username) allTargetKeys.push(contact.username);
        if (contact.chatId) allTargetKeys.push(contact.chatId);
        if (user?.id && contact.id) {
          allTargetKeys.push([user.id, contact.id].sort().join('_'));
        }
        if (user?.username && contact.username) {
          allTargetKeys.push([user.username, contact.username].sort().join('_'));
        }
      }

      let next;
      const isAlreadyIn = prev.some(id => allTargetKeys.includes(id));
      if (isAlreadyIn) {
        next = prev.filter(id => !allTargetKeys.includes(id));
        allTargetKeys.forEach(k => localStorage.removeItem(`pulsechat_ghost_${k}`));
      } else {
        next = Array.from(new Set([...prev, ...allTargetKeys]));
        allTargetKeys.forEach(k => localStorage.setItem(`pulsechat_ghost_${k}`, 'true'));
      }
      localStorage.setItem('pulsechat_ghost_chats', JSON.stringify(next));

      if (token) {
        fetch(`${BACKEND_URL}/api/users/privacy`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ ghostChats: next })
        }).catch(() => {});
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pulsechat_ghost_mode_updated', {
          detail: { type: 'specific', ghostChatIds: next }
        }));
      }
      return next;
    });
  };

  const handleSupportSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!supportMessage.trim()) {
      setSupportError('Please describe your query or problem before sending.');
      return;
    }
    const finalEmail = (supportEmail || user?.email || '').trim();
    if (!finalEmail) {
      setSupportError('Please provide a valid registered email address so we can reply.');
      return;
    }

    setSupportSubmitting(true);
    setSupportError('');
    setSupportSuccessMsg('');
    try {
      const activeToken = token || (typeof window !== 'undefined' ? localStorage.getItem('pulsechat_token') : null);
      const res = await fetch(`${BACKEND_URL}/api/admin/support/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`
        },
        body: JSON.stringify({
          subject: supportSubject,
          message: supportMessage.trim(),
          email: finalEmail
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSupportSuccessMsg(`✅ Query submitted successfully to Admin Dashboard!\n\nOur team will review your message and reply directly to your registered email: ${finalEmail}.`);
        setSupportMessage('');
      } else {
        setSupportError(data.error || 'Failed to submit query. Please try again.');
      }
    } catch (err) {
      setSupportError('Network error submitting query. Please check your connection.');
    } finally {
      setSupportSubmitting(false);
    }
  };

  // Hardware/Swipe Back button hierarchy (strictly 1 step per back press):
  // Legal / AppLock / Pro / Tour handle themselves; here we layer Settings -> Section -> Subsheet
  useBackHandler(onClose, true);
  useBackHandler(() => setActiveSection(null), Boolean(activeSection));
  useBackHandler(() => setShowBlockedModal(false), showBlockedModal);
  useBackHandler(() => setShowDeleteModal(false), showDeleteModal);

  const handleDeleteAccountSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!deleteReason) {
      setDeleteError('Please choose a reason for deleting your account.');
      return;
    }
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Please type "DELETE" in capital letters to confirm.');
      return;
    }
    setIsDeletingAccount(true);
    setDeleteError('');
    try {
      const res = await deleteAccount({
        reason: deleteReason,
        reasonDetail: deleteDetail.trim(),
        confirmation: deleteConfirmText.trim()
      });
      if (res && res.success) {
        setShowDeleteModal(false);
        onClose();
        alert('Your account and all associated data have been permanently deleted.');
      } else {
        setDeleteError(res?.error || 'Failed to delete account. Please try again.');
      }
    } catch (err) {
      setDeleteError(err.message || 'An error occurred while deleting your account.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleRunInstantCleanup = async () => {
    if (cleaningStorage) return;
    setCleaningStorage(true);
    setCleanupResult(null);
    try {
      const daysNum = Math.max(1, parseInt(cleanupDays, 10) || 30);
      const res = await runInstantCleanup(daysNum);
      if (res && res.success) {
        setCleanupResult({ 
          type: 'success', 
          msg: `Cleaned ${res.deletedCount || 0} old messages (${daysNum}+ days old) from device storage and cache!` 
        });
      } else {
        setCleanupResult({ type: 'error', msg: res?.error || 'Storage cleanup failed. Please try again.' });
      }
    } catch (e) {
      setCleanupResult({ type: 'error', msg: 'Cleanup error occurred.' });
    } finally {
      setCleaningStorage(false);
      setTimeout(() => setCleanupResult(null), 6000);
    }
  };

  const handleToggleNotifications = async () => {
    const nextState = !notificationsEnabled;
    setNotificationsEnabled(nextState);
    localStorage.setItem('pulsechat_notifications_enabled', String(nextState));

    if (nextState) {
      const granted = await requestNotificationPermission(true, token);
      if (granted) {
        showPushNotification('Notifications Enabled 🔔', 'You will receive incoming message sounds and alerts.');
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pulsechat_notifications_toggled', { detail: { enabled: nextState } }));
    }
  };

  const fetchBlockedList = async () => {
    if (!token) return;
    setLoadingBlocked(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/users/blocked`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) setBlockedList(data);
    } catch (e) {
      console.error("Failed to fetch blocked users:", e);
    } finally {
      setLoadingBlocked(false);
    }
  };

  const handleUnblock = async (targetId) => {
    await unblockUser(targetId);
    setBlockedList(prev => prev.filter(u => u.id !== targetId));
  };

  // Section titles mapping
  const getSectionTitle = () => {
    switch (activeSection) {
      case 'notifications': return 'Notifications';
      case 'privacy': return 'Privacy & Security';
      case 'storage': return 'Storage & Data';
      case 'themes': return 'Appearance & Themes';
      case 'about': return 'App Info & Legal';
      default: return 'Settings';
    }
  };

  const currentThemeObj = THEMES.find(t => t.id === theme) || THEMES[0];

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
      <div
        className="modal-card modal-responsive modal-card-animated"
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '440px',
          width: '95vw',
          maxHeight: '90dvh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: '20px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.7)'
        }}
      >
        {/* Header Bar */}
        <div 
          className="modal-header" 
          style={{ 
            padding: '1.1rem 1.4rem', 
            borderBottom: '1px solid var(--border)', 
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-card)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {activeSection ? (
              <button
                type="button"
                onClick={() => setActiveSection(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: 'none',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  padding: 0
                }}
                title="Back to Settings"
              >
                <ArrowLeft size={18} />
              </button>
            ) : (
              <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <SettingsIcon size={18} color="var(--accent)" />
              </div>
            )}
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>
              {getSectionTitle()}
            </h3>
          </div>
          <button className="icon-btn-ghost" onClick={onClose} title="Close Settings">
            <X size={20} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div ref={modalBodyRef} style={{ padding: '1.2rem 1.3rem 2.2rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '1.1rem', flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
          
          {/* ==============================================================
              VIEW 0: MAIN SETTINGS MENU (Categorized Hub)
              ============================================================== */}
          {!activeSection && (
            <>
              {/* User Profile Summary Card */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(245, 158, 11, 0.08))',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div
                    className={getProAuraRingClass(user?.vibeAura, user?.isPro)}
                    style={{ position: 'relative', flexShrink: 0, display: 'inline-flex' }}
                  >
                    {user?.hasKingCrown ? (
                      <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(245, 158, 11, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #1 Gold Leaderboard King">👑</div>
                    ) : user?.hasSilverCrown ? (
                      <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(203, 213, 225, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 #2 Silver Leaderboard Champion">👑</div>
                    ) : user?.hasStreakCrown ? (
                      <div style={{ position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', fontSize: '1.1rem', filter: 'drop-shadow(0 2px 5px rgba(239, 68, 68, 0.95))', zIndex: 10, pointerEvents: 'none' }} title="👑 7-Day Gaming Streak Crown">👑</div>
                    ) : null}
                    <img
                      src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username}`}
                      alt="DP"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFullDp && onOpenFullDp(user?.avatar, user?.displayName || user?.username, user?.username);
                      }}
                      style={{
                        width: '50px',
                        height: '50px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: user?.hasKingCrown
                          ? '2.5px solid #fbbf24'
                          : user?.hasSilverCrown
                          ? '2.5px solid #cbd5e1'
                          : user?.hasStreakCrown
                          ? '2.5px solid #f97316'
                          : (user?.isPro ? 'none' : '2px solid var(--accent)'),
                        cursor: 'pointer'
                      }}
                      title="Click to view full photo"
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {user?.displayName}
                      </h4>
                      {user?.isPro && <PulseVipBadge size={14} showLabel={false} />}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>@{user?.username}</span>
                    </div>
                  </div>
                </div>

                {openProfileModal && (
                  <button
                    className="btn-secondary"
                    onClick={() => { onClose(); openProfileModal(); }}
                    style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0, borderRadius: '10px' }}
                  >
                    <User size={14} color="var(--accent)" /> Edit Profile
                  </button>
                )}
              </div>

              {/* Categorized Menu List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Preferences & Tools
                </span>

                {/* 1. Notifications Category */}
                <SettingsCategoryRow
                  icon={notificationsEnabled ? Bell : BellOff}
                  iconBg={notificationsEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)'}
                  iconColor={notificationsEnabled ? '#10b981' : '#ef4444'}
                  title="Notifications"
                  badgeText={notificationsEnabled ? 'ON' : 'OFF'}
                  badgeBg={notificationsEnabled ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}
                  badgeColor={notificationsEnabled ? '#10b981' : '#ef4444'}
                  onClick={() => setActiveSection('notifications')}
                />

                {/* 2. Privacy & Security Category */}
                <SettingsCategoryRow
                  icon={Shield}
                  iconBg="rgba(99, 102, 241, 0.15)"
                  iconColor="var(--accent)"
                  title="Privacy & Security"
                  onClick={() => setActiveSection('privacy')}
                />

                {/* 3. Storage & Data Category */}
                <SettingsCategoryRow
                  icon={HardDrive}
                  iconBg="rgba(16, 185, 129, 0.15)"
                  iconColor="#10b981"
                  title="Storage & Data"
                  badgeText="Backup & Export"
                  badgeBg="rgba(99, 102, 241, 0.15)"
                  badgeColor="var(--accent)"
                  onClick={() => setActiveSection('storage')}
                />

                {/* 4. Appearance & Themes Category */}
                <SettingsCategoryRow
                  icon={Palette}
                  iconBg="rgba(236, 72, 153, 0.15)"
                  iconColor="#ec4899"
                  title="Appearance & Themes"
                  badgeText={currentThemeObj.name.split(' ')[0]}
                  badgeBg="rgba(255, 255, 255, 0.08)"
                  badgeColor="var(--text-muted)"
                  onClick={() => setActiveSection('themes')}
                />

                {/* 5. App Info & Legal Category */}
                <SettingsCategoryRow
                  icon={Info}
                  iconBg="rgba(56, 189, 248, 0.15)"
                  iconColor="#38bdf8"
                  title="App Info & Legal"
                  onClick={() => setActiveSection('about')}
                />

                {/* App Feature Tour Direct Shortcut */}
                <SettingsCategoryRow
                  icon={Compass}
                  iconBg="linear-gradient(135deg, #6366f1, #a855f7)"
                  iconColor="#fff"
                  title="Feature Tour Guide"
                  cardBg="linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(168, 85, 247, 0.12))"
                  cardBorder="1px solid rgba(99, 102, 241, 0.3)"
                  onClick={() => setShowTourModal(true)}
                />
              </div>

              {/* Account Management & Logout */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border)', paddingTop: '1rem', marginTop: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={16} color="var(--accent)" />
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Switch Account
                    </span>
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {savedAccounts?.length || 1} saved
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(savedAccounts && savedAccounts.length > 0 ? savedAccounts : [{
                    id: user?.id,
                    username: user?.username,
                    displayName: user?.displayName || user?.username,
                    avatar: user?.avatar || ''
                  }]).map(acc => {
                    const isActive = acc.id === user?.id || acc.username === user?.username;
                    return (
                      <div
                        key={acc.id || acc.username}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 12px',
                          borderRadius: '12px',
                          background: isActive ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-card)',
                          border: isActive ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                          gap: '10px'
                        }}
                      >
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1, cursor: isActive ? 'default' : 'pointer' }}
                          onClick={() => {
                            if (!isActive) {
                              switchAccount(acc.id);
                              onClose();
                            }
                          }}
                        >
                          <img
                            src={acc.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${acc.username}`}
                            alt={acc.displayName}
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: isActive ? '2px solid var(--accent)' : '1px solid var(--border)'
                            }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {acc.displayName || acc.username}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              @{acc.username}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          {isActive ? (
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent)', background: 'var(--bg-card)', padding: '3px 8px', borderRadius: '8px', border: '1px solid var(--accent)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Check size={12} /> Active
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                switchAccount(acc.id);
                                onClose();
                              }}
                              className="btn-primary"
                              style={{ padding: '4px 10px', fontSize: '0.76rem', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                            >
                              <ArrowRightLeft size={12} /> Switch
                            </button>
                          )}

                          {!isActive && savedAccounts?.length > 1 && (
                            <button
                              onClick={() => removeSavedAccount(acc.id)}
                              title="Remove saved account"
                              className="icon-btn-ghost"
                              style={{ padding: '4px', color: 'var(--text-muted)', borderRadius: '6px' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <button
                    onClick={() => {
                      onClose();
                      addAccount();
                    }}
                    style={{
                      width: '100%',
                      background: 'var(--bg-card)',
                      padding: '10px 12px',
                      border: '1px dashed var(--accent)',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      color: 'var(--accent)',
                      fontWeight: 600,
                      fontSize: '0.84rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Plus size={16} /> Add / Log in Another Account
                  </button>
                </div>

                {/* Logout Button */}
                <button
                  type="button"
                  onClick={() => { onClose(); logout(); }}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '10px',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: 'var(--text-main)',
                    fontWeight: 600,
                    fontSize: '0.86rem',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    marginTop: '4px'
                  }}
                >
                  <LogOut size={16} /> Logout Account
                </button>
              </div>
            </>
          )}

          {/* ==============================================================
              VIEW 1: NOTIFICATIONS SECTION
              ============================================================== */}
          {activeSection === 'notifications' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                onClick={handleToggleNotifications}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  padding: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: notificationsEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {notificationsEnabled ? <Bell size={18} color="#10b981" /> : <BellOff size={18} color="#ef4444" />}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      Message Notifications
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '1px 6px', borderRadius: '6px', background: notificationsEnabled ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)', color: notificationsEnabled ? '#10b981' : '#ef4444' }}>
                        {notificationsEnabled ? 'ENABLED' : 'MUTED'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {notificationsEnabled
                        ? 'Sound, pop-up alerts & push notifications are active'
                        : 'All notification sounds and visual popups are muted'}
                    </div>
                  </div>
                </div>

                <div style={{
                  width: '38px',
                  height: '22px',
                  borderRadius: '11px',
                  background: notificationsEnabled ? '#10b981' : 'var(--border)',
                  position: 'relative',
                  transition: 'all 0.2s ease',
                  flexShrink: 0
                }}>
                  <div style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: '#fff',
                    position: 'absolute',
                    top: '2px',
                    left: notificationsEnabled ? '18px' : '2px',
                    transition: 'all 0.2s ease'
                  }} />
                </div>
              </div>

              {/* In-App Chat Sounds & Haptics Toggle Card */}
              <div
                onClick={handleToggleChatSounds}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '16px',
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '12px',
                    background: chatSoundsEnabled ? 'rgba(56, 189, 248, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {chatSoundsEnabled ? <Volume2 size={18} color="#38bdf8" /> : <VolumeX size={18} color="#ef4444" />}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      In-App Chat Sounds & Haptics
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '1px 6px', borderRadius: '6px', background: chatSoundsEnabled ? 'rgba(56, 189, 248, 0.2)' : 'rgba(239, 68, 68, 0.2)', color: chatSoundsEnabled ? '#38bdf8' : '#ef4444' }}>
                        {chatSoundsEnabled ? 'ENABLED' : 'MUTED'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {chatSoundsEnabled
                        ? 'Crisp pop sound on send, sweet chime on incoming, and subtle micro-haptics'
                        : 'In-app chat sounds and send pops are muted'}
                    </div>
                  </div>
                </div>

                <div style={{
                  width: '38px',
                  height: '22px',
                  borderRadius: '11px',
                  background: chatSoundsEnabled ? '#38bdf8' : 'var(--border)',
                  position: 'relative',
                  transition: 'all 0.2s ease',
                  flexShrink: 0
                }}>
                  <div style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: '#fff',
                    position: 'absolute',
                    top: '2px',
                    left: chatSoundsEnabled ? '18px' : '2px',
                    transition: 'all 0.2s ease'
                  }} />
                </div>
              </div>

              {/* Notification Details & Test Card */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid var(--border)',
                borderRadius: '14px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  When notifications are enabled, you receive instant alerts for incoming chats, group mentions, and voice/video calls even when the app is in the background.
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const granted = await requestNotificationPermission(true, token);
                    if (granted) {
                      showPushNotification('PulseChat Test Alert 🔔', 'Your notification system is working perfectly!');
                    } else {
                      alert('Please grant notification permission in your browser or device system settings.');
                    }
                  }}
                  className="btn-secondary"
                  style={{
                    padding: '8px 14px',
                    fontSize: '0.82rem',
                    borderRadius: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <Bell size={14} color="var(--accent)" /> Send Test Notification Alert
                </button>
              </div>

              {/* Specific Chat Notification Search & Mute Manager */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <BellOff size={18} color="var(--accent)" />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        Chat Notifications & Mute List
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Search contacts to toggle notifications ON or OFF individually
                      </div>
                    </div>
                  </div>
                  {mutedChatIds.length > 0 && (
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.18)', color: '#ef4444' }}>
                      {mutedChatIds.length} Muted
                    </span>
                  )}
                </div>

                {/* Search Bar */}
                <div style={{ position: 'relative' }}>
                  <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={notificationSearchQuery}
                    onChange={(e) => setNotificationSearchQuery(e.target.value)}
                    placeholder="Search contact or username..."
                    style={{
                      width: '100%',
                      padding: '8px 12px 8px 34px',
                      borderRadius: '10px',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-main)',
                      color: 'var(--text-main)',
                      fontSize: '0.82rem',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* Contact List with Toggle */}
                <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {filteredNotificationContacts.length > 0 ? (
                    filteredNotificationContacts.map(c => {
                      const cid = user?.id && c.id ? [user.id, c.id].sort().join('_') : c.id;
                      const isMuted = isChatMuted(cid);
                      return (
                        <div
                          key={c.id}
                          onClick={() => handleToggleChatMuteInSettings(c)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            background: isMuted ? 'rgba(239, 68, 68, 0.08)' : 'var(--hover-bg)',
                            border: isMuted ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid var(--border)',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                            <img
                              src={c.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${c.username || c.name}`}
                              alt=""
                              style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0, overflow: 'hidden' }}>
                              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {c.name}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: isMuted ? '#ef4444' : 'var(--text-muted)' }}>
                                {isMuted ? '🔕 Notifications Muted' : '🔔 Notifications Active'}
                              </div>
                            </div>
                          </div>

                          {/* Toggle Switch */}
                          <div style={{
                            width: '38px',
                            height: '22px',
                            borderRadius: '11px',
                            background: !isMuted ? '#10b981' : 'var(--border)',
                            position: 'relative',
                            transition: 'all 0.2s ease',
                            flexShrink: 0,
                            marginLeft: '8px'
                          }}>
                            <div style={{
                              width: '18px',
                              height: '18px',
                              borderRadius: '50%',
                              background: '#fff',
                              position: 'absolute',
                              top: '2px',
                              left: !isMuted ? '18px' : '2px',
                              transition: 'all 0.2s ease'
                            }} />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ textAlign: 'center', padding: '1.2rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      No contacts found
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              VIEW 2: PRIVACY & SECURITY SECTION
              ============================================================== */}
          {activeSection === 'privacy' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* App Lock (PIN Security) Card */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div
                  onClick={handleToggleAppLock}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: appLockEnabledState ? 'rgba(16, 185, 129, 0.15)' : 'var(--hover-bg)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <Lock size={20} color={appLockEnabledState ? '#10b981' : 'var(--text-muted)'} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        App Lock (PIN Protection)
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '1px 6px', borderRadius: '6px', background: appLockEnabledState ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.08)', color: appLockEnabledState ? '#10b981' : 'var(--text-muted)' }}>
                          {appLockEnabledState ? 'ACTIVE' : 'OFF'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Require 4-digit PIN to open PulseChat on this device
                      </div>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <div style={{
                    width: '38px',
                    height: '22px',
                    borderRadius: '11px',
                    background: appLockEnabledState ? '#10b981' : 'var(--border)',
                    position: 'relative',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}>
                    <div style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      background: '#fff',
                      position: 'absolute',
                      top: '2px',
                      left: appLockEnabledState ? '18px' : '2px',
                      transition: 'all 0.2s ease'
                    }} />
                  </div>
                </div>

                {appLockEnabledState && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                    {biometricSupportedState && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div
                          onClick={handleToggleBiometricUnlock}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            cursor: biometricBusy ? 'wait' : 'pointer',
                            gap: '10px',
                            padding: '4px 0'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: '10px',
                              background: biometricEnabledState ? 'rgba(16, 185, 129, 0.15)' : 'var(--hover-bg)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              <Fingerprint size={18} color={biometricEnabledState ? '#10b981' : 'var(--text-muted)'} />
                            </div>
                            <div>
                              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                Fingerprint / Face Unlock
                              </div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                {biometricBusy
                                  ? 'Waiting for device biometric...'
                                  : 'Unlock App & Locked Chats in 1 tap (PIN stays as backup)'}
                              </div>
                            </div>
                          </div>
                          <div style={{
                            width: '38px',
                            height: '22px',
                            borderRadius: '11px',
                            background: biometricEnabledState ? '#10b981' : 'var(--border)',
                            position: 'relative',
                            transition: 'all 0.2s ease',
                            flexShrink: 0
                          }}>
                            <div style={{
                              width: '18px',
                              height: '18px',
                              borderRadius: '50%',
                              background: '#fff',
                              position: 'absolute',
                              top: '2px',
                              left: biometricEnabledState ? '18px' : '2px',
                              transition: 'all 0.2s ease'
                            }} />
                          </div>
                        </div>
                        {biometricStatusMsg && (
                          <div style={{ fontSize: '0.71rem', color: biometricEnabledState ? '#10b981' : '#f59e0b', paddingLeft: '44px' }}>
                            {biometricStatusMsg}
                          </div>
                        )}
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setAppLockPinMode('change');
                          setShowAppLockPinModal(true);
                        }}
                        className="btn-secondary"
                        style={{
                          padding: '6px 14px',
                          fontSize: '0.78rem',
                          borderRadius: '8px',
                          cursor: 'pointer'
                        }}
                      >
                        Change PIN 🔑
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* WhatsApp-Style Ghost Mode / Stealth Read Settings */}
              <div style={{
                background: 'var(--bg-card)',
                border: isGhostModeExpanded ? '1px solid rgba(192, 132, 252, 0.4)' : '1px solid var(--border)',
                borderRadius: '16px',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: isGhostModeExpanded ? '12px' : '0px',
                transition: 'all 0.2s ease'
              }}>
                {/* Clickable Card Header */}
                <div
                  onClick={() => setIsGhostModeExpanded(prev => !prev)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(192, 132, 252, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Ghost size={20} color="#c084fc" />
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      Ghost Mode (Stealth Read)
                      <span style={{
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '6px',
                        background: ghostModeType === 'all' ? 'rgba(192, 132, 252, 0.25)' : (ghostModeType === 'specific' ? 'rgba(99, 102, 241, 0.25)' : 'rgba(255, 255, 255, 0.08)'),
                        color: ghostModeType === 'all' ? '#c084fc' : (ghostModeType === 'specific' ? '#818cf8' : 'var(--text-muted)')
                      }}>
                        {ghostModeType === 'all' ? 'EVERYONE (ON)' : (ghostModeType === 'specific' ? `${ghostChatIds.length} SPECIFIC CHATS` : 'OFF')}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={18}
                    color="var(--text-muted)"
                    style={{
                      transform: isGhostModeExpanded ? 'rotate(90deg)' : 'none',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0,
                      marginLeft: '8px'
                    }}
                  />
                </div>

                {/* Collapsible Options Container */}
                {isGhostModeExpanded && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                    {/* Option 1: All Chats */}
                    <div
                      onClick={() => handleSelectGhostModeType('all')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '12px',
                        background: ghostModeType === 'all' ? 'rgba(192, 132, 252, 0.15)' : 'var(--hover-bg)',
                        border: ghostModeType === 'all' ? '1px solid #c084fc' : '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: ghostModeType === 'all' ? '5px solid #c084fc' : '2px solid var(--text-muted)', boxSizing: 'border-box' }} />
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)' }}>
                            All Chats (Everyone)
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            Disable blue ticks across all contacts and chats at once
                          </div>
                        </div>
                      </div>
                      {ghostModeType === 'all' && <Check size={16} color="#c084fc" />}
                    </div>

                    {/* Option 2: Specific Chats Only */}
                    <div
                      onClick={() => handleSelectGhostModeType('specific')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '12px',
                        background: ghostModeType === 'specific' ? 'rgba(99, 102, 241, 0.15)' : 'var(--hover-bg)',
                        border: ghostModeType === 'specific' ? '1px solid var(--accent)' : '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: ghostModeType === 'specific' ? '5px solid var(--accent)' : '2px solid var(--text-muted)', boxSizing: 'border-box' }} />
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)' }}>
                            Specific Chats Only ({ghostChatIds.length} Selected)
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            Choose custom contacts to read incognito
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleSelectGhostModeType('specific'); setShowGhostChatPicker(prev => !prev); }}
                        style={{
                          background: 'var(--accent)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '4px 10px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {showGhostChatPicker ? 'Hide Contacts' : 'Select Contacts'}
                      </button>
                    </div>

                    {/* Option 3: OFF (Normal Blue Ticks) */}
                    <div
                      onClick={() => handleSelectGhostModeType('none')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '12px',
                        background: ghostModeType === 'none' ? 'rgba(255, 255, 255, 0.06)' : 'var(--hover-bg)',
                        border: ghostModeType === 'none' ? '1px solid var(--text-muted)' : '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: ghostModeType === 'none' ? '5px solid var(--text-muted)' : '2px solid var(--text-muted)', boxSizing: 'border-box' }} />
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)' }}>
                            Disabled (Normal Blue Ticks)
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            Everyone can see double blue ticks when you read
                          </div>
                        </div>
                      </div>
                      {ghostModeType === 'none' && <Check size={16} color="var(--text-muted)" />}
                    </div>

                    {/* Specific Chat Selector & Search Bar */}
                    {ghostModeType === 'specific' && showGhostChatPicker && (
                      <div style={{
                        marginTop: '8px',
                        padding: '12px',
                        background: 'rgba(0,0,0,0.25)',
                        border: '1px solid var(--border)',
                        borderRadius: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px'
                      }}>
                        {/* Search Input */}
                        <div style={{ position: 'relative' }}>
                          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                          <input
                            type="text"
                            value={ghostSearchQuery}
                            onChange={(e) => setGhostSearchQuery(e.target.value)}
                            placeholder="Search friend or chat username..."
                            style={{
                              width: '100%',
                              padding: '7px 10px 7px 32px',
                              borderRadius: '8px',
                              border: '1px solid var(--border)',
                              background: 'var(--bg-main)',
                              color: 'var(--text-main)',
                              fontSize: '0.8rem',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>

                        {/* Contacts List */}
                        <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {filteredGhostContacts.length > 0 ? (
                            filteredGhostContacts.map(c => {
                              const isSelected = ghostChatIds.some(id => id === c.id || (c.username && id === c.username) || (c.chatId && id === c.chatId));
                              return (
                                <div
                                  key={c.id}
                                  onClick={() => toggleChatInGhostMode(c.id)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    background: isSelected ? 'rgba(192, 132, 252, 0.12)' : 'var(--hover-bg)',
                                    cursor: 'pointer',
                                    border: isSelected ? '1px solid rgba(192, 132, 252, 0.4)' : '1px solid transparent'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                    <img
                                      src={c.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${c.username || c.name}`}
                                      alt=""
                                      style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
                                    />
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {c.name}
                                      </div>
                                      {c.username && (
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                          @{c.username}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div style={{
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    background: isSelected ? '#c084fc' : 'rgba(255,255,255,0.08)',
                                    color: isSelected ? '#000' : 'var(--text-muted)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    {isSelected ? (
                                      <>
                                        <Ghost size={12} />
                                        <span>GHOST ON</span>
                                      </>
                                    ) : (
                                      <span>OFF</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <div style={{ textAlign: 'center', padding: '12px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              No chats or contacts found
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Hide Online Status (Incognito) */}
              <div
                onClick={() => {
                  if (!user?.isPro) {
                    setShowProModal(true);
                    return;
                  }
                  toggleHideOnlineStatus(!user?.hideOnlineStatus);
                }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: user?.hideOnlineStatus ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <EyeOff size={18} color={user?.hideOnlineStatus ? '#f59e0b' : 'var(--text-muted)'} />
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    Hide Online Status
                    <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '1px 5px', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.2)', color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                      <Crown size={10} /> PRO
                    </span>
                  </div>
                </div>
                <div style={{
                  width: '38px',
                  height: '22px',
                  borderRadius: '11px',
                  background: user?.hideOnlineStatus ? '#f59e0b' : 'var(--border)',
                  position: 'relative',
                  transition: 'all 0.2s ease',
                  flexShrink: 0
                }}>
                  <div style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: '#fff',
                    position: 'absolute',
                    top: '2px',
                    left: user?.hideOnlineStatus ? '18px' : '2px',
                    transition: 'all 0.2s ease'
                  }} />
                </div>
              </div>

              {/* App Camouflage / Fake App Icon Section */}
              <div style={{
                background: 'var(--bg-card)',
                border: isCamouflageExpanded ? '1px solid rgba(234, 88, 12, 0.4)' : '1px solid var(--border)',
                borderRadius: '16px',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: isCamouflageExpanded ? '12px' : '0px',
                transition: 'all 0.2s ease'
              }}>
                {/* Clickable Card Header */}
                <div
                  onClick={() => setIsCamouflageExpanded(prev => !prev)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(234, 88, 12, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <span style={{ fontSize: '1.2rem' }}>🎭</span>
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      App Camouflage (Fake App Icon)
                      <span style={{ fontSize: '0.65rem', padding: '2px 6px', borderRadius: '6px', background: 'rgba(234, 88, 12, 0.2)', color: '#fb923c', fontWeight: 700 }}>
                        {DISGUISE_PRESETS.find(p => p.id === currentDisguise)?.name || 'Default'}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={18}
                    color="var(--text-muted)"
                    style={{
                      transform: isCamouflageExpanded ? 'rotate(90deg)' : 'none',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0,
                      marginLeft: '8px'
                    }}
                  />
                </div>

                {/* Collapsible Presets Container */}
                {isCamouflageExpanded && (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                    gap: '8px',
                    marginTop: '6px',
                    borderTop: '1px solid var(--border)',
                    paddingTop: '12px'
                  }}>
                    {DISGUISE_PRESETS.map((preset) => (
                      <SettingsDisguiseButton
                        key={preset.id}
                        preset={preset}
                        isSelected={currentDisguise === preset.id}
                        onSelect={() => handleSelectDisguise(preset.id)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Change Password Section */}
              <div style={{
                background: 'var(--bg-card)',
                border: isChangePasswordExpanded ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid var(--border)',
                borderRadius: '16px',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: isChangePasswordExpanded ? '12px' : '0px',
                transition: 'all 0.2s ease'
              }}>
                {/* Clickable Card Header */}
                <div
                  onClick={() => setIsChangePasswordExpanded(prev => !prev)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Lock size={20} color="var(--accent)" />
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      Change Password
                      <span style={{ fontSize: '0.65rem', padding: '2px 6px', borderRadius: '6px', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--accent)', fontWeight: 700 }}>
                        Security
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={18}
                    color="var(--text-muted)"
                    style={{
                      transform: isChangePasswordExpanded ? 'rotate(90deg)' : 'none',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0,
                      marginLeft: '8px'
                    }}
                  />
                </div>

                {/* Collapsible Form Container */}
                {isChangePasswordExpanded && (
                  <div style={{ marginTop: '6px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                    <ChangePasswordForm isCardView={true} />
                  </div>
                )}
              </div>

              {/* Blocked Contacts Manager Button */}
              <div
                onClick={() => {
                  setShowBlockedModal(true);
                  fetchBlockedList();
                }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Ban size={18} color="#ef4444" />
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>Blocked Contacts</div>
                </div>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', background: 'var(--hover-bg)', padding: '2px 8px', borderRadius: '12px' }}>
                  {user?.blockedUsers?.length || 0}
                </span>
              </div>

              {/* Panic Wipe Button */}
              {openPanicModal && (
                <button
                  type="button"
                  onClick={() => { onClose(); openPanicModal(); }}
                  style={{
                    width: '100%',
                    background: 'rgba(239, 68, 68, 0.08)',
                    padding: '12px 14px',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    borderRadius: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ShieldAlert size={18} color="#ef4444" />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#ef4444' }}>Panic Wipe Chats</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Immediately wipe active chats on this device</div>
                    </div>
                  </div>
                  <ChevronRight size={18} color="#ef4444" />
                </button>
              )}

              {/* Permanent Account Deletion Card */}
              <div style={{
                background: 'rgba(239, 68, 68, 0.06)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: '14px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                marginTop: '6px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Trash2 size={16} color="#ef4444" />
                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#ef4444' }}>
                    Delete Account Permanently
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  In accordance with Google Play & privacy policies, you can permanently erase your account, all chats, and user profile data.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteReason('');
                    setDeleteDetail('');
                    setDeleteConfirmText('');
                    setDeleteError('');
                    setShowDeleteModal(true);
                  }}
                  style={{
                    marginTop: '4px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    background: '#ef4444',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <Trash2 size={14} /> Request Permanent Account Deletion
                </button>
              </div>
            </div>
          )}

          {/* ==============================================================
              VIEW 3: STORAGE & DATA CLEANUP SECTION (Local Storage & Cache)
              ============================================================== */}
          {activeSection === 'storage' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* WhatsApp-Style Device Backup & Restore (Zero Cloud Bandwidth) */}
              <ChatBackupSection currentUser={user} />

              {/* WhatsApp-Style Manage Device Storage (Collapsible: User Enters Days & Cleans Storage) */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(99, 102, 241, 0.08))',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: '16px',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: isCustomCleanerOpen ? '14px' : '0px',
                transition: 'all 0.2s ease',
                willChange: 'transform',
                transform: 'translateZ(0)'
              }}>
                {/* Header Row (Tap to expand/collapse) */}
                <div
                  onClick={() => setIsCustomCleanerOpen(prev => !prev)}
                  className="interactive-tap"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <HardDrive size={18} color="#10b981" />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        Manage Device Storage
                      </h4>
                      <p style={{ margin: '2px 0 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Clean old messages & media from your phone to free up space
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ChevronRight
                      size={18}
                      color="var(--text-muted)"
                      style={{
                        transform: isCustomCleanerOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s ease'
                      }}
                    />
                  </div>
                </div>

                {/* Collapsible Content: Only opens when user clicks */}
                {isCustomCleanerOpen && (
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    borderTop: '1px solid rgba(16, 185, 129, 0.15)',
                    paddingTop: '12px'
                  }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      Enter the number of days below. All messages and media older than this threshold will be cleaned from your phone's local storage and cache, freeing up space while keeping your recent chats intact.
                    </div>

                    {/* Days Input and Quick Chips */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        Delete messages older than (in Days):
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={cleanupDays}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') {
                              setCleanupDays('');
                            } else {
                              const num = parseInt(val, 10);
                              setCleanupDays(isNaN(num) ? '' : String(Math.max(1, num)));
                            }
                          }}
                          placeholder="Enter total days"
                          style={{
                            width: '160px',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-main)',
                            fontWeight: 600,
                            fontSize: '0.86rem',
                            outline: 'none'
                          }}
                        />
                        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Days
                        </span>
                      </div>

                      {/* Preset Quick Chips */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                        {[7, 15, 30, 60, 90].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setCleanupDays(String(d))}
                            style={{
                              padding: '5px 12px',
                              fontSize: '0.74rem',
                              borderRadius: '8px',
                              border: Number(cleanupDays) === d ? '1px solid #10b981' : '1px solid var(--border)',
                              background: Number(cleanupDays) === d ? '#10b981' : 'rgba(255, 255, 255, 0.05)',
                              color: Number(cleanupDays) === d ? '#000' : 'var(--text-main)',
                              cursor: 'pointer',
                              fontWeight: Number(cleanupDays) === d ? 700 : 500,
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {d} Days
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Clean Button */}
                    <button
                      type="button"
                      onClick={handleRunInstantCleanup}
                      disabled={cleaningStorage}
                      style={{
                        marginTop: '4px',
                        border: 'none',
                        outline: 'none',
                        cursor: cleaningStorage ? 'wait' : 'pointer',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        color: '#000',
                        background: '#10b981',
                        padding: '10px 16px',
                        borderRadius: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {cleaningStorage ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Cleaning Device Storage & Cache...</span>
                        </>
                      ) : (
                        <>
                          <HardDrive size={16} />
                          <span>Clean Device Storage Now {cleanupDays ? `(${cleanupDays}+ Days Old)` : ''}</span>
                        </>
                      )}
                    </button>

                    {cleanupResult && (
                      <div style={{
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        color: cleanupResult.type === 'success' ? '#10b981' : '#ef4444',
                        background: cleanupResult.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        textAlign: 'center',
                        border: cleanupResult.type === 'success' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                      }}>
                        {cleanupResult.msg}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==============================================================
              VIEW 4: APPEARANCE & THEMES SECTION
              ============================================================== */}
          {activeSection === 'themes' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Select an interface theme. Midnight AMOLED themes are optimized for battery saving on AMOLED / OLED mobile screens.
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {THEMES.map(t => {
                  const isUserProActive = Boolean(user?.isPro && user?.proExpiresAt && new Date(user.proExpiresAt) > new Date());
                  const isLocked = t.isPro && !isUserProActive;
                  const isSelected = theme === t.id;

                  return (
                    <SettingsThemeOption
                      key={t.id}
                      themeItem={t}
                      isSelected={isSelected}
                      isLocked={isLocked}
                      onSelect={() => {
                        if (isLocked) {
                          setShowProModal(true);
                          return;
                        }
                        changeTheme(t.id);
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* ==============================================================
              VIEW 5: APP INFO, CONTACT & LEGAL SECTION
              ============================================================== */}
          {activeSection === 'about' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* App Info Card */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '16px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px'
              }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'linear-gradient(135deg, #6366f1, #a855f7)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.4rem', fontWeight: 800 }}>
                  ⚡
                </div>
                <h4 style={{ margin: '4px 0 0 0', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  PulseChat — Couples &amp; Besties Space
                </h4>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Version 2.5.0 (Build 2026.12) • Package: <code style={{ fontSize: '0.72rem' }}>com.pulsechat.app</code>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Watch Movies Together • Vibe to Music • Play Games • Private Chat
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px', marginTop: '4px' }}>
                  <span style={{ fontSize: '0.7rem', color: '#10b981', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                    ● Connected &amp; E2EE Ready
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#818cf8', background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.3)', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                    🛡️ Developer: Prashant Kumar
                  </span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Support: prashantsharma851112@gmail.com
                </div>
              </div>

              {/* Direct Support Message Form (Collapsed by default) */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: isSupportOpen ? '12px' : '0px'
              }}>
                <button
                  type="button"
                  onClick={() => setIsSupportOpen(prev => !prev)}
                  style={{
                    width: '100%',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    textAlign: 'left',
                    color: 'inherit'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <MessageSquare size={16} color="var(--accent)" />
                    </div>
                    <div>
                      <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', display: 'block' }}>
                        Direct Support &amp; Helpdesk
                      </span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Send a message directly to Admin Dashboard
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    size={18}
                    color="var(--text-muted)"
                    style={{
                      transform: isSupportOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0
                    }}
                  />
                </button>

                {isSupportOpen && (
                  <>

                {/* Important Notice: Response to Registered Email */}
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  fontSize: '0.78rem',
                  color: 'var(--text-main)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px'
                }}>
                  <Info size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 700, color: '#38bdf8', marginBottom: '2px' }}>
                      Official Email Response Guarantee
                    </div>
                    <div>
                      When you submit your query, our Admin will review it and send the response directly to your registered email address.
                    </div>
                  </div>
                </div>

                {/* Success Message Banner */}
                {supportSuccessMsg && (
                  <div style={{
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#10b981',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    lineHeight: 1.4,
                    whiteSpace: 'pre-line'
                  }}>
                    {supportSuccessMsg}
                  </div>
                )}

                {/* Error Banner */}
                {supportError && (
                  <div style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: '#ef4444',
                    fontSize: '0.78rem',
                    fontWeight: 600
                  }}>
                    ⚠️ {supportError}
                  </div>
                )}

                {/* Form Fields */}
                <form onSubmit={handleSupportSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* Registered Email Confirmation */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                      Registered Email (where reply will be received):
                    </label>
                    <input
                      type="email"
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      placeholder="your.registered.email@example.com"
                      required
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-main)',
                        fontSize: '0.82rem',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  {/* Topic / Subject Selection */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                      Query Topic / Category:
                    </label>
                    <select
                      value={supportSubject}
                      onChange={(e) => setSupportSubject(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-main)',
                        fontSize: '0.82rem',
                        outline: 'none',
                        boxSizing: 'border-box',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="General Query">💬 General Query / Help</option>
                      <option value="Bug Report / App Issue">🐛 Bug Report / App Issue</option>
                      <option value="Account & Login Support">🔐 Account & Login Support</option>
                      <option value="Pulse VIP / Subscription">👑 Pulse VIP / Subscription Query</option>
                      <option value="Refund & Billing">💳 Refund & Billing</option>
                      <option value="Feature Suggestion">💡 Feature Suggestion</option>
                      <option value="Other Inquiry">📝 Other Inquiry</option>
                    </select>
                  </div>

                  {/* Message Description */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                      Describe your problem or question:
                    </label>
                    <textarea
                      value={supportMessage}
                      onChange={(e) => setSupportMessage(e.target.value)}
                      placeholder="Write your question, issue or feedback here in detail..."
                      rows={4}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-main)',
                        fontSize: '0.82rem',
                        outline: 'none',
                        boxSizing: 'border-box',
                        resize: 'vertical',
                        lineHeight: 1.4
                      }}
                    />
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={supportSubmitting}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                      color: '#ffffff',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.86rem',
                      cursor: supportSubmitting ? 'not-allowed' : 'pointer',
                      opacity: supportSubmitting ? 0.7 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {supportSubmitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Submitting to Admin Dashboard...</span>
                      </>
                    ) : (
                      <>
                        <Send size={15} />
                        <span>Submit Message to Admin</span>
                      </>
                    )}
                  </button>
                </form>
                  </>
                )}
              </div>

              {/* App Feature Tour Trigger */}
              <button
                type="button"
                onClick={() => setShowTourModal(true)}
                style={{
                  width: '100%',
                  background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(168, 85, 247, 0.15))',
                  border: '1px solid rgba(99, 102, 241, 0.35)',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  color: 'var(--text-main)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Compass size={18} color="var(--accent)" />
                  <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Feature Tour Guide</span>
                </div>
                <ChevronRight size={16} color="var(--accent)" />
              </button>

              {/* Legal Policies Grid */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Legal & Compliance
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setLegalViewTab('privacy')}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-main)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Shield size={14} color="#818cf8" /> Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalViewTab('terms')}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-main)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <FileText size={14} color="#818cf8" /> Terms of Service
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalViewTab('refund')}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-main)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <RefreshCw size={14} color="#818cf8" /> Refund Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalViewTab('contact')}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-main)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <HelpCircle size={14} color="#818cf8" /> Support Channel
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalViewTab('pricing')}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-main)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Sparkles size={14} color="#818cf8" /> Plans &amp; Sparks
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalViewTab('delete')}
                    style={{
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1px solid rgba(239, 68, 68, 0.28)',
                      color: '#fca5a5',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Trash2 size={14} color="#ef4444" /> Account Deletion
                  </button>
                </div>
              </div>

              {/* Master Admin Dashboard (Discreetly placed inside App Info & Legal) */}
              {openAdminModal && (
                <div style={{ marginTop: '6px', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                  <button
                    type="button"
                    onClick={() => { onClose(); openAdminModal(); }}
                    className="user-select-card"
                    style={{
                      width: '100%',
                      background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(99, 102, 241, 0.1))',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: 'linear-gradient(135deg, #f59e0b, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                        <ShieldAlert size={17} />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          Master Admin Dashboard
                          {user?.isAdmin && (
                            <span style={{ fontSize: '0.62rem', padding: '1px 6px', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', fontWeight: 800 }}>
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          System control panel, metrics & support desk
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={17} color="#f59e0b" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ==============================================================
            SUB-MODALS (Blocked Contacts, Delete Account, Tour, VIP)
            ============================================================== */}

        {/* Blocked Contacts Sheet */}
        {showBlockedModal && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'var(--bg-card)',
              zIndex: 50,
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div className="modal-header" style={{ padding: '1.2rem 1.4rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Ban size={18} color="#ef4444" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-main)' }}>Blocked Contacts</h3>
              </div>
              <button className="icon-btn-ghost" onClick={() => setShowBlockedModal(false)}><X size={20} /></button>
            </div>

            <div style={{ flex: 1, padding: '1.2rem 1.4rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {loadingBlocked ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem 0', fontSize: '0.9rem' }}>
                  Loading blocked contacts...
                </div>
              ) : blockedList.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 1rem', fontSize: '0.9rem' }}>
                  <Ban size={36} color="var(--text-muted)" style={{ margin: '0 auto 10px auto', opacity: 0.5 }} />
                  <div>No blocked contacts yet.</div>
                  <div style={{ fontSize: '0.76rem', marginTop: '4px' }}>Contacts you block will appear here.</div>
                </div>
              ) : (
                blockedList.map(contact => (
                  <div
                    key={contact.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'rgba(255, 255, 255, 0.04)',
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '10px 14px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <img
                        src={contact.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${contact.username}`}
                        alt={contact.displayName}
                        style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>{contact.displayName || contact.username}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>@{contact.username}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleUnblock(contact.id)}
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Unlock size={13} /> Unblock
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Permanent Account Deletion Modal Overlay */}
        {showDeleteModal && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.85)',
              backdropFilter: 'blur(8px)',
              zIndex: 100,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
          >
            <div
              style={{
                background: 'var(--bg-card)',
                border: '1.5px solid #ef4444',
                borderRadius: '18px',
                padding: '1.4rem',
                maxWidth: '380px',
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                boxShadow: '0 20px 50px rgba(239, 68, 68, 0.35)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Trash2 size={20} color="#ef4444" />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#ef4444' }}>
                    Permanently Delete Account
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Action cannot be undone
                  </p>
                </div>
              </div>

              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                This will permanently delete your account, chats, and files from storage and cloud servers. Please tell us why you are deleting:
              </div>

              {/* Reason Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '5px' }}>
                  Reason for deletion: <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {[
                    'Switching to another account',
                    'Privacy & security concerns',
                    'Too many notifications / distracting',
                    'Not using the app anymore',
                    'Other reason'
                  ].map((r) => (
                    <label
                      key={r}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '0.76rem',
                        color: deleteReason === r ? 'var(--text-main)' : 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '5px 8px',
                        borderRadius: '6px',
                        background: deleteReason === r ? 'rgba(239, 68, 68, 0.12)' : 'transparent',
                        border: deleteReason === r ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid transparent'
                      }}
                    >
                      <input
                        type="radio"
                        name="delete_reason"
                        value={r}
                        checked={deleteReason === r}
                        onChange={() => { setDeleteReason(r); setDeleteError(''); }}
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Confirmation Input */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
                  Type <strong style={{ color: '#ef4444' }}>DELETE</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => { setDeleteConfirmText(e.target.value); setDeleteError(''); }}
                  placeholder="DELETE"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid var(--border)',
                    color: '#ef4444',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    letterSpacing: '0.05em',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {deleteError && (
                <div style={{ color: '#ef4444', fontSize: '0.74rem', fontWeight: 600 }}>
                  ⚠️ {deleteError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  disabled={isDeletingAccount}
                  onClick={() => setShowDeleteModal(false)}
                  className="btn-secondary"
                  style={{ flex: 1, padding: '8px', borderRadius: '8px', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeletingAccount || !deleteReason || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  onClick={handleDeleteAccountSubmit}
                  style={{
                    flex: 1,
                    padding: '8px',
                    borderRadius: '8px',
                    background: '#ef4444',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: (isDeletingAccount || !deleteReason || deleteConfirmText.trim().toUpperCase() !== 'DELETE') ? 'not-allowed' : 'pointer',
                    opacity: (isDeletingAccount || !deleteReason || deleteConfirmText.trim().toUpperCase() !== 'DELETE') ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px'
                  }}
                >
                  {isDeletingAccount ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 size={14} />
                      <span>Delete Account</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Feature Tour Modal Triggered from Settings */}
        {showTourModal && (
          <AppFeatureTourModal
            onClose={() => setShowTourModal(false)}
            onOpenPro={() => {
              setShowTourModal(false);
              setShowProModal(true);
            }}
          />
        )}

        {/* Pulse Pro / VIP Modal */}
        {showProModal && (
          <React.Suspense fallback={<ModalLoadingFallback />}><PulseProModal
            initialTab="pro"
            onClose={() => setShowProModal(false)}
          /></React.Suspense>
        )}

        {/* Legal Policies Modal (Privacy, Terms, Refund, Contact) */}
        {legalViewTab && (
          <LegalModal
            initialTab={legalViewTab}
            onClose={() => setLegalViewTab(null)}
          />
        )}

        {/* App Lock PIN Modal */}
        {showAppLockPinModal && (
          <PinLockModal
            isOpen={true}
            mode={appLockPinMode}
            title={appLockPinMode === 'setup' ? 'Set App Lock PIN' : (appLockPinMode === 'change' ? 'Change Security PIN' : 'Verify Security PIN')}
            description={appLockPinMode === 'setup' ? 'Create a 4-digit PIN to secure PulseChat' : (appLockPinMode === 'change' ? 'Verify your current PIN, then choose a new PIN' : 'Enter your 4-digit PIN to continue')}
            onSuccess={handleAppLockPinSuccess}
            onClose={() => setShowAppLockPinModal(false)}
            onCancel={() => setShowAppLockPinModal(false)}
          />
        )}
      </div>
    </div>
  );
}
