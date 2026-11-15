// Kettle's theme engine (same shape as Drone Logbook's): five design directions, each with a
// Day and a Night palette, its own bundled fonts, shapes and texture, and a separate
// high-contrast palette for the workout player (readable from 2–3 m).

// Copied unchanged from kettle/src/lib/themes.ts (Phase 0). Phase 1 moves Kettle's src in as a module.
export type Pattern = 'push' | 'pull' | 'hinge' | 'squat' | 'lunge' | 'carry' | 'core' | 'conditioning';

export type Deco = 'chalk' | 'lanes' | 'flecks' | 'riso' | 'grid';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  lineStrong: string;
  accent: string;
  onAccent: string;
  accentText: string;
  accent2: string;
  onAccent2: string;
  ok: string;
  warn: string;
  danger: string;
  scrim: string;
  shadow: string;
  texture: string;
  figProp: string;
  // player
  pBg: string;
  pText: string;
  pMuted: string;
  pAccent: string;
  pOnAccent: string;
  pTrack: string;
  pRest: string;
  pats: Record<Pattern, string>;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  numWeight: number;
  numStretch: string; // font-stretch for the big numbers (Anybody is variable width)
  displayCase: 'upper' | 'none';
  radius: number;
  radiusLg: number;
  pill: boolean; // pill-shaped buttons
  border: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  deco: Deco;
  day: Palette;
  night: Palette;
}

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const dust = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><g fill='${c}' fill-opacity='${op}'>` +
      Array.from({ length: 70 }, (_, i) => {
        const x = (i * 73) % 160;
        const y = (i * 131 + (i % 7) * 17) % 160;
        const r = 0.5 + ((i * 37) % 10) / 10;
        return `<circle cx='${x}' cy='${y}' r='${r}'/>`;
      }).join('') +
      `</g></svg>`,
  );
const flecks = (cols: string[], op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'>` +
      Array.from({ length: 46 }, (_, i) => {
        const x = (i * 53) % 120;
        const y = (i * 97 + (i % 5) * 11) % 120;
        return `<rect x='${x}' y='${y}' width='${1 + (i % 3)}' height='${1 + ((i + 1) % 2)}' fill='${cols[i % cols.length]}' fill-opacity='${op}'/>`;
      }).join('') +
      `</svg>`,
  );
const grain = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='90'><g fill='${c}' fill-opacity='${op}'>` +
      Array.from({ length: 90 }, (_, i) => `<rect x='${(i * 41) % 90}' y='${(i * 67 + i * i) % 90}' width='1' height='1'/>`).join('') +
      `</g></svg>`,
  );
const lanes = (c: string, op: number) => svg(`<svg xmlns='http://www.w3.org/2000/svg' width='8' height='64'><path d='M0 63H8' stroke='${c}' stroke-opacity='${op}' stroke-width='2'/></svg>`);
const hair = (c: string, op: number) => svg(`<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48'><path d='M0 0.5H48M0.5 0V48' stroke='${c}' stroke-opacity='${op}'/></svg>`);

const patsFrom = (a: string[]): Record<Pattern, string> => ({ squat: a[0], hinge: a[1], push: a[2], pull: a[3], lunge: a[4], carry: a[5], core: a[6], conditioning: a[7] });

