// Copied unchanged from shiftclock/src/lib/themes.ts (Phase 0). Phase 1 moves ShiftClock's src in as a module.
// Five body-clock design directions. Each has a Day and a Night palette, bundled fonts,
// and its own way of drawing the 24-hour body clock on the Today screen.
// Night palettes are built for 3 am: near-black grounds, no bright blue, warm or red-shifted ink.

export type ClockStyle = 'rings' | 'dial' | 'channels' | 'petals' | 'meter';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  track: string;
  accent: string;
  onAccent: string;
  sleep: string;
  nap: string;
  shift: string;
  standby: string;
  light: string;
  walk: string;
  meal: string;
  caf: string;
  sun: string;
  danger: string;
  ok: string;
  scrim: string;
  shadow: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  clock: ClockStyle;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  displayStyle: 'normal' | 'italic';
  radius: number;
  radiusLg: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  day: Palette;
  night: Palette;
}

export const THEMES: Theme[] = [
  {
    id: 'melatonin',
    name: 'Melatonin',
    tagline: 'Dusk violet and amber, concentric rings',
    clock: 'rings',
    fontUi: "'Sora Variable', system-ui, sans-serif",
    fontNum: "'Sora Variable', system-ui, sans-serif",
    fontDisplay: "'Sora Variable', system-ui, sans-serif",
    displayWeight: 300,
    displayStyle: 'normal',
    radius: 14,
    radiusLg: 20,
    labelCase: 'upper',
    labelTracking: '0.16em',
    day: {
      bg: '#F2EFF6', surface: '#FFFFFF', surface2: '#EAE5F1', text: '#1D1830', muted: '#5F5873', line: '#DCD5E6', track: '#E6E1EE',
      accent: '#4C3FB0', onAccent: '#FFFFFF', sleep: '#4C3FB0', nap: '#9A8FE0', shift: '#1D1830', standby: '#8C8799', light: '#E39A2D',
      walk: '#2F8F6C', meal: '#C2522F', caf: '#7A4E2E', sun: '#F2CF8E', danger: '#B3261E', ok: '#2F8F6C', scrim: 'rgba(29,24,48,0.35)', shadow: '0 8px 24px rgba(40,30,90,0.10)',
    },
    night: {
      bg: '#08070C', surface: '#110F17', surface2: '#18151F', text: '#CDBFA6', muted: '#8E836F', line: '#231F2A', track: '#1A1720',
      accent: '#A47B47', onAccent: '#08070C', sleep: '#3F3560', nap: '#5D507F', shift: '#8A7B60', standby: '#5A5348', light: '#A47B47',
      walk: '#5A7759', meal: '#8E5340', caf: '#6E5540', sun: '#2B2318', danger: '#B5594A', ok: '#6E8F6A', scrim: 'rgba(0,0,0,0.6)', shadow: 'none',
    },
  },
  {
    id: 'gnomon',
    name: 'Gnomon',
    tagline: 'A sundial in limestone and basalt',
    clock: 'dial',
    fontUi: "'Alegreya Sans', system-ui, sans-serif",
    fontNum: "'Cinzel', Georgia, serif",
    fontDisplay: "'Cinzel', Georgia, serif",
    displayWeight: 600,
    displayStyle: 'normal',
    radius: 2,
    radiusLg: 2,
    labelCase: 'upper',
    labelTracking: '0.2em',
    day: {
      bg: '#E7E1D3', surface: '#F3EFE6', surface2: '#ECE6DA', text: '#2B2620', muted: '#5C5447', line: '#C9BFAA', track: '#DDD5C4',
      accent: '#7E4F22', onAccent: '#FFF8EC', sleep: '#4F5D6B', nap: '#8E9BA8', shift: '#2B2620', standby: '#8A8170', light: '#BF862A',
      walk: '#5C7A4E', meal: '#9C4A2C', caf: '#6E4A2A', sun: '#E8D3A2', danger: '#9C3420', ok: '#4E6E41', scrim: 'rgba(43,38,32,0.35)', shadow: 'none',
    },
    night: {
      bg: '#0C0C0B', surface: '#141412', surface2: '#1A1A17', text: '#BBB3A2', muted: '#857D6E', line: '#2B2925', track: '#1C1B18',
      accent: '#97764A', onAccent: '#0C0C0B', sleep: '#323B45', nap: '#4C5764', shift: '#857E70', standby: '#4E4A42', light: '#8C6B3B',
      walk: '#4C5E45', meal: '#7C4530', caf: '#5E4A35', sun: '#1F1C16', danger: '#A0503E', ok: '#62785A', scrim: 'rgba(0,0,0,0.6)', shadow: 'none',
    },
  },
  {
    id: 'hypnogram',
    name: 'Hypnogram',
    tagline: 'Sleep-lab chart paper, six channels',
    clock: 'channels',
    fontUi: "'IBM Plex Sans Condensed', system-ui, sans-serif",
    fontNum: "'IBM Plex Mono', ui-monospace, monospace",
    fontDisplay: "'IBM Plex Mono', ui-monospace, monospace",
    displayWeight: 600,
    displayStyle: 'normal',
    radius: 0,
    radiusLg: 0,
    labelCase: 'upper',
    labelTracking: '0.08em',
    day: {
      bg: '#EEF1E8', surface: '#F8FAF4', surface2: '#E6EBDF', text: '#18231B', muted: '#4C5B4F', line: '#AFBDA8', track: '#D5DDCD',
      accent: '#0B6E52', onAccent: '#FFFFFF', sleep: '#0B6E52', nap: '#5FA88E', shift: '#18231B', standby: '#7C877E', light: '#B97E0E',
      walk: '#2E7F9E', meal: '#B03A24', caf: '#6B4A2B', sun: '#E1E7CF', danger: '#B03A24', ok: '#0B6E52', scrim: 'rgba(24,35,27,0.35)', shadow: 'none',
    },
    night: {
      bg: '#040605', surface: '#080C09', surface2: '#0C120E', text: '#8FB09C', muted: '#678573', line: '#1B2C21', track: '#0D1711',
      accent: '#3E9A6C', onAccent: '#040605', sleep: '#2E6E50', nap: '#3F7F63', shift: '#6E8E7A', standby: '#3E5246', light: '#857033',
      walk: '#3A6F7C', meal: '#A24A3C', caf: '#6A5841', sun: '#0B130E', danger: '#A24A3C', ok: '#3E9A6C', scrim: 'rgba(0,0,0,0.65)', shadow: 'none',
    },
  },
  {
    id: 'horologium',
    name: 'Horologium',
    tagline: "Linnaeus' flower clock — a petal per hour",
    clock: 'petals',
    fontUi: "'DM Sans Variable', system-ui, sans-serif",
    fontNum: "'DM Sans Variable', system-ui, sans-serif",
    fontDisplay: "'Instrument Serif', Georgia, serif",
    displayWeight: 400,
    displayStyle: 'italic',
    radius: 20,
    radiusLg: 28,
    labelCase: 'none',
    labelTracking: '0',
    day: {
      bg: '#F6F1EA', surface: '#FFFDF9', surface2: '#F0E8DC', text: '#2E2A25', muted: '#675E55', line: '#E5DACB', track: '#E6DCCD',
      accent: '#A0486A', onAccent: '#FFFFFF', sleep: '#6F86AE', nap: '#A9B8D3', shift: '#5E4B6E', standby: '#A39A8E', light: '#E2A33A',
      walk: '#6E9A62', meal: '#C8607A', caf: '#8A5E3C', sun: '#F3DFB8', danger: '#B3364F', ok: '#5E8A52', scrim: 'rgba(46,42,37,0.3)', shadow: '0 10px 30px rgba(120,80,60,0.10)',
    },
    night: {
      bg: '#0A090C', surface: '#141217', surface2: '#1A171E', text: '#D2C8BD', muted: '#8E847A', line: '#24202A', track: '#1D1A21',
      accent: '#B79E7E', onAccent: '#0A090C', sleep: '#363E54', nap: '#4F5873', shift: '#655370', standby: '#3E3944', light: '#836A3D',
      walk: '#4B6145', meal: '#774355', caf: '#5E4A3A', sun: '#1D1914', danger: '#9E5262', ok: '#6A8060', scrim: 'rgba(0,0,0,0.6)', shadow: 'none',
    },
  },
  {
    id: 'lux',
    name: 'Lux',
    tagline: 'Light meter by day, darkroom red by night',
    clock: 'meter',
    fontUi: "'Geist Variable', system-ui, sans-serif",
    fontNum: "'Geist Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Bricolage Grotesque Variable', system-ui, sans-serif",
    displayWeight: 800,
    displayStyle: 'normal',
    radius: 12,
    radiusLg: 16,
    labelCase: 'none',
    labelTracking: '0',
    day: {
      bg: '#FAFAF7', surface: '#FFFFFF', surface2: '#F0F0EA', text: '#0B0B0A', muted: '#55554F', line: '#E2E2DB', track: '#E8E8E1',
      accent: '#2B4BFF', onAccent: '#FFFFFF', sleep: '#2B4BFF', nap: '#9AA8FF', shift: '#0B0B0A', standby: '#8E8E86', light: '#FFB000',
      walk: '#1F9D55', meal: '#E2442F', caf: '#7A5230', sun: '#FFE6A3', danger: '#D93025', ok: '#1F9D55', scrim: 'rgba(11,11,10,0.35)', shadow: '0 2px 0 rgba(11,11,10,0.06)',
    },
    night: {
      bg: '#000000', surface: '#0A0202', surface2: '#120403', text: '#E04A3E', muted: '#C9463A', line: '#2A0B09', track: '#160504',
      accent: '#E04A3E', onAccent: '#000000', sleep: '#4E1814', nap: '#682019', shift: '#7E261F', standby: '#3A0E0B', light: '#B23A2F',
      walk: '#5E1D17', meal: '#A0342A', caf: '#7A2A22', sun: '#1C0605', danger: '#FF5A4E', ok: '#B23A2F', scrim: 'rgba(0,0,0,0.75)', shadow: 'none',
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
  r.dataset.clock = t.clock;
  for (const [k, v] of Object.entries(p)) set('--' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), v);
  set('--font-ui', t.fontUi);
  set('--font-num', t.fontNum);
  set('--font-display', t.fontDisplay);
  set('--display-weight', String(t.displayWeight));
  set('--display-style', t.displayStyle);
  set('--radius', t.radius + 'px');
  set('--radius-lg', t.radiusLg + 'px');
  set('--label-case', t.labelCase === 'upper' ? 'uppercase' : 'none');
  set('--label-tracking', t.labelTracking);
  r.style.colorScheme = night ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]') || Object.assign(document.createElement('meta'), { name: 'theme-color' });
  meta.setAttribute('content', p.bg);
  if (!meta.parentNode) document.head.appendChild(meta);
}

/** Colour for a plan item kind in a palette. */
export function kindColor(p: Palette, kind: string): string {
  switch (kind) {
    case 'sleep': return p.sleep;
    case 'nap': return p.nap;
    case 'shift': return p.shift;
    case 'standby': return p.standby;
    case 'light': return p.light;
    case 'sunglasses': return p.muted;
    case 'caffeine': return p.caf;
    case 'meal':
    case 'snack': return p.meal;
    case 'nomeal': return p.track;
    case 'walk': return p.walk;
    default: return p.muted;
  }
}
