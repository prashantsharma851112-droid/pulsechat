import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Lock, ChevronDown, ChevronUp, Send } from 'lucide-react';

const DUO_PROMPTS = [
  'Hum dono ki sabse funny memory ab tak kaunsi hai?',
  'Agar kal subah bina plan ke ek trip par nikalna ho toh kahan chaloge?',
  'Kaunsa song sunte hi sabse pehle meri yaad aati hai?',
  'Hum dono mein pehle kaun sorry bolta hai silly fight ke baad?',
  'Raat 2 baje cravings ho toh kya mangwana pasand karoge?',
  'Meri kaunsi ek habit sabse cute ya funny lagti hai?',
  'Weekend par Perfect Chill Plan kya hoga hum dono ke liye?',
  'Ek movie ya series jo hum dono ko saath mein zaroor dekhni chahiye?',
  'First impression vs Abhi — mere baare mein kya change hua?',
  'Agar hum dono ko ₹1 lakh 24 ghante mein kharch karne hon toh kya karenge?',
  'Mere kis text ya emoji se tumhara mood turant theek ho jaata hai?',
  'Hum dono ki dream bucket-list activity ek saath kya hai?',
  'Coffee date, late-night drive, ya gaming & music — kya choose karoge?',
  'Kaunsi ek cheez tum mujhe bina bole samajh jaate ho?'
];

function getTodayDateUtc() {
  return new Date().toISOString().slice(0, 10);
}

function pickDailyPrompt(chatKey = '', dateStr = '') {
  const seed = `${chatKey}::${dateStr}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return DUO_PROMPTS[Math.abs(h) % DUO_PROMPTS.length];
}

const DuoPromptPill = React.memo(function DuoPromptPill({
  chatId = '',
  partnerName = 'Partner',
  messages = [],
  myIdVariants = new Set(),
  onSubmitAnswer
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    setExpanded(false);
    setDraft('');
  }, [chatId]);

  useEffect(() => {
    if (!expanded) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setExpanded(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [expanded]);

  const todayStr = getTodayDateUtc();
  const question = useMemo(() => pickDailyPrompt(chatId, todayStr), [chatId, todayStr]);

  const { myAnswer, partnerAnswer } = useMemo(() => {
    let mine = '';
    let theirs = '';
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m?.duoPrompt?.dateStr === todayStr && m?.duoPrompt?.answer) {
        const fromMe = myIdVariants.has(String(m.senderId));
        if (fromMe && !mine) mine = m.duoPrompt.answer;
        if (!fromMe && !theirs) theirs = m.duoPrompt.answer;
        if (mine && theirs) break;
      }
    }
    return { myAnswer: mine, partnerAnswer: theirs };
  }, [messages, todayStr, myIdVariants]);

  const unlocked = Boolean(myAnswer && partnerAnswer);
  const pillLabel = unlocked
    ? '🔥 Today\'s Duo Answers Unlocked'
    : partnerAnswer && !myAnswer
      ? `🔒 ${partnerName || 'Partner'} answered today's Duo Q — tap to unlock`
      : myAnswer && !partnerAnswer
        ? '⏳ Waiting for partner to unlock Duo Q'
        : '✨ Daily Duo Question';

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || submitting || !onSubmitAnswer) return;
    setSubmitting(true);
    try {
      await onSubmitAnswer({ dateStr: todayStr, question, answer: clean });
      setDraft('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={containerRef} style={{ display: 'inline-flex', alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>
      <button
        type="button"
        onClick={() => setExpanded(prev => !prev)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '2px 9px',
          borderRadius: '12px',
          border: '1px solid color-mix(in srgb, var(--accent) 42%, rgba(255,255,255,0.16))',
          background: unlocked
            ? 'rgba(16, 185, 129, 0.18)'
            : 'color-mix(in srgb, var(--accent) 16%, rgba(17,27,33,0.78))',
          color: unlocked ? '#6ee7b7' : 'var(--text-main, #fff)',
          fontSize: '0.72rem',
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          lineHeight: 1.35
        }}
      >
        <Sparkles size={11} color={unlocked ? '#34d399' : '#f472b6'} style={{ flexShrink: 0 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pillLabel}</span>
        {expanded ? <ChevronDown size={12} style={{ flexShrink: 0 }} /> : <ChevronUp size={12} style={{ flexShrink: 0 }} />}
      </button>

      {expanded && (
        <div style={{
          position: 'absolute',
          bottom: 'calc(100% + 6px)',
          left: '16px',
          zIndex: 60,
          width: 'min(360px, calc(100% - 32px))',
          padding: '10px 12px',
          borderRadius: '14px',
          background: 'rgba(17, 27, 33, 0.96)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.14)',
          boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
          fontSize: '0.8rem',
          color: '#fff'
        }}>
          <div style={{ fontWeight: 700, lineHeight: 1.4, marginBottom: '8px', color: '#f9a8d4' }}>
            {question}
          </div>

          {!myAnswer ? (
            <form onSubmit={handleSend} style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                maxLength={220}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type your E2EE answer to unlock..."
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#fff',
                  fontSize: '0.78rem',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                disabled={!draft.trim() || submitting}
                style={{
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
                  color: '#fff',
                  cursor: !draft.trim() || submitting ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Send encrypted Duo answer"
              >
                <Send size={13} />
              </button>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.77rem' }}>
              <div style={{ padding: '7px 9px', borderRadius: '10px', background: 'rgba(99,102,241,0.18)', border: '1px solid rgba(99,102,241,0.3)' }}>
                <strong style={{ color: '#a5b4fc' }}>You:</strong> {myAnswer}
              </div>
              {partnerAnswer ? (
                <div style={{ padding: '7px 9px', borderRadius: '10px', background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(16,185,129,0.32)' }}>
                  <strong style={{ color: '#6ee7b7' }}>{partnerName || 'Partner'}:</strong> {partnerAnswer}
                </div>
              ) : (
                <div style={{ padding: '7px 9px', borderRadius: '10px', background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Lock size={12} /> Waiting for {partnerName || 'Partner'} to reply & unlock theirs!
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default DuoPromptPill;