export const THEMES: Theme[] = [
  {
    id: 'chalk',
    name: 'Chalk',
    tagline: 'The gym blackboard: slate, chalk dust, yellow and pink chalk',
    fontUi: "'Rubik Variable', system-ui, sans-serif",
    fontNum: "'Anton', 'Rubik Variable', sans-serif",
    fontDisplay: "'Anton', 'Rubik Variable', sans-serif",
    displayWeight: 400,
    numWeight: 400,
    numStretch: 'normal',
    displayCase: 'upper',
    radius: 6,
    radiusLg: 10,
    pill: false,
    border: 2,
    labelCase: 'upper',
    labelTracking: '0.08em',
    deco: 'chalk',
    day: {
      bg: '#E4E2DC', surface: '#F4F3EF', surface2: '#EAE8E2', text: '#1C2321', muted: '#4E5753', line: '#CFCCC3', lineStrong: '#8A918C',
      accent: '#1F2624', onAccent: '#F2E27A', accentText: '#6B5000', accent2: '#F2E27A', onAccent2: '#1F2624',
      ok: '#2B6A3B', warn: '#875700', danger: '#A6263A', scrim: 'rgba(31,38,36,0.4)', shadow: '0 1px 0 rgba(31,38,36,0.15)',
      texture: dust('#1F2624', 0.09), figProp: '#A6263A',
      pBg: '#F6F5F1', pText: '#0E1311', pMuted: '#454E4A', pAccent: '#1F2624', pOnAccent: '#F2E27A', pTrack: '#D9D6CE', pRest: '#2B6A3B',
      pats: patsFrom(['#A6263A', '#1F2624', '#875700', '#2B6A3B', '#6B3FA0', '#5B4A2E', '#1F5B7A', '#B4471C']),
    },
    night: {
      bg: '#1F2624', surface: '#27302D', surface2: '#2E3834', text: '#EEF0E8', muted: '#A9B2AC', line: '#3A4540', lineStrong: '#6A766F',
      accent: '#F2E27A', onAccent: '#1F2624', accentText: '#F2E27A', accent2: '#F5A3B5', onAccent2: '#1F2624',
      ok: '#8FD69B', warn: '#F2C46A', danger: '#FF8C9E', scrim: 'rgba(0,0,0,0.55)', shadow: 'none',
      texture: dust('#EEF0E8', 0.07), figProp: '#F2E27A',
      pBg: '#111614', pText: '#F7F5EA', pMuted: '#B9C2BC', pAccent: '#F2E27A', pOnAccent: '#111614', pTrack: '#2A332F', pRest: '#8FD69B',
      pats: patsFrom(['#F5A3B5', '#F2E27A', '#FFC48A', '#8FD69B', '#C9B3FF', '#E8D3A8', '#9FD3F0', '#FF9F7A']),
    },
  },
  {
    id: 'tartan',
    name: 'Tartan',
    tagline: 'The athletics track: brick-red lanes, white lines, floodlit at night',
    fontUi: "'Familjen Grotesk Variable', system-ui, sans-serif",
    fontNum: "'Teko Variable', 'Familjen Grotesk Variable', sans-serif",
    fontDisplay: "'Teko Variable', 'Familjen Grotesk Variable', sans-serif",
    displayWeight: 600,
    numWeight: 600,
    numStretch: 'normal',
    displayCase: 'upper',
    radius: 4,
    radiusLg: 6,
    pill: false,
    border: 2,
    labelCase: 'upper',
    labelTracking: '0.07em',
    deco: 'lanes',
    day: {
      bg: '#F4F1EC', surface: '#FFFFFF', surface2: '#EEE9E1', text: '#1D1B1A', muted: '#57514B', line: '#E0D9CE', lineStrong: '#A59C90',
      accent: '#C23E27', onAccent: '#FFFFFF', accentText: '#A8341F', accent2: '#1E6B52', onAccent2: '#FFFFFF',
      ok: '#1E6B52', warn: '#8F5B00', danger: '#B3261E', scrim: 'rgba(29,27,26,0.4)', shadow: '0 2px 0 rgba(29,27,26,0.12)',
      texture: 'none', figProp: '#C23E27',
      pBg: '#FFFFFF', pText: '#111010', pMuted: '#4D4844', pAccent: '#C23E27', pOnAccent: '#FFFFFF', pTrack: '#EDE7DD', pRest: '#1E6B52',
      pats: patsFrom(['#C23E27', '#1E6B52', '#B56A00', '#2D5DA8', '#7A3E9C', '#5E5A54', '#1D1B1A', '#D9531E']),
    },
    night: {
      bg: '#0E1F19', surface: '#15291F', surface2: '#1B3328', text: '#F3F1EA', muted: '#B2BFB6', line: '#2A4236', lineStrong: '#4D6B5B',
      accent: '#FF6A4D', onAccent: '#0E1F19', accentText: '#FF8A70', accent2: '#E9F06A', onAccent2: '#0E1F19',
      ok: '#7FD6A5', warn: '#E9F06A', danger: '#FF8070', scrim: 'rgba(0,0,0,0.55)', shadow: 'none',
      texture: lanes('#F3F1EA', 0.05), figProp: '#FF6A4D',
      pBg: '#08130F', pText: '#FFFFFF', pMuted: '#B9C4BC', pAccent: '#FF6A4D', pOnAccent: '#08130F', pTrack: '#1F3329', pRest: '#E9F06A',
      pats: patsFrom(['#FF6A4D', '#7FD6A5', '#FFC060', '#8FB8FF', '#D6A6FF', '#C9C2B4', '#F3F1EA', '#E9F06A']),
    },
  },
  {
    id: 'plates',
    name: 'Plates',
    tagline: 'Bumper plates on rubber flooring — every movement wears a plate colour',
    fontUi: "'Sofia Sans Variable', system-ui, sans-serif",
    fontNum: "'Sofia Sans Extra Condensed Variable', 'Sofia Sans Variable', sans-serif",
    fontDisplay: "'Sofia Sans Extra Condensed Variable', 'Sofia Sans Variable', sans-serif",
    displayWeight: 800,
    numWeight: 900,
    numStretch: 'normal',
    displayCase: 'upper',
    radius: 14,
    radiusLg: 20,
    pill: true,
    border: 0,
    labelCase: 'upper',
    labelTracking: '0.06em',
    deco: 'flecks',
    day: {
      bg: '#DCDDDF', surface: '#F4F4F5', surface2: '#E8E9EB', text: '#121314', muted: '#474A4F', line: '#C9CBCF', lineStrong: '#8C9096',
      accent: '#1E5BD8', onAccent: '#FFFFFF', accentText: '#1A4FBF', accent2: '#D7263D', onAccent2: '#FFFFFF',
      ok: '#23803F', warn: '#8F6300', danger: '#C21F35', scrim: 'rgba(18,19,20,0.4)', shadow: '0 2px 8px rgba(18,19,20,0.10)',
      texture: flecks(['#121314', '#D7263D', '#1E5BD8', '#F2B705', '#2E9E4F'], 0.22), figProp: '#D7263D',
      pBg: '#F4F4F5', pText: '#0D0E10', pMuted: '#45484D', pAccent: '#1E5BD8', pOnAccent: '#FFFFFF', pTrack: '#D5D7DA', pRest: '#23803F',
      pats: patsFrom(['#D7263D', '#1E5BD8', '#A67A00', '#2E9E4F', '#D0560A', '#7A3EB8', '#3D4148', '#007F7F']),
    },
    night: {
      bg: '#0D0E10', surface: '#17191C', surface2: '#1F2226', text: '#F2F3F5', muted: '#A7ABB2', line: '#2A2D32', lineStrong: '#4A4F57',
      accent: '#FF4D5E', onAccent: '#0D0E10', accentText: '#FF7A87', accent2: '#4F86FF', onAccent2: '#0D0E10',
      ok: '#4FD17A', warn: '#F2B705', danger: '#FF6B78', scrim: 'rgba(0,0,0,0.6)', shadow: 'none',
      texture: flecks(['#F2F3F5', '#FF4D5E', '#4F86FF', '#F2B705', '#4FD17A'], 0.16), figProp: '#F2B705',
      pBg: '#000000', pText: '#FFFFFF', pMuted: '#C4C7CC', pAccent: '#4F86FF', pOnAccent: '#000000', pTrack: '#1F2226', pRest: '#4FD17A',
      pats: patsFrom(['#FF4D5E', '#4F86FF', '#F2B705', '#4FD17A', '#FF8A3D', '#B98AFF', '#E6E8EB', '#2ED3D3']),
    },
  },
  {
    id: 'riso',
    name: 'Riso',
    tagline: 'A two-ink training zine: fluorescent pink over federal blue',
    fontUi: "'Hanken Grotesk Variable', system-ui, sans-serif",
    fontNum: "'Anybody Variable', 'Hanken Grotesk Variable', sans-serif",
    fontDisplay: "'Syne Variable', 'Hanken Grotesk Variable', sans-serif",
    displayWeight: 800,
    numWeight: 900,
    numStretch: '70%',
    displayCase: 'none',
    radius: 2,
    radiusLg: 3,
    pill: false,
    border: 2,
    labelCase: 'upper',
    labelTracking: '0.09em',
    deco: 'riso',
    day: {
      bg: '#F3EEE3', surface: '#FBF8F1', surface2: '#EDE6D7', text: '#1B2A6B', muted: '#46518A', line: '#DCD3C0', lineStrong: '#9AA0C4',
      accent: '#1B2A6B', onAccent: '#FBF8F1', accentText: '#B5126F', accent2: '#FF5CB8', onAccent2: '#0F1A4A',
      ok: '#0B7A5A', warn: '#985500', danger: '#C4153A', scrim: 'rgba(27,42,107,0.35)', shadow: '4px 4px 0 #FF48B0',
      texture: grain('#1B2A6B', 0.18), figProp: '#E0329A',
      pBg: '#FBF8F1', pText: '#0F1A4A', pMuted: '#3E4A86', pAccent: '#1B2A6B', pOnAccent: '#FBF8F1', pTrack: '#E6DECC', pRest: '#E0329A',
      pats: patsFrom(['#E0329A', '#1B2A6B', '#0078BF', '#0B7A5A', '#985500', '#6B3FA0', '#46518A', '#C4153A']),
    },
    night: {
      bg: '#141414', surface: '#1E1E1E', surface2: '#262626', text: '#F3EEE3', muted: '#BDB6A8', line: '#333333', lineStrong: '#5A5A5A',
      accent: '#FF5BBE', onAccent: '#141414', accentText: '#FF7FCB', accent2: '#3FA9F5', onAccent2: '#141414',
      ok: '#5FD6A0', warn: '#FFC24B', danger: '#FF6B7F', scrim: 'rgba(0,0,0,0.6)', shadow: '4px 4px 0 #3FA9F5',
      texture: grain('#F3EEE3', 0.1), figProp: '#FF5BBE',
      pBg: '#0A0A0A', pText: '#FBF8F1', pMuted: '#C9C3B6', pAccent: '#FF5BBE', pOnAccent: '#0A0A0A', pTrack: '#262626', pRest: '#3FA9F5',
      pats: patsFrom(['#FF5BBE', '#3FA9F5', '#FFC24B', '#5FD6A0', '#FF9A5B', '#C9A2FF', '#F3EEE3', '#FF6B7F']),
    },
  },
  {
    id: 'split',
    name: 'Split Time',
    tagline: 'Swiss sport timing: hairlines, one timing red, LED digits at night',
    fontUi: "'Chivo Variable', system-ui, sans-serif",
    fontNum: "'Chivo Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Chivo Variable', system-ui, sans-serif",
    displayWeight: 900,
    numWeight: 800,
    numStretch: 'normal',
    displayCase: 'none',
    radius: 0,
    radiusLg: 0,
    pill: false,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.06em',
    deco: 'grid',
    day: {
      bg: '#FFFFFF', surface: '#FFFFFF', surface2: '#F2F2F2', text: '#000000', muted: '#505050', line: '#D6D6D6', lineStrong: '#000000',
      accent: '#E30613', onAccent: '#FFFFFF', accentText: '#C00510', accent2: '#000000', onAccent2: '#FFFFFF',
      ok: '#11793A', warn: '#8F6400', danger: '#C00510', scrim: 'rgba(0,0,0,0.35)', shadow: 'none',
      texture: hair('#000000', 0.04), figProp: '#E30613',
      pBg: '#FFFFFF', pText: '#000000', pMuted: '#505050', pAccent: '#E30613', pOnAccent: '#FFFFFF', pTrack: '#E6E6E6', pRest: '#000000',
      pats: patsFrom(['#E30613', '#000000', '#505050', '#11793A', '#0050B4', '#8F6400', '#6A1B9A', '#C00510']),
    },
    night: {
      bg: '#000000', surface: '#0F0F0F', surface2: '#1A1A1A', text: '#FFFFFF', muted: '#B0B0B0', line: '#2A2A2A', lineStrong: '#FFFFFF',
      accent: '#FFD400', onAccent: '#000000', accentText: '#FFD400', accent2: '#FF2D2D', onAccent2: '#000000',
      ok: '#4CD07D', warn: '#FFD400', danger: '#FF5A5A', scrim: 'rgba(0,0,0,0.6)', shadow: 'none',
      texture: hair('#FFFFFF', 0.05), figProp: '#FFD400',
      pBg: '#000000', pText: '#FFD400', pMuted: '#C9C9C9', pAccent: '#FF2D2D', pOnAccent: '#000000', pTrack: '#1A1A1A', pRest: '#FFFFFF',
      pats: patsFrom(['#FF2D2D', '#FFD400', '#FFFFFF', '#4CD07D', '#5AA9FF', '#FF9F40', '#C9A2FF', '#FF5A5A']),
    },
  },
];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyTheme(t: Theme, night: boolean) {
  const p = night ? t.night : t.day;
  const r = document.documentElement;
  const set = (k: string, v: string) => r.style.setProperty(k, v);
  r.dataset.theme = t.id;
  r.dataset.mode = night ? 'night' : 'day';
  r.dataset.deco = t.deco;
  r.dataset.pill = t.pill ? '1' : '0';
  const keys: [string, string][] = [
    ['--bg', p.bg], ['--surface', p.surface], ['--surface2', p.surface2], ['--text', p.text], ['--muted', p.muted], ['--line', p.line], ['--line-strong', p.lineStrong],
    ['--accent', p.accent], ['--on-accent', p.onAccent], ['--accent-text', p.accentText], ['--accent2', p.accent2], ['--on-accent2', p.onAccent2],
    ['--ok', p.ok], ['--warn', p.warn], ['--danger', p.danger], ['--scrim', p.scrim], ['--shadow', p.shadow], ['--texture', p.texture], ['--fig-prop', p.figProp],
    ['--p-bg', p.pBg], ['--p-text', p.pText], ['--p-muted', p.pMuted], ['--p-accent', p.pAccent], ['--p-on-accent', p.pOnAccent], ['--p-track', p.pTrack], ['--p-rest', p.pRest],
    ['--font-ui', t.fontUi], ['--font-num', t.fontNum], ['--font-display', t.fontDisplay], ['--display-weight', String(t.displayWeight)], ['--num-weight', String(t.numWeight)], ['--num-stretch', t.numStretch],
    ['--display-case', t.displayCase === 'upper' ? 'uppercase' : 'none'], ['--radius', t.radius + 'px'], ['--radius-lg', t.radiusLg + 'px'], ['--btn-radius', t.pill ? '999px' : t.radius + 'px'],
    ['--border', t.border + 'px'], ['--label-case', t.labelCase === 'upper' ? 'uppercase' : 'none'], ['--label-tracking', t.labelTracking],
  ];
  for (const [k, v] of keys) set(k, v);
  for (const [pat, c] of Object.entries(p.pats)) set(`--pat-${pat}`, c);
  const meta = document.querySelector('meta[name="theme-color"]') || Object.assign(document.createElement('meta'), { name: 'theme-color' });
  meta.setAttribute('content', p.bg);
  if (!meta.parentNode) document.head.appendChild(meta);
}

// ---------------------------------------------------------------- contrast (tests use this)
function lum(hex: string): number {
  const h = hex.replace('#', '');
  const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
