// Recomp Hub's theme engine (Kettle's engine, widened). Every theme has a Day and a Night palette,
// bundled fonts and shapes, plus one colour per module (Today, Shifts, Workouts, Recomp, Meals, Tea).
//
// Groups:
//  - hub        : the hub's own looks. Phase 0 ships one neutral starter; the new design directions
//                 Bruno picks from the mockups (docs/design-directions.html) are added in Phase 1.
//  - shiftclock : ShiftClock's five themes, kept as extra options (adapted, colours unchanged).
//  - kettle     : Kettle's five themes, kept as extra options (adapted, colours unchanged).
// Steep's and LucidField Recomp's looks join when those modules arrive (Phases 2–3).

import { THEMES as KETTLE, type Theme as KettleTheme } from '../modules/kettle/themes.ts';
import { THEMES as SHIFTCLOCK, type Theme as ShiftTheme } from '../modules/shiftclock/themes.ts';

export type ModuleId = 'today' | 'shifts' | 'workouts' | 'recomp' | 'meals' | 'tea';
export const MODULES: ModuleId[] = ['today', 'shifts', 'workouts', 'recomp', 'meals', 'tea'];
export type ThemeGroup = 'hub' | 'shiftclock' | 'kettle';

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
  mod: Record<ModuleId, string>;
}

export interface Theme {
  id: string;
  group: ThemeGroup;
  name: string;
  tagline: string;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  displayStyle: 'normal' | 'italic';
  numWeight: number;
  numStretch: string;
  displayCase: 'upper' | 'none';
  radius: number;
  radiusLg: number;
  pill: boolean;
  border: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  deco: string;
  day: Palette;
  night: Palette;
}

// ---------------------------------------------------------------- the hub's starter look
const HUB: Theme = {
  id: 'hub',
  group: 'hub',
  name: 'Hub',
  tagline: 'Neutral starter look, in the app icon colours, until the new directions are picked',
  fontUi: "'DM Sans Variable', system-ui, sans-serif",
  fontNum: "'Geist Mono Variable', ui-monospace, monospace",
  fontDisplay: "'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif",
  displayWeight: 750,
  displayStyle: 'normal',
  numWeight: 600,
  numStretch: 'normal',
  displayCase: 'none',
  radius: 12,
  radiusLg: 18,
  pill: true,
  border: 1,
  labelCase: 'upper',
  labelTracking: '0.08em',
  deco: 'none',
  day: {
    bg: '#F5F3EE', surface: '#FFFFFF', surface2: '#EEEBE4', text: '#17202A', muted: '#525C66', line: '#E2DED5', lineStrong: '#9AA3AB',
    accent: '#17202A', onAccent: '#FFFFFF', accentText: '#1E7A4C', accent2: '#FFE8B0', onAccent2: '#3D2C00',
    ok: '#1E7A4C', warn: '#8A5A00', danger: '#B3261E', scrim: 'rgba(23,32,42,0.4)', shadow: '0 1px 2px rgba(23,32,42,0.06), 0 6px 18px rgba(23,32,42,0.06)', texture: 'none',
    mod: { today: '#17202A', shifts: '#4B57D1', workouts: '#C9471F', recomp: '#1E7A4C', meals: '#9A6A00', tea: '#7D5236' },
  },
  night: {
    bg: '#0F151B', surface: '#17202A', surface2: '#1E2934', text: '#ECEAE4', muted: '#A5AEB7', line: '#26323D', lineStrong: '#4A5866',
    accent: '#3FC184', onAccent: '#0F151B', accentText: '#6FD9A3', accent2: '#3A2E12', onAccent2: '#F5D58A',
    ok: '#6FD9A3', warn: '#F5B83D', danger: '#FF8A7A', scrim: 'rgba(0,0,0,0.6)', shadow: 'none', texture: 'none',
    mod: { today: '#ECEAE4', shifts: '#8B97FF', workouts: '#FF7A59', recomp: '#3FC184', meals: '#F5B83D', tea: '#D9A57A' },
  },
};

