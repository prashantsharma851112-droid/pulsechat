/**
 * Privacy-Preserving Bilingual (English + Hinglish) Toxicity & Harassment Guard
 * Client-side instant check before sending to /ask/:username.
 */

const TOXIC_PATTERNS = [
  {
    category: 'threat_self_harm',
    reason: 'Threats, violence, or self-harm encouragement are blocked by Pulse Safety Shield.',
    patterns: [
      /\b(kill\s*your\s*self|kys|go\s*die|mar\s*ja|suicide\s*kar|hang\s*yourself|rape|acid\s*attack)\b/i
    ]
  },
  {
    category: 'sexual_harassment',
    reason: 'Explicit sexual harassment or unsolicited demands are blocked to keep /ask safe.',
    patterns: [
      /\b(send\s*nudes?|nude\s*pic|nudes?\s*bhej|bobs?\s*(and|&)\s*vagene|boobs?\s*dikha|choot|chut|lund|lauda|loda|gand\s*mar|randi|whore|slut|porn|xxx)\b/i
    ]
  },
  {
    category: 'abusive_profanity',
    reason: 'Abusive slurs and cyberbullying profanity (English/Hinglish) are blocked by Pulse Safety Shield.',
    patterns: [
      /\b(fuck+|f+u+c+k+i+n+g*|motherfucker|bitch+|bitches|asshole|bastard|dickhead|cunt)\b/i,
      /\b(madarchod|maderchod|bhenchod|behenchod|bhosdike|bhosadi|chutiya|chutiye|chutiyapa|harami|kamina|kamine|kutta|kutti|gandu|gaand|tatte|mc|bc|bkl|mkc)\b/i,
      /\b(ugly\s*af|nobody\s*likes\s*you|loser|worthless|fat\s*pig|aukat\s*mein\s*rah|shakal\s*dekh\s*apni)\b/i
    ]
  },
  {
    category: 'spam_phishing',
    reason: 'External suspicious links are blocked in anonymous boxes to prevent phishing & spam.',
    patterns: [
      /(https?:\/\/[^\s]+|www\.[^\s]+|\bbit\.ly\/|\bt\.me\/|\bwa\.me\/)/i
    ]
  }
];

function normalizeForSafetyScan(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  const normalized = rawText
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/4/g, 'a')
    .replace(/3/g, 'e')
    .replace(/1/g, 'i')
    .replace(/!/g, 'i')
    .replace(/0/g, 'o')
    .replace(/\$/g, 's')
    .replace(/5/g, 's')
    .replace(/\*/g, 'u');

  const collapsedLetters = normalized.replace(/(^|\s)([a-z](?:\s+[a-z]){2,})(?=\s|$)/g, (_, prefix, seq) => {
    return prefix + seq.replace(/\s+/g, '');
  });

  return `${normalized} ${collapsedLetters}`;
}

export function evaluateAnonymousToxicity(text) {
  const clean = String(text || '').trim();
  if (!clean) {
    return { isToxic: false, category: 'ok', reason: '' };
  }

  const scanTarget = normalizeForSafetyScan(clean);
  for (const rule of TOXIC_PATTERNS) {
    const targetToCheck = rule.category === 'spam_phishing' ? clean : scanTarget;
    for (const regex of rule.patterns) {
      if (regex.test(targetToCheck)) {
        return {
          isToxic: true,
          category: rule.category,
          reason: rule.reason
        };
      }
    }
  }

  return { isToxic: false, category: 'ok', reason: '' };
}
