// Steep's five skins (tea/web/app.css), colours unchanged: each one's Day and Night tokens, fonts
// and shapes. The hub's theme engine turns them into the "From Steep" looks (src/lib/themes.ts);
// the Tea module draws each skin's own touches (hairline rows and the seal, the spec sheet, the
// liquor ring timer, the tin label, the hourglass) from src/modules/tea/tea.css.
// The tests read app.css and check every colour here is Steep's.

export interface SkinPal {
  bg: string;
  fg: string;
  muted: string;
  surf: string;
  line: string;
  accent: string;
  on: string;
  /** the hanko seal (Chashitsu only) */
  seal?: string;
}

export interface Skin {
  id: 'A' | 'B' | 'C' | 'D' | 'E';
  name: string;
  note: string;
  /** app.js SKINS swatches */
  sw: string[];
  day: SkinPal;
  night: SkinPal;
  disp: string;
  body: string;
  mono: string;
  r: number;
  titleWeight: number;
  titleCase: 'upper' | 'none';
  titleTrack: string;
}

export const SKINS: Skin[] = [
  {
    id: 'A', name: 'Chashitsu', note: 'Tearoom calm', sw: ['#efe8d6', '#5a7a33', '#a8322a', '#23211c'],
    day: { bg: '#efe8d6', fg: '#23211c', muted: '#6f6a5c', surf: '#e4dcc6', line: '#d6cdb4', accent: '#5a7a33', on: '#f6f2e6', seal: '#a8322a' },
    night: { bg: '#1d1c18', fg: '#ece6d6', muted: '#a49d8a', surf: '#2a2822', line: '#35322a', accent: '#93b562', on: '#1d1c18', seal: '#d9574d' },
    disp: "'Shippori Mincho', 'Yu Mincho', 'Noto Serif CJK JP', Georgia, serif",
    body: "'Zen Kaku Gothic New', 'Segoe UI', Roboto, system-ui, sans-serif",
    mono: "'Zen Kaku Gothic New', 'Segoe UI', Roboto, sans-serif",
    r: 6, titleWeight: 700, titleCase: 'none', titleTrack: '0',
  },
  {
    id: 'B', name: 'Assay Lab', note: 'Spec sheet', sw: ['#fbfcfd', '#0f5fa8', '#9bd37b', '#0f1a24'],
    day: { bg: '#fbfcfd', fg: '#0f1a24', muted: '#5b6774', surf: '#eef2f5', line: '#dde3e8', accent: '#0f5fa8', on: '#ffffff' },
    night: { bg: '#0d1319', fg: '#dce6ee', muted: '#8796a3', surf: '#17212a', line: '#22303b', accent: '#5aa9ec', on: '#0d1319' },
    disp: "'IBM Plex Mono', Consolas, monospace",
    body: "'IBM Plex Sans', 'Segoe UI', Roboto, sans-serif",
    mono: "'IBM Plex Mono', Consolas, monospace",
    r: 3, titleWeight: 600, titleCase: 'upper', titleTrack: '.06em',
  },
  {
    // Liquor is night-first in Steep: its base tokens are the dark ones
    id: 'C', name: 'Liquor', note: 'Brew colours', sw: ['#16110c', '#e9a23b', '#8a3a12', '#f6ece0'],
    day: { bg: '#fff7ee', fg: '#2a1c10', muted: '#7c6650', surf: '#f6e9d9', line: '#ead8c2', accent: '#b86d10', on: '#fff7ee' },
    night: { bg: '#16110c', fg: '#f6ece0', muted: '#c2b19d', surf: '#261d15', line: '#33281e', accent: '#e9a23b', on: '#16110c' },
    disp: "'Bricolage Grotesque Variable', 'Segoe UI', Roboto, sans-serif",
    body: "'Bricolage Grotesque Variable', 'Segoe UI', Roboto, sans-serif",
    mono: "'Bricolage Grotesque Variable', 'Segoe UI', sans-serif",
    r: 18, titleWeight: 800, titleCase: 'none', titleTrack: '-.02em',
  },
  {
    id: 'D', name: 'Tea Tin', note: 'Vintage label', sw: ['#f3ede2', '#b2302b', '#fffaf1', '#1f1a14'],
    day: { bg: '#f3ede2', fg: '#1f1a14', muted: '#6b5e4e', surf: '#fffaf1', line: '#1f1a14', accent: '#b2302b', on: '#fff6e5' },
    night: { bg: '#221c16', fg: '#f2e7d4', muted: '#b5a58f', surf: '#2e2620', line: '#f2e7d4', accent: '#e0574e', on: '#221c16' },
    disp: "'Rozha One', Georgia, serif",
    body: "'Karla Variable', 'Segoe UI', Roboto, sans-serif",
    mono: "'Karla Variable', 'Segoe UI', sans-serif",
    r: 0, titleWeight: 400, titleCase: 'none', titleTrack: '0',
  },
  {
    id: 'E', name: 'Hourglass', note: 'Timer first', sw: ['#f7f7f5', '#111111', '#a3b83a', '#ececea'],
    day: { bg: '#f7f7f5', fg: '#111111', muted: '#73736f', surf: '#ececea', line: '#e0e0dd', accent: '#111111', on: '#ffffff' },
    night: { bg: '#0a0a0a', fg: '#f2f2f2', muted: '#8b8b8b', surf: '#1a1a1a', line: '#262626', accent: '#f2f2f2', on: '#0a0a0a' },
    disp: "'Outfit Variable', 'Segoe UI', Roboto, sans-serif",
    body: "'Outfit Variable', 'Segoe UI', Roboto, sans-serif",
    mono: "'Outfit Variable', 'Segoe UI', sans-serif",
    r: 20, titleWeight: 300, titleCase: 'none', titleTrack: '0',
  },
];

/** The colours the hub needs beyond a skin's own tokens (module colours, plan colours) are taken
 *  from Steep's other accents, never new ones: Assay Lab blue, Chashitsu green, Liquor amber and
 *  Tea Tin red, in their Day or Night version. */
export const STEEP_ACCENTS = {
  day: { blue: '#0f5fa8', green: '#5a7a33', amber: '#b86d10', red: '#b2302b' },
  night: { blue: '#5aa9ec', green: '#93b562', amber: '#e9a23b', red: '#e0574e' },
};
