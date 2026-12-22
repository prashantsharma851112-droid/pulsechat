import { BACKEND_URL } from './config';

export const PRESET_MUSIC_CATEGORIES = [
  { label: '🔥 Trending', query: 'Bollywood trending 2026' },
  { label: '💃 Bollywood Hits', query: 'Arijit Singh Pritam' },
  { label: '⚡ Punjabi Beats', query: 'Punjabi hits AP Dhillon' },
  { label: '🎧 Lofi & Chill', query: 'Lofi chill beats' },
  { label: '💖 Romantic Vibes', query: 'Romantic love songs' },
  { label: '🌟 Hollywood Pop', query: 'Taylor Swift The Weeknd' }
];

export function decodeHtmlText(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export function isPlayableAudioUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return !url.includes('youtube.com') && !url.includes('youtube-nocookie.com') && !url.includes('youtu.be');
}

export function isDirectFullTrack(song) {
  return Boolean(song && isPlayableAudioUrl(song.audioUrl) && song.isFullSong !== false);
}

export function normalizeMusicTrack(song) {
  if (!song || typeof song !== 'object') return null;
  const audioUrl = String(song.audioUrl || '').trim();
  if (!audioUrl) return null;
  const artworkUrl = song.artworkUrl || song.albumArt || '';
  const trackId = song.trackId || song.id || `track_${audioUrl}`;
  return {
    trackId: String(trackId),
    songTitle: decodeHtmlText(song.songTitle || song.name || song.title || 'Unknown Track'),
    artistName: decodeHtmlText(song.artistName || song.primaryArtists || 'PulseChat Music'),
    artworkUrl,
    albumArt: artworkUrl,
    audioUrl,
    duration: Number(song.duration) || 0,
    fullDuration: Number(song.fullDuration) || Number(song.duration) || 0,
    youtubeId: song.youtubeId || null,
    isFullSong: song.isFullSong !== false
  };
}

function getAuthHeaders() {
  try {
    const rawToken = typeof localStorage !== 'undefined' ? localStorage.getItem('pulsechat_token') : '';
    return rawToken ? { Authorization: `Bearer ${rawToken}` } : {};
  } catch {
    return {};
  }
}

