// Recomp Hub's theme engine (Kettle's engine, widened). Every theme has a Day and a Night palette,
// bundled fonts and shapes, one colour per module (Today, Shifts, Workouts, Recomp, Meals, Tea),
// ShiftClock's plan colours (sleep, nap, light, caffeine…) and Kettle's player and pattern colours,
// so every module looks right in every theme.
//
// Groups:
//  - hub        : the hub's own looks. Circadian (Direction 03 in docs/design-directions.html) is the
//                 default; the neutral Hub starter stays as an option.
//  - shiftclock : ShiftClock's five themes (colours unchanged).
//  - kettle     : Kettle's five themes (colours unchanged).
//  - recomp     : LucidField Recomp's look (colours unchanged from recomp.html / recomp-plan.html):
//                 "Recomp" uses LucidField's Day and Std palettes, "Recomp Night shift" its Day and
//                 dimmed Night palettes.
//  - steep      : Steep's five skins (tea/web/app.css, colours unchanged): Chashitsu, Assay Lab,
//                 Liquor, Tea Tin, Hourglass. The Tea module draws each skin's own touches.

import { THEMES as KETTLE, type Theme as KettleTheme } from '../modules/kettle/lib/themes.ts';
import { THEMES as SHIFTCLOCK, type ClockStyle as ScClock, type Theme as ShiftTheme } from '../modules/shiftclock/lib/themes.ts';
import { SKINS, STEEP_ACCENTS, type Skin, type SkinPal } from '../modules/tea/lib/skins.ts';

export type ModuleId = 'today' | 'shifts' | 'workouts' | 'recomp' | 'meals' | 'tea';
export const MODULES: ModuleId[] = ['today', 'shifts', 'workouts', 'recomp', 'meals', 'tea'];
export type ThemeGroup = 'hub' | 'shiftclock' | 'kettle' | 'recomp' | 'steep';
export type ClockStyle = ScClock | 'sunpath';
export type Pattern = 'push' | 'pull' | 'hinge' | 'squat' | 'lunge' | 'carry' | 'core' | 'conditioning';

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
  // ShiftClock's plan colours
  track: string;
  sleep: string;
  nap: string;
  shift: string;
  standby: string;
  light: string;
  walk: string;
  meal: string;
  caf: string;
  sun: string;
  // Kettle's figure, player and movement-pattern colours
  figProp: string;
  pBg: string;
  pText: string;
  pMuted: string;
  pAccent: string;
  pOnAccent: string;
  pTrack: string;
  pRest: string;
  pats: Record<Pattern, string>;
  /** LucidField's named colours (--lf-cyan …), only in the Recomp themes */
  lf?: Record<LfKey, string>;
}

export const LF_KEYS = ['cyan', 'orange', 'lime', 'pink', 'yellow', 'purple', 'blue', 'heading'] as const;
export type LfKey = (typeof LF_KEYS)[number];

