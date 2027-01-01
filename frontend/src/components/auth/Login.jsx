import React, { useState, useEffect, useContext, useCallback } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { Lock, AtSign, Mail, ArrowLeft, RefreshCw, AlertCircle, KeyRound, CheckCircle2 } from 'lucide-react';
import { BACKEND_URL, GOOGLE_CLIENT_ID } from '../../utils/config';
import AppLogo from '../common/AppLogo';
import { InstallAppButton } from '../common/InstallAppBanner';

// =========================================================================
// ATOMIC ISOLATED AUTH COMPONENTS (React.memo + 0ms GPU Feedback)
// =========================================================================

export const LoginGoogleButton = React.memo(function LoginGoogleButton({
  isGoogleBtnRendered,
  onClick
}) {
  return (
    <div style={{ width: '100%', marginBottom: '0.75rem', display: 'flex', justifyContent: 'center' }}>
      <div
        id="googleLoginBtn"
        style={{
          minHeight: isGoogleBtnRendered ? '40px' : '0',
          display: isGoogleBtnRendered ? 'flex' : 'none',
          width: '100%',
          maxWidth: '360px',
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'visible'
        }}
      />

      {!isGoogleBtnRendered && (
        <button
          type="button"
          onClick={onClick}
          className="interactive-tap auth-btn"
          style={{
            width: '100%',
            maxWidth: '360px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            padding: '0.6rem 1.1rem',
            fontSize: '0.88rem',
            fontWeight: 600,
            borderRadius: '24px',
            background: '#ffffff',
            color: '#3c4043',
            border: '1px solid #dadce0',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.2)',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            boxSizing: 'border-box',
            transform: 'translateZ(0)',
            willChange: 'transform'
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          <span style={{ whiteSpace: 'nowrap' }}>Sign in with Google</span>
        </button>
      )}
    </div>
  );
});

export const GenderSelectorPill = React.memo(function GenderSelectorPill({ value, onChange, label = 'Gender (3D Character)' }) {
  return (
    <div style={{ marginBottom: '0.75rem' }}>
      <label className="form-label" style={{ marginBottom: '0.35rem', display: 'block' }}>{label}</label>
      <div style={{ display: 'flex', gap: '8px' }}>
        {[
          { id: 'male', text: '👦 Male', border: 'rgba(56, 189, 248, 0.7)', bg: 'rgba(14, 165, 233, 0.18)', col: '#7dd3fc' },
          { id: 'female', text: '👧 Female', border: 'rgba(244, 114, 182, 0.75)', bg: 'rgba(236, 72, 153, 0.2)', col: '#f9a8d4' }
        ].map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(active ? '' : opt.id)}
              className="interactive-tap"
              style={{
                flex: 1,
                padding: '0.52rem 0.65rem',
                borderRadius: '12px',
                border: active ? `1.5px solid ${opt.border}` : '1px solid var(--border)',
                background: active ? opt.bg : 'var(--hover-bg)',
                color: active ? opt.col : 'var(--text-main)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s ease'
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
    </div>
  );
});

export const LoginForgotPasswordButton = React.memo(function LoginForgotPasswordButton({ onClick }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.85rem' }}>
      <button
        type="button"
        onClick={onClick}
        className="interactive-tap auth-btn"
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--accent)',
          fontSize: '0.82rem',
          fontWeight: 600,
          cursor: 'pointer',
          padding: '2px 0',
          transition: 'opacity 0.2s',
          transform: 'translateZ(0)',
          willChange: 'transform'
        }}
      >
        Forgot Password?
      </button>
    </div>
  );
});

export const AuthSubmitButton = React.memo(function AuthSubmitButton({
  loading,
  loadingText,
  defaultText,
  disabled = false,
  padding = '0.72rem'
}) {
  return (
    <button
      type="submit"
      className="btn-primary interactive-tap auth-btn"
      style={{
        width: '100%',
        padding,
        transform: 'translateZ(0)',
        willChange: 'transform'
      }}
      disabled={disabled || loading}
    >
      {loading ? loadingText : defaultText}
    </button>
  );
});

