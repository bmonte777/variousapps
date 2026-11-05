// Five original directions for Pause. Every direction has a Day and a Night palette, its own
// bundled type pairing, surface language and a different full-screen rest scene.
//
// The organizing idea is that a break should feel like stepping into another room, not like
// dismissing a system alert.

export type ThemeArt = 'stillwater' | 'sunroom' | 'fernway' | 'nocturne' | 'sumi';
export type AppMode = 'auto' | 'day' | 'night';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
  text: string;
  muted: string;
  faint: string;
  line: string;
  lineStrong: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  accentText: string;
  accent2: string;
  water: string;
  ok: string;
  warn: string;
  danger: string;
  shadow: string;
  texture: string;
  breakBg: string;
  breakDeep: string;
  breakGlow: string;
  breakInk: string;
  overlay: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  description: string;
  art: ThemeArt;
  fontDisplay: string;
  fontUi: string;
  fontNum: string;
  displayWeight: number;
  radius: number;
  radiusLg: number;
  buttonRadius: string;
  border: number;
  labelCase: 'upper' | 'none';
  labelTracking: string;
  dark: boolean;
  day: Palette;
  night: Palette;
}

const svg = (source: string) => `url("data:image/svg+xml,${encodeURIComponent(source)}")`;

const paperGrain = (ink: string, opacity: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${ink === '#000000' ? 0 : 0.7} 0 0 0 0 ${ink === '#000000' ? 0 : 0.5} 0 0 0 0 ${ink === '#000000' ? 0 : 0.35} 0 0 0 ${opacity} 0'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>`,
  );

const stillTexture =
  'radial-gradient(110% 80% at 100% 0%, rgba(122,165,145,0.13), transparent 52%), linear-gradient(180deg, rgba(255,255,255,0.28), transparent 38%)';
const stillTextureNight =
  'radial-gradient(100% 70% at 85% 0%, rgba(126,190,166,0.12), transparent 50%), linear-gradient(180deg, rgba(255,255,255,0.025), transparent 35%)';

const sunTexture =
  'radial-gradient(75% 55% at 12% 0%, rgba(255,207,126,0.4), transparent 70%), radial-gradient(70% 60% at 100% 100%, rgba(198,105,68,0.1), transparent 65%)';
const sunTextureNight =
  'radial-gradient(65% 50% at 10% 0%, rgba(240,163,111,0.14), transparent 70%), radial-gradient(55% 50% at 100% 100%, rgba(186,160,97,0.08), transparent 65%)';

const fernTexture = svg(
  `<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260'><g fill='none' stroke='#49694e' stroke-opacity='.12' stroke-width='1'><path d='M-10 210C40 190 52 150 54 112c2-38 16-68 42-88'/><path d='M54 112c-14-4-25-14-30-26M54 112c8-14 12-30 10-45M64 165c-16-4-28-14-34-29M70 165c9-16 14-32 13-49M98 75c-9-12-13-27-11-42M105 75c9-12 14-26 14-41'/><path d='M185 280c-4-50 12-87 42-112 16-13 30-18 46-20'/><path d='M205 219c-14 2-27-2-37-12M214 196c-12 8-26 10-40 7M251 187c-7-14-8-28-4-42'/></g></svg>`,
);

const nocturneStars = svg(
  `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='320'><g fill='#B9AED0' fill-opacity='.3'><circle cx='28' cy='44' r='1'/><circle cx='96' cy='18' r='.7'/><circle cx='172' cy='74' r='1.2'/><circle cx='248' cy='38' r='.6'/><circle cx='318' cy='96' r='1'/><circle cx='382' cy='30' r='.8'/><circle cx='58' cy='158' r='.7'/><circle cx='142' cy='196' r='.5'/><circle cx='226' cy='140' r='1.1'/><circle cx='302' cy='214' r='.6'/><circle cx='376' cy='172' r='.9'/><circle cx='18' cy='274' r='1'/><circle cx='118' cy='298' r='.6'/><circle cx='202' cy='252' r='.8'/><circle cx='338' cy='292' r='1.2'/></g><g fill='none' stroke='#B9AED0' stroke-opacity='.12' stroke-width='.6'><path d='M172 74L226 140 302 214M226 140l-84 56M318 96l58 76'/></g></svg>`,
);

