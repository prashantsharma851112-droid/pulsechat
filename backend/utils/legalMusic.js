// Legal & Play-Store-Compliant Music Engine
// Sources:
// 1. Audius Open Artist Streaming API (artist-licensed full tracks)
// 2. Official YouTube Public Search + Embed IFrame (youtube-nocookie.com)
// 3. Apple iTunes Official 30-Second Preview Search API

const http = require('http');
const https = require('https');

function fetchWithTimeout(url, opts = {}, ms = 6000, redirectsLeft = 3) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      return reject(e);
    }
    const client = parsed.protocol === 'http:' ? http : https;
    const req = client.get(
      parsed,
      {
        family: 4,
        headers: {
          'Accept-Encoding': 'identity',
          ...(opts.headers || {})
        },
        timeout: ms
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirectsLeft > 0) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          return fetchWithTimeout(nextUrl, opts, ms, redirectsLeft - 1).then(resolve, reject);
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            text: async () => body,
            json: async () => JSON.parse(body)
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Request timeout after ${ms}ms`));
    });
    req.on('error', reject);
  });
}

function cleanText(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

async function searchAudiusTracks(query, limit = 10) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=PulseChat&limit=${limit}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 5500);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    return list
      .filter(t => t && t.id && t.title)
      .map(t => {
        const art = t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'] || '';
        return {
          trackId: `audius_${t.id}`,
          songTitle: cleanText(t.title),
          artistName: cleanText(t.user?.name || t.user?.handle || 'Independent Artist'),
          albumArt: String(art).replace(/^http:\/\//i, 'https://'),
          audioUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=PulseChat`,
          duration: Number(t.duration) || 180,
          isFullSong: true,
          sourceType: 'licensed'
        };
      });
  } catch {
    return [];
  }
}

function parseDurationSeconds(text) {
  const parts = String(text || '').trim().split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function collectVideoRenderers(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out);
    return out;
  }
  if (node.videoRenderer && node.videoRenderer.videoId) {
    out.push(node.videoRenderer);
    return out;
  }
  for (const key of Object.keys(node)) {
    if (key !== 'videoRenderer') collectVideoRenderers(node[key], out);
  }
  return out;
}

async function searchYouTubeTracks(query, isVideoMode = false) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(isVideoMode ? q : `${q} lyrics audio song`);
    const response = await fetchWithTimeout(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    }, 6500);
    if (!response.ok) {
      console.warn('[legalMusic] YouTube HTTP status:', response.status);
      return [];
    }
    const html = await response.text();

    // Fast path: parse rich metadata + real duration from ytInitialData
    const initialMatch = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
    if (initialMatch && initialMatch[1]) {
      try {
        const parsed = JSON.parse(initialMatch[1]);
        const renderers = collectVideoRenderers(parsed);
        const seen = new Set();
        const items = [];
        for (const v of renderers) {
          const vId = String(v.videoId || '').trim();
          if (!vId || seen.has(vId)) continue;
          seen.add(vId);
          const title = cleanText(v.title?.runs?.map(r => r.text).join('') || v.title?.simpleText || '');
          const owner = cleanText(v.ownerText?.runs?.[0]?.text || v.longBylineText?.runs?.[0]?.text || 'YouTube');
          const durationSec = parseDurationSeconds(v.lengthText?.simpleText || v.lengthText?.runs?.[0]?.text);
          if (!title) continue;
          // For music track search, skip ultra-short snippets (<45s) and long multi-song jukeboxes (>12m) unless pool is empty
          if (!isVideoMode && durationSec > 0 && (durationSec < 45 || durationSec > 720)) continue;
          const thumbs = v.thumbnail?.thumbnails;
          const thumbUrl = (Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1].url : '') || `https://i.ytimg.com/vi/${vId}/hqdefault.jpg`;
          const isLikelyEmbedRestricted = /vevo$/i.test(owner) || /official\s+(music\s+)?video/i.test(title);
          items.push({
            trackId: `yt_${vId}`,
            youtubeId: vId,
            songTitle: title,
            artistName: owner || 'YouTube',
            albumArt: thumbUrl,
            youtubeUrl: `https://www.youtube.com/watch?v=${vId}`,
            audioUrl: `https://www.youtube-nocookie.com/embed/${vId}?autoplay=1&enablejsapi=1`,
            duration: durationSec > 0 ? durationSec : 210,
            isFullSong: true,
            sourceType: 'youtube',
            _priority: isLikelyEmbedRestricted ? 1 : 0
          });
          if (items.length >= 16) break;
        }
        if (items.length > 0) {
          if (!isVideoMode) {
            items.sort((a, b) => a._priority - b._priority);
          }
          return items.slice(0, 10).map(({ _priority, ...rest }) => rest);
        }
      } catch {}
    }

    if (!initialMatch) {
      console.warn('[legalMusic] YouTube ytInitialData missing, htmlLen=', html.length, 'sample=', html.slice(0, 120).replace(/\s+/g, ' '));
    }
    // Fallback: regex videoId scan + oEmbed metadata
    const matches = [...html.matchAll(/\/watch\?v=([a-zA-Z0-9_-]{11})/g)];
    const videoIds = Array.from(new Set(matches.map(m => m[1]))).slice(0, 8);

    const ytItems = await Promise.all(videoIds.map(async (vId) => {
      try {
        const oembedRes = await fetchWithTimeout(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vId}&format=json`, {}, 3500);
        if (!oembedRes.ok) return null;
        const info = await oembedRes.json();
        return {
          trackId: `yt_${vId}`,
          youtubeId: vId,
          songTitle: cleanText(info.title || (isVideoMode ? 'YouTube Video' : 'YouTube Music')),
          artistName: cleanText(info.author_name || 'YouTube'),
          albumArt: info.thumbnail_url || `https://i.ytimg.com/vi/${vId}/hqdefault.jpg`,
          youtubeUrl: `https://www.youtube.com/watch?v=${vId}`,
          audioUrl: `https://www.youtube-nocookie.com/embed/${vId}?autoplay=1&enablejsapi=1`,
          duration: 210,
          isFullSong: true,
          sourceType: 'youtube'
        };
      } catch {
        return null;
      }
    }));

    return ytItems.filter(Boolean);
  } catch (err) {
    console.warn('[legalMusic] YouTube search error:', err?.message || err);
    return [];
  }
}

