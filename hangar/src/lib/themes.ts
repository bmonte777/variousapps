// Five hangar themes. Each has a Day and a Night palette, its own bundled fonts, a card
// style (set on <html data-card>) and its own words for the five states.

import type { UpdateState } from './core/status';

export type CardStyle = 'shadow' | 'bay' | 'tag' | 'flap' | 'plate';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  card: string;
  cardText: string;
  text: string;
  muted: string;
  line: string;
  lineStrong: string;
  accent: string;
  onAccent: string;
  accentText: string;
  ok: string;
  up: string;
  fail: string;
  run: string;
  onSem: string; // text on ok / up chips
  dueBg: string;
  dueFg: string;
  barBg: string;
  barFg: string;
  texture: string;
  textureSize: string;
  shadow: string;
  scrim: string;
  focus: string;
}

export interface Theme {
  id: CardStyle;
  name: string;
  tagline: string;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  fontHand?: string;
  displayWeight: number;
  radius: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  words: Record<UpdateState | 'running' | 'failed', string>;
  day: Palette;
  night: Palette;
}

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

const pegboard = (hole: string) => svg(`<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22'><circle cx='11' cy='11' r='2.6' fill='${hole}'/></svg>`);
const concrete = (a: string, b: string) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='90'><g fill='${a}'><circle cx='7' cy='12' r='.9'/><circle cx='41' cy='5' r='.6'/><circle cx='66' cy='31' r='1'/><circle cx='18' cy='58' r='.7'/><circle cx='80' cy='74' r='.8'/><circle cx='49' cy='83' r='.6'/></g><g fill='${b}'><circle cx='29' cy='27' r='.8'/><circle cx='59' cy='55' r='.6'/><circle cx='9' cy='81' r='.7'/><circle cx='84' cy='9' r='.6'/></g></svg>`,
  );
const cork = (a: string, b: string) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><g fill='${a}'><circle cx='4' cy='6' r='1.3'/><circle cx='19' cy='3' r='.9'/><circle cx='33' cy='10' r='1.4'/><circle cx='11' cy='21' r='1'/><circle cx='27' cy='25' r='1.2'/><circle cx='6' cy='35' r='.9'/><circle cx='36' cy='33' r='1.1'/></g><g fill='${b}'><circle cx='14' cy='12' r='.8'/><circle cx='30' cy='17' r='.7'/><circle cx='20' cy='33' r='.9'/></g></svg>`,
  );
const brushed = (a: string) => svg(`<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'><path d='M0 .5H4' stroke='${a}' stroke-width='1'/></svg>`);