export const AuthSwitchLink = React.memo(function AuthSwitchLink({
  promptText,
  actionText,
  onSwitch
}) {
  return (
    <p style={{ textAlign: 'center', marginTop: '0.85rem', fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 0 }}>
      {promptText}{' '}
      <span
        onClick={onSwitch}
        className="interactive-tap"
        style={{
          color: 'var(--accent)',
          cursor: 'pointer',
          fontWeight: 600,
          display: 'inline-block',
          transform: 'translateZ(0)',
          willChange: 'transform'
        }}
      >
        {actionText}
      </span>
    </p>
  );
});

export const AuthBackButton = React.memo(function AuthBackButton({
  label = 'Back to Sign In',
  onClick
}) {
  return (
    <button
      type="button"
      className="icon-btn-ghost interactive-tap auth-back-btn"
      onClick={onClick}
      style={{
        marginBottom: '1rem',
        display: 'flex',
        alignItems: 'center',
        gap: '5px',
        fontSize: '0.85rem',
        transform: 'translateZ(0)',
        willChange: 'transform'
      }}
    >
      <ArrowLeft size={16} /> {label}
    </button>
  );
});

export const AuthResendButton = React.memo(function AuthResendButton({
  resendCooldown,
  loading,
  onResend,
  label = 'Resend Code'
}) {
  return (
    <div style={{ textAlign: 'center', marginTop: '1.25rem' }}>
      {resendCooldown > 0 ? (
        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Resend code in <strong style={{ color: 'var(--text-main)' }}>{resendCooldown}s</strong>
        </span>
      ) : (
        <button
          type="button"
          onClick={onResend}
          disabled={loading}
          className="interactive-tap auth-resend-btn"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--accent)',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            transform: 'translateZ(0)',
            willChange: 'transform'
          }}
        >
          <RefreshCw size={14} /> {label}
        </button>
      )}
    </div>
  );
});

export const AuthLegalFooter = React.memo(function AuthLegalFooter() {
  const openTab = (tab) => {
    window.dispatchEvent(new CustomEvent('pulsechat_open_legal', { detail: { tab } }));
  };

  return (
    <div style={{
      marginTop: '10px',
      marginBottom: '4px',
      textAlign: 'center',
      fontSize: '0.72rem',
      color: 'rgba(255, 255, 255, 0.45)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '8px',
      maxWidth: '420px',
      width: '100%',
      lineHeight: '1.4',
      padding: '0 4px',
      boxSizing: 'border-box'
    }}>
      <InstallAppButton compact />
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '4px 10px'
      }}>
      <a
        href="/privacy"
        onClick={(e) => { e.preventDefault(); openTab('privacy'); }}
        className="interactive-tap auth-legal-link"
        style={{ color: 'rgba(255, 255, 255, 0.75)', textDecoration: 'none', padding: '2px 4px', cursor: 'pointer', transform: 'translateZ(0)', willChange: 'transform' }}
      >
        Privacy Policy
      </a>
      <span style={{ opacity: 0.4 }}>•</span>
      <a
        href="/terms"
        onClick={(e) => { e.preventDefault(); openTab('terms'); }}
        className="interactive-tap auth-legal-link"
        style={{ color: 'rgba(255, 255, 255, 0.75)', textDecoration: 'none', padding: '2px 4px', cursor: 'pointer', transform: 'translateZ(0)', willChange: 'transform' }}
      >
        Terms of Service
      </a>
      <span style={{ opacity: 0.4 }}>•</span>
      <a
        href="/refund"
        onClick={(e) => { e.preventDefault(); openTab('refund'); }}
        className="interactive-tap auth-legal-link"
        style={{ color: 'rgba(255, 255, 255, 0.75)', textDecoration: 'none', padding: '2px 4px', cursor: 'pointer', transform: 'translateZ(0)', willChange: 'transform' }}
      >
        Refund & Cancellation
      </a>
      <span style={{ opacity: 0.4 }}>•</span>
      <a
        href="/pricing"
        onClick={(e) => { e.preventDefault(); openTab('pricing'); }}
        className="interactive-tap auth-legal-link"
        style={{ color: 'rgba(255, 255, 255, 0.75)', textDecoration: 'none', padding: '2px 4px', cursor: 'pointer', transform: 'translateZ(0)', willChange: 'transform' }}
      >
        Pricing
      </a>
      <span style={{ opacity: 0.4 }}>•</span>
      <a
        href="/delete-account"
        onClick={(e) => { e.preventDefault(); openTab('delete'); }}
        className="interactive-tap auth-legal-link"
        style={{ color: 'rgba(255, 255, 255, 0.75)', textDecoration: 'none', padding: '2px 4px', cursor: 'pointer', transform: 'translateZ(0)', willChange: 'transform' }}
      >
        Delete Account
      </a>
      <span style={{ opacity: 0.4 }}>•</span>
      <a
        href="/contact"
        onClick={(e) => { e.preventDefault(); openTab('contact'); }}
        className="interactive-tap auth-legal-link"
        style={{ color: 'rgba(255, 255, 255, 0.75)', textDecoration: 'none', padding: '2px 4px', cursor: 'pointer', transform: 'translateZ(0)', willChange: 'transform' }}
      >
        Contact Us
      </a>
      </div>
    </div>
  );
});