// ---------------------------------------------------------------- adapters (colours unchanged)
function fromShiftClock(t: ShiftTheme): Theme {
  const pal = (p: ShiftTheme['day']): Palette => ({
    bg: p.bg, surface: p.surface, surface2: p.surface2, text: p.text, muted: p.muted, line: p.line, lineStrong: p.muted,
    accent: p.accent, onAccent: p.onAccent, accentText: p.accent, accent2: p.surface2, onAccent2: p.text,
    ok: p.ok, warn: p.light, danger: p.danger, scrim: p.scrim, shadow: p.shadow, texture: 'none',
    mod: { today: p.accent, shifts: p.sleep, workouts: p.walk, recomp: p.ok, meals: p.meal, tea: p.caf },
  });
  return {
    id: 'sc-' + t.id,
    group: 'shiftclock',
    name: t.name,
    tagline: t.tagline,
    fontUi: t.fontUi,
    fontNum: t.fontNum,
    fontDisplay: t.fontDisplay,
    displayWeight: t.displayWeight,
    displayStyle: t.displayStyle,
    numWeight: 600,
    numStretch: 'normal',
    displayCase: 'none',
    radius: t.radius,
    radiusLg: t.radiusLg,
    pill: false,
    border: 1,
    labelCase: t.labelCase,
    labelTracking: t.labelTracking,
    deco: 'none',
    day: pal(t.day),
    night: pal(t.night),
  };
}

function fromKettle(t: KettleTheme): Theme {
  const pal = (p: KettleTheme['day']): Palette => ({
    bg: p.bg, surface: p.surface, surface2: p.surface2, text: p.text, muted: p.muted, line: p.line, lineStrong: p.lineStrong,
    accent: p.accent, onAccent: p.onAccent, accentText: p.accentText, accent2: p.accent2, onAccent2: p.onAccent2,
    ok: p.ok, warn: p.warn, danger: p.danger, scrim: p.scrim, shadow: p.shadow, texture: p.texture,
    mod: { today: p.accentText, shifts: p.pats.core, workouts: p.pats.squat, recomp: p.pats.pull, meals: p.pats.push, tea: p.pats.carry },
  });
  return {
    id: 'kt-' + t.id,
    group: 'kettle',
    name: t.name,
    tagline: t.tagline,
    fontUi: t.fontUi,
    fontNum: t.fontNum,
    fontDisplay: t.fontDisplay,
    displayWeight: t.displayWeight,
    displayStyle: 'normal',
    numWeight: t.numWeight,
    numStretch: t.numStretch,
    displayCase: t.displayCase,
    radius: t.radius,
    radiusLg: t.radiusLg,
    pill: t.pill,
    border: t.border,
    labelCase: t.labelCase,
    labelTracking: t.labelTracking,
    deco: t.deco,
    day: pal(t.day),
    night: pal(t.night),
  };
}

export const THEMES: Theme[] = [HUB, ...SHIFTCLOCK.map(fromShiftClock), ...KETTLE.map(fromKettle)];
export const GROUPS: ThemeGroup[] = ['hub', 'shiftclock', 'kettle'];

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
    ['--ok', p.ok], ['--warn', p.warn], ['--danger', p.danger], ['--scrim', p.scrim], ['--shadow', p.shadow], ['--texture', p.texture],
    ['--font-ui', t.fontUi], ['--font-num', t.fontNum], ['--font-display', t.fontDisplay], ['--display-weight', String(t.displayWeight)], ['--display-style', t.displayStyle],
    ['--num-weight', String(t.numWeight)], ['--num-stretch', t.numStretch], ['--display-case', t.displayCase === 'upper' ? 'uppercase' : 'none'],
    ['--radius', t.radius + 'px'], ['--radius-lg', t.radiusLg + 'px'], ['--btn-radius', t.pill ? '999px' : t.radius + 'px'],
    ['--border', t.border + 'px'], ['--label-case', t.labelCase === 'upper' ? 'uppercase' : 'none'], ['--label-tracking', t.labelTracking],
  ];
  for (const [k, v] of keys) set(k, v);
  for (const [m, c] of Object.entries(p.mod)) set(`--m-${m}`, c);
  r.style.colorScheme = night ? 'dark' : 'light';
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