export const THEMES: Theme[] = [
  {
    id: 'shadow',
    name: 'Shadow Board',
    tagline: 'The tool wall: every app hangs in its painted outline',
    fontUi: "'Archivo Variable', system-ui, sans-serif",
    fontNum: "'JetBrains Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Archivo Black', 'Archivo Variable', sans-serif",
    displayWeight: 400,
    radius: 6,
    labelCase: 'upper',
    labelTracking: '0.06em',
    words: { current: 'In place', update: 'Out', missing: 'Not hung', unknown: 'Check', nobuild: 'No part', running: 'In work', failed: 'Broken' },
    day: {
      bg: '#D6C6A6', surface: '#F6F1E5', surface2: '#EDE5D3', card: '#F6F1E5', cardText: '#1C1A16', text: '#1C1A16', muted: '#5E5546', line: '#CDBF9F', lineStrong: '#1C1A16',
      accent: '#1C1A16', onAccent: '#F6F1E5', accentText: '#7A5A00', ok: '#2F7D4B', up: '#E9B400', fail: '#B9382A', run: '#3D6FB6', onSem: '#1C1A16',
      dueBg: '#1C1A16', dueFg: '#F2C200', barBg: '#F6F1E5', barFg: '#1C1A16', texture: pegboard('rgba(70,52,26,0.42)'), textureSize: '22px 22px',
      shadow: '4px 4px 0 #1C1A16', scrim: 'rgba(28,26,22,0.45)', focus: '#E9B400',
    },
    night: {
      bg: '#1E201C', surface: '#2A2D27', surface2: '#33372F', card: '#2A2D27', cardText: '#ECE5D2', text: '#ECE5D2', muted: '#A9A391', line: '#3B3F37', lineStrong: '#ECE5D2',
      accent: '#FFD21F', onAccent: '#1E201C', accentText: '#FFD21F', ok: '#4FB873', up: '#FFD21F', fail: '#F0604E', run: '#6E9FE6', onSem: '#1E201C',
      dueBg: '#FFD21F', dueFg: '#1E201C', barBg: '#2A2D27', barFg: '#ECE5D2', texture: pegboard('rgba(0,0,0,0.55)'), textureSize: '22px 22px',
      shadow: '4px 4px 0 #FFD21F', scrim: 'rgba(0,0,0,0.6)', focus: '#FFD21F',
    },
  },
  {
    id: 'bay',
    name: 'Bay Floor',
    tagline: 'Painted concrete: taxi lines, bay numbers, hazard tape',
    fontUi: "'Barlow Condensed', system-ui, sans-serif",
    fontNum: "'Barlow Condensed', system-ui, sans-serif",
    fontDisplay: "'Big Shoulders Stencil Display Variable', 'Barlow Condensed', sans-serif",
    displayWeight: 800,
    radius: 0,
    labelCase: 'upper',
    labelTracking: '0.08em',
    words: { current: 'Parked', update: 'Taxi in', missing: 'Empty bay', unknown: 'Check', nobuild: 'No aircraft', running: 'Towing', failed: 'AOG' },
    day: {
      bg: '#B8BCBA', surface: '#C9CDCB', surface2: '#D6D9D7', card: 'transparent', cardText: '#17191B', text: '#17191B', muted: '#43494D', line: '#F4C20D', lineStrong: '#17191B',
      accent: '#F4C20D', onAccent: '#17191B', accentText: '#5C4700', ok: '#2E7A4C', up: '#F4C20D', fail: '#B8352A', run: '#2E5E9E', onSem: '#17191B',
      dueBg: '#F4C20D', dueFg: '#17191B', barBg: '#17191B', barFg: '#E8E3D3', texture: concrete('rgba(0,0,0,0.12)', 'rgba(255,255,255,0.35)'), textureSize: '90px 90px',
      shadow: 'none', scrim: 'rgba(23,25,27,0.5)', focus: '#F4C20D',
    },
    night: {
      bg: '#15181A', surface: '#1E2226', surface2: '#272C30', card: 'transparent', cardText: '#ECE6D4', text: '#ECE6D4', muted: '#9AA0A3', line: '#E8B90E', lineStrong: '#ECE6D4',
      accent: '#FF9F1C', onAccent: '#15181A', accentText: '#FFB347', ok: '#46B874', up: '#E8B90E', fail: '#F05A4A', run: '#5D8FD8', onSem: '#15181A',
      dueBg: '#E8B90E', dueFg: '#15181A', barBg: '#0E1012', barFg: '#ECE6D4', texture: concrete('rgba(255,255,255,0.05)', 'rgba(255,159,28,0.06)'), textureSize: '90px 90px',
      shadow: 'none', scrim: 'rgba(0,0,0,0.6)', focus: '#FF9F1C',
    },
  },
  {
    id: 'tag',
    name: 'Tagged',
    tagline: 'Manila maintenance tags pinned to cork, typed and initialled',
    fontUi: "'Courier Prime', 'Courier New', monospace",
    fontNum: "'Courier Prime', 'Courier New', monospace",
    fontDisplay: "'Special Elite', 'Courier Prime', monospace",
    fontHand: "'Caveat Variable', cursive",
    displayWeight: 400,
    radius: 3,
    labelCase: 'none',
    labelTracking: '0.02em',
    words: { current: 'Serviceable', update: 'Rework', missing: 'Not fitted', unknown: 'Inspect', nobuild: 'No part', running: 'In work', failed: 'U/S' },
    day: {
      bg: '#C49A66', surface: '#F6EFD9', surface2: '#EEDDAE', card: '#EEDDAE', cardText: '#241A0E', text: '#241A0E', muted: '#5E4A2E', line: '#C9B07A', lineStrong: '#6B5433',
      accent: '#8A2A1E', onAccent: '#F6EFD9', accentText: '#8A2A1E', ok: '#2E7A4F', up: '#E2B019', fail: '#BE3426', run: '#3B6A9E', onSem: '#241A0E',
      dueBg: '#F6EFD9', dueFg: '#8A2A1E', barBg: '#EEDDAE', barFg: '#241A0E', texture: cork('rgba(90,55,20,0.38)', 'rgba(255,240,210,0.35)'), textureSize: '40px 40px',
      shadow: '0 2px 0 rgba(60,40,10,0.35)', scrim: 'rgba(36,26,14,0.45)', focus: '#2B4E8C',
    },
    night: {
      bg: '#2B2219', surface: '#3A2F23', surface2: '#46392A', card: '#B8A374', cardText: '#17130C', text: '#E9DDBF', muted: '#BBA987', line: '#5A4A35', lineStrong: '#E9DDBF',
      accent: '#F0C46A', onAccent: '#2B2219', accentText: '#F0C46A', ok: '#2E7A4F', up: '#E2B019', fail: '#BE3426', run: '#3B6A9E', onSem: '#17130C',
      dueBg: '#3A2F23', dueFg: '#F0C46A', barBg: '#3A2F23', barFg: '#E9DDBF', texture: cork('rgba(0,0,0,0.35)', 'rgba(255,200,120,0.07)'), textureSize: '40px 40px',
      shadow: '0 2px 0 rgba(0,0,0,0.5)', scrim: 'rgba(0,0,0,0.6)', focus: '#F0C46A',
    },
  },
  {
    id: 'flap',
    name: 'Departures',
    tagline: 'The split-flap board: every build is a flight about to leave',
    fontUi: "'Overpass Mono Variable', ui-monospace, monospace",
    fontNum: "'Overpass Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Oswald Variable', 'Arial Narrow', sans-serif",
    displayWeight: 600,
    radius: 2,
    labelCase: 'upper',
    labelTracking: '0.1em',
    words: { current: 'On time', update: 'Boarding', missing: 'Scheduled', unknown: 'See desk', nobuild: 'No flight', running: 'Delayed', failed: 'Cancelled' },
    day: {
      bg: '#D5D8DA', surface: '#ECEEEF', surface2: '#E1E4E6', card: '#F4F4F0', cardText: '#141516', text: '#141516', muted: '#50565B', line: '#B8BDC0', lineStrong: '#141516',
      accent: '#E25A00', onAccent: '#FFFFFF', accentText: '#B84700', ok: '#1F9D55', up: '#E25A00', fail: '#C72C2C', run: '#2F6DBA', onSem: '#FFFFFF',
      dueBg: '#141516', dueFg: '#FFB000', barBg: '#141516', barFg: '#F5F2EA', texture: 'linear-gradient(180deg, rgba(255,255,255,0.4), rgba(0,0,0,0.04))', textureSize: 'auto',
      shadow: 'inset 0 -1px 0 rgba(0,0,0,0.15)', scrim: 'rgba(20,21,22,0.5)', focus: '#E25A00',
    },
    night: {
      bg: '#0C0D0F', surface: '#17181B', surface2: '#202226', card: '#2A2C2F', cardText: '#F5F2EA', text: '#F2EFE6', muted: '#9C9A93', line: '#2E3034', lineStrong: '#F2EFE6',
      accent: '#FFB000', onAccent: '#0C0D0F', accentText: '#FFB000', ok: '#39D17A', up: '#FFB000', fail: '#E04848', run: '#4C8BE0', onSem: '#0C0D0F',
      dueBg: '#17181B', dueFg: '#FFB000', barBg: '#000000', barFg: '#F5F2EA', texture: 'none', textureSize: 'auto',
      shadow: 'inset 0 -1px 0 #000', scrim: 'rgba(0,0,0,0.65)', focus: '#FFB000',
    },
  },
  {
    id: 'plate',
    name: 'Data Plate',
    tagline: 'Riveted aluminium nameplates with engraved lettering',
    fontUi: "'IBM Plex Sans Variable', system-ui, sans-serif",
    fontNum: "'IBM Plex Mono', ui-monospace, monospace",
    fontDisplay: "'Michroma', 'IBM Plex Sans Variable', sans-serif",
    displayWeight: 400,
    radius: 4,
    labelCase: 'upper',
    labelTracking: '0.08em',
    words: { current: 'Current', update: 'Mod due', missing: 'Not fitted', unknown: 'Inspect', nobuild: 'No part', running: 'Building', failed: 'Fault' },
    day: {
      bg: '#C6CBCF', surface: '#E8EBED', surface2: '#DCE0E3', card: 'linear-gradient(180deg, #ECEFF1, #DADFE3)', cardText: '#22292F', text: '#20262C', muted: '#4E5861', line: '#A9B1B7', lineStrong: '#5D666D',
      accent: '#1F5FA8', onAccent: '#FFFFFF', accentText: '#1A5296', ok: '#2B7A4B', up: '#1F5FA8', fail: '#B53A2E', run: '#6A5BA8', onSem: '#FFFFFF',
      dueBg: '#22292F', dueFg: '#E9EDF0', barBg: '#E2E6E9', barFg: '#20262C', texture: brushed('rgba(255,255,255,0.22)'), textureSize: '4px 4px',
      shadow: 'inset 0 1px 0 rgba(255,255,255,0.7), 0 1px 0 rgba(0,0,0,0.15)', scrim: 'rgba(32,38,44,0.45)', focus: '#1F5FA8',
    },
    night: {
      bg: '#101417', surface: '#171D22', surface2: '#1E252B', card: 'linear-gradient(180deg, #1E252B, #171D22)', cardText: '#F1E6C8', text: '#F1E6C8', muted: '#A9A390', line: '#2E373F', lineStrong: '#4A5660',
      accent: '#F2A33A', onAccent: '#101417', accentText: '#F2A33A', ok: '#58C285', up: '#F2A33A', fail: '#F06A5A', run: '#9C8CE8', onSem: '#101417',
      dueBg: '#F1E6C8', dueFg: '#101417', barBg: '#171D22', barFg: '#F1E6C8', texture: 'none', textureSize: 'auto',
      shadow: 'inset 0 1px 0 rgba(255,255,255,0.05)', scrim: 'rgba(0,0,0,0.6)', focus: '#F2A33A',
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
  r.style.colorScheme = night ? 'dark' : 'light';
  const map: Record<string, string> = {
    '--bg': p.bg, '--surface': p.surface, '--surface2': p.surface2, '--card': p.card, '--card-text': p.cardText, '--text': p.text, '--muted': p.muted,
    '--line': p.line, '--line-strong': p.lineStrong, '--accent': p.accent, '--on-accent': p.onAccent, '--accent-text': p.accentText,
    '--ok': p.ok, '--up': p.up, '--fail': p.fail, '--run': p.run, '--on-sem': p.onSem, '--due-bg': p.dueBg, '--due-fg': p.dueFg,
    '--bar-bg': p.barBg, '--bar-fg': p.barFg, '--texture': p.texture, '--texture-size': p.textureSize, '--shadow': p.shadow, '--scrim': p.scrim, '--focus': p.focus,
    '--font-ui': t.fontUi, '--font-num': t.fontNum, '--font-display': t.fontDisplay, '--font-hand': t.fontHand || t.fontUi,
    '--display-weight': String(t.displayWeight), '--radius': t.radius + 'px', '--label-case': t.labelCase === 'upper' ? 'uppercase' : 'none', '--label-tracking': t.labelTracking,
  };
  for (const [k, v] of Object.entries(map)) set(k, v);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', p.barBg);
}
