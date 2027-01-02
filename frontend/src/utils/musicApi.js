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

export function getTrackBadgeLabel(song) {
  if (!song) return '';
  if (song.sourceType === 'local' || String(song.trackId || '').startsWith('local_')) return '📱 Phone Audio';
  if (song.youtubeId || !isPlayableAudioUrl(song.audioUrl)) return '▶ YouTube Full';
  if (song.isFullSong === false || song.sourceType === 'preview') return '30s Preview';
  if (song.sourceType === 'licensed' || String(song.trackId || '').startsWith('audius_')) return '⚡ Full Open Audio';
  return '⚡ Full Track';
}

export function normalizeMusicTrack(song) {
  if (!song || typeof song !== 'object') return null;
  const audioUrl = String(song.audioUrl || '').trim();
  if (!audioUrl && !song.youtubeId) return null;
  const artworkUrl = song.artworkUrl || song.albumArt || '';
  const trackId = song.trackId || song.id || `track_${audioUrl || song.youtubeId}`;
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
    isFullSong: song.isFullSong !== false,
    sourceType: song.sourceType || (song.youtubeId && !isPlayableAudioUrl(audioUrl) ? 'youtube' : (song.isFullSong === false ? 'preview' : 'licensed')),
    rawAudioFile: song.rawAudioFile || null
  };
}

export async function createLocalAudioTrack(file) {
  if (!file) return null;
  const objectUrl = URL.createObjectURL(file);
  const cleanName = String(file.name || 'Phone Track').replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  let durationSec = 180;
  try {
    durationSec = await new Promise((resolve) => {
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const d = probe.duration && isFinite(probe.duration) ? Math.round(probe.duration) : 180;
        resolve(d > 0 ? d : 180);
      };
      probe.onerror = () => resolve(180);
      probe.src = objectUrl;
      setTimeout(() => resolve(180), 2500);
    });
  } catch {}
  return {
    trackId: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    songTitle: cleanName || 'My Phone Song',
    artistName: 'Phone Audio',
    artworkUrl: '',
    albumArt: '',
    audioUrl: objectUrl,
    duration: durationSec,
    fullDuration: durationSec,
    youtubeId: null,
    isFullSong: true,
    sourceType: 'local',
    rawAudioFile: file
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

async function searchAudiusDirect(q, limit = 8, signal) {
  try {
    const res = await fetch(
      `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=PulseChat&limit=${limit}`,
      { signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    return list
      .filter(t => t && t.id && t.title)
      .map(t => {
        const art = t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'] || '';
        return normalizeMusicTrack({
          trackId: `audius_${t.id}`,
          songTitle: t.title,
          artistName: t.user?.name || t.user?.handle || 'Independent Artist',
          artworkUrl: String(art).replace(/^http:\/\//i, 'https://'),
          albumArt: String(art).replace(/^http:\/\//i, 'https://'),
          audioUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=PulseChat`,
          duration: Number(t.duration) || 180,
          isFullSong: true,
          sourceType: 'licensed'
        });
      })
      .filter(Boolean);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return [];
  }
}

async function searchItunesFallback(q, limit = 10, signal) {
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
          isFullSong: false,
          sourceType: 'preview'
        })
      )
      .filter(Boolean);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return [];
  }
}

export async function searchMusicCatalog(searchTerm, { signal, fullOnly = false } = {}) {
  const q = String(searchTerm || '').trim();
  if (!q) return [];

  const authHeader = getAuthHeaders();

  try {
    const res = await fetch(
      `${BACKEND_URL}/api/messages/youtube-search?q=${encodeURIComponent(q)}${fullOnly ? '&fullOnly=1' : ''}`,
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

  // Fallback to legal client-side open audio & official iTunes previews
  const [audius, itunes] = await Promise.all([
    searchAudiusDirect(q, 8, signal),
    fullOnly ? Promise.resolve([]) : searchItunesFallback(q, 8, signal)
  ]);
  if (fullOnly && audius.length < 3) {
    const fallbackPreviews = await searchItunesFallback(q, 4, signal);
    return [...audius, ...fallbackPreviews];
  }
  return [...audius, ...itunes];
}

export async function upgradeTrackToFullAudio(track, { signal, excludeYoutubeIds = [] } = {}) {
  if (!track || !track.songTitle) return null;
  if (isDirectFullTrack(track)) return normalizeMusicTrack(track);
  const excluded = new Set((excludeYoutubeIds || []).filter(Boolean));
  const cleanTitle = String(track.songTitle || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const cleanArtist = String(track.artistName || '').trim();
  const q = `${cleanTitle || track.songTitle} ${cleanArtist !== 'PulseChat Music' ? cleanArtist : ''}`.trim();
  const candidates = await searchMusicCatalog(q, { signal, fullOnly: true });
  return (
    candidates.find(t => t.youtubeId && !excluded.has(t.youtubeId)) ||
    candidates.find(t => isDirectFullTrack(t)) ||
    candidates[0] ||
    null
  );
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