const sumiTexture = svg(
  `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='.02 .45' numOctaves='2' seed='8'/><feColorMatrix values='0 0 0 0 .34 0 0 0 0 .3 0 0 0 0 .22 0 0 0 .07 0'/></filter><rect width='420' height='420' filter='url(%23f)'/></svg>`,
);

export const THEMES: Theme[] = [
  {
    id: 'stillwater',
    name: 'Stillwater',
    tagline: 'A quiet lake before the day starts',
    description: 'Air, water and unhurried space. Serif headlines, soft rings and a horizon that breathes.',
    art: 'stillwater',
    fontDisplay: "'Instrument Serif', Georgia, serif",
    fontUi: "'Figtree Variable', system-ui, sans-serif",
    fontNum: "'DM Mono', ui-monospace, monospace",
    displayWeight: 400,
    radius: 16,
    radiusLg: 26,
    buttonRadius: '999px',
    border: 1,
    labelCase: 'none',
    labelTracking: '0.01em',
    dark: false,
    day: {
      bg: '#F0EDE3',
      surface: '#FBF8EF',
      surface2: '#E7E2D3',
      surface3: '#DDD7C7',
      text: '#23342E',
      muted: '#637267',
      faint: '#8C998F',
      line: '#DAD4C5',
      lineStrong: '#AAB4A7',
      accent: '#356E60',
      accentSoft: '#DCE9E1',
      onAccent: '#FBF9F2',
      accentText: '#2A5D50',
      accent2: '#AF8655',
      water: '#517F8E',
      ok: '#537A55',
      warn: '#9A702B',
      danger: '#A14E38',
      shadow: '0 18px 50px rgba(38,53,47,0.12)',
      texture: stillTexture,
      breakBg:
        'radial-gradient(92% 90% at 50% -8%, #FBF6E8 0%, #EAE9DA 46%, #D3DED2 78%, #C4D4C9 100%)',
      breakDeep: '#BBCEC2',
      breakGlow: 'rgba(255,250,235,0.88)',
      breakInk: '#23342E',
      overlay: 'rgba(27,43,38,0.3)',
    },
    night: {
      bg: '#0C1818',
      surface: '#122321',
      surface2: '#18302C',
      surface3: '#1F3934',
      text: '#EDF1E8',
      muted: '#9BAAA1',
      faint: '#74877D',
      line: '#243A35',
      lineStrong: '#3A534C',
      accent: '#8AC7B2',
      accentSoft: '#1D3B34',
      onAccent: '#0B1B18',
      accentText: '#A6D8C6',
      accent2: '#D3B17D',
      water: '#83B3C2',
      ok: '#7EC18C',
      warn: '#D9B46A',
      danger: '#E38C73',
      shadow: '0 22px 60px rgba(0,0,0,0.42)',
      texture: stillTextureNight,
      breakBg:
        'radial-gradient(110% 92% at 50% 5%, #183A34 0%, #102A26 38%, #0A1919 78%, #071312 100%)',
      breakDeep: '#071312',
      breakGlow: 'rgba(165,222,200,0.2)',
      breakInk: '#EAF2E8',
      overlay: 'rgba(0,8,7,0.58)',
    },
  },
  {
    id: 'sunroom',
    name: 'Sunroom',
    tagline: 'Warm light through an old window',
    description: 'A sundrenched conservatory. Fraunces curves, butter yellow, clay and long, low shadows.',
    art: 'sunroom',
    fontDisplay: "'Fraunces Variable', Georgia, serif",
    fontUi: "'Karla Variable', system-ui, sans-serif",
    fontNum: "'DM Mono', ui-monospace, monospace",
    displayWeight: 540,
    radius: 22,
    radiusLg: 34,
    buttonRadius: '999px',
    border: 1,
    labelCase: 'none',
    labelTracking: '0.02em',
    dark: false,
    day: {
      bg: '#F3E9D4',
      surface: '#FCF5E6',
      surface2: '#EDDFC4',
      surface3: '#E4D2B2',
      text: '#352619',
      muted: '#75624D',
      faint: '#99846A',
      line: '#E0CFB0',
      lineStrong: '#B9A585',
      accent: '#C55E37',
      accentSoft: '#F2DCCA',
      onAccent: '#FFF9EC',
      accentText: '#AA4C2A',
      accent2: '#6D7944',
      water: '#5C7E89',
      ok: '#5B7440',
      warn: '#9D7408',
      danger: '#A4412D',
      shadow: '0 18px 38px rgba(89,57,24,0.16)',
      texture: `${paperGrain('#000000', 0.05)}, ${sunTexture}`,
      breakBg:
        'radial-gradient(95% 95% at 70% 5%, #FFF3D2 0%, #F6D8AE 38%, #EDBE91 66%, #E4A47B 100%)',
      breakDeep: '#D88963',
      breakGlow: 'rgba(255,247,218,0.96)',
      breakInk: '#3B2718',
      overlay: 'rgba(61,36,20,0.32)',
    },
    night: {
      bg: '#1E1811',
      surface: '#2A2117',
      surface2: '#352A1D',
      surface3: '#413323',
      text: '#F6E9D2',
      muted: '#BDA88D',
      faint: '#8E7A60',
      line: '#433523',
      lineStrong: '#625039',
      accent: '#F0A36F',
      accentSoft: '#3B2A1C',
      onAccent: '#23170C',
      accentText: '#F5B483',
      accent2: '#C7CC7C',
      water: '#8BB0B9',
      ok: '#A8C187',
      warn: '#E6BE67',
      danger: '#EC8A6B',
      shadow: '0 20px 48px rgba(0,0,0,0.42)',
      texture: sunTextureNight,
      breakBg:
        'radial-gradient(95% 95% at 70% 12%, #5B3A22 0%, #352418 42%, #201811 76%, #15100B 100%)',
      breakDeep: '#120D09',
      breakGlow: 'rgba(245,180,131,0.2)',
      breakInk: '#F6E9D2',
      overlay: 'rgba(10,6,3,0.6)',
    },
  },
  {
    id: 'fernway',
    name: 'Fernway',
    tagline: 'A field journal left open on the table',
    description: 'A living herbarium. Mossy paper, pressed fronds, fine rules and an arch of ferns around the rest.',
    art: 'fernway',
    fontDisplay: "'Newsreader Variable', Georgia, serif",
    fontUi: "'Manrope Variable', system-ui, sans-serif",
    fontNum: "'DM Mono', ui-monospace, monospace",
    displayWeight: 420,
    radius: 9,
    radiusLg: 15,
    buttonRadius: '8px',
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.13em',
    dark: false,
    day: {
      bg: '#EBEEE2',
      surface: '#F7F8ED',
      surface2: '#E1E7D3',
      surface3: '#D5DDC6',
      text: '#203229',
      muted: '#637164',
      faint: '#899687',
      line: '#D3DBC7',
      lineStrong: '#A3B198',
      accent: '#436B4D',
      accentSoft: '#DEE9D9',
      onAccent: '#FAFBF2',
      accentText: '#395F43',
      accent2: '#A44F59',
      water: '#4F7A82',
      ok: '#4F7444',
      warn: '#957122',
      danger: '#A24335',
      shadow: '0 16px 40px rgba(37,56,43,0.13)',
      texture: `${fernTexture}, linear-gradient(160deg, rgba(255,255,255,0.3), transparent 55%)`,
      breakBg:
        'radial-gradient(90% 80% at 50% 0%, #F7F7E9 0%, #DFE8D3 48%, #B9CEB5 100%)',
      breakDeep: '#A9C1A6',
      breakGlow: 'rgba(255,252,230,0.8)',
      breakInk: '#203229',
      overlay: 'rgba(29,46,34,0.3)',
    },
    night: {
      bg: '#0E1A14',
      surface: '#15251C',
      surface2: '#1C3024',
      surface3: '#263D2D',
      text: '#E8EFDF',
      muted: '#A3B49F',
      faint: '#788A77',
      line: '#27392C',
      lineStrong: '#405A45',
      accent: '#9CC487',
      accentSoft: '#24392A',
      onAccent: '#0D1A13',
      accentText: '#B2D69F',
      accent2: '#D68A8F',
      water: '#80AEB2',
      ok: '#97C58A',
      warn: '#D9BA6B',
      danger: '#E3917D',
      shadow: '0 22px 58px rgba(0,0,0,0.4)',
      texture: `${fernTexture}, ${sunTextureNight}`,
      breakBg:
        'radial-gradient(95% 85% at 50% 4%, #1F3A28 0%, #13271B 45%, #0A1710 100%)',
      breakDeep: '#07110B',
      breakGlow: 'rgba(166,207,144,0.18)',
      breakInk: '#ECF3E3',
      overlay: 'rgba(3,10,6,0.58)',
    },
  },
  {
    id: 'nocturne',
    name: 'Nocturne',
    tagline: 'A small planetarium for your desk',
    description: 'Celestial and low-lit. Orbital rings, quiet constellations, Cormorant and a moon for a timer.',
    art: 'nocturne',
    fontDisplay: "'Cormorant Garamond', Georgia, serif",
    fontUi: "'Sora Variable', system-ui, sans-serif",
    fontNum: "'Sora Variable', system-ui, sans-serif",
    displayWeight: 500,
    radius: 24,
    radiusLg: 34,
    buttonRadius: '999px',
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.1em',
    dark: false,
    day: {
      bg: '#ECE9F2',
      surface: '#F7F4FB',
      surface2: '#E1DCEC',
      surface3: '#D5CFE4',
      text: '#26233C',
      muted: '#6C677F',
      faint: '#928CA4',
      line: '#D6D0E3',
      lineStrong: '#B2AAC6',
      accent: '#675A93',
      accentSoft: '#E5DFF2',
      onAccent: '#FBF9FF',
      accentText: '#584C83',
      accent2: '#AF8C4D',
      water: '#5A7A97',
      ok: '#5A7A64',
      warn: '#9A772A',
      danger: '#A24E58',
      shadow: '0 20px 52px rgba(41,34,64,0.14)',
      texture: nocturneStars,
      breakBg:
        'radial-gradient(80% 80% at 50% 20%, #F3ECFB 0%, #DCD2EB 36%, #B9ACC7 70%, #7B7294 100%)',
      breakDeep: '#6C6486',
      breakGlow: 'rgba(255,248,230,0.82)',
      breakInk: '#26233C',
      overlay: 'rgba(33,27,53,0.34)',
    },
    night: {
      bg: '#080B1A',
      surface: '#101428',
      surface2: '#171C35',
      surface3: '#202644',
      text: '#ECE9F7',
      muted: '#A09BB8',
      faint: '#76718D',
      line: '#252A45',
      lineStrong: '#3E4564',
      accent: '#B3A3F0',
      accentSoft: '#252045',
      onAccent: '#0C0B1E',
      accentText: '#C8BBFA',
      accent2: '#E7C77E',
      water: '#82A6C0',
      ok: '#8FCFA0',
      warn: '#EACB83',
      danger: '#EF9A9F',
      shadow: '0 24px 64px rgba(0,0,0,0.5)',
      texture: `${nocturneStars}, radial-gradient(80% 70% at 80% 0%, rgba(130,111,190,0.16), transparent 65%)`,
      breakBg:
        'radial-gradient(80% 78% at 50% 22%, #272A54 0%, #171A38 36%, #0B0D20 72%, #050711 100%)',
      breakDeep: '#04060E',
      breakGlow: 'rgba(222,208,255,0.22)',
      breakInk: '#EDEAF9',
      overlay: 'rgba(2,3,10,0.62)',
    },
  },
  {
    id: 'sumi',
    name: 'Sumi',
    tagline: 'Ink, paper and one red seal',
    description: 'A quiet ink-wash room. An ensō drawn by hand, washi paper, hairline rules and vermilion.',
    art: 'sumi',
    fontDisplay: "'Bodoni Moda Variable', 'Times New Roman', serif",
    fontUi: "'IBM Plex Sans Variable', system-ui, sans-serif",
    fontNum: "'IBM Plex Mono', ui-monospace, monospace",
    displayWeight: 450,
    radius: 1,
    radiusLg: 2,
    buttonRadius: '2px',
    border: 1,
    labelCase: 'upper',
    labelTracking: '0.18em',
    dark: false,
    day: {
      bg: '#F2EEE4',
      surface: '#F8F4EA',
      surface2: '#E9E2D4',
      surface3: '#DFD6C6',
      text: '#1E1D19',
      muted: '#6D675C',
      faint: '#948C7F',
      line: '#D8D0C1',
      lineStrong: '#A89D8B',
      accent: '#B4432D',
      accentSoft: '#EFDDD7',
      onAccent: '#FBF7EE',
      accentText: '#9D3824',
      accent2: '#3F5148',
      water: '#536F72',
      ok: '#4D6C4E',
      warn: '#99701F',
      danger: '#B4432D',
      shadow: '0 20px 48px rgba(32,27,19,0.14)',
      texture: `${sumiTexture}, linear-gradient(180deg, rgba(255,255,255,0.2), transparent 40%)`,
      breakBg:
        'radial-gradient(100% 100% at 50% 40%, #F8F4EA 0%, #EEE8DB 50%, #DED4C2 100%)',
      breakDeep: '#CFC4B2',
      breakGlow: 'rgba(255,252,242,0.95)',
      breakInk: '#1D1C18',
      overlay: 'rgba(31,28,22,0.32)',
    },
    night: {
      bg: '#131311',
      surface: '#1B1B17',
      surface2: '#24231E',
      surface3: '#2E2C26',
      text: '#EFE8D9',
      muted: '#A8A094',
      faint: '#7B7469',
      line: '#302E29',
      lineStrong: '#4A463E',
      accent: '#E27961',
      accentSoft: '#33211C',
      onAccent: '#1B0D09',
      accentText: '#EB927E',
      accent2: '#9EB4A7',
      water: '#86A6A8',
      ok: '#9EB99A',
      warn: '#D5B46E',
      danger: '#E27961',
      shadow: '0 24px 60px rgba(0,0,0,0.48)',
      texture: sumiTexture,
      breakBg:
        'radial-gradient(85% 80% at 50% 40%, #2B2822 0%, #1D1B18 38%, #121210 72%, #0A0A09 100%)',
      breakDeep: '#080807',
      breakGlow: 'rgba(239,232,217,0.16)',
      breakInk: '#F0E9DA',
      overlay: 'rgba(3,3,2,0.62)',
    },
  },
];

