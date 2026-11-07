// Four themes, each built on something from the world of framing a picture, each with a Day
// and a Night palette. The motif sets the decoration on library frames (data-motif on <html>).

export type ThemeId = 'contact' | 'marquee' | 'cropmarks' | 'lightbox';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  select: string;
  danger: string;
  canvas: string;
  scrim: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  about: string;
  font: string;
  displayWeight: number;
  radius: number;
  day: Palette;
  night: Palette;
}

export const THEMES: Theme[] = [
  {
    id: 'contact',
    name: 'Contact Sheet',
    about: 'Film base and china marker: every capture is a numbered frame',
    font: "'Space Grotesk Variable', system-ui, sans-serif",
    displayWeight: 700,
    radius: 3,
    day: {
      bg: '#E6E3DC', surface: '#F7F6F2', surface2: '#ECE9E1', text: '#1F1B16', muted: '#686055', line: '#D2CCBF',
      accent: '#C8261C', onAccent: '#FFFFFF', select: '#C8261C', danger: '#B3261E', canvas: '#CBC6BB', scrim: 'rgba(31,27,22,0.5)',
    },
    night: {
      bg: '#1C1712', surface: '#261F18', surface2: '#30281F', text: '#F3E9D8', muted: '#B5A58C', line: '#3E3428',
      accent: '#F5C518', onAccent: '#1C1712', select: '#F5C518', danger: '#FF6B57', canvas: '#120E0A', scrim: 'rgba(0,0,0,0.62)',
    },
  },
  {
    id: 'marquee',
    name: 'Marquee',
    about: 'The selection tool itself: marching ants and selection blue',
    font: "'IBM Plex Sans Variable', system-ui, sans-serif",
    displayWeight: 650,
    radius: 6,
    day: {
      bg: '#F2F4F8', surface: '#FFFFFF', surface2: '#E9ECF3', text: '#141A2A', muted: '#596278', line: '#D5DAE5',
      accent: '#2F5BFF', onAccent: '#FFFFFF', select: '#2F5BFF', danger: '#D3302F', canvas: '#DFE3EC', scrim: 'rgba(20,26,42,0.45)',
    },
    night: {
      bg: '#10131C', surface: '#181C28', surface2: '#212636', text: '#E7EAF3', muted: '#8E97AD', line: '#2A3043',
      accent: '#6E8BFF', onAccent: '#0B0F1A', select: '#7FA0FF', danger: '#FF6B6B', canvas: '#0A0C12', scrim: 'rgba(0,0,0,0.6)',
    },
  },
  {
    id: 'cropmarks',
    name: 'Crop Marks',
    about: 'The print room: registration marks, magenta and cyan',
    font: "'Bricolage Grotesque Variable', system-ui, sans-serif",
    displayWeight: 750,
    radius: 0,
    day: {
      bg: '#FBFBF8', surface: '#FFFFFF', surface2: '#F0F0EA', text: '#202020', muted: '#6B6B65', line: '#DADAD2',
      accent: '#D6007E', onAccent: '#FFFFFF', select: '#009FE3', danger: '#C81D25', canvas: '#E6E6DF', scrim: 'rgba(32,32,32,0.45)',
    },
    night: {
      bg: '#1E2023', surface: '#272A2E', surface2: '#31353A', text: '#EDEDE8', muted: '#9DA0A3', line: '#3A3E44',
      accent: '#FF3DA5', onAccent: '#1E2023', select: '#2EC4FF', danger: '#FF6B6B', canvas: '#141518', scrim: 'rgba(0,0,0,0.6)',
    },
  },
  {
    id: 'lightbox',
    name: 'Lightbox',
    about: 'A lit light table with slide mounts and a teal loupe',
    font: "'Manrope Variable', system-ui, sans-serif",
    displayWeight: 800,
    radius: 14,
    day: {
      bg: '#EAF1F2', surface: '#FFFFFF', surface2: '#DFE9EB', text: '#18282C', muted: '#557075', line: '#C8D9DC',
      accent: '#0E8C8C', onAccent: '#FFFFFF', select: '#0E8C8C', danger: '#C6372F', canvas: '#D6E3E5', scrim: 'rgba(24,40,44,0.45)',
    },
    night: {
      bg: '#0F1A1D', surface: '#16252A', surface2: '#1E3036', text: '#DDF0F0', muted: '#86A5A8', line: '#29414A',
      accent: '#39D0C6', onAccent: '#0B1517', select: '#5FE3D9', danger: '#FF7A6E', canvas: '#091114', scrim: 'rgba(0,0,0,0.6)',
    },
  },
];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyTheme(id: ThemeId, night: boolean) {
  const t = themeById(id);
  const p = night ? t.night : t.day;
  const r = document.documentElement;
  const css: Record<string, string> = {
    '--bg': p.bg,
    '--surface': p.surface,
    '--surface-2': p.surface2,
    '--text': p.text,
    '--muted': p.muted,
    '--line': p.line,
    '--accent': p.accent,
    '--on-accent': p.onAccent,
    '--select': p.select,
    '--danger': p.danger,
    '--canvas': p.canvas,
    '--scrim': p.scrim,
    '--font': t.font,
    '--display-weight': String(t.displayWeight),
    '--radius': `${t.radius}px`,
    '--radius-lg': `${Math.round(t.radius * 1.6)}px`,
  };
  for (const [k, v] of Object.entries(css)) r.style.setProperty(k, v);
  r.dataset.theme = id;
  r.dataset.mode = night ? 'night' : 'day';
  r.style.colorScheme = night ? 'dark' : 'light';
}
