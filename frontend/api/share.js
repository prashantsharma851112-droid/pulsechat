// Dynamic Open Graph metadata responder for WhatsApp / Telegram / Discord / social link previews
const escapeHtml = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export default function handler(req, res) {
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'pulsechat-ten-theta.vercel.app';
  const proto = req.headers?.['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;

  const query = req.query || {};
  const rawPath = String(query.path || req.url || '/').split('?')[0].toLowerCase().replace(/^\/+|\/+$/g, '');
  const watchRoom = typeof query.watchRoom === 'string' ? query.watchRoom.trim().slice(0, 48) : '';
  const coupleRoom = typeof query.coupleRoom === 'string' ? query.coupleRoom.trim().slice(0, 48) : '';

  let title = 'PulseChat ⚡ — Private Space for Couples & Besties';
  let description = 'Watch Movies Together in Sync, Vibe to Music, Play Mini Games & Chat Privately. Join 1-tap invites with Guest Pass!';
  let canonicalUrl = `${origin}/`;

  if (watchRoom) {
    title = `🎬 Join Watch Party (${escapeHtml(watchRoom)}) on PulseChat!`;
    description = 'Tap to watch together live in sync — no account or signup needed with 1-tap Guest Pass.';
    canonicalUrl = `${origin}/?watchRoom=${encodeURIComponent(watchRoom)}`;
  } else if (coupleRoom) {
    title = `🎮 Join Couple Room (${escapeHtml(coupleRoom)}) on PulseChat!`;
    description = 'Tap to play live mini games & voice chat together — instant Guest Pass, zero signup friction.';
    canonicalUrl = `${origin}/?coupleRoom=${encodeURIComponent(coupleRoom)}`;
  } else if (rawPath === 'privacy') {
    title = 'Privacy Policy — PulseChat';
    description = 'How PulseChat protects your private chats, stories, music, calls, and E2EE encryption keys.';
    canonicalUrl = `${origin}/privacy`;
  } else if (rawPath === 'terms') {
    title = 'Terms of Service — PulseChat';
    description = 'PulseChat Terms of Service, Acceptable Use Policy, and digital feature guidelines.';
    canonicalUrl = `${origin}/terms`;
  } else if (rawPath === 'delete-account') {
    title = 'Delete Account & Data Request — PulseChat';
    description = 'Official Google Play compliant account and personal data deletion portal for PulseChat.';
    canonicalUrl = `${origin}/delete-account`;
  } else if (rawPath.startsWith('u/') || rawPath.startsWith('@') || rawPath.startsWith('card/')) {
    const handle = escapeHtml(rawPath.replace(/^(?:u\/|@|card\/)/, '').slice(0, 32));
    title = `Connect with @${handle} on PulseChat ⚡`;
    description = 'Watch movies together, vibe to music & chat privately on PulseChat.';
    canonicalUrl = `${origin}/${rawPath}`;
  }

  const ogImage = `${origin}/og-preview.png`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="PulseChat" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
</head>
<body style="background:#090d16;color:#f1f5f9;font-family:sans-serif;padding:24px;">
  <h1>${title}</h1>
  <p>${description}</p>
  <p><a href="${escapeHtml(canonicalUrl)}" style="color:#818cf8;">Open PulseChat</a></p>
</body>
</html>`);
}