function pickBestArtwork(images) {
  if (typeof images === 'string') return images.replace(/^http:\/\//i, 'https://').replace(/-\d+x\d+\.(jpg|jpeg|png|webp)/i, '-500x500.$1');
  if (!Array.isArray(images) || images.length === 0) return '';
  const best = images.find(i => i.quality === '500x500') || images[images.length - 1];
  return String(best?.url || best?.link || '').replace(/^http:\/\//i, 'https://');
}

function pickBestDownloadAudio(downloadUrl) {
  if (typeof downloadUrl === 'string') return downloadUrl.replace(/^http:\/\//i, 'https://');
  if (!Array.isArray(downloadUrl) || downloadUrl.length === 0) return '';
  const best =
    downloadUrl.find(d => d.quality === '320kbps') ||
    downloadUrl.find(d => d.quality === '160kbps') ||
    downloadUrl.find(d => d.quality === '96kbps') ||
    downloadUrl[downloadUrl.length - 1];
  return String(best?.url || best?.link || '').replace(/^http:\/\//i, 'https://');
}

async function searchSaavnSumitDirect(q, limit = 15, signal) {
  try {
    const res = await fetch(
      `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=${limit}`,
      { signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data?.results) ? json.data.results : [];
    return list
      .map(song => {
        const audioUrl = pickBestDownloadAudio(song.downloadUrl);
        if (!audioUrl) return null;
        const primaryArtists = Array.isArray(song?.artists?.primary) && song.artists.primary.length > 0
          ? song.artists.primary.map(a => decodeHtmlText(a.name)).filter(Boolean).join(', ')
          : 'PulseChat Music';
        const art = pickBestArtwork(song.image);
        return normalizeMusicTrack({
          trackId: `saavn_${song.id || Math.random().toString(36).slice(2, 8)}`,
          songTitle: song.name || song.title || 'Unknown Track',
          artistName: primaryArtists,
          artworkUrl: art,
          albumArt: art,
          audioUrl,
          duration: Number(song.duration) || 240,
          isFullSong: true
        });
      })
      .filter(Boolean);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return [];
  }
}

async function suggestSaavnSumitDirect(q, signal) {
  try {
    const res = await fetch(
      `https://saavn.sumit.co/api/search?query=${encodeURIComponent(q)}`,
      { signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const data = json?.data || {};
    const suggestions = [];
    const seen = new Set();
    const pushItem = (rawTitle, rawSub, images, type = 'song') => {
      const title = decodeHtmlText(rawTitle);
      const subtitle = decodeHtmlText(rawSub);
      if (!title) return;
      const k = title.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      suggestions.push({
        title,
        subtitle: subtitle || (type === 'artist' ? 'Artist' : 'Song'),
        image: pickBestArtwork(images),
        type,
        query: title
      });
    };
    if (Array.isArray(data?.songs?.results)) {
      data.songs.results.forEach(s => pushItem(s.title || s.name, s.primaryArtists || s.singers || s.description, s.image, 'song'));
    }
    if (Array.isArray(data?.topQuery?.results)) {
      data.topQuery.results.forEach(t => pushItem(t.title || t.name, t.primaryArtists || t.description, t.image, t.type || 'song'));
    }
    if (Array.isArray(data?.artists?.results)) {
      data.artists.results.forEach(a => pushItem(a.title || a.name, 'Artist', a.image, 'artist'));
    }
    return suggestions.slice(0, 8);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return [];
  }
}

async function searchItunesFallback(q, limit = 12, signal) {
  try {
    const r = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${limit}`,
      { signal }
    );
    if (!r.ok) return [];
    const data = await r.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    return list
      .filter(item => item?.previewUrl)
      .map(item =>
        normalizeMusicTrack({
          trackId: `itunes_${item.trackId || Math.random().toString(36).slice(2, 8)}`,
          songTitle: item.trackName || 'Song',
          artistName: item.artistName || 'Music',
          albumArt: String(item.artworkUrl100 || '').replace('100x100', '500x500'),
          artworkUrl: String(item.artworkUrl100 || '').replace('100x100', '500x500'),
          audioUrl: item.previewUrl,
          duration: 30,
          fullDuration: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 30,
          isFullSong: false
        })
      )
      .filter(Boolean);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return [];
  }
}

export async function searchMusicCatalog(searchTerm, { signal } = {}) {
  const q = String(searchTerm || '').trim();
  if (!q) return [];

  const authHeader = getAuthHeaders();
  let backendFallback = [];

  try {
    const res = await fetch(
      `${BACKEND_URL}/api/messages/youtube-search?q=${encodeURIComponent(q)}`,
      { headers: authHeader, signal }
    );
    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        const normalized = items.map(normalizeMusicTrack).filter(Boolean);
        const fullOnly = normalized.filter(isDirectFullTrack);
        if (fullOnly.length > 0) return fullOnly;
        backendFallback = normalized;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  // CORS-safe full-song fallback when backend returned empty, YouTube-only embeds, or 30s previews
  const sumitTracks = await searchSaavnSumitDirect(q, 15, signal);
  if (sumitTracks.length > 0) return sumitTracks;

  if (backendFallback.length > 0) return backendFallback;

  return searchItunesFallback(q, 12, signal);
}

export async function upgradeTrackToFullAudio(track, { signal } = {}) {
  if (!track || !track.songTitle) return null;
  if (isDirectFullTrack(track)) return normalizeMusicTrack(track);
  const q = `${track.songTitle} ${track.artistName || ''}`.trim();
  const candidates = await searchMusicCatalog(q, { signal });
  return candidates.find(isDirectFullTrack) || candidates[0] || null;
}

export async function fetchMusicSuggestions(searchTerm, { signal } = {}) {
  const q = String(searchTerm || '').trim();
  if (q.length < 2) return [];

  const authHeader = getAuthHeaders();

  try {
    const res = await fetch(
      `${BACKEND_URL}/api/messages/music-suggest?q=${encodeURIComponent(q)}`,
      { headers: authHeader, signal }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  const sumitSuggestions = await suggestSaavnSumitDirect(q, signal);
  if (sumitSuggestions.length > 0) return sumitSuggestions;

  const itunes = await searchItunesFallback(q, 6, signal);
  const seen = new Set();
  return itunes
    .map(t => ({
      title: t.songTitle,
      subtitle: t.artistName,
      image: t.artworkUrl,
      type: 'song',
      query: t.songTitle
    }))
    .filter(item => {
      const k = item.title.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}
