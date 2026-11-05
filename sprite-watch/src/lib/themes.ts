// Five design directions, each with a Day and a Night palette and its own bundled fonts.

export type MapStyleId = 'positron' | 'voyager' | 'dark-matter';

export interface Palette {
  bg: string;
  bgImage: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  accentText: string;
  /** five stops, calm → intense, used for scores, charts and storm cells */
  ramp: [string, string, string, string, string];
  scrim: string;
  shadow: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  fontUi: string;
  fontNum: string;
  radius: number;
  border: number;
  upper: boolean;
  day: Palette;
  night: Palette;
}

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

const glow = (c: string, a: string) => `radial-gradient(120% 60% at 50% -10%, ${c}${a} 0%, transparent 70%)`;
const scan = (c: string, o: string) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'><path d='M0 0H4' stroke='${c}' stroke-opacity='${o}'/></svg>`);
const paper = (c: string, o: string) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48'><path d='M0 0H48M0 0V48' stroke='${c}' stroke-opacity='${o}' stroke-width='1' fill='none'/></svg>`,
  );
const sky = (a: string, b: string) => `linear-gradient(180deg, ${a} 0%, ${b} 100%)`;

export const THEMES: Theme[] = [
  {
    id: 'ionosphere',
    name: 'Ionosphere',
    tagline: 'Deep violet sky, red sprite glow',
    fontUi: "'Outfit Variable', system-ui, sans-serif",
    fontNum: "'Red Hat Mono Variable', ui-monospace, monospace",
    radius: 18,
    border: 1,
    upper: false,
    night: {
      bg: '#0B0714',
      bgImage: glow('#FF3B2F', '26'),
      surface: '#150E26',
      surface2: '#1E1535',
      text: '#F1EAFB',
      muted: '#9C8FB8',
      line: '#2B2147',
      accent: '#FF5A3C',
      onAccent: '#1A0A06',
      accentText: '#FF8A6A',
      ramp: ['#3B3358', '#6C4FA3', '#C94F8A', '#FF5A3C', '#FFC15E'],
      scrim: 'rgba(5,2,12,.66)',
      shadow: '0 8px 28px rgba(0,0,0,.45)',
    },
    day: {
      bg: '#F6F2FC',
      bgImage: glow('#D8341F', '12'),
      surface: '#FFFFFF',
      surface2: '#EFE8FA',
      text: '#20143A',
      muted: '#6C5F88',
      line: '#DDD2F0',
      accent: '#D8341F',
      onAccent: '#FFFFFF',
      accentText: '#B52614',
      ramp: ['#CFC6E6', '#9C86D1', '#D1559A', '#E0391F', '#F29A0A'],
      scrim: 'rgba(32,20,58,.4)',
      shadow: '0 6px 20px rgba(60,30,120,.12)',
    },
  },
  {
    id: 'radar',
    name: 'Radar Room',
    tagline: 'Phosphor green, scan lines, tight type',
    fontUi: "'Saira Semi Condensed', system-ui, sans-serif",
    fontNum: "'Martian Mono Variable', ui-monospace, monospace",
    radius: 4,
    border: 1,
    upper: true,
    night: {
      bg: '#040A07',
      bgImage: scan('#3DF28A', '.05'),
      surface: '#09140E',
      surface2: '#0E1D15',
      text: '#CFF5DC',
      muted: '#6FA886',
      line: '#17382A',
      accent: '#3DF28A',
      onAccent: '#03140A',
      accentText: '#3DF28A',
      ramp: ['#12361F', '#1D7A47', '#3DF28A', '#E6F23D', '#FF6B3D'],
      scrim: 'rgba(2,8,5,.7)',
      shadow: '0 0 0 1px #17382A',
    },
    day: {
      bg: '#EEF3EE',
      bgImage: scan('#0E8A4A', '.05'),
      surface: '#FFFFFF',
      surface2: '#E2EBE3',
      text: '#0F2418',
      muted: '#4F6B59',
      line: '#CBDACD',
      accent: '#0E8A4A',
      onAccent: '#FFFFFF',
      accentText: '#0A6B39',
      ramp: ['#C9DCCD', '#6FB88A', '#0E8A4A', '#E0A800', '#D9480F'],
      scrim: 'rgba(15,36,24,.4)',
      shadow: '0 0 0 1px #CBDACD',
    },
  },
  {
    id: 'fieldlog',
    name: 'Field Log',
    tagline: 'Paper, ink and rust, like a logbook',
    fontUi: "'Atkinson Hyperlegible', system-ui, sans-serif",
    fontNum: "'B612 Mono', ui-monospace, monospace",
    radius: 6,
    border: 2,
    upper: true,
    night: {
      bg: '#12161A',
      bgImage: paper('#EDE6D3', '.035'),
      surface: '#1A2026',
      surface2: '#232B33',
      text: '#EDE6D3',
      muted: '#9AA08E',
      line: '#343D44',
      accent: '#E8894E',
      onAccent: '#1C0E04',
      accentText: '#F2A06A',
      ramp: ['#2B343B', '#5C6B5E', '#B58A45', '#E8894E', '#FFC27A'],
      scrim: 'rgba(8,10,12,.7)',
      shadow: '3px 3px 0 #0A0D10',
    },
    day: {
      bg: '#F3ECDA',
      bgImage: paper('#1D2A33', '.05'),
      surface: '#FBF6E9',
      surface2: '#EBE2CB',
      text: '#1D2A33',
      muted: '#66705F',
      line: '#CFC4A6',
      accent: '#B4491F',
      onAccent: '#FFF8EC',
      accentText: '#9A3A14',
      ramp: ['#D9CFB4', '#B7A678', '#C98A3C', '#B4491F', '#7E1F12'],
      scrim: 'rgba(29,42,51,.4)',
      shadow: '3px 3px 0 #D9CFB4',
    },
  },
  {
    id: 'stormfront',
    name: 'Stormfront',
    tagline: 'Slate sky with amber warning light',
    fontUi: "'Inter Tight Variable', system-ui, sans-serif",
    fontNum: "'Red Hat Mono Variable', ui-monospace, monospace",
    radius: 12,
    border: 1,
    upper: false,
    night: {
      bg: '#0F1418',
      bgImage: 'none',
      surface: '#172027',
      surface2: '#1F2A33',
      text: '#E8EEF2',
      muted: '#8497A5',
      line: '#2A3743',
      accent: '#F2A93B',
      onAccent: '#1B1203',
      accentText: '#F2A93B',
      ramp: ['#26343F', '#3F6B8A', '#6FA8D0', '#F2A93B', '#FF6A3D'],
      scrim: 'rgba(6,9,12,.68)',
      shadow: '0 6px 22px rgba(0,0,0,.4)',
    },
    day: {
      bg: '#EDF1F4',
      bgImage: 'none',
      surface: '#FFFFFF',
      surface2: '#E1E8ED',
      text: '#15212A',
      muted: '#5B6E7C',
      line: '#CFD9E0',
      accent: '#C77A0A',
      onAccent: '#FFFFFF',
      accentText: '#9E5F05',
      ramp: ['#D2DCE3', '#8DB3CC', '#4A86AE', '#E39A1F', '#D9411E'],
      scrim: 'rgba(21,33,42,.4)',
      shadow: '0 6px 18px rgba(30,60,90,.12)',
    },
  },
  {
    id: 'mesosphere',
    name: 'Mesosphere',
    tagline: 'Layered sky, cyan and magenta edges',
    fontUi: "'Public Sans Variable', system-ui, sans-serif",
    fontNum: "'Martian Mono Variable', ui-monospace, monospace",
    radius: 22,
    border: 1,
    upper: false,
    night: {
      bg: '#070B1E',
      bgImage: sky('#070B1E', '#1B0F3A'),
      surface: 'rgba(20,28,66,.72)',
      surface2: 'rgba(34,44,96,.7)',
      text: '#E9F1FF',
      muted: '#8FA3D0',
      line: '#25305A',
      accent: '#5EE7FF',
      onAccent: '#04141A',
      accentText: '#5EE7FF',
      ramp: ['#1C2850', '#3A5BD9', '#8F5CFF', '#FF4FB8', '#FF7A4F'],
      scrim: 'rgba(3,5,16,.7)',
      shadow: '0 10px 30px rgba(0,0,0,.4)',
    },
    day: {
      bg: '#EAF3FF',
      bgImage: sky('#EAF3FF', '#F7EAFF'),
      surface: 'rgba(255,255,255,.86)',
      surface2: 'rgba(224,235,252,.9)',
      text: '#10204A',
      muted: '#566690',
      line: '#D3DFF5',
      accent: '#0F7FB5',
      onAccent: '#FFFFFF',
      accentText: '#0B6797',
      ramp: ['#CBD9F3', '#7FA0EE', '#7C5CE0', '#D13C95', '#E0562A'],
      scrim: 'rgba(16,32,74,.4)',
      shadow: '0 10px 26px rgba(40,70,140,.14)',
    },
  },
];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function applyTheme(theme: Theme, night: boolean): Palette {
  const p = night ? theme.night : theme.day;
  const r = document.documentElement;
  const set = (k: string, v: string) => r.style.setProperty(k, v);
  set('--bg', p.bg);
  set('--bg-image', p.bgImage);
  set('--surface', p.surface);
  set('--surface2', p.surface2);
  set('--text', p.text);
  set('--muted', p.muted);
  set('--line', p.line);
  set('--accent', p.accent);
  set('--on-accent', p.onAccent);
  set('--accent-text', p.accentText);
  set('--scrim', p.scrim);
  set('--shadow', p.shadow);
  p.ramp.forEach((c, i) => set(`--r${i}`, c));
  set('--font-ui', theme.fontUi);
  set('--font-num', theme.fontNum);
  set('--radius', `${theme.radius}px`);
  set('--radius-sm', `${Math.max(3, Math.round(theme.radius * 0.55))}px`);
  set('--border', `${theme.border}px`);
  set('--label-case', theme.upper ? 'uppercase' : 'none');
  set('--label-track', theme.upper ? '.09em' : '.02em');
  r.dataset.theme = theme.id;
  r.dataset.mode = night ? 'night' : 'day';
  r.style.colorScheme = night ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.bg);
  return p;
}

const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

/** Colour for a 0..100 score by blending between the five ramp stops. */
export function scoreColor(score: number, ramp: readonly string[]): string {
  const x = Math.min(1, Math.max(0, score / 100)) * (ramp.length - 1);
  const k = Math.min(ramp.length - 2, Math.floor(x));
  const t = x - k;
  const a = hex(ramp[k]);
  const b = hex(ramp[k + 1]);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export const MAP_STYLE_URL: Record<MapStyleId, string> = {
  positron: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  voyager: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  'dark-matter': 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
};
