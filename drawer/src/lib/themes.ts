// Five themes, each with a Day and a Night palette. Every one is built on a different world:
// cargo paperwork, azulejo tile, a phosphor terminal, two-colour print and glazed clay.

export type ThemeId = 'manifest' | 'tideline' | 'phosphor' | 'riso' | 'kiln';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  /** Soft fill behind selected rows. */
  select: string;
  danger: string;
  /** Folder icon colour. */
  folder: string;
  /** Second ink: archives, cloud, secondary marks. */
  ink2: string;
  scrim: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  about: string;
  /** Display face (titles, section heads). */
  display: string;
  /** Text face. */
  body: string;
  /** Face for file names and numbers. */
  data: string;
  displayWeight: number;
  displayCase: 'none' | 'uppercase';
  displayTracking: string;
  radius: number;
  day: Palette;
  night: Palette;
}

export const THEMES: Theme[] = [
  {
    id: 'manifest',
    name: 'Manifest',
    about: 'Cargo and flight paperwork: stencil caps, hairline rules, signal orange on slate',
    display: "'Barlow Condensed', 'Arial Narrow', sans-serif",
    body: "'Barlow', system-ui, sans-serif",
    data: "'Barlow', system-ui, sans-serif",
    displayWeight: 600,
    displayCase: 'uppercase',
    displayTracking: '0.06em',
    radius: 2,
    day: {
      bg: '#E9E6DD', surface: '#F6F4EE', surface2: '#DEDAD0', text: '#1E2229', muted: '#5A5F66', line: '#C9C4B6',
      accent: '#C2410C', onAccent: '#FFFFFF', select: '#F4D9C6', danger: '#B3261E', folder: '#C2410C', ink2: '#2F5D8C', scrim: 'rgba(30,34,41,0.5)',
    },
    night: {
      bg: '#1E2229', surface: '#272C34', surface2: '#313741', text: '#ECE8DF', muted: '#A4A9B0', line: '#3A414B',
      accent: '#FF8A3D', onAccent: '#1B1006', select: '#4A3222', danger: '#FF7A6B', folder: '#FF8A3D', ink2: '#7FB2E5', scrim: 'rgba(8,10,14,0.62)',
    },
  },
  {
    id: 'tideline',
    name: 'Tideline',
    about: 'Lisbon azulejo: tile white, cobalt glaze, an Atlantic-navy night',
    display: "'Fraunces Variable', Georgia, serif",
    body: "'Public Sans Variable', system-ui, sans-serif",
    data: "'Public Sans Variable', system-ui, sans-serif",
    displayWeight: 600,
    displayCase: 'none',
    displayTracking: '-0.01em',
    radius: 10,
    day: {
      bg: '#EEF2F9', surface: '#FFFFFF', surface2: '#E3EAF6', text: '#10214B', muted: '#4F5E80', line: '#C9D5EB',
      accent: '#1F4FB5', onAccent: '#FFFFFF', select: '#D5E1F8', danger: '#B3261E', folder: '#2D63D6', ink2: '#B8860B', scrim: 'rgba(16,33,75,0.45)',
    },
    night: {
      bg: '#0B1730', surface: '#112448', surface2: '#18305C', text: '#E8EFFF', muted: '#9FB0D4', line: '#233B6E',
      accent: '#7DAAFF', onAccent: '#071330', select: '#1E3A72', danger: '#FF8A80', folder: '#6C9BFF', ink2: '#F0C968', scrim: 'rgba(3,8,20,0.66)',
    },
  },
  {
    id: 'phosphor',
    name: 'Phosphor',
    about: 'A green-screen terminal: monospace names, one bright glyph colour, no decoration',
    display: "'Public Sans Variable', system-ui, sans-serif",
    body: "'Public Sans Variable', system-ui, sans-serif",
    data: "'JetBrains Mono Variable', ui-monospace, monospace",
    displayWeight: 700,
    displayCase: 'none',
    displayTracking: '0',
    radius: 0,
    day: {
      bg: '#EEEBD9', surface: '#F7F5E8', surface2: '#E1DEC8', text: '#10301B', muted: '#4B6350', line: '#C8C4A8',
      accent: '#0B6B33', onAccent: '#F7F5E8', select: '#CFE3BF', danger: '#A52A1F', folder: '#0B6B33', ink2: '#7A5A00', scrim: 'rgba(16,48,27,0.5)',
    },
    night: {
      bg: '#08100B', surface: '#0E1A12', surface2: '#15251A', text: '#BDF7CB', muted: '#7DB38D', line: '#1F3A28',
      accent: '#4DEB86', onAccent: '#04130A', select: '#12351F', danger: '#FF7B6B', folder: '#4DEB86', ink2: '#E8C54B', scrim: 'rgba(0,6,2,0.7)',
    },
  },
  {
    id: 'riso',
    name: 'Riso',
    about: 'Two-colour print: fluorescent pink over blue ink on off-white stock',
    display: "'Bricolage Grotesque Variable', system-ui, sans-serif",
    body: "'DM Sans Variable', system-ui, sans-serif",
    data: "'DM Sans Variable', system-ui, sans-serif",
    displayWeight: 750,
    displayCase: 'none',
    displayTracking: '-0.02em',
    radius: 12,
    day: {
      bg: '#F3EEE3', surface: '#FBF8F1', surface2: '#E9E2D2', text: '#1A1F66', muted: '#5459A0', line: '#D5CCB6',
      accent: '#D61F7F', onAccent: '#FFFFFF', select: '#F8D3E6', danger: '#B3261E', folder: '#2B3FD6', ink2: '#00857C', scrim: 'rgba(26,31,102,0.5)',
    },
    night: {
      bg: '#13163D', surface: '#1C2052', surface2: '#262B66', text: '#F4EFE6', muted: '#AEB3E8', line: '#33398A',
      accent: '#FF5FB0', onAccent: '#2A0618', select: '#4A1E5F', danger: '#FF8A80', folder: '#7F92FF', ink2: '#3FD9C9', scrim: 'rgba(6,7,26,0.68)',
    },
  },
  {
    id: 'kiln',
    name: 'Kiln',
    about: 'Glazed clay: terracotta, cream slip, rounded pottery shapes',
    display: "'Young Serif', Georgia, serif",
    body: "'Figtree Variable', system-ui, sans-serif",
    data: "'Figtree Variable', system-ui, sans-serif",
    displayWeight: 400,
    displayCase: 'none',
    displayTracking: '0',
    radius: 16,
    day: {
      bg: '#F4EBDD', surface: '#FFF8EE', surface2: '#EADCC8', text: '#3A2217', muted: '#7A5A47', line: '#DCCBB2',
      accent: '#B04A22', onAccent: '#FFFFFF', select: '#F2D6BE', danger: '#A8281E', folder: '#B0602A', ink2: '#4F7A64', scrim: 'rgba(58,34,23,0.5)',
    },
    night: {
      bg: '#221611', surface: '#2E1E17', surface2: '#3A281F', text: '#F6E6D4', muted: '#C2A68F', line: '#4A3326',
      accent: '#F08A5A', onAccent: '#2A1006', select: '#4D2F20', danger: '#FF8A7A', folder: '#E39A5B', ink2: '#8CC4A5', scrim: 'rgba(14,8,5,0.66)',
    },
  },
];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Applies a theme and mode to the page as CSS variables. */
export function applyTheme(theme: Theme, mode: 'day' | 'night'): void {
  const root = document.documentElement;
  const p = mode === 'day' ? theme.day : theme.night;
  const set = (k: string, v: string) => root.style.setProperty(k, v);
  set('--bg', p.bg);
  set('--surface', p.surface);
  set('--surface2', p.surface2);
  set('--text', p.text);
  set('--muted', p.muted);
  set('--line', p.line);
  set('--accent', p.accent);
  set('--on-accent', p.onAccent);
  set('--select', p.select);
  set('--danger', p.danger);
  set('--folder', p.folder);
  set('--ink2', p.ink2);
  set('--scrim', p.scrim);
  set('--font-display', theme.display);
  set('--font-body', theme.body);
  set('--font-data', theme.data);
  set('--display-weight', String(theme.displayWeight));
  set('--display-case', theme.displayCase);
  set('--display-tracking', theme.displayTracking);
  set('--radius', theme.radius + 'px');
  root.dataset.theme = theme.id;
  root.dataset.mode = mode;
  root.style.colorScheme = mode === 'day' ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.bg);
}

// ---- contrast helpers (used by the tests)
function lum(hex: string): number {
  const c = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