async function searchItunesSongs(query, limit = 10) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${limit}`;
    const res = await fetchWithTimeout(url, {}, 4500);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    return list
      .filter(r => r.previewUrl)
      .map(r => ({
        trackId: `itunes_${r.trackId || Math.random().toString(36).slice(2, 8)}`,
        songTitle: cleanText(r.trackName || 'Unknown Track'),
        artistName: cleanText(r.artistName || 'Music'),
        albumArt: String(r.artworkUrl100 || '').replace('100x100', '500x500'),
        audioUrl: r.previewUrl,
        duration: 30,
        fullDuration: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : 30,
        isFullSong: false,
        sourceType: 'preview'
      }));
  } catch {
    return [];
  }
}

async function searchLegalMusicTracks(query, options = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const fullOnly = Boolean(options?.fullOnly);
  const [ytRes, audiusRes, itunesRes] = await Promise.allSettled([
    searchYouTubeTracks(q, false),
    searchAudiusTracks(q, 6),
    fullOnly ? Promise.resolve([]) : searchItunesSongs(q, 6)
  ]);

  const ytTracks = ytRes.status === 'fulfilled' && Array.isArray(ytRes.value) ? ytRes.value : [];
  const audiusTracks = audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value) ? audiusRes.value : [];
  const itunesTracks = itunesRes.status === 'fulfilled' && Array.isArray(itunesRes.value) ? itunesRes.value : [];

  // Interleave Official YouTube full tracks + Audius open-licensed MP3s
  const combined = [];
  const maxLen = Math.max(ytTracks.length, audiusTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (ytTracks[i]) combined.push(ytTracks[i]);
    if (audiusTracks[i]) combined.push(audiusTracks[i]);
  }
  if (!fullOnly) {
    itunesTracks.forEach(t => combined.push(t));
  } else if (combined.length < 3) {
    // Only backfill with iTunes metadata if YouTube + Audius returned fewer than 3 tracks
    console.warn('[legalMusic] Full tracks < 3:', { yt: ytTracks.length, audius: audiusTracks.length, q });
    const backfill = await searchItunesSongs(q, 4).catch(() => []);
    backfill.forEach(t => combined.push(t));
  }
  return combined.slice(0, 18);
}

async function suggestLegalMusic(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const [itunesRes, audiusRes] = await Promise.allSettled([
    searchItunesSongs(q, 5),
    searchAudiusTracks(q, 4)
  ]);

  const seen = new Set();
  const suggestions = [];
  const addItem = (title, subtitle, image) => {
    const t = cleanText(title);
    if (!t) return;
    const k = t.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    suggestions.push({
      title: t,
      subtitle: cleanText(subtitle || 'Music'),
      image: image || '',
      type: 'song',
      query: t
    });
  };

  if (itunesRes.status === 'fulfilled') {
    itunesRes.value.forEach(s => addItem(s.songTitle, s.artistName, s.albumArt));
  }
  if (audiusRes.status === 'fulfilled') {
    audiusRes.value.forEach(s => addItem(s.songTitle, s.artistName, s.albumArt));
  }
  return suggestions.slice(0, 8);
}

module.exports = {
  searchAudiusTracks,
  searchYouTubeTracks,
  searchItunesSongs,
  searchLegalMusicTracks,
  suggestLegalMusic
};
