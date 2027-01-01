import React, { useState, useContext } from 'react';
import { X } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { BACKEND_URL } from '../../utils/config';

export const isGenderPromptDismissed = (userId) => {
  if (!userId || typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(`pulsechat_gender_prompt_dismissed_${userId}`) === 'true';
  } catch {
    return false;
  }
};

export const dismissGenderPrompt = (userId) => {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`pulsechat_gender_prompt_dismissed_${userId}`, 'true');
  } catch {}
};

export default function GenderQuickPrompt({ variant = 'floating', onDismiss, onSaved }) {
  const { user, token, updateUserProfile } = useContext(AuthContext);
  const [savingGender, setSavingGender] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!user || user.gender === 'male' || user.gender === 'female') {
    return null;
  }

  const handleSelect = async (picked) => {
    if (savingGender || !token) return;
    setSavingGender(picked);
    setErrorMsg('');
    try {
      const res = await fetch(`${BACKEND_URL}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ gender: picked })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'Could not save right now. Try again.');
        return;
      }
      if (typeof updateUserProfile === 'function') {
        updateUserProfile({ ...user, ...data.user, gender: data.user.gender || picked });
      }
      dismissGenderPrompt(user.id);
      if (onSaved) onSaved(picked);
    } catch {
      setErrorMsg('Network unavailable. Connect & tap again.');
    } finally {
      setSavingGender('');
    }
  };

  const handleClose = () => {
    dismissGenderPrompt(user.id);
    if (onDismiss) onDismiss();
  };

  const btnStyle = (picked) => ({
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: variant === 'inline' ? '8px 10px' : '9px 12px',
    borderRadius: '12px',
    fontSize: '0.82rem',
    fontWeight: 800,
    cursor: savingGender ? 'wait' : 'pointer',
    color: '#fff',
    border: picked === 'female'
      ? '1.5px solid rgba(244, 63, 94, 0.55)'
      : '1.5px solid rgba(56, 189, 248, 0.55)',
    background: picked === 'female'
      ? 'linear-gradient(135deg, rgba(236, 72, 153, 0.35), rgba(244, 63, 94, 0.25))'
      : 'linear-gradient(135deg, rgba(56, 189, 248, 0.35), rgba(37, 99, 235, 0.25))',
    opacity: savingGender && savingGender !== picked ? 0.55 : 1,
    transition: 'transform 0.12s ease, opacity 0.15s ease'
  });

  if (variant === 'inline') {
    return (
      <div
        data-testid="gender-quick-prompt-inline"
        style={{
          background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.85), rgba(88, 28, 135, 0.35))',
          border: '1px solid rgba(236, 72, 153, 0.42)',
          borderRadius: '16px',
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
            ✨ Choose your 3D character gender
          </span>
          <span style={{ fontSize: '0.68rem', color: '#cbd5e1', fontWeight: 600 }}>
            1-tap save
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={() => handleSelect('male')} disabled={Boolean(savingGender)} style={btnStyle('male')}>
            <span>👦</span>
            <span>{savingGender === 'male' ? 'Saving...' : 'Male'}</span>
          </button>
          <button type="button" onClick={() => handleSelect('female')} disabled={Boolean(savingGender)} style={btnStyle('female')}>
            <span>👧</span>
            <span>{savingGender === 'female' ? 'Saving...' : 'Female'}</span>
          </button>
        </div>
        {errorMsg && (
          <div style={{ fontSize: '0.72rem', color: '#fca5a5', fontWeight: 600 }}>{errorMsg}</div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '84px',
        left: '12px',
        right: '12px',
        zIndex: 1120,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none'
      }}
    >
      <div
        data-testid="gender-quick-prompt-floating"
        style={{
          pointerEvents: 'auto',
          width: '100%',
          maxWidth: '390px',
          background: 'rgba(15, 23, 42, 0.96)',
          backdropFilter: 'blur(14px)',
          border: '1.5px solid rgba(236, 72, 153, 0.48)',
          borderRadius: '18px',
          padding: '12px 14px',
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          gap: '9px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff' }}>
              Select Male / Female for your 3D avatar
            </div>
            <div style={{ fontSize: '0.71rem', color: '#94a3b8', fontWeight: 600 }}>
              Quick 1-tap setup for Couple Island & profile
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Dismiss gender prompt"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              color: '#cbd5e1',
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={() => handleSelect('male')} disabled={Boolean(savingGender)} style={btnStyle('male')}>
            <span>👦</span>
            <span>{savingGender === 'male' ? 'Saving...' : 'Male'}</span>
          </button>
          <button type="button" onClick={() => handleSelect('female')} disabled={Boolean(savingGender)} style={btnStyle('female')}>
            <span>👧</span>
            <span>{savingGender === 'female' ? 'Saving...' : 'Female'}</span>
          </button>
        </div>

        {errorMsg && (
          <div style={{ fontSize: '0.72rem', color: '#fca5a5', fontWeight: 600 }}>{errorMsg}</div>
        )}
      </div>
    </div>
  );
}
