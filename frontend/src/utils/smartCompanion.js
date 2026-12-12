/**
 * Privacy-Preserving On-Device AI Smart Companion & Chat Helper
 * 100% client-side execution: never sends decrypted messages or voice transcripts to external servers.
 */

const OPT_IN_STORAGE_KEY = 'pulsechat_ai_helper_optin';

export function isAiHelperOptedIn() {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(OPT_IN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAiHelperOptedIn(enabled) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OPT_IN_STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('pulsechat_ai_optin_changed', { detail: { enabled: Boolean(enabled) } }));
  } catch {}
}

const REPLY_BANKS = {
  icebreaker: {
    greeting: [
      'Hey! Kaisa chal raha hai sab? Just hopped on and thought of you ✨',
      'Hii! What has been the best part of your day so far?',
      'Long time! Rate your day 1–10 right now 👀'
    ],
    question: [
      'Honestly, solid question—let me think for a second! How about you?',
      'Short answer: yes 😄 Long answer: tell me your side first!',
      'Wait, let us hop on a quick Watch Party or game and decide 🎮'
    ],
    feeling: [
      'Sending good vibes your way ❤️ Want to chill with some Lofi music?',
      'Totally get that. Want me to put on a chill track or hear a bad joke?',
      'Always here to listen—spill the full story!'
    ],
    default: [
      'Quick question: late night chai or cold coffee right now? ☕',
      'Boredome check—if we picked one song to describe today, which one?',
      'Random thought: what is one plan we still need to make this week? ✨',
      'Tell me the honest plot twist of your day today!'
    ]
  },
  flirty: {
    greeting: [
      'Hii! Was literally waiting for my phone to light up with your name ✨',
      'Hey there 😌 My day just got noticeably better now that you texted.',
      'Finally! You owe me at least 10 minutes of undivided attention now 👀❤️'
    ],
    question: [
      'I will answer honestly—only if you share a Snap selfie first 📸✨',
      'Depends… does your plan include both of us and zero distractions? 💘',
      'My answer is definitely yes if you are the one asking 😌'
    ],
    feeling: [
      'Wish I could teleport right there and steal your stress away ❤️',
      'Pause everything—you deserve a hug + your favorite song right now 🎵',
      'Tell me what can make you smile in the next 30 seconds?'
    ],
    default: [
      'Fair warning: texting you makes it way too hard to focus on anything else 😌',
      'Two options tonight: 3D Couple Island walk or Watch Party? You pick 💘',
      'Not to be dramatic, but your vibe is honestly my favorite notification ❤️',
      'Send a quick Snap? I need proof you are actually smiling right now ✨'
    ]
  },
  funny: {
    greeting: [
      'Alert: the VIP notification has finally arrived 🚨 Kya haal hai?',
      'Hii! My last two brain cells were waiting for your text 😂',
      'Look who remembered their phone exists! What is the update, legend?'
    ],
    question: [
      'My lawyer advised me not to answer this without snacks present 🍿',
      'Hmm 50% genius idea, 50% chaos… I am in 😎',
      'Hold on, consulting my Magic 8-Ball… it says "Send Memes First" 🔮'
    ],
    feeling: {
      0: 'Deep breaths! On a scale of 1 to throwing your phone in a river, how chaotic is today?',
      1: 'Sending 1000 virtual chai cups and zero responsibilities ☕😂',
      2: 'Plot twist: we declare today an official lazy holiday!'
    },
    default: [
      'Breaking news: I still have zero life updates, but plenty of bad jokes 😂',
      'Be honest—are you actually working right now or just avoiding chores like me?',
      'I would write a deep philosophical text, but let us just play Arrow Puzzle and settle this 🎯',
      'Battery at 12%, attention span at 3%, still texting you first 😂⚡'
    ]
  }
};

export function generateReplySuggestions(lastIncomingText = '', tone = 'icebreaker', offset = 0) {
  const bank = REPLY_BANKS[tone] || REPLY_BANKS.icebreaker;
  const lower = String(lastIncomingText || '').toLowerCase().trim();

  let bucket = bank.default;
  if (!lower) {
    bucket = bank.default;
  } else if (/^(hi+|hey+|hello+|hlo|yo+|sup|kya haal|namaste)\b/i.test(lower) || lower.length <= 8) {
    bucket = bank.greeting;
  } else if (/\?|kya|kaise|kab|kahan|why|when|where|what|how|which/i.test(lower)) {
    bucket = bank.question;
  } else if (/sad|tired|thak|bored|miss|happy|busy|sick|stressed|tension|ugh/i.test(lower)) {
    bucket = Array.isArray(bank.feeling) ? bank.feeling : Object.values(bank.feeling);
  }

  const list = Array.isArray(bucket) ? bucket : bank.default;
  const rotated = [];
  for (let i = 0; i < Math.min(3, list.length); i++) {
    rotated.push(list[(i + offset) % list.length]);
  }
  return rotated;
}

