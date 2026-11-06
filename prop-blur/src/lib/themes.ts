// Five design directions. Each is a complete visual system: palette, bundled fonts,
// edge language, textures and a distinct way of drawing the propeller. Day and Night
// palettes are hand-checked for contrast; "sun" mode strips texture and firms up ink.

export type ThemeStyle = 'dial' | 'poster' | 'manual' | 'gauge' | 'rivet';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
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
  blue: string;
  blade: string;
  bladeAlt: string;
  hub: string;
  arc: string;
  arcSoft: string;
  texture: string;
  panelTexture: string;
  scrim: string;
  shadow: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  blurb: string;
  fontUi: string;
  fontNum: string;
  fontDisplay: string;
  displayWeight: number;
  displayStretch?: string;
  radius: number;
  radiusLg: number;
  border: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  style: ThemeStyle;
  day: Palette;
  night: Palette;
}

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

const dots = (c: string, op: number, gap = 6, size = 1.1) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${gap}' height='${gap}'><circle cx='${gap / 2}' cy='${gap / 2}' r='${size}' fill='${c}' fill-opacity='${op}'/></svg>`,
  );

const grain = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='160' height='160' filter='url(#n)' opacity='${op}' fill='${c}'/></svg>`,
  );

const rules = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='32'><path d='M0 31.5H64' stroke='${c}' stroke-opacity='${op}' stroke-width='0.6'/><path d='M0 0H64' stroke='${c}' stroke-opacity='${op / 2}' stroke-width='0.4'/></svg>`,
  );

const brushed = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420'><g stroke='${c}' stroke-opacity='${op}' stroke-width='0.5'>` +
      Array.from({ length: 70 }, (_, i) => {
        const y = i * 6 + ((i * 37) % 5) * 0.4;
        return `<path d='M0 ${y}H420' stroke-dasharray='${20 + ((i * 13) % 60)} ${10 + ((i * 7) % 40)}'/>`;
      }).join('') +
      `</g><circle cx='26' cy='26' r='3.4' fill='${c}' fill-opacity='${op * 3}'/><circle cx='26' cy='26' r='1.4' fill='${c}' fill-opacity='${op * 5}'/></svg>`,
  );

const rivets = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><g fill='${c}' fill-opacity='${op}'>` +
      `<circle cx='10' cy='10' r='2.1'/><circle cx='34' cy='10' r='2.1'/><circle cx='58' cy='10' r='2.1'/><circle cx='82' cy='10' r='2.1'/>` +
      `<circle cx='10' cy='86' r='2.1'/><circle cx='34' cy='86' r='2.1'/><circle cx='58' cy='86' r='2.1'/><circle cx='82' cy='86' r='2.1'/>` +
      `</g><path d='M0 48H96' stroke='${c}' stroke-opacity='${op / 3}' stroke-width='0.5'/></svg>`,
  );

const scan = (c: string, op: number) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='3' height='3'><path d='M0 0H3' stroke='${c}' stroke-opacity='${op}'/></svg>`);

const halftone = (c: string, op: number) => dots(c, op, 7, 1.6);

const knurl = (c: string, op: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14'><g stroke='${c}' stroke-opacity='${op}' stroke-width='0.8'>` +
      `<path d='M0 0L14 14M-7 7L7 21M7 -7L21 7'/></g></svg>`,
  );

