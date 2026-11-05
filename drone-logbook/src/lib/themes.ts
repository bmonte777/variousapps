// Five design directions. Each has a Day and a Night palette, its own bundled fonts,
// a card style, a texture, a default CARTO basemap and track colour ramps.

export type BaseStyle = 'positron' | 'voyager' | 'dark-matter';
export type CardStyle = 'panel' | 'survey' | 'strip' | 'drawing' | 'photo';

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
  ok: string;
  warn: string;
  danger: string;
  mapBg: string;
  track: [string, string, string]; // low → mid → high
  trackCasing: string;
  marker: string;
  texture: string; // CSS background-image for the app canvas
  panelTexture: string;
  scrim: string;
  shadow: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  radius: number;
  radiusLg: number;
  border: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  card: CardStyle;
  dimensioned: boolean; // tracks drawn as dimensioned lines (Blueprint)
  tapes: boolean; // tape-style altitude/speed strips (Altimeter)
  mapDay: BaseStyle;
  mapNight: BaseStyle;
  day: Palette;
  night: Palette;
}

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

const contourTex = (stroke: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='240' viewBox='0 0 360 240'><g fill='none' stroke='${stroke}' stroke-opacity='${op}' stroke-width='1'>` +
      `<path d='M-10 40 C 60 10, 120 70, 190 40 S 320 10, 370 45'/>` +
      `<path d='M-10 70 C 50 45, 130 100, 200 72 S 310 40, 370 78'/>` +
      `<path d='M-10 104 C 70 80, 120 136, 210 104 S 300 76, 370 112'/>` +
      `<path d='M-10 140 C 40 118, 140 170, 220 140 S 320 112, 370 146'/>` +
      `<path d='M-10 176 C 80 150, 130 206, 200 176 S 330 150, 370 182'/>` +
      `<path d='M-10 212 C 60 190, 140 240, 210 212 S 300 186, 370 218'/>` +
      `<ellipse cx='268' cy='96' rx='34' ry='16'/><ellipse cx='268' cy='96' rx='18' ry='8'/>` +
      `</g></svg>`,
  );

const gridTex = (c: string, op: number, op2: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><g fill='none' stroke='${c}'>` +
      `<path d='M0 0H120M0 0V120' stroke-opacity='${op2}' stroke-width='1'/>` +
      `<path d='M24 0V120M48 0V120M72 0V120M96 0V120M0 24H120M0 48H120M0 72H120M0 96H120' stroke-opacity='${op}' stroke-width='0.6'/>` +
      `</g></svg>`,
  );

const scanTex = (c: string, op: number) => svg(`<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'><path d='M0 0H4' stroke='${c}' stroke-opacity='${op}'/></svg>`);