export interface Theme {
  id: string;
  group: ThemeGroup;
  name: string;
  tagline: string;
  clock: ClockStyle;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  displayStyle: 'normal' | 'italic';
  displayTracking: string;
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

const pats = (a: string[]): Record<Pattern, string> => ({ squat: a[0], hinge: a[1], push: a[2], pull: a[3], lunge: a[4], carry: a[5], core: a[6], conditioning: a[7] });

// ---------------------------------------------------------------- Circadian (default)
// Tokens from docs/design-directions.html › Direction 03: the sky at your current hour behind the
// header, a sun-path body clock, frosted soft cards, gold accent at night. Unbounded + Manrope.
const CIRCADIAN: Theme = {
  id: 'circadian',
  group: 'hub',
  name: 'Circadian',
  tagline: 'The sky at your current hour: dawn, midday blue, dusk or a starry night behind frosted cards',
  clock: 'sunpath',
  fontUi: "'Manrope Variable', system-ui, sans-serif",
  fontNum: "'Manrope Variable', system-ui, sans-serif",
  fontDisplay: "'Unbounded Variable', 'Manrope Variable', system-ui, sans-serif",
  displayWeight: 600,
  displayStyle: 'normal',
  displayTracking: '-0.01em',
  numWeight: 800,
  numStretch: 'normal',
  displayCase: 'none',
  radius: 12,
  radiusLg: 18,
  pill: true,
  border: 1,
  labelCase: 'upper',
  labelTracking: '0.09em',
  deco: 'circadian',
  day: {
    bg: '#EEF2F9', surface: 'rgba(255,255,255,0.82)', surface2: '#E2E8F4', text: '#18213D', muted: '#535E7E', line: 'rgba(24,33,61,0.10)', lineStrong: '#8E97B5',
    accent: '#18213D', onAccent: '#FFFFFF', accentText: '#3F4FC9', accent2: '#FFE3C8', onAccent2: '#4A2A00',
    ok: '#12846E', warn: '#9A5800', danger: '#C2372B', scrim: 'rgba(24,33,61,0.40)', shadow: '0 6px 18px rgba(40,50,100,0.08)', texture: 'none',
    mod: { today: '#18213D', shifts: '#4F55CF', workouts: '#E2572F', recomp: '#12846E', meals: '#A47100', tea: '#A3508D' }, // meals a shade darker than the mockup's #B47C00 so the icon reads (3:1)
    track: '#E2E8F4', sleep: '#4F55CF', nap: '#8C90E6', shift: '#18213D', standby: '#8E97B5', light: '#D98F1E', walk: '#12846E', meal: '#B47C00', caf: '#8A5A3C', sun: '#FFCFA8',
    figProp: '#E2572F', pBg: '#F7F9FD', pText: '#10172E', pMuted: '#4A5577', pAccent: '#3F4FC9', pOnAccent: '#FFFFFF', pTrack: '#DCE3F0', pRest: '#12846E',
    pats: pats(['#D0461F', '#4F55CF', '#946500', '#12846E', '#A3508D', '#7A5C3A', '#2C6FA8', '#C2372B']),
  },
  night: {
    bg: '#070B1C', surface: 'rgba(24,30,62,0.78)', surface2: '#1A2148', text: '#E9ECF8', muted: '#A6AECD', line: 'rgba(233,236,248,0.10)', lineStrong: '#4A5480',
    accent: '#FFC857', onAccent: '#1A1300', accentText: '#FFD27A', accent2: '#2A2350', onAccent2: '#FFD27A',
    ok: '#4FD8B8', warn: '#FFC857', danger: '#FF8A7A', scrim: 'rgba(0,0,0,0.60)', shadow: 'none', texture: 'none',
    mod: { today: '#E9ECF8', shifts: '#9AA2FF', workouts: '#FF8A63', recomp: '#4FD8B8', meals: '#FFC857', tea: '#E59AD2' },
    track: '#1A2148', sleep: '#7C84F0', nap: '#5E64B0', shift: '#C9CEE8', standby: '#5E668C', light: '#FFC857', walk: '#4FD8B8', meal: '#FFB27A', caf: '#C9A27E', sun: '#2A2350',
    figProp: '#FFC857', pBg: '#050816', pText: '#F2F4FC', pMuted: '#A6AECD', pAccent: '#FFC857', pOnAccent: '#1A1300', pTrack: '#1A2148', pRest: '#4FD8B8',
    pats: pats(['#FF8A63', '#9AA2FF', '#FFC857', '#4FD8B8', '#E59AD2', '#D9B48A', '#7FC4F0', '#FF8A7A']),
  },
};

// ---------------------------------------------------------------- the hub's starter look
const HUB: Theme = {
  id: 'hub',
  group: 'hub',
  name: 'Hub',
  tagline: 'Neutral starter look, in the app icon colours',
  clock: 'rings',
  fontUi: "'DM Sans Variable', system-ui, sans-serif",
  fontNum: "'Geist Mono Variable', ui-monospace, monospace",
  fontDisplay: "'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif",
  displayWeight: 750,
  displayStyle: 'normal',
  displayTracking: '0',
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
    track: '#EEEBE4', sleep: '#4B57D1', nap: '#8E96E3', shift: '#17202A', standby: '#9AA3AB', light: '#D9952A', walk: '#1E7A4C', meal: '#9A6A00', caf: '#7D5236', sun: '#FFE8B0',
    figProp: '#C9471F', pBg: '#FAF9F6', pText: '#0E141A', pMuted: '#47515B', pAccent: '#17202A', pOnAccent: '#FFFFFF', pTrack: '#E2DED5', pRest: '#1E7A4C',
    pats: pats(['#C9471F', '#4B57D1', '#8A5A00', '#1E7A4C', '#7B4BB0', '#7D5236', '#1F6E8C', '#B3261E']),
  },
  night: {
    bg: '#0F151B', surface: '#17202A', surface2: '#1E2934', text: '#ECEAE4', muted: '#A5AEB7', line: '#26323D', lineStrong: '#4A5866',
    accent: '#3FC184', onAccent: '#0F151B', accentText: '#6FD9A3', accent2: '#3A2E12', onAccent2: '#F5D58A',
    ok: '#6FD9A3', warn: '#F5B83D', danger: '#FF8A7A', scrim: 'rgba(0,0,0,0.6)', shadow: 'none', texture: 'none',
    mod: { today: '#ECEAE4', shifts: '#8B97FF', workouts: '#FF7A59', recomp: '#3FC184', meals: '#F5B83D', tea: '#D9A57A' },
    track: '#1E2934', sleep: '#6F7BEA', nap: '#4E5899', shift: '#C5CCD3', standby: '#4A5866', light: '#F5B83D', walk: '#3FC184', meal: '#F59E5B', caf: '#C29A78', sun: '#2A3540',
    figProp: '#3FC184', pBg: '#0A0F14', pText: '#F4F2EC', pMuted: '#A5AEB7', pAccent: '#3FC184', pOnAccent: '#0A0F14', pTrack: '#1E2934', pRest: '#6FD9A3',
    pats: pats(['#FF7A59', '#8B97FF', '#F5B83D', '#3FC184', '#C9A0FF', '#D9A57A', '#7FC4E0', '#FF8A7A']),
  },
};

