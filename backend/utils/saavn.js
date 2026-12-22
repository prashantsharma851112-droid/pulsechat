// Direct JioSaavn Search, Autocomplete Suggestions & DES-ECB Media URL Decryptor
// Eliminates reliance on unstable third-party Vercel proxy instances.

const IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7
];

const FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25
];

const E = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11,
  12, 13, 12, 13, 14, 15, 16, 17, 16, 17, 18, 19, 20, 21, 20, 21,
  22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1
];

const P = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25
];

const PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4
];

const PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
  23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
  41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
  44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32
];

const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const SBOX = [
  [
    14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
    0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
    4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
    15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13
  ],
  [
    15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
    3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
    0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
    13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9
  ],
  [
    10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
    13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
    13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
    1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12
  ],
  [
    7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
    13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
    10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
    3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14
  ],
  [
    2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
    14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
    4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
    11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3
  ],
  [
    12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
    10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
    9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
    4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13
  ],
  [
    4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
    13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
    1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
    6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12
  ],
  [
    13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
    1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
    7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
    2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11
  ]
];

function bytesToBits(bytes) {
  const bits = new Array(bytes.length * 8);
  for (let i = 0; i < bytes.length; i++) {
    for (let b = 0; b < 8; b++) {
      bits[i * 8 + b] = (bytes[i] >> (7 - b)) & 1;
    }
  }
  return bits;
}

function bitsToBytes(bits) {
  const out = Buffer.alloc(bits.length / 8);
  for (let i = 0; i < out.length; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i * 8 + b];
    }
    out[i] = val;
  }
  return out;
}

function permute(bits, table) {
  const out = new Array(table.length);
  for (let i = 0; i < table.length; i++) {
    out[i] = bits[table[i] - 1];
  }
  return out;
}

function leftShift(bits, n) {
  return bits.slice(n).concat(bits.slice(0, n));
}

function deriveSubkeys(keyStr) {
  const keyBits = bytesToBits(Buffer.from(keyStr, 'utf8'));
  const pc1 = permute(keyBits, PC1);
  let C = pc1.slice(0, 28);
  let D = pc1.slice(28, 56);
  const subkeys = [];
  for (let r = 0; r < 16; r++) {
    C = leftShift(C, SHIFTS[r]);
    D = leftShift(D, SHIFTS[r]);
    subkeys.push(permute(C.concat(D), PC2));
  }
  return subkeys;
}

const SAAVN_SUBKEYS = deriveSubkeys('38346591');

function desFeistel(R, subkey) {
  const expanded = permute(R, E);
  const sOut = new Array(32);
  for (let i = 0; i < 8; i++) {
    const off = i * 6;
    const b0 = expanded[off] ^ subkey[off];
    const b1 = expanded[off + 1] ^ subkey[off + 1];
    const b2 = expanded[off + 2] ^ subkey[off + 2];
    const b3 = expanded[off + 3] ^ subkey[off + 3];
    const b4 = expanded[off + 4] ^ subkey[off + 4];
    const b5 = expanded[off + 5] ^ subkey[off + 5];
    const row = (b0 << 1) | b5;
    const col = (b1 << 3) | (b2 << 2) | (b3 << 1) | b4;
    const val = SBOX[i][row * 16 + col];
    const outOff = i * 4;
    sOut[outOff] = (val >> 3) & 1;
    sOut[outOff + 1] = (val >> 2) & 1;
    sOut[outOff + 2] = (val >> 1) & 1;
    sOut[outOff + 3] = val & 1;
  }
  return permute(sOut, P);
}

function decryptDesEcbBlock(block8Bytes) {
  const bits = permute(bytesToBits(block8Bytes), IP);
  let L = bits.slice(0, 32);
  let R = bits.slice(32, 64);
  for (let r = 15; r >= 0; r--) {
    const f = desFeistel(R, SAAVN_SUBKEYS[r]);
    const nextR = new Array(32);
    for (let i = 0; i < 32; i++) nextR[i] = L[i] ^ f[i];
    L = R;
    R = nextR;
  }
  return bitsToBytes(permute(R.concat(L), FP));
}