export function themeById(id: string | undefined): Theme {
  return THEMES.find((theme) => theme.id === id) || THEMES[0];
}

export function resolveNight(mode: AppMode, systemDark: boolean): boolean {
  return mode === 'night' || (mode === 'auto' && systemDark);
}

export function prefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function applyTheme(id: string, night: boolean) {
  const theme = themeById(id);
  const p = night ? theme.night : theme.day;
  const root = document.documentElement;
  const set = (key: string, value: string) => root.style.setProperty(key, value);

  root.dataset.theme = theme.id;
  root.dataset.mode = night ? 'night' : 'day';
  root.dataset.art = theme.art;
  root.style.colorScheme = night ? 'dark' : 'light';

  set('--bg', p.bg);
  set('--surface', p.surface);
  set('--surface-2', p.surface2);
  set('--surface-3', p.surface3);
  set('--text', p.text);
  set('--muted', p.muted);
  set('--faint', p.faint);
  set('--line', p.line);
  set('--line-strong', p.lineStrong);
  set('--accent', p.accent);
  set('--accent-soft', p.accentSoft);
  set('--on-accent', p.onAccent);
  set('--accent-text', p.accentText);
  set('--accent-2', p.accent2);
  set('--water', p.water);
  set('--ok', p.ok);
  set('--warn', p.warn);
  set('--danger', p.danger);
  set('--shadow', p.shadow);
  set('--texture', p.texture);
  set('--break-bg', p.breakBg);
  set('--break-deep', p.breakDeep);
  set('--break-glow', p.breakGlow);
  set('--break-ink', p.breakInk);
  set('--overlay', p.overlay);
  set('--font-ui', theme.fontUi);
  set('--font-display', theme.fontDisplay);
  set('--font-num', theme.fontNum);
  set('--display-weight', String(theme.displayWeight));
  set('--radius', `${theme.radius}px`);
  set('--radius-lg', `${theme.radiusLg}px`);
  set('--button-radius', theme.buttonRadius);
  set('--border-width', `${theme.border}px`);
  set('--label-case', theme.labelCase === 'upper' ? 'uppercase' : 'none');
  set('--label-tracking', theme.labelTracking);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', p.bg);
}
