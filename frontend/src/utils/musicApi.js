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

export async function searchMusicCatalog(searchTerm, { signal } = {}) {
  const q = String(searchTerm || '').trim();
  if (!q) return [];

  const rawToken = typeof localStorage !== 'undefined' ? localStorage.getItem('pulsechat_token') : '';
  const authHeader = rawToken ? { Authorization: `Bearer ${rawToken}` } : {};

  const [saavnRes, backendRes] = await Promise.allSettled([
    fetch(`https://jiosaavn-api-tan.vercel.app/api/search/songs?query=${encodeURIComponent(q)}`, { signal }).then(r => r.json()),
    fetch(`${BACKEND_URL}/api/messages/youtube-search?q=${encodeURIComponent(q)}`, { headers: authHeader, signal }).then(r => r.json())
  ]);

  let fullTracks = [];

  if (saavnRes.status === 'fulfilled' && saavnRes.value) {
    const saavnData = saavnRes.value.data?.results || saavnRes.value.results || [];
    if (Array.isArray(saavnData)) {
      fullTracks = saavnData
        .map(song => {
          const audioObj = Array.isArray(song.downloadUrl)
            ? (song.downloadUrl.find(d => d.quality === '320kbps') || song.downloadUrl.find(d => d.quality === '160kbps') || song.downloadUrl[song.downloadUrl.length - 1])
            : null;
          const audioUrl = audioObj?.url || (typeof song.downloadUrl === 'string' ? song.downloadUrl : null);

          const imgObj = Array.isArray(song.image)
            ? (song.image.find(i => i.quality === '500x500') || song.image[song.image.length - 1])
            : null;
          const albumArt = imgObj?.url || (typeof song.image === 'string' ? song.image : '');

          const artist = Array.isArray(song.artists?.primary) && song.artists.primary.length > 0
            ? song.artists.primary.map(a => a.name).join(', ')
            : (song.primaryArtists || 'PulseChat Music');

          const title = (song.name || song.title || 'Full Song')
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/&#039;/g, "'");

          if (!audioUrl) return null;

          return normalizeMusicTrack({
            trackId: `full_${song.id || Math.random().toString(36).slice(2, 8)}`,
            songTitle: title,
            artistName: artist,
            albumArt: albumArt || '',
            artworkUrl: albumArt || '',
            audioUrl,
            duration: song.duration ? Number(song.duration) : 240,
            isFullSong: true
          });
        })
        .filter(Boolean);
    }
  }

  if (fullTracks.length === 0 && backendRes.status === 'fulfilled' && Array.isArray(backendRes.value)) {
    fullTracks = backendRes.value.map(normalizeMusicTrack).filter(Boolean);
  }

  return fullTracks;
}