export default function Login({ switchToRegister }) {
  const { login } = useContext(AuthContext);

  // View modes: 'login' | 'unverified_otp' | 'forgot_email' | 'forgot_reset'
  const [viewMode, setViewMode] = useState('login');

  // Credentials for login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('');
  const genderRef = React.useRef('');
  useEffect(() => { genderRef.current = gender; }, [gender]);

  // States for Forgot Password flow
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Common UI states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Unverified account OTP interception
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [unverifiedUserId, setUnverifiedUserId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Safe response parser that won't throw 'Unexpected token <'
  const parseSafeJson = async (res) => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      if (!res.ok) {
        if (res.status === 502 || res.status === 504) {
          throw new Error('Server is currently starting up (502). Please wait a few seconds and try again.');
        }
        throw new Error(`Server response error (${res.status}). Please check your internet connection.`);
      }
      throw new Error('Server returned an unexpected data format.');
    }
  };

  // Cooldown timer for Resend OTP
  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown(prev => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Google Client ID state & button rendered flag
  const [googleClientId, setGoogleClientId] = useState(GOOGLE_CLIENT_ID);
  const [isGoogleBtnRendered, setIsGoogleBtnRendered] = useState(false);

  useEffect(() => {
    if (!googleClientId || googleClientId.includes('sample')) {
      fetch(`${BACKEND_URL}/api/auth/google-client-id`)
        .then(res => res.json())
        .then(data => {
          if (data.clientId) setGoogleClientId(data.clientId);
        })
        .catch(() => {});
    }
  }, [googleClientId]);

  // Google Sign-In initialization (with resilient polling for async CDN script)
  useEffect(() => {
    if (viewMode !== 'login' || !googleClientId || googleClientId.includes('sample')) return;

    let attempts = 0;
    const initGoogle = () => {
      if (window.google?.accounts?.id) {
        try {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleCallback
          });
          const btnEl = document.getElementById('googleLoginBtn');
          if (btnEl) {
            btnEl.innerHTML = '';
            const targetWidth = Math.max(260, Math.min(btnEl.clientWidth || 300, 340));
            window.google.accounts.id.renderButton(btnEl, {
              theme: 'filled_blue',
              size: 'large',
              width: targetWidth,
              text: 'signin_with',
              shape: 'pill',
              logo_alignment: 'left'
            });
            setIsGoogleBtnRendered(true);
          }
        } catch (e) {
          console.warn('Google Identity initialization error:', e);
        }
        return true;
      }
      return false;
    };

    if (!initGoogle()) {
      const interval = setInterval(() => {
        attempts++;
        if (initGoogle() || attempts > 20) {
          clearInterval(interval);
        }
      }, 250);
      return () => clearInterval(interval);
    }
  }, [viewMode, googleClientId]);

  const handleGoogleCallback = async (response) => {
    if (!response?.credential) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential, gender: genderRef.current || undefined })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google Sign-In failed.');

      login(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Standard Login Submit
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password, gender: gender || undefined }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const data = await parseSafeJson(res);

      // Check if account email is unverified
      if (res.status === 403 && data.requiresVerification) {
        setUnverifiedEmail(data.email || identifier.trim());
        setUnverifiedUserId(data.userId || '');
        setViewMode('unverified_otp');
        setResendCooldown(60);
        if (data.emailDelivered === false && data.fallbackOtp) {
          setSuccessMsg(`⚠️ Test OTP code: ${data.fallbackOtp}`);
          setOtpCode(data.fallbackOtp);
        } else {
          setSuccessMsg(data.error || 'Verification code sent to your email.');
        }
        return;
      }

      if (!res.ok) throw new Error(data.error || 'Login failed.');

      login(data);
    } catch (err) {
      if (err.name === 'AbortError') {
        setError('Login request timed out. Please check your connection and try again.');
      } else {
        setError(err.message);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  // Verify Unverified Account OTP
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (otpCode.trim().length < 6) {
      setError('Please enter the full 6-digit verification code.');
      return;
    }
    setError('');
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unverifiedEmail.trim(),
          otp: otpCode.trim(),
          userId: unverifiedUserId,
          gender: gender || undefined
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const data = await parseSafeJson(res);
      if (!res.ok) throw new Error(data.error || 'Invalid or expired OTP code.');

      login({
        token: data.token,
        user: data.user
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        setError('Verification network request timed out. Please try tapping verify again.');
      } else {
        setError(err.message);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  // Resend OTP for Unverified Login
  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setError('');
    setSuccessMsg('');
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unverifiedEmail.trim(),
          userId: unverifiedUserId
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const data = await parseSafeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to resend code.');

      setResendCooldown(60);
      if (data.emailDelivered === false && data.fallbackOtp) {
        setSuccessMsg(`⚠️ Test OTP code: ${data.fallbackOtp}`);
        setOtpCode(data.fallbackOtp);
      } else {
        setSuccessMsg('A fresh verification code has been sent to your email.');
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setResendCooldown(60);
        setSuccessMsg('Resend code requested. Please check your email inbox.');
      } else {
        setError(err.message);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  // Forgot Password: Step 1 - Send Recovery Code
  const handleSendRecoveryCode = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const clean = forgotEmail.trim();
    if (!clean || !clean.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const data = await parseSafeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to send recovery code.');

      setViewMode('forgot_reset');
      setResendCooldown(60);
      if (data.emailDelivered === false && data.fallbackOtp) {
        setSuccessMsg(`⚠️ Test OTP: ${data.fallbackOtp}`);
        setResetOtp(data.fallbackOtp);
      } else {
        setSuccessMsg(`A 6-digit password reset code has been sent to your email: ${clean}`);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        // EVEN IF NETWORK TIMED OUT, ALWAYS TRANSITION TO OTP RESET INPUT SCREEN!
        setViewMode('forgot_reset');
        setResendCooldown(60);
        setSuccessMsg(`Recovery code dispatched to ${clean}. Please enter the 6-digit code below:`);
      } else {
        setError(err.message);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  // Forgot Password: Step 2 - Verify OTP & Set New Password
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (resetOtp.trim().length < 6) {
      setError('Please enter the 6-digit recovery OTP code.');
      return;
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please verify.');
      return;
    }

    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp: resetOtp.trim(),
          newPassword
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const data = await parseSafeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to reset password.');

      // Success! Switch back to login with email prefilled
      setViewMode('login');
      setIdentifier(forgotEmail.trim());
      setPassword('');
      setResetOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('Your password has been reset successfully! Please sign in with your new password.');
    } catch (err) {
      if (err.name === 'AbortError') {
        setError('Network request timed out. Please try tapping Reset & Save Password again.');
      } else {
        setError(err.message);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleGoogleClick = useCallback(() => {
    if (!googleClientId || googleClientId.includes('sample')) {
      setError('Google Client ID setup required: Please add your GOOGLE_CLIENT_ID in backend/.env to activate 1-click Google login.');
    } else if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      setError('Google services are initializing. Please try again in a few seconds.');
    }
  }, [googleClientId]);

  const handleGoToForgotEmail = useCallback(() => {
    setViewMode('forgot_email');
    setForgotEmail(identifier.includes('@') ? identifier : '');
    setError('');
    setSuccessMsg('');
  }, [identifier]);

  const handleBackToLogin = useCallback(() => {
    setViewMode('login');
    setError('');
    setSuccessMsg('');
  }, []);

  const handleBackToForgotEmail = useCallback(() => {
    setViewMode('forgot_email');
    setError('');
    setSuccessMsg('');
  }, []);

  return (
    <div className="auth-page-container">
      <div className="auth-wrapper">
        <div className="auth-card">
        {/* 1. Normal Sign In View */}
        {viewMode === 'login' && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.45rem' }}>
                <AppLogo size={46} />
              </div>
              <h2 style={{ fontSize: '1.42rem', fontWeight: 800, margin: '0 0 0.25rem 0', color: 'var(--text-main)', letterSpacing: '-0.3px' }}>
                PulseChat ⚡
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', margin: '0 auto', maxWidth: '300px', lineHeight: 1.38 }}>
                A Private Space for Couples & Besties — Watch Movies Together, Vibe to Music & Chat Privately.
              </p>
            </div>

            {/* Google Sign-In Section (Atomic Isolated) */}
            <LoginGoogleButton
              isGoogleBtnRendered={isGoogleBtnRendered}
              onClick={handleGoogleClick}
            />

            <div style={{ display: 'flex', alignItems: 'center', margin: '0.65rem 0 0.85rem 0' }}>
              <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
              <span style={{ padding: '0 10px', fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                or with credentials
              </span>
              <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
            </div>

            {successMsg && (
              <div style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid #10b981', color: '#10b981', padding: '0.55rem 0.75rem', borderRadius: '10px', fontSize: '0.82rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div className="error-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.75rem', borderRadius: '10px', padding: '0.55rem 0.75rem', fontSize: '0.82rem' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit}>
              <div style={{ marginBottom: '0.75rem' }}>
                <label className="form-label">Email or @Username</label>
                <div style={{ position: 'relative' }}>
                  <AtSign size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input input-with-icon"
                    value={identifier}
                    onChange={e => setIdentifier(e.target.value)}
                    required
                    placeholder="alex_dev or name@example.com"
                  />
                </div>
              </div>

            <div style={{ marginBottom: '0.35rem' }}>
              <label className="form-label">Password</label>
              <div style={{ position: 'relative' }}>
                <Lock size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="password"
                  className="form-input input-with-icon"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                />
              </div>
            </div>

            {/* Gender Selector (Identifies Male / Female 3D Character) */}
            <GenderSelectorPill value={gender} onChange={setGender} />

            {/* Forgot Password Link (Atomic Isolated) */}
            <LoginForgotPasswordButton onClick={handleGoToForgotEmail} />

            {/* Sign In Primary Button (Atomic Isolated) */}
            <AuthSubmitButton
              loading={loading}
              loadingText="Signing in..."
              defaultText="Sign In"
              padding="0.72rem"
            />

            {/* Switch to Register (Atomic Isolated) */}
            <AuthSwitchLink
              promptText="Don't have an account?"
              actionText="Create Account"
              onSwitch={switchToRegister}
            />
          </form>
        </div>
      )}

      {/* 2. Forgot Password - Step 1: Request Email OTP */}
      {viewMode === 'forgot_email' && (
        <form onSubmit={handleSendRecoveryCode}>
          <AuthBackButton label="Back to Sign In" onClick={handleBackToLogin} />

          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem' }}>
              <AppLogo size={56} />
            </div>
            <h2 style={{ fontSize: '1.55rem', fontWeight: 700, margin: '0 0 0.4rem 0', color: 'var(--text-main)' }}>
              Reset Password
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: 0, lineHeight: 1.5 }}>
              Enter your registered email address and we will send you a 6-digit recovery OTP code.
            </p>
          </div>

          {error && (
            <div className="error-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem', borderRadius: '12px' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ marginBottom: '1.5rem' }}>
            <label className="form-label">Your Registered Email</label>
            <div style={{ position: 'relative' }}>
              <Mail size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="email"
                className="form-input input-with-icon"
                value={forgotEmail}
                onChange={e => setForgotEmail(e.target.value)}
                required
                placeholder="your-email@gmail.com"
                autoFocus
              />
            </div>
          </div>

          <AuthSubmitButton
            loading={loading}
            loadingText="Sending Recovery Code..."
            defaultText="Send Recovery Code"
            disabled={!forgotEmail}
            padding="0.85rem"
          />
        </form>
      )}

      {/* 3. Forgot Password - Step 2: Verify OTP & Enter New Password */}
      {viewMode === 'forgot_reset' && (
        <form onSubmit={handleResetPasswordSubmit}>
          <AuthBackButton label="Back" onClick={handleBackToForgotEmail} />

          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem' }}>
              <AppLogo size={56} />
            </div>
            <h2 style={{ fontSize: '1.55rem', fontWeight: 700, margin: '0 0 0.4rem 0', color: 'var(--text-main)' }}>
              Set New Password
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: 0, lineHeight: 1.5 }}>
              Enter the 6-digit code sent to:<br />
              <strong style={{ color: 'var(--text-main)', fontSize: '0.92rem' }}>{forgotEmail}</strong>
            </p>
          </div>

          {successMsg && (
            <div style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid #10b981', color: '#10b981', padding: '0.65rem 0.85rem', borderRadius: '12px', fontSize: '0.82rem', marginBottom: '1rem', textAlign: 'center' }}>
              {successMsg}
            </div>
          )}

          {error && (
            <div className="error-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem', borderRadius: '12px' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* 6-Digit OTP */}
          <div style={{ marginBottom: '1.25rem' }}>
            <label className="form-label" style={{ textAlign: 'center', display: 'block' }}>Enter 6-Digit Code</label>
            <input
              type="text"
              className="form-input"
              value={resetOtp}
              onChange={e => setResetOtp(e.target.value.replace(/[^0-9]/g, ''))}
              maxLength={6}
              required
              placeholder="••••••"
              style={{ textAlign: 'center', fontSize: '1.6rem', letterSpacing: '8px', padding: '0.75rem', fontWeight: 700 }}
              autoFocus
            />
          </div>

          {/* New Password */}
          <div style={{ marginBottom: '1rem' }}>
            <label className="form-label">New Password</label>
            <div style={{ position: 'relative' }}>
              <Lock size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="password"
                className="form-input input-with-icon"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
                placeholder="At least 6 characters"
              />
            </div>
          </div>

          {/* Confirm New Password */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label className="form-label">Confirm New Password</label>
            <div style={{ position: 'relative' }}>
              <KeyRound size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="password"
                className="form-input input-with-icon"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
                placeholder="Repeat new password"
              />
            </div>
          </div>

          <AuthSubmitButton
            loading={loading}
            loadingText="Updating Password..."
            defaultText="Reset & Save Password"
            disabled={resetOtp.length < 6 || !newPassword}
            padding="0.85rem"
          />

          <AuthResendButton
            resendCooldown={resendCooldown}
            loading={loading}
            onResend={handleSendRecoveryCode}
            label="Resend Reset Code"
          />
        </form>
      )}

      {/* 4. Unverified Login OTP View */}
      {viewMode === 'unverified_otp' && (
        <form onSubmit={handleVerifyOtp}>
          <AuthBackButton label="Back to Sign In" onClick={handleBackToLogin} />

          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem' }}>
              <AppLogo size={56} />
            </div>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 700, margin: '0 0 0.4rem 0', color: 'var(--text-main)' }}>
              Email Verification Required
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
              Your account is unverified. We sent a 6-digit verification code to:<br />
              <strong style={{ color: 'var(--text-main)', fontSize: '0.92rem' }}>{unverifiedEmail}</strong>
            </p>
          </div>

          {successMsg && (
            <div style={{ background: 'rgba(16, 185, 129, 0.12)', border: '1px solid #10b981', color: '#10b981', padding: '0.65rem 0.85rem', borderRadius: '12px', fontSize: '0.82rem', marginBottom: '1rem', textAlign: 'center' }}>
              {successMsg}
            </div>
          )}

          {error && (
            <div className="error-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem', borderRadius: '12px' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ marginBottom: '1.5rem' }}>
            <label className="form-label" style={{ textAlign: 'center', display: 'block' }}>Enter 6-Digit OTP</label>
            <input
              type="text"
              className="form-input"
              value={otpCode}
              onChange={e => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
              maxLength={6}
              required
              placeholder="••••••"
              style={{ textAlign: 'center', fontSize: '1.6rem', letterSpacing: '8px', padding: '0.75rem', fontWeight: 700 }}
              autoFocus
            />
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: '0.5rem' }}>
              Check your inbox and spam folder for the code.
            </p>
          </div>

          <AuthSubmitButton
            loading={loading}
            loadingText="Verifying..."
            defaultText="Verify & Enter PulseChat"
            disabled={otpCode.length < 6}
            padding="0.85rem"
          />

          <AuthResendButton
            resendCooldown={resendCooldown}
            loading={loading}
            onResend={handleResendOtp}
            label="Resend OTP Code"
          />
        </form>
      )}
      </div>

      {/* Compliance & Legal Policy Footer (Atomic Isolated) */}
      <AuthLegalFooter />
      </div>
    </div>
  );
}