// ---------------------------------------------------------------- adapters (colours unchanged)
function fromShiftClock(t: ShiftTheme): Theme {
  const pal = (p: ShiftTheme['day'], night: boolean): Palette => ({
    bg: p.bg, surface: p.surface, surface2: p.surface2, text: p.text, muted: p.muted, line: p.line, lineStrong: p.muted,
    accent: p.accent, onAccent: p.onAccent, accentText: p.accent, accent2: p.surface2, onAccent2: p.text,
    ok: p.ok, warn: p.light, danger: p.danger, scrim: p.scrim, shadow: p.shadow, texture: 'none',
    mod: { today: p.accent, shifts: p.sleep, workouts: p.walk, recomp: p.ok, meals: p.meal, tea: p.caf },
    track: p.track, sleep: p.sleep, nap: p.nap, shift: p.shift, standby: p.standby, light: p.light, walk: p.walk, meal: p.meal, caf: p.caf, sun: p.sun,
    figProp: p.accent, pBg: night ? p.bg : p.surface, pText: p.text, pMuted: p.muted, pAccent: p.accent, pOnAccent: p.onAccent, pTrack: p.track, pRest: p.ok,
    pats: pats([p.meal, p.sleep, p.light, p.walk, p.nap, p.caf, p.shift, p.danger]),
  });
  return {
    id: 'sc-' + t.id,
    group: 'shiftclock',
    name: t.name,
    tagline: t.tagline,
    clock: t.clock,
    fontUi: t.fontUi,
    fontNum: t.fontNum,
    fontDisplay: t.fontDisplay,
    displayWeight: t.displayWeight,
    displayStyle: t.displayStyle,
    displayTracking: '0',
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
    day: pal(t.day, false),
    night: pal(t.night, true),
  };
}