export const THEMES: Theme[] = [
  {
    id: 'dial',
    name: 'Prop Dial',
    tagline: 'A camera lens you can hold',
    blurb:
      'Knurled rings, engraved scales and a single orange index. The shutter speed is set the way an aperture ring clicks: one number, one mark, no clutter.',
    fontUi: "'Archivo Variable', system-ui, sans-serif",
    fontNum: "'DM Mono', ui-monospace, monospace",
    fontDisplay: "'Big Shoulders Display Variable', 'Arial Narrow', sans-serif",
    displayWeight: 700,
    displayStretch: 'semi-condensed',
    radius: 10,
    radiusLg: 18,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.12em',
    style: 'dial',
    day: {
      bg: '#D7D8D3',
      surface: '#F2F1EB',
      surface2: '#E4E3DB',
      surface3: '#D6D5CC',
      text: '#15181A',
      muted: '#555C60',
      line: '#BDBCB2',
      lineStrong: '#767B7D',
      accent: '#E1541B',
      onAccent: '#FFFFFF',
      accentText: '#A83A0D',
      accent2: '#21697A',
      ok: '#1C7A4C',
      warn: '#9A5B00',
      danger: '#B3261E',
      blue: '#2B5F8A',
      blade: '#22272A',
      bladeAlt: '#3B4246',
      hub: '#6F7679',
      arc: '#E1541B',
      arcSoft: 'rgba(225,84,27,0.28)',
      texture: knurl('#4E5253', 0.055),
      panelTexture: 'none',
      scrim: 'rgba(21,24,26,0.42)',
      shadow: '0 1px 0 rgba(255,255,255,0.75) inset, 0 10px 24px rgba(30,32,33,0.16)',
    },
    night: {
      bg: '#0B0C0E',
      surface: '#15171A',
      surface2: '#1D2024',
      surface3: '#24282D',
      text: '#F3F0E7',
      muted: '#9CA0A0',
      line: '#2B3034',
      lineStrong: '#4C5358',
      accent: '#FF6A2A',
      onAccent: '#170B05',
      accentText: '#FF9563',
      accent2: '#63C9DD',
      ok: '#4BDF91',
      warn: '#FFB020',
      danger: '#FF5A4C',
      blue: '#7FB7EE',
      blade: '#E7E1D4',
      bladeAlt: '#B9B3A8',
      hub: '#7A8288',
      arc: '#FF6A2A',
      arcSoft: 'rgba(255,106,42,0.3)',
      texture: scan('#FFFFFF', 0.02),
      panelTexture: 'none',
      scrim: 'rgba(0,0,0,0.58)',
      shadow: '0 0 0 1px rgba(255,106,42,0.06), 0 14px 34px rgba(0,0,0,0.55)',
    },
  },
  {
    id: 'poster',
    name: 'Airshow',
    tagline: 'This year’s flying programme',
    blurb:
      'Screen-printed poster ink on cream stock: condensed capitals, diagonal colour blocks and a ticket-stub result. Built to be read from the crowd line.',
    fontUi: "'Space Grotesk Variable', system-ui, sans-serif",
    fontNum: "'IBM Plex Mono', ui-monospace, monospace",
    fontDisplay: "'Barlow Condensed', 'Arial Narrow', sans-serif",
    displayWeight: 800,
    displayStretch: 'condensed',
    radius: 3,
    radiusLg: 6,
    border: 2,
    labelCase: 'upper',
    labelTracking: '0.1em',
    style: 'poster',
    day: {
      bg: '#F3E7CD',
      surface: '#FFF9E9',
      surface2: '#EFDCBA',
      surface3: '#E5CCA4',
      text: '#111F38',
      muted: '#5C513C',
      line: '#D3BC93',
      lineStrong: '#1D3C6E',
      accent: '#DE3A2C',
      onAccent: '#FFFFFF',
      accentText: '#B02218',
      accent2: '#1C4E9E',
      ok: '#1D7246',
      warn: '#A85E00',
      danger: '#BE2417',
      blue: '#1C4E9E',
      blade: '#13223E',
      bladeAlt: '#1C4E9E',
      hub: '#DE3A2C',
      arc: '#DE3A2C',
      arcSoft: 'rgba(222,58,44,0.26)',
      texture: halftone('#111F38', 0.05),
      panelTexture: 'none',
      scrim: 'rgba(17,31,56,0.38)',
      shadow: '0 4px 0 rgba(17,31,56,0.18)',
    },
    night: {
      bg: '#081027',
      surface: '#101A39',
      surface2: '#17244B',
      surface3: '#1E2E5B',
      text: '#FFF2D8',
      muted: '#A9B4D6',
      line: '#273766',
      lineStrong: '#4F66A4',
      accent: '#FF5B44',
      onAccent: '#130805',
      accentText: '#FF907B',
      accent2: '#73A9FF',
      ok: '#6FE7AA',
      warn: '#FFC34D',
      danger: '#FF6A58',
      blue: '#73A9FF',
      blade: '#FFE7BE',
      bladeAlt: '#9BB4E8',
      hub: '#FF5B44',
      arc: '#FF5B44',
      arcSoft: 'rgba(255,91,68,0.3)',
      texture: halftone('#FFF2D8', 0.045),
      panelTexture: 'none',
      scrim: 'rgba(0,0,0,0.6)',
      shadow: '0 4px 0 rgba(0,0,0,0.4)',
    },
  },
  {
    id: 'manual',
    name: 'Pilot’s Notes',
    tagline: 'A well-thumbed manual plate',
    blurb:
      'Aged paper, ink-blue rules and stamp-red warnings. Figures are captioned, numbers are typewritten, and every setting feels like a page you would fold into a flight bag.',
    fontUi: "'Spectral', Georgia, serif",
    fontNum: "'Courier Prime', ui-monospace, monospace",
    fontDisplay: "'Spectral', Georgia, serif",
    displayWeight: 600,
    radius: 2,
    radiusLg: 4,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.13em',
    style: 'manual',
    day: {
      bg: '#E7E1CF',
      surface: '#F6F0DF',
      surface2: '#EBE3CF',
      surface3: '#DED4BC',
      text: '#1C292D',
      muted: '#5A6058',
      line: '#C9BEA5',
      lineStrong: '#2D4A50',
      accent: '#9A2B1E',
      onAccent: '#FFF7E5',
      accentText: '#7C2016',
      accent2: '#2C5B6A',
      ok: '#2D6740',
      warn: '#855600',
      danger: '#A3261B',
      blue: '#2C5B6A',
      blade: '#25363B',
      bladeAlt: '#43606A',
      hub: '#8E897A',
      arc: '#9A2B1E',
      arcSoft: 'rgba(154,43,30,0.22)',
      texture: grain('#4B3F2C', 0.13),
      panelTexture: rules('#2C5B6A', 0.09),
      scrim: 'rgba(28,41,45,0.35)',
      shadow: '0 1px 0 rgba(255,255,255,0.6), 0 6px 16px rgba(75,63,44,0.12)',
    },
    night: {
      bg: '#0C1417',
      surface: '#131F23',
      surface2: '#1A292E',
      surface3: '#21343A',
      text: '#EAE0C8',
      muted: '#A19F8C',
      line: '#2A3C40',
      lineStrong: '#4E6C72',
      accent: '#E88048',
      onAccent: '#1C0E06',
      accentText: '#F09A63',
      accent2: '#7FB0BC',
      ok: '#78C99A',
      warn: '#EFC060',
      danger: '#EF7A60',
      blue: '#7FB0BC',
      blade: '#E9DFC7',
      bladeAlt: '#A9A08A',
      hub: '#6B7A7A',
      arc: '#E88048',
      arcSoft: 'rgba(232,128,72,0.28)',
      texture: scan('#FFFFFF', 0.017),
      panelTexture: rules('#7FB0BC', 0.06),
      scrim: 'rgba(0,0,0,0.55)',
      shadow: '0 8px 22px rgba(0,0,0,0.45)',
    },
  },
  {
    id: 'gauge',
    name: 'Radium Gauge',
    tagline: 'A cockpit full of needles',
    blurb:
      'Olive drab, warm radium green and machined bezels. The answer arrives on a circular gauge; the rest of the panel is organised like an instrument cluster.',
    fontUi: "'Rajdhani', system-ui, sans-serif",
    fontNum: "'Share Tech Mono', ui-monospace, monospace",
    fontDisplay: "'Rajdhani', system-ui, sans-serif",
    displayWeight: 700,
    radius: 3,
    radiusLg: 8,
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.12em',
    style: 'gauge',
    day: {
      bg: '#44452F',
      surface: '#56573E',
      surface2: '#626349',
      surface3: '#6E6F54',
      text: '#F5EFD2',
      muted: '#C9C2A0',
      line: '#7A7A5E',
      lineStrong: '#ADA77F',
      accent: '#D7F05F',
      onAccent: '#1D210A',
      accentText: '#E6FF8C',
      accent2: '#F0B646',
      ok: '#A9DE77',
      warn: '#F0B646',
      danger: '#F07A5C',
      blue: '#8FC9C4',
      blade: '#2A2B1D',
      bladeAlt: '#464832',
      hub: '#A7A17C',
      arc: '#D7F05F',
      arcSoft: 'rgba(215,240,95,0.24)',
      texture: rivets('#1C1D12', 0.28),
      panelTexture: 'none',
      scrim: 'rgba(20,21,12,0.45)',
      shadow: '0 1px 0 rgba(255,255,255,0.12) inset, 0 10px 24px rgba(0,0,0,0.32)',
    },
    night: {
      bg: '#070906',
      surface: '#0F130D',
      surface2: '#161C12',
      surface3: '#1E2618',
      text: '#E9FFD0',
      muted: '#94A47E',
      line: '#26311F',
      lineStrong: '#46563B',
      accent: '#B6FF5C',
      onAccent: '#091005',
      accentText: '#CAFF82',
      accent2: '#FFC24B',
      ok: '#A6FF7A',
      warn: '#FFD166',
      danger: '#FF7A66',
      blue: '#8FE3D8',
      blade: '#D9F0BC',
      bladeAlt: '#8FA77C',
      hub: '#687A58',
      arc: '#B6FF5C',
      arcSoft: 'rgba(182,255,92,0.26)',
      texture: scan('#B6FF5C', 0.018),
      panelTexture: 'none',
      scrim: 'rgba(0,0,0,0.62)',
      shadow: '0 0 18px rgba(182,255,92,0.08), 0 12px 30px rgba(0,0,0,0.6)',
    },
  },
  {
    id: 'rivet',
    name: 'Rivet',
    tagline: 'Bare metal, stencilled numbers',
    blurb:
      'Unpainted aluminium, rivet lines and hazard-striped labels. A working aeroplane rather than a museum piece: blunt, fast to read and impossible to lose in sunlight.',
    fontUi: "'Barlow', system-ui, sans-serif",
    fontNum: "'Roboto Mono', ui-monospace, monospace",
    fontDisplay: "'Oswald Variable', 'Arial Narrow', sans-serif",
    displayWeight: 600,
    displayStretch: 'condensed',
    radius: 2,
    radiusLg: 4,
    border: 2,
    labelCase: 'upper',
    labelTracking: '0.1em',
    style: 'rivet',
    day: {
      bg: '#C6C8C8',
      surface: '#E8E9E7',
      surface2: '#D7D9D7',
      surface3: '#C8CBC9',
      text: '#16191A',
      muted: '#505658',
      line: '#A6AAA9',
      lineStrong: '#666D6D',
      accent: '#F05A1E',
      onAccent: '#FFFFFF',
      accentText: '#B93C0A',
      accent2: '#2A6A79',
      ok: '#1F7548',
      warn: '#9D5C00',
      danger: '#B3261E',
      blue: '#2A5E85',
      blade: '#222728',
      bladeAlt: '#3F4749',
      hub: '#737A7C',
      arc: '#F05A1E',
      arcSoft: 'rgba(240,90,30,0.24)',
      texture: brushed('#5E6465', 0.11),
      panelTexture: rivets('#5E6465', 0.16),
      scrim: 'rgba(22,25,26,0.42)',
      shadow: '0 1px 0 rgba(255,255,255,0.65), 0 8px 20px rgba(30,32,33,0.14)',
    },
    night: {
      bg: '#0E1113',
      surface: '#181C1F',
      surface2: '#20262A',
      surface3: '#283034',
      text: '#F0F0E8',
      muted: '#9AA0A0',
      line: '#2E3639',
      lineStrong: '#525C5F',
      accent: '#FF7A2F',
      onAccent: '#160A04',
      accentText: '#FFA06A',
      accent2: '#6FC7D8',
      ok: '#5AE0A0',
      warn: '#FFC24B',
      danger: '#FF6B5A',
      blue: '#8BC3EE',
      blade: '#E8E8DF',
      bladeAlt: '#AEB6B6',
      hub: '#727C7E',
      arc: '#FF7A2F',
      arcSoft: 'rgba(255,122,47,0.26)',
      texture: brushed('#AEB6B6', 0.06),
      panelTexture: rivets('#AEB6B6', 0.1),
      scrim: 'rgba(0,0,0,0.58)',
      shadow: '0 10px 26px rgba(0,0,0,0.5)',
    },
  },
];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyTheme(theme: Theme, night: boolean, sun = false) {
  const p = night ? theme.night : theme.day;
  const r = document.documentElement;
  const set = (k: string, v: string) => r.style.setProperty(k, v);
  r.dataset.theme = theme.id;
  r.dataset.mode = night ? 'night' : 'day';
  r.dataset.style = theme.style;
  r.dataset.sun = sun ? 'true' : 'false';
  set('--bg', p.bg);
  set('--surface', p.surface);
  set('--surface2', p.surface2);
  set('--surface3', p.surface3);
  set('--text', p.text);
  set('--muted', p.muted);
  set('--line', p.line);
  set('--line-strong', p.lineStrong);
  set('--accent', p.accent);
  set('--on-accent', p.onAccent);
  set('--accent-text', p.accentText);
  set('--accent2', p.accent2);
  set('--ok', p.ok);
  set('--warn', p.warn);
  set('--danger', p.danger);
  set('--blue', p.blue);
  set('--blade', p.blade);
  set('--blade-alt', p.bladeAlt);
  set('--hub', p.hub);
  set('--arc', p.arc);
  set('--arc-soft', p.arcSoft);
  set('--texture', p.texture);
  set('--panel-texture', p.panelTexture);
  set('--scrim', p.scrim);
  set('--shadow', p.shadow);
  set('--font-ui', theme.fontUi);
  set('--font-num', theme.fontNum);
  set('--font-display', theme.fontDisplay);
  set('--display-weight', String(theme.displayWeight));
  set('--display-stretch', theme.displayStretch || 'normal');
  set('--radius', theme.radius + 'px');
  set('--radius-lg', theme.radiusLg + 'px');
  set('--border', theme.border + 'px');
  set('--label-case', theme.labelCase === 'upper' ? 'uppercase' : 'none');
  set('--label-tracking', theme.labelTracking);
  if (sun) {
    set('--texture', 'none');
    set('--panel-texture', 'none');
    set('--muted', `color-mix(in srgb, ${p.text} 76%, ${p.bg})`);
    set('--line', `color-mix(in srgb, ${p.text} 30%, ${p.bg})`);
    set('--line-strong', `color-mix(in srgb, ${p.text} 68%, ${p.bg})`);
    set('--shadow', 'none');
  }
  const meta =
    document.querySelector('meta[name="theme-color"]') ||
    Object.assign(document.createElement('meta'), { name: 'theme-color' });
  meta.setAttribute('content', p.bg);
  if (!meta.parentNode) document.head.appendChild(meta);
}