function decryptSaavnMediaUrl(encryptedUrl, highBitrate = true) {
  if (!encryptedUrl || typeof encryptedUrl !== 'string') return '';
  try {
    const buf = Buffer.from(encryptedUrl.trim(), 'base64');
    if (buf.length === 0 || buf.length % 8 !== 0) return '';
    const chunks = [];
    for (let i = 0; i < buf.length; i += 8) {
      chunks.push(decryptDesEcbBlock(buf.subarray(i, i + 8)));
    }
    const raw = Buffer.concat(chunks);
    const pad = raw[raw.length - 1];
    const unpadded = (pad >= 1 && pad <= 8) ? raw.subarray(0, raw.length - pad) : raw;
    let url = unpadded.toString('utf8').trim();
    if (!url.startsWith('http')) return '';
    if (highBitrate) {
      url = url.replace(/_96\.mp4$/i, '_320.mp4').replace(/_160\.mp4$/i, '_320.mp4');
    }
    return url.replace(/^http:\/\//i, 'https://');
  } catch {
    return '';
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function upgradeArtworkUrl(img) {
  if (!img || typeof img !== 'string') return '';
  return img
    .replace(/^http:\/\//i, 'https://')
    .replace(/-\d+x\d+\.(jpg|jpeg|png|webp)/i, '-500x500.$1');
}

const SAAVN_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://www.jiosaavn.com/'
};

function fetchWithTimeout(url, opts = {}, ms = 4500) {
  return fetch(url, {
    ...opts,
    signal: opts.signal || (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined)
  });
}

async function searchJioSaavnSongs(query, limit = 15) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=${limit}&p=1&q=${encodeURIComponent(q)}`;
    const res = await fetchWithTimeout(url, { headers: SAAVN_HEADERS }, 5500);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    return list.map((song) => {
      const info = song.more_info || {};
      const audioUrl = decryptSaavnMediaUrl(info.encrypted_media_url, info['320kbps'] !== 'false')
        || (typeof info.vlink === 'string' ? info.vlink : '');
      if (!audioUrl) return null;

      const primaryArtists = Array.isArray(info.artistMap?.primary_artists) && info.artistMap.primary_artists.length > 0
        ? info.artistMap.primary_artists.map(a => decodeHtmlEntities(a.name)).filter(Boolean).join(', ')
        : decodeHtmlEntities(info.singers || info.music || song.subtitle || 'PulseChat Music');

      return {
        trackId: `saavn_${song.id || Math.random().toString(36).slice(2, 8)}`,
        songTitle: decodeHtmlEntities(song.title || song.song || 'Unknown Track'),
        artistName: primaryArtists || 'PulseChat Music',
        albumArt: upgradeArtworkUrl(song.image || ''),
        audioUrl,
        duration: Number(info.duration) || 240,
        isFullSong: true
      };
    }).filter(Boolean);
  } catch {
    return [];
  }
}

function pickBestSumitImage(images) {
  if (typeof images === 'string') return upgradeArtworkUrl(images);
  if (!Array.isArray(images) || images.length === 0) return '';
  const best = images.find(i => i.quality === '500x500') || images[images.length - 1];
  return upgradeArtworkUrl(best?.url || best?.link || '');
}

function pickBestSumitAudio(downloadUrls) {
  if (typeof downloadUrls === 'string') return downloadUrls.replace(/^http:\/\//i, 'https://');
  if (!Array.isArray(downloadUrls) || downloadUrls.length === 0) return '';
  const preferred =
    downloadUrls.find(d => d.quality === '320kbps') ||
    downloadUrls.find(d => d.quality === '160kbps') ||
    downloadUrls.find(d => d.quality === '96kbps') ||
    downloadUrls[downloadUrls.length - 1];
  return String(preferred?.url || preferred?.link || '').replace(/^http:\/\//i, 'https://');
}

async function searchSaavnSumitSongs(query, limit = 15) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=${limit}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 8000);
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data?.results) ? json.data.results : [];
    return list.map((song) => {
      const audioUrl = pickBestSumitAudio(song.downloadUrl);
      if (!audioUrl) return null;
      const primaryArtists = Array.isArray(song?.artists?.primary) && song.artists.primary.length > 0
        ? song.artists.primary.map(a => decodeHtmlEntities(a.name)).filter(Boolean).join(', ')
        : 'PulseChat Music';

      return {
        trackId: `saavn_${song.id || Math.random().toString(36).slice(2, 8)}`,
        songTitle: decodeHtmlEntities(song.name || song.title || 'Unknown Track'),
        artistName: primaryArtists,
        albumArt: pickBestSumitImage(song.image),
        audioUrl,
        duration: Number(song.duration) || 240,
        isFullSong: true
      };
    }).filter(Boolean);
  } catch {
    return [];
  }
}

async function searchFullSongsWithFallback(query, limit = 15) {
  const q = String(query || '').trim();
  if (!q) return [];
  const [directRes, mirrorRes] = await Promise.allSettled([
    searchJioSaavnSongs(q, limit),
    searchSaavnSumitSongs(q, limit)
  ]);
  const direct = directRes.status === 'fulfilled' && Array.isArray(directRes.value) ? directRes.value : [];
  if (direct.length > 0) return direct;
  const mirror = mirrorRes.status === 'fulfilled' && Array.isArray(mirrorRes.value) ? mirrorRes.value : [];
  if (mirror.length > 0) return mirror;
  return [];
}

async function suggestJioSaavnSongs(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://www.jiosaavn.com/api.php?__call=autocomplete.get&_format=json&_marker=0&ctx=web6dot0&query=${encodeURIComponent(q)}`;
    const res = await fetchWithTimeout(url, { headers: SAAVN_HEADERS }, 4500);
    if (!res.ok) return [];
    const data = await res.json();

    const suggestions = [];
    const seen = new Set();
    const pushItem = (rawTitle, rawSubtitle, image, type = 'song') => {
      const title = decodeHtmlEntities(rawTitle);
      const subtitle = decodeHtmlEntities(rawSubtitle);
      if (!title) return;
      const key = title.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      suggestions.push({
        title,
        subtitle: subtitle || (type === 'artist' ? 'Artist' : 'Song'),
        image: upgradeArtworkUrl(image || ''),
        type,
        query: title
      });
    };

    if (Array.isArray(data?.songs?.data)) {
      data.songs.data.forEach(s => {
        pushItem(s.title, s.more_info?.primary_artists || s.description, s.image, 'song');
      });
    }
    if (Array.isArray(data?.topquery?.data)) {
      data.topquery.data.forEach(t => {
        pushItem(t.title, t.more_info?.primary_artists || t.description, t.image, t.type || 'song');
      });
    }
    if (Array.isArray(data?.albums?.data)) {
      data.albums.data.forEach(a => {
        pushItem(a.title, a.more_info?.music || a.description, a.image, 'album');
      });
    }
    if (Array.isArray(data?.artists?.data)) {
      data.artists.data.forEach(a => {
        pushItem(a.title, 'Artist', a.image, 'artist');
      });
    }

    return suggestions.slice(0, 8);
  } catch {
    return [];
  }
}

async function suggestSaavnSumitSongs(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url = `https://saavn.sumit.co/api/search?query=${encodeURIComponent(q)}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 6000);
    if (!res.ok) return [];
    const json = await res.json();
    const data = json?.data || {};
    const suggestions = [];
    const seen = new Set();
    const pushItem = (rawTitle, rawSubtitle, images, type = 'song') => {
      const title = decodeHtmlEntities(rawTitle);
      const subtitle = decodeHtmlEntities(rawSubtitle);
      if (!title) return;
      const key = title.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      suggestions.push({
        title,
        subtitle: subtitle || (type === 'artist' ? 'Artist' : 'Song'),
        image: pickBestSumitImage(images),
        type,
        query: title
      });
    };

    if (Array.isArray(data?.songs?.results)) {
      data.songs.results.forEach(s => {
        pushItem(s.title || s.name, s.primaryArtists || s.singers || s.description, s.image, 'song');
      });
    }
    if (Array.isArray(data?.topQuery?.results)) {
      data.topQuery.results.forEach(t => {
        pushItem(t.title || t.name, t.primaryArtists || t.description, t.image, t.type || 'song');
      });
    }
    if (Array.isArray(data?.artists?.results)) {
      data.artists.results.forEach(a => {
        pushItem(a.title || a.name, 'Artist', a.image, 'artist');
      });
    }
    return suggestions.slice(0, 8);
  } catch {
    return [];
  }
}

async function suggestMusicWithFallback(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const [directRes, mirrorRes] = await Promise.allSettled([
    suggestJioSaavnSongs(q),
    suggestSaavnSumitSongs(q)
  ]);
  const direct = directRes.status === 'fulfilled' && Array.isArray(directRes.value) ? directRes.value : [];
  if (direct.length > 0) return direct;
  const mirror = mirrorRes.status === 'fulfilled' && Array.isArray(mirrorRes.value) ? mirrorRes.value : [];
  if (mirror.length > 0) return mirror;
  return [];
}

async function searchItunesSongs(query, limit = 12) {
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
        songTitle: String(r.trackName || 'Unknown Track'),
        artistName: String(r.artistName || 'Music'),
        albumArt: String(r.artworkUrl100 || '').replace('100x100', '500x500'),
        audioUrl: r.previewUrl,
        duration: 30,
        fullDuration: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : 30,
        isFullSong: false
      }));
  } catch {
    return [];
  }
}

module.exports = {
  decryptSaavnMediaUrl,
  searchJioSaavnSongs,
  searchSaavnSumitSongs,
  searchFullSongsWithFallback,
  suggestJioSaavnSongs,
  suggestSaavnSumitSongs,
  suggestMusicWithFallback,
  searchItunesSongs
};