function fromKettle(t: KettleTheme): Theme {
  const pal = (p: KettleTheme['day']): Palette => ({
    bg: p.bg, surface: p.surface, surface2: p.surface2, text: p.text, muted: p.muted, line: p.line, lineStrong: p.lineStrong,
    accent: p.accent, onAccent: p.onAccent, accentText: p.accentText, accent2: p.accent2, onAccent2: p.onAccent2,
    ok: p.ok, warn: p.warn, danger: p.danger, scrim: p.scrim, shadow: p.shadow, texture: p.texture,
    mod: { today: p.accentText, shifts: p.pats.core, workouts: p.pats.squat, recomp: p.pats.pull, meals: p.pats.push, tea: p.pats.carry },
    track: p.surface2, sleep: p.pats.core, nap: p.pats.lunge, shift: p.text, standby: p.lineStrong, light: p.warn, walk: p.ok, meal: p.pats.push, caf: p.pats.carry, sun: p.accent2,
    figProp: p.figProp, pBg: p.pBg, pText: p.pText, pMuted: p.pMuted, pAccent: p.pAccent, pOnAccent: p.pOnAccent, pTrack: p.pTrack, pRest: p.pRest,
    pats: { ...p.pats },
  });
  return {
    id: 'kt-' + t.id,
    group: 'kettle',
    name: t.name,
    tagline: t.tagline,
    clock: 'rings',
    fontUi: t.fontUi,
    fontNum: t.fontNum,
    fontDisplay: t.fontDisplay,
    displayWeight: t.displayWeight,
    displayStyle: 'normal',
    displayTracking: '0',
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

// ---------------------------------------------------------------- LucidField Recomp
// recomp.html / recomp-plan.html tokens, unchanged: Std (dark), Night (dimmed for night shifts), Day.
interface LfPal {
  bg: string; surface: string; surface2: string; surface3: string; border: string; border2: string;
  cyan: string; cyanDim: string; orange: string; lime: string; pink: string; yellow: string; purple: string; blue: string;
  text: string; muted: string; dim: string; heading: string;
}
export const LF: Record<'std' | 'night' | 'day', LfPal> = {
  std: { bg: '#090b12', surface: '#101420', surface2: '#181d2e', surface3: '#1f2540', border: '#252b42', border2: '#2e3655', cyan: '#00e5ff', cyanDim: '#00b8cc', orange: '#ff6b35', lime: '#9aff4e', pink: '#ff4d9e', yellow: '#ffd60a', purple: '#b97bff', blue: '#4d79ff', text: '#c8cde6', muted: '#8a90ad', dim: '#5a6080', heading: '#ffffff' },
  night: { bg: '#030405', surface: '#06080b', surface2: '#0a0d13', surface3: '#0e121b', border: '#14181f', border2: '#1a1f29', cyan: '#4d8a94', cyanDim: '#3d6e77', orange: '#8a4a30', lime: '#5d7a45', pink: '#8a4468', yellow: '#8a7830', purple: '#6a5580', blue: '#43598a', text: '#82869c', muted: '#5c5f72', dim: '#3a3d4a', heading: '#b8bccc' },
  day: { bg: '#f5f3ec', surface: '#ffffff', surface2: '#efece2', surface3: '#e4e0d2', border: '#ddd8c8', border2: '#cdc7b3', cyan: '#00707d', cyanDim: '#005a64', orange: '#b2451f', lime: '#4d7a1f', pink: '#a3305f', yellow: '#7a6300', purple: '#61439e', blue: '#29459e', text: '#33362b', muted: '#5b5c48', dim: '#85826b', heading: '#17190f' },
};
function fromLucid(p: LfPal, night: boolean): Palette {
  return {
    bg: p.bg, surface: p.surface, surface2: p.surface2, text: p.text, muted: p.muted, line: p.border, lineStrong: p.border2,
    accent: p.cyan, onAccent: p.bg, accentText: p.cyan, accent2: p.surface3, onAccent2: p.heading,
    ok: p.lime, warn: p.yellow, danger: p.pink, scrim: night ? 'rgba(0,0,0,0.6)' : 'rgba(23,25,15,0.4)', shadow: night ? 'none' : '0 1px 2px rgba(23,25,15,0.06)', texture: 'none',
    mod: { today: p.heading, shifts: p.blue, workouts: p.orange, recomp: p.cyan, meals: p.yellow, tea: p.purple },
    track: p.surface2, sleep: p.blue, nap: p.purple, shift: p.text, standby: p.dim, light: p.yellow, walk: p.lime, meal: p.yellow, caf: p.pink, sun: p.surface3,
    figProp: p.cyan, pBg: p.bg, pText: p.heading, pMuted: p.muted, pAccent: p.cyan, pOnAccent: p.bg, pTrack: p.surface2, pRest: p.lime,
    pats: pats([p.orange, p.blue, p.yellow, p.lime, p.purple, p.cyanDim, p.cyan, p.pink]),
    lf: { cyan: p.cyan, orange: p.orange, lime: p.lime, pink: p.pink, yellow: p.yellow, purple: p.purple, blue: p.blue, heading: p.heading },
  };
}
function recompTheme(id: string, name: string, tagline: string, night: LfPal): Theme {
  return {
    id,
    group: 'recomp',
    name,
    tagline,
    clock: 'rings',
    fontUi: "'Syne Variable', system-ui, sans-serif",
    fontNum: "'JetBrains Mono Variable', ui-monospace, Consolas, monospace",
    fontDisplay: "'Fraunces Variable', Georgia, serif",
    displayWeight: 800,
    displayStyle: 'normal',
    displayTracking: '-0.01em',
    numWeight: 600,
    numStretch: 'normal',
    displayCase: 'none',
    radius: 10,
    radiusLg: 10,
    pill: false,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.14em',
    deco: 'none',
    day: fromLucid(LF.day, false),
    night: fromLucid(night, true),
  };
}
const RECOMP_STD = recompTheme('rc-std', 'Recomp', 'LucidField’s Recomp: cyan, orange and lime on deep navy, Fraunces and Syne', LF.std);
const RECOMP_NIGHT = recompTheme('rc-night', 'Recomp Night shift', 'LucidField’s dimmed Night palette for night shifts, its Day palette by day', LF.night);

// ---------------------------------------------------------------- Steep
// Each skin's own tokens, unchanged. What the hub needs beyond them (module and plan colours) comes
// from Steep's other accents (STEEP_ACCENTS), so nothing new is invented.
function fromSteep(k: Skin): Theme {
  const pal = (p: SkinPal, night: boolean): Palette => {
    const a = night ? STEEP_ACCENTS.night : STEEP_ACCENTS.day;
    const tin = k.id === 'D'; // Tea Tin's "line" is its ink: double rules and framed plates
    return {
      bg: p.bg, surface: p.surf, surface2: tin ? p.bg : p.line, text: p.fg, muted: p.muted, line: p.line, lineStrong: tin ? p.line : p.muted,
      accent: p.accent, onAccent: p.on, accentText: p.accent, accent2: p.surf, onAccent2: p.fg,
      ok: a.green, warn: a.amber, danger: p.seal ?? a.red, scrim: night ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.35)', shadow: 'none', texture: 'none',
      mod: { today: p.fg, shifts: a.blue, workouts: a.red, recomp: a.green, meals: a.amber, tea: p.accent },
      track: tin ? p.surf : p.line, sleep: a.blue, nap: p.muted, shift: p.fg, standby: p.muted, light: a.amber, walk: a.green, meal: a.amber, caf: a.red, sun: p.surf,
      figProp: p.accent, pBg: p.bg, pText: p.fg, pMuted: p.muted, pAccent: p.accent, pOnAccent: p.on, pTrack: tin ? p.surf : p.line, pRest: a.green,
      pats: pats([a.red, a.blue, a.amber, a.green, p.accent, p.muted, p.fg, p.seal ?? a.red]),
    };
  };
  return {
    id: 'st-' + k.id.toLowerCase(),
    group: 'steep',
    name: k.name,
    tagline: `Steep’s ${k.name}: ${k.note.toLowerCase()}`,
    clock: 'rings',
    fontUi: k.body,
    fontNum: k.mono,
    fontDisplay: k.disp,
    displayWeight: k.titleWeight,
    displayStyle: 'normal',
    displayTracking: k.titleTrack,
    numWeight: k.id === 'E' ? 300 : 700,
    numStretch: 'normal',
    displayCase: k.titleCase,
    radius: k.r,
    radiusLg: k.r,
    pill: false,
    border: k.id === 'D' ? 2 : 1,
    labelCase: 'upper',
    labelTracking: '0.12em',
    deco: 'none',
    day: pal(k.day, false),
    night: pal(k.night, true),
  };
}
export const STEEP_THEMES = SKINS.map(fromSteep);

export const THEMES: Theme[] = [CIRCADIAN, HUB, ...SHIFTCLOCK.map(fromShiftClock), ...KETTLE.map(fromKettle), RECOMP_STD, RECOMP_NIGHT, ...STEEP_THEMES];
export const GROUPS: ThemeGroup[] = ['hub', 'shiftclock', 'kettle', 'recomp', 'steep'];
export const DEFAULT_THEME = 'circadian';

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

const kebab = (k: string) => '--' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
const PLAN_KEYS = ['track', 'sleep', 'nap', 'shift', 'standby', 'light', 'walk', 'meal', 'caf', 'sun'] as const;
const PLAYER_KEYS = ['figProp', 'pBg', 'pText', 'pMuted', 'pAccent', 'pOnAccent', 'pTrack', 'pRest'] as const;

export function applyTheme(t: Theme, night: boolean) {
  const p = night ? t.night : t.day;
  const r = document.documentElement;
  const set = (k: string, v: string) => r.style.setProperty(k, v);
  r.dataset.theme = t.id;
  r.dataset.mode = night ? 'night' : 'day';
  r.dataset.deco = t.deco;
  r.dataset.pill = t.pill ? '1' : '0';
  r.dataset.clock = t.clock;
  const keys: [string, string][] = [
    ['--bg', p.bg], ['--surface', p.surface], ['--surface2', p.surface2], ['--text', p.text], ['--muted', p.muted], ['--line', p.line], ['--line-strong', p.lineStrong],
    ['--accent', p.accent], ['--on-accent', p.onAccent], ['--accent-text', p.accentText], ['--accent2', p.accent2], ['--on-accent2', p.onAccent2],
    ['--ok', p.ok], ['--warn', p.warn], ['--danger', p.danger], ['--scrim', p.scrim], ['--shadow', p.shadow], ['--texture', p.texture],
    ['--font-ui', t.fontUi], ['--font-num', t.fontNum], ['--font-display', t.fontDisplay], ['--display-weight', String(t.displayWeight)], ['--display-style', t.displayStyle],
    ['--display-tracking', t.displayTracking], ['--num-weight', String(t.numWeight)], ['--num-stretch', t.numStretch], ['--display-case', t.displayCase === 'upper' ? 'uppercase' : 'none'],
    ['--radius', t.radius + 'px'], ['--radius-lg', t.radiusLg + 'px'], ['--btn-radius', t.pill ? '999px' : t.radius + 'px'],
    ['--border', t.border + 'px'], ['--label-case', t.labelCase === 'upper' ? 'uppercase' : 'none'], ['--label-tracking', t.labelTracking],
    ['--surface-solid', solid(p.surface, p.bg)],
  ];
  for (const [k, v] of keys) set(k, v);
  for (const k of PLAN_KEYS) set(kebab(k), p[k]);
  for (const k of PLAYER_KEYS) set(kebab(k), p[k]);
  for (const [m, c] of Object.entries(p.mod)) set(`--m-${m}`, c);
  for (const [pat, c] of Object.entries(p.pats)) set(`--pat-${pat}`, c);
  for (const k of LF_KEYS) {
    if (p.lf) set(`--lf-${k}`, p.lf[k]);
    else r.style.removeProperty(`--lf-${k}`);
  }
  r.style.colorScheme = night ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]') || Object.assign(document.createElement('meta'), { name: 'theme-color' });
  meta.setAttribute('content', p.bg);
  if (!meta.parentNode) document.head.appendChild(meta);
}

// ---------------------------------------------------------------- colour helpers (tests use these)
function rgba(c: string): [number, number, number, number] {
  const m = /^rgba?\(([^)]+)\)$/i.exec(c.trim());
  if (m) {
    const v = m[1].split(',').map((x) => parseFloat(x));
    return [v[0], v[1], v[2], v[3] ?? 1];
  }
  const h = c.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1) as [number, number, number, number];
}

/** A colour with transparency, as it looks on `under` (an opaque colour). Returns #rrggbb. */
export function solid(c: string, under: string): string {
  const [r, g, b, a] = rgba(c);
  if (a >= 1) return c.startsWith('#') ? c : '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  const [R, G, B] = rgba(under);
  return '#' + [[r, R], [g, G], [b, B]].map(([x, y]) => Math.round(x * a + y * (1 - a)).toString(16).padStart(2, '0')).join('');
}

function lum(c: string): number {
  const [r, g, b] = rgba(c);
  const v = [r, g, b].map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
