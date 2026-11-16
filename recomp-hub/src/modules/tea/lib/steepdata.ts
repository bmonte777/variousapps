// Steep's saved data: localStorage["steep"], read and written exactly as tea/web/app.js does
// (DEF spread under what is stored, the whole object written back on every change), so a value
// Steep wrote loads unchanged and round-trips byte for byte. Recomp Hub adds nothing Steep would
// not understand: `filter` (the type chip, which Steep keeps only while it is open) is stored too
// once you change it, and Steep simply carries it along.

export const STEEP_KEY = 'steep';

export interface SteepData {
  skin: string; // 'A'…'E' — Chashitsu, Assay Lab, Liquor, Tea Tin, Hourglass
  mode: 'system' | 'light' | 'dark' | string;
  cup: number;
  sound: boolean;
  notify: boolean;
  awake: boolean;
  sort: string;
  favs: string[];
  filter?: string;
  [extra: string]: unknown;
}

/** app.js DEF */
export const DEF: SteepData = { skin: 'A', mode: 'system', cup: 250, sound: true, notify: true, awake: true, sort: 'type', favs: [] };

/** `S = { ...DEF, ...JSON.parse(localStorage.getItem("steep") || "{}") }`, with app.js's try/catch. */
export function loadSteep(stored: string | null): SteepData {
  try {
    return { ...DEF, favs: [...DEF.favs], ...JSON.parse(stored || '{}') };
  } catch {
    return { ...DEF, favs: [] };
  }
}

/** `localStorage.setItem("steep", JSON.stringify(S))` */
export const steepString = (s: SteepData) => JSON.stringify(s);

/** Steep's skin letter ↔ the hub's theme id for that skin (Settings › Look › From Steep). */
export const skinTheme = (skin: string) => 'st-' + skin.toLowerCase();
export const themeSkin = (theme: string) => (/^st-[a-e]$/.test(theme) ? theme.slice(3).toUpperCase() : null);
/** Steep's display mode ↔ the hub's Day/Night setting. */
export const MODE_TO_STEEP: Record<string, string> = { auto: 'system', day: 'light', night: 'dark' };