export const THEMES: Theme[] = [
  {
    id: 'altimeter',
    name: 'Altimeter',
    tagline: 'Glass-cockpit flight display',
    fontUi: "'B612', system-ui, sans-serif",
    fontNum: "'B612 Mono', ui-monospace, monospace",
    fontDisplay: "'B612', system-ui, sans-serif",
    displayWeight: 700,
    radius: 4,
    radiusLg: 6,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.08em',
    card: 'panel',
    dimensioned: false,
    tapes: true,
    mapDay: 'positron',
    mapNight: 'dark-matter',
    day: {
      bg: '#E4E8EC',
      surface: '#F3F5F7',
      surface2: '#E9EDF1',
      text: '#0E1621',
      muted: '#556372',
      line: '#C9D1D9',
      lineStrong: '#8C99A6',
      accent: '#B3149C',
      onAccent: '#FFFFFF',
      accentText: '#A0108B',
      accent2: '#007E99',
      ok: '#17803D',
      warn: '#A86400',
      danger: '#C3262E',
      mapBg: '#DDE2E7',
      track: ['#00A6C4', '#7A4BD8', '#D21DB5'],
      trackCasing: '#FFFFFF',
      marker: '#B3149C',
      texture: 'none',
      panelTexture: 'none',
      scrim: 'rgba(14,22,33,0.35)',
      shadow: '0 2px 10px rgba(14,22,33,0.12)',
    },
    night: {
      bg: '#07090C',
      surface: '#0F1318',
      surface2: '#161B22',
      text: '#E3ECF2',
      muted: '#8796A4',
      line: '#232B35',
      lineStrong: '#3B4756',
      accent: '#F23CD8',
      onAccent: '#0A0A0A',
      accentText: '#FF63E3',
      accent2: '#19D7F2',
      ok: '#3FE07A',
      warn: '#FFB020',
      danger: '#FF4D5A',
      mapBg: '#0B0E12',
      track: ['#19D7F2', '#9C6CFF', '#F23CD8'],
      trackCasing: '#000000',
      marker: '#F23CD8',
      texture: scanTex('#FFFFFF', 0.018),
      panelTexture: 'none',
      scrim: 'rgba(0,0,0,0.55)',
      shadow: '0 0 0 1px rgba(25,215,242,0.08)',
    },
  },
  {
    id: 'contour',
    name: 'Contour',
    tagline: 'Topographic survey sheet',
    fontUi: "'Public Sans Variable', system-ui, sans-serif",
    fontNum: "'Red Hat Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Public Sans Variable', system-ui, sans-serif",
    displayWeight: 750,
    radius: 6,
    radiusLg: 10,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.06em',
    card: 'survey',
    dimensioned: false,
    tapes: false,
    mapDay: 'voyager',
    mapNight: 'dark-matter',
    day: {
      bg: '#E3E9DF',
      surface: '#EFF3EB',
      surface2: '#E6ECE1',
      text: '#1B3A31',
      muted: '#56705F',
      line: '#C9D5C3',
      lineStrong: '#8FA593',
      accent: '#C2551F',
      onAccent: '#FFFFFF',
      accentText: '#A8461A',
      accent2: '#2F6B58',
      ok: '#2F7A3E',
      warn: '#A66A00',
      danger: '#B3361F',
      mapBg: '#E8EDE3',
      track: ['#2F6B58', '#C9A227', '#C2551F'],
      trackCasing: '#F7F9F4',
      marker: '#C2551F',
      texture: contourTex('#1B3A31', 0.07),
      panelTexture: contourTex('#1B3A31', 0.035),
      scrim: 'rgba(27,58,49,0.3)',
      shadow: '0 1px 0 rgba(27,58,49,0.12), 0 6px 18px rgba(27,58,49,0.08)',
    },
    night: {
      bg: '#0E221D',
      surface: '#132C26',
      surface2: '#183630',
      text: '#E2EBDD',
      muted: '#93AA98',
      line: '#21433A',
      lineStrong: '#3B6355',
      accent: '#F0A93A',
      onAccent: '#1A1206',
      accentText: '#F5B656',
      accent2: '#7FC4A7',
      ok: '#71D08B',
      warn: '#F0C04A',
      danger: '#F06B4E',
      mapBg: '#10241F',
      track: ['#7FC4A7', '#F0D060', '#F0A93A'],
      trackCasing: '#0A1A16',
      marker: '#F0A93A',
      texture: contourTex('#F0A93A', 0.08),
      panelTexture: contourTex('#F0A93A', 0.04),
      scrim: 'rgba(0,0,0,0.5)',
      shadow: '0 6px 20px rgba(0,0,0,0.35)',
    },
  },
  {
    id: 'strip',
    name: 'Flight Strip',
    tagline: 'Air-traffic-control paper strips',
    fontUi: "'Atkinson Hyperlegible', system-ui, sans-serif",
    fontNum: "'Martian Mono Variable', ui-monospace, monospace",
    fontDisplay: "'Atkinson Hyperlegible', system-ui, sans-serif",
    displayWeight: 700,
    radius: 2,
    radiusLg: 4,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.05em',
    card: 'strip',
    dimensioned: false,
    tapes: false,
    mapDay: 'voyager',
    mapNight: 'dark-matter',
    day: {
      bg: '#3A3D41',
      surface: '#F3EAD3',
      surface2: '#FBF8F0',
      text: '#1B1B1A',
      muted: '#5E5A50',
      line: '#D6CBAE',
      lineStrong: '#8E846C',
      accent: '#1F6E43',
      onAccent: '#FFFFFF',
      accentText: '#1B6A3F',
      accent2: '#D99A0B',
      ok: '#1F6E43',
      warn: '#A86E00',
      danger: '#B5302A',
      mapBg: '#4A4E53',
      track: ['#2D9A5B', '#E1B12C', '#D9442B'],
      trackCasing: '#1B1B1A',
      marker: '#D9442B',
      texture: 'none',
      panelTexture: 'none',
      scrim: 'rgba(0,0,0,0.45)',
      shadow: '0 2px 0 rgba(0,0,0,0.35)',
    },
    night: {
      bg: '#1A1B1D',
      surface: '#CDBF9C',
      surface2: '#DAD6CB',
      text: '#16150F',
      muted: '#4E4838',
      line: '#B3A47F',
      lineStrong: '#7A6F55',
      accent: '#1D5E3B',
      onAccent: '#F3EAD3',
      accentText: '#1A5636',
      accent2: '#B98208',
      ok: '#1D5E3B',
      warn: '#8C5C00',
      danger: '#9C2A24',
      mapBg: '#222427',
      track: ['#3FBF74', '#F0C23A', '#F05A3C'],
      trackCasing: '#000000',
      marker: '#F05A3C',
      texture: 'none',
      panelTexture: 'none',
      scrim: 'rgba(0,0,0,0.6)',
      shadow: '0 2px 0 rgba(0,0,0,0.5)',
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    tagline: 'Technical drawing',
    fontUi: "'Saira Semi Condensed', system-ui, sans-serif",
    fontNum: "'Saira Semi Condensed', system-ui, sans-serif",
    fontDisplay: "'Saira Semi Condensed', system-ui, sans-serif",
    displayWeight: 600,
    radius: 0,
    radiusLg: 0,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.12em',
    card: 'drawing',
    dimensioned: true,
    tapes: false,
    mapDay: 'positron',
    mapNight: 'dark-matter',
    day: {
      bg: '#FFFFFF',
      surface: '#FFFFFF',
      surface2: '#F2F6FC',
      text: '#123A7A',
      muted: '#4B6A9E',
      line: '#BCCDE8',
      lineStrong: '#1E4FA0',
      accent: '#1E4FA0',
      onAccent: '#FFFFFF',
      accentText: '#1E4FA0',
      accent2: '#D33A2C',
      ok: '#1E7A4A',
      warn: '#B36B00',
      danger: '#D33A2C',
      mapBg: '#F4F7FC',
      track: ['#1E4FA0', '#1E4FA0', '#D33A2C'],
      trackCasing: '#FFFFFF',
      marker: '#D33A2C',
      texture: gridTex('#1E4FA0', 0.05, 0.1),
      panelTexture: 'none',
      scrim: 'rgba(18,58,122,0.25)',
      shadow: 'none',
    },
    night: {
      bg: '#103D78',
      surface: '#12437F',
      surface2: '#164B8C',
      text: '#F4F8FF',
      muted: '#B3C8EA',
      line: 'rgba(255,255,255,0.22)',
      lineStrong: 'rgba(255,255,255,0.75)',
      accent: '#FFFFFF',
      onAccent: '#103D78',
      accentText: '#FFFFFF',
      accent2: '#FFD45C',
      ok: '#9FF0C0',
      warn: '#FFD45C',
      danger: '#FF8F80',
      mapBg: '#0F3A72',
      track: ['#FFFFFF', '#FFFFFF', '#FFD45C'],
      trackCasing: '#0B2C58',
      marker: '#FFD45C',
      texture: gridTex('#FFFFFF', 0.07, 0.14),
      panelTexture: gridTex('#FFFFFF', 0.04, 0.08),
      scrim: 'rgba(5,20,45,0.5)',
      shadow: 'none',
    },
  },
  {
    id: 'golden',
    name: 'Golden Hour',
    tagline: "A photographer's warm palette",
    fontUi: "'Inter Tight Variable', system-ui, sans-serif",
    fontNum: "'Inter Tight Variable', system-ui, sans-serif",
    fontDisplay: "'Outfit Variable', system-ui, sans-serif",
    displayWeight: 600,
    radius: 14,
    radiusLg: 22,
    border: 0,
    labelCase: 'none',
    labelTracking: '0',
    card: 'photo',
    dimensioned: false,
    tapes: false,
    mapDay: 'voyager',
    mapNight: 'dark-matter',
    day: {
      bg: '#FBF3EA',
      surface: '#FFFFFF',
      surface2: '#F6EADB',
      text: '#2B1A12',
      muted: '#7A6253',
      line: '#EEDFCD',
      lineStrong: '#D9BFA2',
      accent: '#E08A00',
      onAccent: '#2B1A12',
      accentText: '#9E5D00',
      accent2: '#C9573A',
      ok: '#3E7D3A',
      warn: '#B36800',
      danger: '#BF3B2B',
      mapBg: '#F3E8DA',
      track: ['#F2B035', '#E07B1F', '#C9483A'],
      trackCasing: '#FFFFFF',
      marker: '#C9573A',
      texture: 'none',
      panelTexture: 'none',
      scrim: 'rgba(43,26,18,0.3)',
      shadow: '0 8px 24px rgba(120,70,20,0.12)',
    },
    night: {
      bg: '#24122A',
      surface: '#311A39',
      surface2: '#3C2245',
      text: '#F8E7DA',
      muted: '#C1A2AE',
      line: '#4A2D54',
      lineStrong: '#6E4A79',
      accent: '#FFB27A',
      onAccent: '#2A1222',
      accentText: '#FFBF8F',
      accent2: '#FF8A7A',
      ok: '#9EE09A',
      warn: '#FFCC66',
      danger: '#FF7E74',
      mapBg: '#1E0F23',
      track: ['#FFD39A', '#FFB27A', '#FF7E86'],
      trackCasing: '#1A0B1E',
      marker: '#FFB27A',
      texture: 'none',
      panelTexture: 'none',
      scrim: 'rgba(10,0,14,0.55)',
      shadow: '0 8px 28px rgba(0,0,0,0.4)',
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
  r.dataset.card = t.card;
  set('--bg', p.bg);
  set('--surface', p.surface);
  set('--surface2', p.surface2);
  set('--text', p.text);
  set('--muted', p.muted);
  set('--ink-muted', p.muted);
  set('--line', p.line);
  set('--line-strong', p.lineStrong);
  set('--accent', p.accent);
  set('--on-accent', p.onAccent);
  set('--accent-text', p.accentText);
  set('--accent2', p.accent2);
  set('--ok', p.ok);
  set('--warn', p.warn);
  set('--danger', p.danger);
  set('--map-bg', p.mapBg);
  set('--texture', p.texture);
  set('--panel-texture', p.panelTexture);
  set('--scrim', p.scrim);
  set('--shadow', p.shadow);
  set('--track-lo', p.track[0]);
  set('--track-mid', p.track[1]);
  set('--track-hi', p.track[2]);
  set('--font-ui', t.fontUi);
  set('--font-num', t.fontNum);
  set('--font-display', t.fontDisplay);
  set('--display-weight', String(t.displayWeight));
  set('--radius', t.radius + 'px');
  set('--radius-lg', t.radiusLg + 'px');
  set('--border', t.border + 'px');
  set('--label-case', t.labelCase === 'upper' ? 'uppercase' : 'none');
  set('--label-tracking', t.labelTracking);
  const meta = document.querySelector('meta[name="theme-color"]') || Object.assign(document.createElement('meta'), { name: 'theme-color' });
  meta.setAttribute('content', p.bg);
  if (!meta.parentNode) document.head.appendChild(meta);
}
