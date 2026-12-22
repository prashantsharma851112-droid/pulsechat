export const STORY_IMAGE_FILTERS = [
  { id: 'none', label: 'Normal', css: 'none' },
  { id: 'cyber', label: '⚡ Cyber', css: 'contrast(1.2) saturate(1.4) hue-rotate(15deg)' },
  { id: 'diamond', label: '💎 Bright', css: 'contrast(1.1) brightness(1.15) saturate(1.2)' },
  { id: 'warm', label: '🔥 Warm', css: 'sepia(0.35) contrast(1.1) brightness(1.05)' },
  { id: 'vintage', label: '🎞️ Vintage', css: 'sepia(0.4) contrast(1.1) brightness(0.96)' },
  { id: 'bw', label: '🖤 B&W', css: 'grayscale(1) contrast(1.3)' },
  { id: 'vivid', label: '🌈 Vivid', css: 'saturate(1.9) contrast(1.15)' }
];

export function getStoryFilterCss(filterId) {
  if (!filterId || filterId === 'none') return 'none';
  const match = STORY_IMAGE_FILTERS.find(f => f.id === filterId);
  return match ? match.css : 'none';
}

export const STORY_FONTS = [
  {
    id: 'modern',
    label: 'Modern',
    css: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    weight: 800,
    style: 'normal'
  },
  {
    id: 'classic',
    label: 'Classic',
    css: 'Georgia, "Times New Roman", serif',
    weight: 700,
    style: 'normal'
  },
  {
    id: 'typewriter',
    label: 'Typewriter',
    css: '"Courier New", ui-monospace, SFMono-Regular, monospace',
    weight: 700,
    style: 'normal'
  },
  {
    id: 'neon',
    label: 'Script',
    css: '"Brush Script MT", "Segoe Script", cursive',
    weight: 700,
    style: 'italic'
  },
  {
    id: 'strong',
    label: 'Strong',
    css: 'Impact, "Arial Black", sans-serif',
    weight: 900,
    style: 'normal'
  }
];

export function getStoryFontConfig(fontId) {
  return STORY_FONTS.find(f => f.id === fontId) || STORY_FONTS[0];
}
