import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, X, ShieldCheck, RefreshCw, Mic, MicOff, Wand2, RotateCcw } from 'lucide-react';
import {
  isAiHelperOptedIn,
  setAiHelperOptedIn,
  generateReplySuggestions,
  polishHinglishToEnglish,
  summarizeTranscriptOrText
} from '../../utils/smartCompanion';

/**
 * Privacy-Preserving Client-Side AI Smart Companion Popover
 * Runs 100% locally in browser: smart replies, Hinglish-to-English polish, and voice/text summary.
 */
export default function SmartCompanionPopover({
  isOpen,
  onClose,
  draftText,
  lastIncomingText,
  onApplyText
}) {
  const [optedIn, setOptedIn] = useState(() => isAiHelperOptedIn());
  const [activeTab, setActiveTab] = useState('replies'); // 'replies' | 'polish' | 'voice'
  const [tone, setTone] = useState('icebreaker'); // 'icebreaker' | 'flirty' | 'funny'
  const [suggestionSeed, setSuggestionSeed] = useState(0);
  const [previousDraftBeforePolish, setPreviousDraftBeforePolish] = useState('');

  // Voice-to-Text Dictation & Summarizer State
  const [transcriptInput, setTranscriptInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceSummary, setVoiceSummary] = useState(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const syncOptIn = (e) => setOptedIn(Boolean(e?.detail?.enabled ?? isAiHelperOptedIn()));
    window.addEventListener('pulsechat_ai_optin_changed', syncOptIn);
    return () => window.removeEventListener('pulsechat_ai_optin_changed', syncOptIn);
  }, []);

  useEffect(() => {
    if (!isOpen && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (_) {}
      setIsListening(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (draftText && draftText.trim() && !transcriptInput) {
      setTranscriptInput(draftText);
    }
  }, [draftText]);

  if (!isOpen) return null;

  const suggestions = generateReplySuggestions(lastIncomingText, tone, suggestionSeed);
  const polishedPreview = draftText?.trim()
    ? polishHinglishToEnglish(draftText)
    : polishHinglishToEnglish('kya kr rha h yaar aaj milna h kya');

  const handleToggleOptIn = (val) => {
    setAiHelperOptedIn(val);
    setOptedIn(val);
  };

  const handleToggleDictation = () => {
    if (isListening) {
      try { recognitionRef.current?.stop(); } catch (_) {}
      setIsListening(false);
      return;
    }

    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      setVoiceSummary({
        summary: 'Live browser mic dictation is unavailable here. Paste or type text below and tap Summarize.',
        bulletPoints: [],
        wordCount: 0
      });
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-IN';
      rec.onresult = (event) => {
        let finalTranscript = '';
        for (let i = 0; i < event.results.length; i++) {
          finalTranscript += event.results[i][0].transcript + ' ';
        }
        const cleaned = finalTranscript.trim();
        setTranscriptInput(cleaned);
        setVoiceSummary(summarizeTranscriptOrText(cleaned));
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch (_) {
      setIsListening(false);
    }
  };

  const handleSummarize = () => {
    const source = transcriptInput.trim() || draftText?.trim() || lastIncomingText?.trim() || '';
    setVoiceSummary(summarizeTranscriptOrText(source));
  };

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 'calc(100% + 10px)',
        right: '0',
        left: '0',
        margin: '0 auto',
        width: 'min(360px, 94vw)',
        background: 'rgba(13, 15, 24, 0.96)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        border: '1.5px solid rgba(168, 85, 247, 0.5)',
        borderRadius: '20px',
        padding: '12px',
        boxShadow: '0 14px 36px rgba(0,0,0,0.6), 0 0 22px rgba(168, 85, 247, 0.25)',
        zIndex: 1180,
        color: '#ffffff',
        animation: 'pulseModalPop 0.16s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Sparkles size={15} color="#c084fc" />
          <span style={{ fontSize: '0.84rem', fontWeight: 800 }}>Pulse AI Helper</span>
          <span style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            color: '#34d399',
            background: 'rgba(16, 185, 129, 0.16)',
            border: '1px solid rgba(52, 211, 153, 0.35)',
            borderRadius: '8px',
            padding: '1px 6px'
          }}>
            On-Device
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {optedIn && (
            <button
              type="button"
              onClick={() => handleToggleOptIn(false)}
              title="Turn off AI Helper opt-in"
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#94a3b8',
                fontSize: '0.66rem',
                fontWeight: 700,
                padding: '3px 7px',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              Pause Opt-In
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Helper"
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px' }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Privacy-Preserving Opt-In Screen */}
      {!optedIn ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '6px 2px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '12px',
            padding: '10px',
            fontSize: '0.76rem',
            lineHeight: 1.4,
            color: '#e2e8f0'
          }}>
            <ShieldCheck size={18} color="#34d399" style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>
              <strong>100% Privacy-Preserving Opt-In:</strong> Reply ideas, Hinglish-to-English polish, and Voice summaries run strictly inside your browser. Zero E2EE messages leave your device.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleToggleOptIn(true)}
            style={{
              width: '100%',
              padding: '9px 14px',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              color: '#fff',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            ✨ Enable On-Device AI Helper
          </button>
        </div>
      ) : (
        <>
          {/* Mode Tabs */}
          <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
            {[
              { id: 'replies', label: '💬 Replies' },
              { id: 'polish', label: '🪄 Hinglish ➔ EN' },
              { id: 'voice', label: '🎙️ Voice TL;DR' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                style={{
                  flex: 1,
                  padding: '6px 6px',
                  borderRadius: '10px',
                  border: activeTab === t.id ? '1.5px solid #c084fc' : '1px solid rgba(255,255,255,0.12)',
                  background: activeTab === t.id ? 'rgba(168, 85, 247, 0.25)' : 'rgba(255,255,255,0.05)',
                  color: activeTab === t.id ? '#fff' : '#cbd5e1',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab 1: Icebreaker / Flirty / Funny Reply Suggestions */}
          {activeTab === 'replies' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { id: 'icebreaker', label: '🧊 Icebreaker' },
                    { id: 'flirty', label: '💘 Flirty' },
                    { id: 'funny', label: '😂 Funny' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTone(item.id)}
                      style={{
                        padding: '4px 9px',
                        borderRadius: '12px',
                        border: tone === item.id ? '1px solid #f472b6' : '1px solid rgba(255,255,255,0.12)',
                        background: tone === item.id ? 'rgba(236, 72, 153, 0.24)' : 'rgba(255,255,255,0.06)',
                        color: '#fff',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setSuggestionSeed((s) => s + 1)}
                  title="Shuffle suggestions"
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#cbd5e1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <RefreshCw size={13} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {suggestions.map((line, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onApplyText?.(line);
                      onClose?.();
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.12)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#f8fafc',
                      fontSize: '0.78rem',
                      lineHeight: 1.35,
                      cursor: 'pointer'
                    }}
                  >
                    {line}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tab 2: Hinglish-to-English Smart Polish */}
          {activeTab === 'polish' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                {draftText?.trim()
                  ? 'Polished English preview from your draft:'
                  : 'Example preview (type Hinglish in the message bar first):'}
              </div>
              <div style={{
                padding: '9px 11px',
                borderRadius: '12px',
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                fontSize: '0.82rem',
                color: '#e0f2fe',
                lineHeight: 1.4
              }}>
                {polishedPreview}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (draftText?.trim()) setPreviousDraftBeforePolish(draftText);
                    onApplyText?.(polishedPreview);
                  }}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
                    color: '#fff',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <Wand2 size={14} />
                  <span>{draftText?.trim() ? 'Apply Smart Polish' : 'Use Sample'}</span>
                </button>
                {previousDraftBeforePolish && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyText?.(previousDraftBeforePolish);
                      setPreviousDraftBeforePolish('');
                    }}
                    title="Undo polish"
                    style={{
                      padding: '8px 10px',
                      borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'rgba(255,255,255,0.08)',
                      color: '#cbd5e1',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    <RotateCcw size={13} /> Undo
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Voice-to-Text Summary */}
          {activeTab === 'voice' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <textarea
                value={transcriptInput}
                onChange={(e) => setTranscriptInput(e.target.value)}
                rows={2}
                placeholder="Dictate with mic or paste a long voice/chat text to summarize..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  borderRadius: '12px',
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(0,0,0,0.45)',
                  color: '#fff',
                  padding: '8px 10px',
                  fontSize: '0.78rem',
                  outline: 'none',
                  resize: 'none'
                }}
              />
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={handleToggleDictation}
                  style={{
                    flex: 1,
                    padding: '7px 10px',
                    borderRadius: '12px',
                    border: isListening ? '1px solid #ef4444' : '1px solid rgba(255,255,255,0.16)',
                    background: isListening ? 'rgba(239, 68, 68, 0.25)' : 'rgba(255,255,255,0.08)',
                    color: '#fff',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                    cursor: 'pointer'
                  }}
                >
                  {isListening ? <MicOff size={14} /> : <Mic size={14} />}
                  <span>{isListening ? 'Stop Mic' : 'Voice-to-Text'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSummarize}
                  style={{
                    flex: 1,
                    padding: '7px 10px',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #10b981, #06b6d4)',
                    color: '#fff',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Summarize TL;DR
                </button>
              </div>
              {voiceSummary && (
                <div style={{
                  padding: '8px 10px',
                  borderRadius: '12px',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  fontSize: '0.76rem',
                  color: '#ecfdf5',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}>
                  <div>{voiceSummary.summary}</div>
                  {voiceSummary.wordCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyText?.(voiceSummary.summary);
                        onClose?.();
                      }}
                      style={{
                        alignSelf: 'flex-start',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#10b981',
                        color: '#fff',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      Insert Summary into Chat
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
