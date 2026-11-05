// Five design directions, each with a Day and a Night palette, its own bundled fonts and
// its own card style (set on <html data-style>, decorations live in app.css).

export type StyleId = 'pass' | 'glass' | 'chart' | 'clipper' | 'radar';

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
  accent2: string;
  dep: string;
  arr: string;
  ok: string;
  warn: string;
  danger: string;
  mapWater: string;
  mapLand: string;
  mapCoast: string;
  mapGrid: string;
  route: string;
  routeDim: string;
  texture: string;
  textureSize: string;
  shadow: string;
  scrim: string;
  glow: string; // text-shadow on big values ('none' for most)
}

export interface Theme {
  id: StyleId;
  name: string;
  tagline: string;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  displayCase: 'upper' | 'none';
  radius: number;
  radiusLg: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  day: Palette;
  night: Palette;
}

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const grid = (c: string, size = 48) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><path d='M${size} 0V${size}M0 ${size}H${size}' stroke='${c}' stroke-width='1' fill='none'/></svg>`);
const ticks = (c: string) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><path d='M96 0V96M0 96H96' stroke='${c}' stroke-width='1'/><path d='M24 92V96M48 90V96M72 92V96M92 24H96M90 48H96M92 72H96' stroke='${c}' stroke-width='1'/></svg>`);
const paper = (a: string) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><g fill='${a}'><circle cx='13' cy='21' r='.7'/><circle cx='67' cy='9' r='.5'/><circle cx='101' cy='44' r='.8'/><circle cx='38' cy='78' r='.6'/><circle cx='88' cy='103' r='.7'/><circle cx='9' cy='108' r='.5'/><circle cx='59' cy='55' r='.4'/></g></svg>`);
const scan = (c: string) => svg(`<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'><path d='M0 .5H4' stroke='${c}' stroke-width='1'/></svg>`);
const sunburst = (c: string) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><g stroke='${c}' stroke-width='1'>${Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12; return `<path d='M80 80L${(80 + 120 * Math.cos(a)).toFixed(1)} ${(80 + 120 * Math.sin(a)).toFixed(1)}'/>`; }).join('')}</g></svg>`);

export const THEMES: Theme[] = [
  {
    id: 'pass',
    name: 'Boarding Pass',
    tagline: 'Ticket stock, perforations and gate-agent red',
    fontUi: "'DM Sans Variable', system-ui, sans-serif",
    fontNum: "'DM Mono', ui-monospace, monospace",
    fontDisplay: "'Bebas Neue', 'DM Sans Variable', sans-serif",
    displayWeight: 400,
    displayCase: 'upper',
    radius: 10,
    radiusLg: 16,
    labelCase: 'upper',
    labelTracking: '0.09em',
    day: {
      bg: '#E9E3D6', surface: '#FBF8F1', surface2: '#F2ECDF', text: '#14233C', muted: '#5D6676', line: '#DCD3C2', lineStrong: '#14233C',
      accent: '#D7263D', onAccent: '#FFFFFF', accent2: '#14233C', dep: '#14233C', arr: '#D7263D', ok: '#2F7D4B', warn: '#B87400', danger: '#C0262F',
      mapWater: '#F2ECDF', mapLand: '#DCD3C2', mapCoast: '#C9BEA8', mapGrid: 'rgba(20,35,60,0.07)', route: '#D7263D', routeDim: 'rgba(20,35,60,0.35)',
      texture: paper('rgba(20,35,60,0.10)'), textureSize: '120px 120px', shadow: '0 1px 0 rgba(20,35,60,0.08), 0 6px 18px rgba(20,35,60,0.10)', scrim: 'rgba(20,35,60,0.45)', glow: 'none',
    },
    night: {
      bg: '#0E1726', surface: '#18243A', surface2: '#1F2D47', text: '#EFE8D8', muted: '#9AA6BC', line: '#2A3954', lineStrong: '#EFE8D8',
      accent: '#FF5A5F', onAccent: '#0E1726', accent2: '#EFE8D8', dep: '#EFE8D8', arr: '#FF5A5F', ok: '#5CC48A', warn: '#F2B544', danger: '#FF6B6B',
      mapWater: '#121D30', mapLand: '#24324D', mapCoast: '#33456A', mapGrid: 'rgba(239,232,216,0.05)', route: '#FF5A5F', routeDim: 'rgba(239,232,216,0.35)',
      texture: paper('rgba(239,232,216,0.06)'), textureSize: '120px 120px', shadow: '0 8px 24px rgba(0,0,0,0.35)', scrim: 'rgba(0,0,0,0.6)', glow: 'none',
    },
  },
  {
    id: 'glass',
    name: 'Glass Cockpit',
    tagline: 'PFD and nav display: magenta route, cyan labels, green data',
    fontUi: "'Chakra Petch', system-ui, sans-serif",
    fontNum: "'Share Tech Mono', ui-monospace, monospace",
    fontDisplay: "'Chakra Petch', system-ui, sans-serif",
    displayWeight: 700,
    displayCase: 'upper',
    radius: 3,
    radiusLg: 4,
    labelCase: 'upper',
    labelTracking: '0.12em',
    day: {
      bg: '#D3DADF', surface: '#F1F4F6', surface2: '#E4E9EC', text: '#0A1118', muted: '#4E5D69', line: '#BCC6CD', lineStrong: '#0A7FA3',
      accent: '#C2189B', onAccent: '#FFFFFF', accent2: '#0A7FA3', dep: '#0A7FA3', arr: '#C2189B', ok: '#138A43', warn: '#B36B00', danger: '#C42B2B',
      mapWater: '#E4E9EC', mapLand: '#C7D0D6', mapCoast: '#AAB6BE', mapGrid: 'rgba(10,127,163,0.10)', route: '#C2189B', routeDim: 'rgba(10,17,24,0.30)',
      texture: grid('rgba(10,127,163,0.06)', 32), textureSize: '32px 32px', shadow: 'none', scrim: 'rgba(10,17,24,0.45)', glow: 'none',
    },
    night: {
      bg: '#04070B', surface: '#0B121A', surface2: '#111B26', text: '#F2F6F8', muted: '#7F95A5', line: '#1C2A38', lineStrong: '#3FE0FF',
      accent: '#FF4FD8', onAccent: '#04070B', accent2: '#3FE0FF', dep: '#3FE0FF', arr: '#FF4FD8', ok: '#5BFF8A', warn: '#FFB020', danger: '#FF4D4D',
      mapWater: '#060B11', mapLand: '#122030', mapCoast: '#1F3A52', mapGrid: 'rgba(63,224,255,0.07)', route: '#FF4FD8', routeDim: 'rgba(63,224,255,0.35)',
      texture: grid('rgba(63,224,255,0.035)', 32), textureSize: '32px 32px', shadow: 'none', scrim: 'rgba(0,0,0,0.7)', glow: '0 0 10px rgba(91,255,138,0.35)',
    },
  },
  {
    id: 'chart',
    name: 'Sectional',
    tagline: 'VFR chart paper: terrain tints, magenta fields, lat-long ticks',
    fontUi: "'Jost Variable', system-ui, sans-serif",
    fontNum: "'Azeret Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Jost Variable', system-ui, sans-serif",
    displayWeight: 600,
    displayCase: 'none',
    radius: 6,
    radiusLg: 10,
    labelCase: 'upper',
    labelTracking: '0.07em',
    day: {
      bg: '#E6E9D6', surface: '#F7F8EF', surface2: '#EDF0DE', text: '#1B2A2F', muted: '#56676B', line: '#CBD2B5', lineStrong: '#1F5FAF',
      accent: '#B0177E', onAccent: '#FFFFFF', accent2: '#1F5FAF', dep: '#1F5FAF', arr: '#B0177E', ok: '#3B7F3A', warn: '#A86A00', danger: '#B3261E',
      mapWater: '#CFE2EE', mapLand: '#E3E6C9', mapCoast: '#7FA4C0', mapGrid: 'rgba(31,95,175,0.16)', route: '#B0177E', routeDim: 'rgba(31,95,175,0.45)',
      texture: ticks('rgba(31,95,175,0.10)'), textureSize: '96px 96px', shadow: '0 1px 2px rgba(27,42,47,0.10)', scrim: 'rgba(27,42,47,0.45)', glow: 'none',
    },
    night: {
      bg: '#0F1513', surface: '#17201D', surface2: '#1E2925', text: '#E3E8D8', muted: '#97A39A', line: '#2A3732', lineStrong: '#6FA8FF',
      accent: '#FF5FB8', onAccent: '#0F1513', accent2: '#6FA8FF', dep: '#6FA8FF', arr: '#FF5FB8', ok: '#7BC67A', warn: '#E5A93B', danger: '#FF6B5E',
      mapWater: '#0F1F2A', mapLand: '#1E2A22', mapCoast: '#2F5A73', mapGrid: 'rgba(111,168,255,0.10)', route: '#FF5FB8', routeDim: 'rgba(111,168,255,0.40)',
      texture: ticks('rgba(111,168,255,0.06)'), textureSize: '96px 96px', shadow: 'none', scrim: 'rgba(0,0,0,0.6)', glow: 'none',
    },
  },
  {
    id: 'clipper',
    name: 'Clipper',
    tagline: 'Golden-age airline poster: serif headlines, cream and gold',
    fontUi: "'Josefin Sans Variable', system-ui, sans-serif",
    fontNum: "'Cutive Mono', ui-monospace, monospace",
    fontDisplay: "'Playfair Display Variable', Georgia, serif",
    displayWeight: 700,
    displayCase: 'none',
    radius: 14,
    radiusLg: 22,
    labelCase: 'upper',
    labelTracking: '0.14em',
    day: {
      bg: '#EFE4CC', surface: '#FBF5E8', surface2: '#F4EAD4', text: '#1B2A4A', muted: '#6B6A66', line: '#E0D2B2', lineStrong: '#B88A2E',
      accent: '#1B3A6B', onAccent: '#FBF5E8', accent2: '#C2452D', dep: '#1B3A6B', arr: '#C2452D', ok: '#3F7A4A', warn: '#B27A12', danger: '#B5342C',
      mapWater: '#F4EAD4', mapLand: '#E3CFA4', mapCoast: '#C9AE74', mapGrid: 'rgba(184,138,46,0.12)', route: '#C2452D', routeDim: 'rgba(27,58,107,0.40)',
      texture: sunburst('rgba(184,138,46,0.07)'), textureSize: '160px 160px', shadow: '0 2px 0 rgba(184,138,46,0.25), 0 10px 24px rgba(27,42,74,0.12)', scrim: 'rgba(27,42,74,0.45)', glow: 'none',
    },
    night: {
      bg: '#0D1830', surface: '#15244A', surface2: '#1C2E59', text: '#F3E9D2', muted: '#AAB2C6', line: '#2A3D6B', lineStrong: '#E8B85A',
      accent: '#E8B85A', onAccent: '#0D1830', accent2: '#F08A6E', dep: '#E8B85A', arr: '#F08A6E', ok: '#7CC48A', warn: '#F2C14E', danger: '#FF7A6B',
      mapWater: '#101E3D', mapLand: '#22365F', mapCoast: '#3B5487', mapGrid: 'rgba(232,184,90,0.07)', route: '#E8B85A', routeDim: 'rgba(243,233,210,0.35)',
      texture: sunburst('rgba(232,184,90,0.05)'), textureSize: '160px 160px', shadow: '0 10px 28px rgba(0,0,0,0.35)', scrim: 'rgba(0,0,0,0.6)', glow: 'none',
    },
  },
  {
    id: 'radar',
    name: 'Radar Scope',
    tagline: 'Approach control: phosphor sweep, data tags, range rings',
    fontUi: "'Oxanium Variable', system-ui, sans-serif",
    fontNum: "'Fira Code Variable', ui-monospace, monospace",
    fontDisplay: "'Oxanium Variable', system-ui, sans-serif",
    displayWeight: 700,
    displayCase: 'upper',
    radius: 2,
    radiusLg: 2,
    labelCase: 'upper',
    labelTracking: '0.10em',
    day: {
      bg: '#DCE3DE', surface: '#F2F6F3', surface2: '#E5ECE7', text: '#0B2016', muted: '#4B6356', line: '#C2CEC6', lineStrong: '#0E8A4A',
      accent: '#0E8A4A', onAccent: '#FFFFFF', accent2: '#B57400', dep: '#0E8A4A', arr: '#B57400', ok: '#0E8A4A', warn: '#B57400', danger: '#C0392B',
      mapWater: '#E5ECE7', mapLand: '#C9D6CD', mapCoast: '#9DB3A5', mapGrid: 'rgba(14,138,74,0.12)', route: '#B57400', routeDim: 'rgba(14,138,74,0.45)',
      texture: scan('rgba(11,32,22,0.035)'), textureSize: '4px 4px', shadow: 'none', scrim: 'rgba(11,32,22,0.45)', glow: 'none',
    },
    night: {
      bg: '#020805', surface: '#06120B', surface2: '#0A1A10', text: '#B8FFD0', muted: '#5FA27A', line: '#123322', lineStrong: '#39FF88',
      accent: '#39FF88', onAccent: '#020805', accent2: '#FFC24A', dep: '#39FF88', arr: '#FFC24A', ok: '#39FF88', warn: '#FFC24A', danger: '#FF5C5C',
      mapWater: '#030C07', mapLand: '#0B2416', mapCoast: '#1B5A36', mapGrid: 'rgba(57,255,136,0.08)', route: '#FFC24A', routeDim: 'rgba(57,255,136,0.40)',
      texture: scan('rgba(57,255,136,0.035)'), textureSize: '4px 4px', shadow: 'none', scrim: 'rgba(0,0,0,0.7)', glow: '0 0 8px rgba(57,255,136,0.45)',
    },
  },
];

export const themeById = (id: string) => THEMES.find((t) => t.id === id) || THEMES[0];

export function applyTheme(t: Theme, night: boolean) {
  const p = night ? t.night : t.day;
  const r = document.documentElement;
  const set = (k: string, v: string) => r.style.setProperty(k, v);
  for (const [k, v] of Object.entries(p)) set('--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), v);
  set('--font-ui', t.fontUi);
  set('--font-num', t.fontNum);
  set('--font-display', t.fontDisplay);
  set('--display-weight', String(t.displayWeight));
  set('--display-case', t.displayCase === 'upper' ? 'uppercase' : 'none');
  set('--radius', t.radius + 'px');
  set('--radius-lg', t.radiusLg + 'px');
  set('--label-case', t.labelCase === 'upper' ? 'uppercase' : 'none');
  set('--label-tracking', t.labelTracking);
  r.dataset.style = t.id;
  r.dataset.mode = night ? 'night' : 'day';
  r.style.colorScheme = night ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]') || Object.assign(document.createElement('meta'), { name: 'theme-color' });
  meta.setAttribute('content', p.bg);
  if (!meta.parentNode) document.head.appendChild(meta);
}
