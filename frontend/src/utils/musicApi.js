import { BACKEND_URL } from './config';

export const PRESET_MUSIC_CATEGORIES = [
  { label: '🔥 Trending', query: 'Bollywood trending 2026' },
  { label: '💃 Bollywood Hits', query: 'Arijit Singh Pritam' },
  { label: '⚡ Punjabi Beats', query: 'Punjabi hits AP Dhillon' },
  { label: '🎧 Lofi & Chill', query: 'Lofi chill beats' },
  { label: '💖 Romantic Vibes', query: 'Romantic love songs' },
  { label: '🌟 Hollywood Pop', query: 'Taylor Swift The Weeknd' }
];

export function normalizeMusicTrack(song) {
  if (!song || typeof song !== 'object') return null;
  const audioUrl = song.audioUrl || '';
  if (!audioUrl) return null;
  const artworkUrl = song.artworkUrl || song.albumArt || '';
  const trackId = song.trackId || song.id || `track_${audioUrl}`;
  return {
    trackId: String(trackId),
    songTitle: String(song.songTitle || song.name || song.title || 'Unknown Track'),
    artistName: String(song.artistName || song.primaryArtists || 'PulseChat Music'),
    artworkUrl,
    albumArt: artworkUrl,
    audioUrl,
    duration: Number(song.duration) || 0,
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
          duration: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 30,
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

  try {
    const res = await fetch(
      `${BACKEND_URL}/api/messages/youtube-search?q=${encodeURIComponent(q)}`,
      { headers: authHeader, signal }
    );
    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        const normalized = items.map(normalizeMusicTrack).filter(Boolean);
        if (normalized.length > 0) return normalized;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  // Browser CORS-safe fallback when backend is unreachable or returns empty
  return searchItunesFallback(q, 12, signal);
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
