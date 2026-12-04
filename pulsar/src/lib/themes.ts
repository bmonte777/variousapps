// Five design directions, each with a Day and a Night palette. Switch them in Settings.
import type { ThemeId } from './store.svelte';

export type VizKind = 'sunset' | 'leds' | 'vu' | 'scope' | 'orb';

interface Palette {
  bg: string;
  bg2: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  accent2: string;
  accent3: string;
  onAccent: string;
  knobFace: string;
  knobRing: string;
  knobTrack: string;
  padOff: string;
  padOn: string;
  padText: string;
  glow: string;
  vizBg: string;
  shadow: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  tagline: string;
  viz: VizKind;
  fontDisplay: string;
  fontUi: string;
  fontMono: string;
  displayWeight: number;
  displayTracking: string;
  displayCase: 'uppercase' | 'none';
  radius: string;
  padRadius: string;
  day: Palette;
  night: Palette;
}

export const THEMES: Theme[] = [
  {
    id: 'outrun',
    name: 'Outrun',
    tagline: 'Neon sunset, chrome type, a grid to the horizon',
    viz: 'sunset',
    fontDisplay: "'Orbitron Variable', 'Space Grotesk Variable', sans-serif",
    fontUi: "'Space Grotesk Variable', system-ui, sans-serif",
    fontMono: "'Space Grotesk Variable', monospace",
    displayWeight: 800,
    displayTracking: '0.08em',
    displayCase: 'uppercase',
    radius: '14px',
    padRadius: '12px',
    night: {
      bg: '#0d0420',
      bg2: '#24083f',
      surface: 'rgba(38, 12, 70, 0.72)',
      surface2: 'rgba(70, 22, 110, 0.6)',
      text: '#fbe9ff',
      muted: '#b79ad1',
      line: 'rgba(255, 74, 190, 0.28)',
      accent: '#ff3ea5',
      accent2: '#22e4ff',
      accent3: '#ffd23f',
      onAccent: '#1a0528',
      knobFace: '#1b0832',
      knobRing: '#ff3ea5',
      knobTrack: 'rgba(255, 255, 255, 0.12)',
      padOff: 'rgba(40, 14, 72, 0.9)',
      padOn: '#2a0f52',
      padText: '#fbe9ff',
      glow: 'rgba(255, 62, 165, 0.55)',
      vizBg: '#12052a',
      shadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
    },
    day: {
      bg: '#fde8f3',
      bg2: '#d9ecff',
      surface: 'rgba(255, 255, 255, 0.72)',
      surface2: 'rgba(255, 228, 244, 0.85)',
      text: '#2b0d45',
      muted: '#7b5a92',
      line: 'rgba(160, 40, 140, 0.22)',
      accent: '#e0157f',
      accent2: '#0f8fb3',
      accent3: '#e88a00',
      onAccent: '#ffffff',
      knobFace: '#ffffff',
      knobRing: '#e0157f',
      knobTrack: 'rgba(43, 13, 69, 0.12)',
      padOff: 'rgba(255, 255, 255, 0.75)',
      padOn: '#ffe0f1',
      padText: '#2b0d45',
      glow: 'rgba(224, 21, 127, 0.35)',
      vizBg: '#2a0c4a',
      shadow: '0 10px 24px rgba(120, 30, 110, 0.14)',
    },
  },
  {
    id: 'modular',
    name: 'Modular',
    tagline: 'Eurorack panel — brushed metal, black knobs, orange cables',
    viz: 'leds',
    fontDisplay: "'Barlow Condensed', 'Barlow', sans-serif",
    fontUi: "'Barlow', system-ui, sans-serif",
    fontMono: "'IBM Plex Mono', monospace",
    displayWeight: 700,
    displayTracking: '0.06em',
    displayCase: 'uppercase',
    radius: '4px',
    padRadius: '6px',
    day: {
      bg: '#d6d7d2',
      bg2: '#c6c8c2',
      surface: '#e4e5e0',
      surface2: '#cfd1cb',
      text: '#141516',
      muted: '#5d6064',
      line: 'rgba(20, 21, 22, 0.22)',
      accent: '#ff5a1f',
      accent2: '#1f6fff',
      accent3: '#14a35a',
      onAccent: '#ffffff',
      knobFace: '#1d1e20',
      knobRing: '#ff5a1f',
      knobTrack: 'rgba(20, 21, 22, 0.16)',
      padOff: '#c3c5bf',
      padOn: '#2a2b2e',
      padText: '#f3f2ec',
      glow: 'rgba(255, 90, 31, 0.55)',
      vizBg: '#111214',
      shadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 2px 0 rgba(0,0,0,0.12)',
    },
    night: {
      bg: '#141517',
      bg2: '#1c1d20',
      surface: '#1f2023',
      surface2: '#2a2b2f',
      text: '#ecebe6',
      muted: '#9a9ca1',
      line: 'rgba(236, 235, 230, 0.14)',
      accent: '#ff6a2b',
      accent2: '#4d8dff',
      accent3: '#2fd27c',
      onAccent: '#140700',
      knobFace: '#0c0c0d',
      knobRing: '#ff6a2b',
      knobTrack: 'rgba(236, 235, 230, 0.12)',
      padOff: '#232427',
      padOn: '#33241c',
      padText: '#ecebe6',
      glow: 'rgba(255, 106, 43, 0.5)',
      vizBg: '#0a0a0b',
      shadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 0 rgba(0,0,0,0.4)',
    },
  },
  {
    id: 'console',
    name: 'Console',
    tagline: '70s studio desk — walnut, cream panels, VU needles',
    viz: 'vu',
    fontDisplay: "'Fraunces Variable', Georgia, serif",
    fontUi: "'DM Sans Variable', system-ui, sans-serif",
    fontMono: "'IBM Plex Mono', monospace",
    displayWeight: 650,
    displayTracking: '0',
    displayCase: 'none',
    radius: '10px',
    padRadius: '8px',
    day: {
      bg: '#efe4cc',
      bg2: '#e4d4b2',
      surface: '#f7efdc',
      surface2: '#eadcbc',
      text: '#2e1e12',
      muted: '#7d6650',
      line: 'rgba(80, 50, 25, 0.2)',
      accent: '#d4562a',
      accent2: '#2f7a6a',
      accent3: '#d9a320',
      onAccent: '#fff8ec',
      knobFace: '#f2e6cd',
      knobRing: '#d4562a',
      knobTrack: 'rgba(80, 50, 25, 0.16)',
      padOff: '#e6d6b4',
      padOn: '#f9e2b8',
      padText: '#2e1e12',
      glow: 'rgba(230, 150, 40, 0.55)',
      vizBg: '#f6ecd3',
      shadow: '0 6px 16px rgba(80, 50, 25, 0.16)',
    },
    night: {
      bg: '#1d140e',
      bg2: '#2a1c12',
      surface: '#2b2017',
      surface2: '#3a2b1f',
      text: '#f3e6cc',
      muted: '#b39c7e',
      line: 'rgba(243, 230, 204, 0.14)',
      accent: '#ff7a3d',
      accent2: '#5bbfa6',
      accent3: '#f2b632',
      onAccent: '#1d140e',
      knobFace: '#3a2b1f',
      knobRing: '#ff7a3d',
      knobTrack: 'rgba(243, 230, 204, 0.14)',
      padOff: '#2f2318',
      padOn: '#4a3018',
      padText: '#f3e6cc',
      glow: 'rgba(242, 182, 50, 0.5)',
      vizBg: '#1d140e',
      shadow: '0 8px 22px rgba(0, 0, 0, 0.45)',
    },
  },
  {
    id: 'phosphor',
    name: 'Phosphor',
    tagline: 'Oscilloscope green on black — scanlines and glowing traces',
    viz: 'scope',
    fontDisplay: "'VT323', 'Share Tech Mono', monospace",
    fontUi: "'Share Tech Mono', ui-monospace, monospace",
    fontMono: "'Share Tech Mono', monospace",
    displayWeight: 400,
    displayTracking: '0.06em',
    displayCase: 'uppercase',
    radius: '2px',
    padRadius: '2px',
    night: {
      bg: '#030805',
      bg2: '#061209',
      surface: '#07130b',
      surface2: '#0b1f11',
      text: '#7dffb0',
      muted: '#3fa86b',
      line: 'rgba(80, 255, 150, 0.22)',
      accent: '#3dff8c',
      accent2: '#ffb84a',
      accent3: '#b7ffd4',
      onAccent: '#021006',
      knobFace: '#041009',
      knobRing: '#3dff8c',
      knobTrack: 'rgba(80, 255, 150, 0.14)',
      padOff: '#06110a',
      padOn: '#0d2a17',
      padText: '#7dffb0',
      glow: 'rgba(61, 255, 140, 0.55)',
      vizBg: '#020604',
      shadow: '0 0 0 1px rgba(80,255,150,0.18)',
    },
    day: {
      bg: '#e4ece2',
      bg2: '#d6e2d3',
      surface: '#eef4ec',
      surface2: '#dde8da',
      text: '#0c3b1e',
      muted: '#4b7458',
      line: 'rgba(12, 59, 30, 0.25)',
      accent: '#0f8a43',
      accent2: '#b86a00',
      accent3: '#0c3b1e',
      onAccent: '#eef4ec',
      knobFace: '#eef4ec',
      knobRing: '#0f8a43',
      knobTrack: 'rgba(12, 59, 30, 0.15)',
      padOff: '#dde8da',
      padOn: '#c7e3cc',
      padText: '#0c3b1e',
      glow: 'rgba(15, 138, 67, 0.4)',
      vizBg: '#061209',
      shadow: '0 0 0 1px rgba(12,59,30,0.22)',
    },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    tagline: 'Soft glass and northern-light gradients — calm and modern',
    viz: 'orb',
    fontDisplay: "'Sora Variable', system-ui, sans-serif",
    fontUi: "'Sora Variable', system-ui, sans-serif",
    fontMono: "'Sora Variable', monospace",
    displayWeight: 650,
    displayTracking: '-0.01em',
    displayCase: 'none',
    radius: '22px',
    padRadius: '18px',
    day: {
      bg: '#eef2fb',
      bg2: '#e6f6f3',
      surface: 'rgba(255, 255, 255, 0.66)',
      surface2: 'rgba(255, 255, 255, 0.9)',
      text: '#1a2140',
      muted: '#64708f',
      line: 'rgba(26, 33, 64, 0.1)',
      accent: '#6a4cff',
      accent2: '#14b8a6',
      accent3: '#ff7ab6',
      onAccent: '#ffffff',
      knobFace: '#ffffff',
      knobRing: '#6a4cff',
      knobTrack: 'rgba(26, 33, 64, 0.08)',
      padOff: 'rgba(255, 255, 255, 0.7)',
      padOn: 'rgba(237, 232, 255, 0.95)',
      padText: '#1a2140',
      glow: 'rgba(106, 76, 255, 0.35)',
      vizBg: 'rgba(255, 255, 255, 0.5)',
      shadow: '0 12px 32px rgba(40, 50, 120, 0.1)',
    },
    night: {
      bg: '#070b18',
      bg2: '#0c1a26',
      surface: 'rgba(22, 30, 54, 0.6)',
      surface2: 'rgba(34, 44, 76, 0.7)',
      text: '#e8ecff',
      muted: '#8b95bb',
      line: 'rgba(232, 236, 255, 0.1)',
      accent: '#8f7bff',
      accent2: '#2ee6c8',
      accent3: '#ff86c3',
      onAccent: '#0a0d1c',
      knobFace: '#121a33',
      knobRing: '#8f7bff',
      knobTrack: 'rgba(232, 236, 255, 0.1)',
      padOff: 'rgba(20, 28, 52, 0.7)',
      padOn: 'rgba(50, 42, 110, 0.75)',
      padText: '#e8ecff',
      glow: 'rgba(143, 123, 255, 0.5)',
      vizBg: 'rgba(10, 16, 34, 0.6)',
      shadow: '0 14px 40px rgba(0, 0, 0, 0.4)',
    },
  },
];

