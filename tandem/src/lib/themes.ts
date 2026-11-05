// Four design directions, each with a Day and a Night palette. Picked in Settings.

export type ThemeId = 'bench' | 'darkroom' | 'blueprint' | 'atlas';
export type Mode = 'day' | 'night';

interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  line: string;
  text: string;
  text2: string;
  accent: string;
  accentInk: string;
  stage: string;
  grid: string;
  danger: string;
  ok: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  note: string;
  ui: string;
  display: string;
  mono: string;
  radius: number;
  day: Palette;
  night: Palette;
}

export const THEMES: Theme[] = [
  {
    id: 'bench',
    name: 'Bench',
    note: 'Steel greys and signal orange, like a repair bench.',
    ui: "'Geist Variable', 'Segoe UI Variable', sans-serif",
    display: "'Geist Variable', 'Segoe UI Variable', sans-serif",
    mono: "'Geist Mono Variable', Consolas, monospace",
    radius: 10,
    day: {
      bg: '#e6eaef', surface: '#f7f9fb', surface2: '#dde3ea', line: '#c6ced9', text: '#18202b', text2: '#576374',
      accent: '#e8611a', accentInk: '#ffffff', stage: '#d3d9e1', grid: 'rgba(24,32,43,0.07)', danger: '#c2321f', ok: '#1f8a55',
    },
    night: {
      bg: '#11151b', surface: '#191f27', surface2: '#232b35', line: '#2d3743', text: '#e5eaf1', text2: '#8e9aac',
      accent: '#ff8a3d', accentInk: '#1a0f06', stage: '#0b0e12', grid: 'rgba(255,255,255,0.04)', danger: '#ff6b57', ok: '#4fd18b',
    },
  },
  {
    id: 'darkroom',
    name: 'Darkroom',
    note: 'Safelight amber on charcoal; fixer-tray paper by day.',
    ui: "'Schibsted Grotesk Variable', 'Segoe UI Variable', sans-serif",
    display: "'Schibsted Grotesk Variable', 'Segoe UI Variable', sans-serif",
    mono: "'IBM Plex Mono', Consolas, monospace",
    radius: 6,
    day: {
      bg: '#e4e0dc', surface: '#f3f1ee', surface2: '#d9d3cd', line: '#c4bbb3', text: '#241b18', text2: '#6b5d56',
      accent: '#a8261b', accentInk: '#ffffff', stage: '#cbc3bc', grid: 'rgba(36,27,24,0.07)', danger: '#a8261b', ok: '#3d7a3a',
    },
    night: {
      bg: '#130d0c', surface: '#1c1412', surface2: '#281c19', line: '#3a2823', text: '#f0ddd0', text2: '#a98c80',
      accent: '#f2a63a', accentInk: '#1c1006', stage: '#0a0606', grid: 'rgba(242,166,58,0.05)', danger: '#ff6a52', ok: '#9ccc65',
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    note: 'Drafting-paper blue with cyan linework.',
    ui: "'Instrument Sans Variable', 'Segoe UI Variable', sans-serif",
    display: "'Instrument Sans Variable', 'Segoe UI Variable', sans-serif",
    mono: "'JetBrains Mono Variable', Consolas, monospace",
    radius: 4,
    day: {
      bg: '#e5ecf3', surface: '#f5f8fc', surface2: '#d8e2ed', line: '#b9c9dc', text: '#0f2a4a', text2: '#4f6a8b',
      accent: '#1d5cc0', accentInk: '#ffffff', stage: '#d0dbe8', grid: 'rgba(29,92,192,0.11)', danger: '#c0392b', ok: '#1b8a6b',
    },
    night: {
      bg: '#0a2140', surface: '#0f2a4d', surface2: '#15365e', line: '#22487a', text: '#e2eefb', text2: '#8eb0d7',
      accent: '#6fd3ff', accentInk: '#06192e', stage: '#071730', grid: 'rgba(111,211,255,0.10)', danger: '#ff8a7a', ok: '#7be0b5',
    },
  },
  {
    id: 'atlas',
    name: 'Atlas',
    note: 'Map-room sage and forest green.',
    ui: "'Bricolage Grotesque Variable', 'Segoe UI Variable', sans-serif",
    display: "'Bricolage Grotesque Variable', 'Segoe UI Variable', sans-serif",
    mono: "'Geist Mono Variable', Consolas, monospace",
    radius: 14,
    day: {
      bg: '#e3e8de', surface: '#f3f5ef', surface2: '#d7dfd0', line: '#bfcab6', text: '#1d281d', text2: '#5b6b58',
      accent: '#2b7a57', accentInk: '#ffffff', stage: '#cfd7c7', grid: 'rgba(29,40,29,0.07)', danger: '#b23a2b', ok: '#2b7a57',
    },
    night: {
      bg: '#111611', surface: '#192019', surface2: '#232b22', line: '#2e392d', text: '#e2eadb', text2: '#93a38f',
      accent: '#8ccf86', accentInk: '#0d1a0c', stage: '#0a0d0a', grid: 'rgba(140,207,134,0.05)', danger: '#ff7f6b', ok: '#8ccf86',
    },
  },
];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function applyTheme(id: string, mode: Mode) {
  const t = themeById(id);
  const p = t[mode];
  const s = document.documentElement.style;
  const set = (k: string, v: string) => s.setProperty(k, v);
  set('--bg', p.bg);
  set('--surface', p.surface);
  set('--surface-2', p.surface2);
  set('--line', p.line);
  set('--text', p.text);
  set('--text-2', p.text2);
  set('--accent', p.accent);
  set('--accent-ink', p.accentInk);
  set('--stage', p.stage);
  set('--grid', p.grid);
  set('--danger', p.danger);
  set('--ok', p.ok);
  set('--font-ui', t.ui);
  set('--font-display', t.display);
  set('--font-mono', t.mono);
  set('--radius', `${t.radius}px`);
  document.documentElement.dataset.theme = mode === 'night' ? 'dark' : 'light';
  document.documentElement.dataset.design = t.id;
  document.documentElement.style.colorScheme = mode === 'night' ? 'dark' : 'light';
}