const HINGLISH_PHRASE_MAP = [
  [/\bkya\s+kr\s+rh[aei]\s*(h|ho|hai|hain)?\b/gi, 'what are you doing'],
  [/\bkya\s+kar\s+rah[aei]\s*(h|ho|hai|hain)?\b/gi, 'what are you doing'],
  [/\bkese\s+ho\b|\bkaise\s+ho\b/gi, 'how are you'],
  [/\btheek\s+h[au]n?\b|\bthik\s+h[au]n?\b/gi, "I'm doing good"],
  [/\bkal\s+baat\s+krte\s*(h|hain)?\b|\bkal\s+baat\s+karte\s*(h|hain)?\b/gi, "let's talk tomorrow"],
  [/\baaj\s+milna\s+h(ai)?\s*(kya)?\b/gi, 'do you want to meet today'],
  [/\bkhana\s+khaya\b/gi, 'did you eat'],
  [/\bbahut\s+thak\s+g[ay]a\s*(hu|hun|hoon)?\b/gi, "I'm really tired"],
  [/\bbahut\s+acch[aei]\b|\bmast\s+h(ai)?\b/gi, 'really awesome'],
  [/\bmiss\s+kr\s+rh[aei]\s*(hu|hun|hoon)?\b/gi, 'missing you'],
  [/\bjaldi\s+btao\b|\bjaldi\s+batao\b/gi, 'tell me soon'],
  [/\bmujhe\s+nhi\s+pata\b|\bmujhe\s+nahi\s+pata\b/gi, "I don't know"],
  [/\bkoi\s+baat\s+nhi\b|\bkoi\s+baat\s+nahi\b/gi, 'no problem at all'],
  [/\bchalo\b/gi, "let's go"],
  [/\bsuno\b/gi, 'hey listen'],
  [/\byaar\b/gi, 'friend'],
  [/\bbhai\b/gi, 'bro'],
  [/\babhi\b/gi, 'right now'],
  [/\bkl\b/gi, 'tomorrow'],
  [/\baaj\b/gi, 'today'],
  [/\bnhi\b|\bnahi\b/gi, 'no'],
  [/\bhaan\b|\bha\b/gi, 'yes'],
  [/\bplz\b|\bpls\b/gi, 'please'],
  [/\bthx\b|\bthanx\b|\bty\b/gi, 'thank you'],
  [/\bbcoz\b|\bbcz\b|\bcuz\b/gi, 'because'],
  [/\bidk\b/gi, "I don't know"],
  [/\bwbu\b/gi, 'what about you'],
  [/\bhru\b/gi, 'how are you'],
  [/\bim\b/gi, "I'm"],
  [/\bive\b/gi, "I've"],
  [/\bdont\b/gi, "don't"],
  [/\bcant\b/gi, "can't"],
  [/\bwont\b/gi, "won't"],
  [/\bu\b/gi, 'you'],
  [/\bur\b/gi, 'your'],
  [/\br\b/gi, 'are'],
  [/\bkr\b/gi, 'do'],
  [/\bmsg\b/gi, 'message']
];

export function polishHinglishToEnglish(rawDraft = '') {
  const original = String(rawDraft || '').trim();
  if (!original) return '';

  let polished = original;
  for (const [pattern, replacement] of HINGLISH_PHRASE_MAP) {
    polished = polished.replace(pattern, replacement);
  }

  // Clean standalone lowercase "i" -> "I" and collapse extra whitespace
  polished = polished
    .replace(/\s+/g, ' ')
    .replace(/\bi\b/g, 'I')
    .trim();

  // Capitalize start and after sentence punctuation
  polished = polished.replace(/(^\w|[.!?]\s+\w)/g, (m) => m.toUpperCase());

  if (!/[.!?🙏✨❤️😂🔥]$/.test(polished)) {
    const looksQuestion = /^(what|how|when|where|why|who|did|do|are|is|will|can|could|should)\b/i.test(polished);
    polished += looksQuestion ? '?' : '.';
  }

  return polished;
}

export function summarizeTranscriptOrText(rawText = '') {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) {
    return {
      summary: 'No text or voice transcript provided yet.',
      bulletPoints: [],
      wordCount: 0
    };
  }

  const words = clean.split(' ');
  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length <= 1 && words.length <= 18) {
    return {
      summary: clean,
      bulletPoints: [clean],
      wordCount: words.length
    };
  }

  // Pick key sentences weighted by action/question/time cues without network calls
  const scored = sentences.map((s, idx) => {
    let score = idx === 0 ? 2 : 0;
    if (/\?/.test(s)) score += 2;
    if (/\b(meet|call|time|today|tomorrow|kal|aaj|send|please|plz|important|urgent|check|watch|play)\b/i.test(s)) score += 2;
    if (s.length > 25 && s.length < 140) score += 1;
    return { s, idx, score };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const picked = scored
    .slice(0, Math.min(2, scored.length))
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.s);

  const summaryText = picked.join(' ');
  return {
    summary: `TL;DR: ${summaryText}`,
    bulletPoints: picked,
    wordCount: words.length
  };
}