export const themeById = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export function applyTheme(t: Theme, night: boolean) {
  const p = night ? t.night : t.day;
  const r = document.documentElement;
  r.dataset.theme = t.id;
  r.dataset.mode = night ? 'night' : 'day';
  const vars: Record<string, string> = {
    '--bg': p.bg,
    '--bg2': p.bg2,
    '--surface': p.surface,
    '--surface2': p.surface2,
    '--text': p.text,
    '--muted': p.muted,
    '--line': p.line,
    '--accent': p.accent,
    '--accent2': p.accent2,
    '--accent3': p.accent3,
    '--on-accent': p.onAccent,
    '--knob-face': p.knobFace,
    '--knob-ring': p.knobRing,
    '--knob-track': p.knobTrack,
    '--pad-off': p.padOff,
    '--pad-on': p.padOn,
    '--pad-text': p.padText,
    '--glow': p.glow,
    '--viz-bg': p.vizBg,
    '--shadow': p.shadow,
    '--font-display': t.fontDisplay,
    '--font-ui': t.fontUi,
    '--font-mono': t.fontMono,
    '--display-weight': String(t.displayWeight),
    '--display-tracking': t.displayTracking,
    '--display-case': t.displayCase,
    '--radius': t.radius,
    '--pad-radius': t.padRadius,
  };
  for (const [k, v] of Object.entries(vars)) r.style.setProperty(k, v);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', p.bg);
}
