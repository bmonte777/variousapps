// Today's Tea card: a tea that fits now, timed by ShiftClock's day (the caffeine cut-off shown on
// Today, the dinner time, the night shift) and Plan v7's tea table (section 07 › Tea rotation).
//  - on a night shift: the plan's caffeine-free craving teas for the 01:00–06:00 window;
//  - after dinner (until bed): the plan's craving teas, caffeine-free;
//  - after the caffeine cut-off: caffeine-free — your caffeine-free favourites first, then the
//    plan's, then Steep's calming herbals;
//  - before it: green tea, as the plan has it for the morning and the early shift — your
//    caffeinated favourites first.
// Without a roster the clock decides (caffeine-free from 14:00, the evening from 20:00).
// Pure code: the app and the tests run the same thing.

import { caffeineFree, TEAS, teaById } from './teas.ts';

/** Plan v7's tea rotation, matched to Steep's teas (null = not among Steep's 94). */
export const PLAN_TEAS: { en: string; pt: string; id: string | null; cat: string | null; caffeine: boolean }[] = [
  { en: 'Green tea', pt: 'Chá verde', id: null, cat: 'Green', caffeine: true },
  { en: 'Hibiscus', pt: 'Hibisco', id: 'hibiscus', cat: null, caffeine: false },
  { en: 'Ceylon cinnamon', pt: 'Canela do Ceilão', id: null, cat: null, caffeine: false },
  { en: 'Fenugreek seed', pt: 'Sementes de feno-grego', id: null, cat: null, caffeine: false },
  { en: 'Artichoke leaf', pt: 'Folha de alcachofra', id: null, cat: null, caffeine: false },
  { en: 'Nettle leaf', pt: 'Folha de urtiga', id: 'nettle', cat: null, caffeine: false },
];

/** Plan v7: hibiscus for the 01:00–06:00 window, nettle as the mild everyday caffeine-free base. */
export const NIGHT_TEAS = ['hibiscus', 'nettle'];
export const CRAVING_TEAS = ['hibiscus', 'nettle'];
/** Steep's calming caffeine-free cups, after the plan's own. */
export const CALM_TEAS = ['chamomile', 'lemonverbena', 'rooibos', 'linden', 'lemonbalm', 'honeybush', 'peppermint', 'mugicha'];
/** Plan v7's green tea, as Steep has it (Japanese, Chinese and the Azores). */
export const GREEN_TEAS = ['sencha', 'azoresgreen', 'longjing', 'genmaicha', 'jasmine', 'bancha'];

export type Why = 'night' | 'evening' | 'late' | 'day';

export interface Moment {
  now: number;
  /** ShiftClock's caffeine cut-off for today (ms), or null when Today shows none */
  cutoff: number | null;
  /** dinner time from Shifts / Plan v7's clock (ms) */
  dinner: number | null;
  /** the next main sleep (ms) */
  bed: number | null;
  /** inside a night shift right now */
  nightShift: boolean;
  favs: string[];
}

const uniq = (a: string[]) => [...new Set(a)].filter((id) => teaById(id));

export function whyNow(m: Moment): Why {
  if (m.nightShift) return 'night';
  const h = new Date(m.now).getHours();
  const beforeBed = m.bed == null || m.now < m.bed;
  if (m.dinner != null && m.now >= m.dinner && beforeBed && m.now - m.dinner < 8 * 3_600_000) return 'evening';
  if (m.dinner == null && h >= 20) return 'evening';
  if (m.cutoff != null) return m.now >= m.cutoff ? 'late' : 'day';
  return h >= 14 || h < 5 ? 'late' : 'day';
}

/** The teas that fit now, best first. */
export function suggest(m: Moment): { why: Why; ids: string[] } {
  const why = whyNow(m);
  const favFree = m.favs.filter((id) => {
    const t = teaById(id);
    return t && caffeineFree(t);
  });
  const favCaf = m.favs.filter((id) => {
    const t = teaById(id);
    return t && !caffeineFree(t);
  });
  if (why === 'night') return { why, ids: uniq([...NIGHT_TEAS, ...favFree]) };
  if (why === 'evening') return { why, ids: uniq([...CRAVING_TEAS, ...favFree, ...CALM_TEAS]) };
  if (why === 'late') return { why, ids: uniq([...favFree, ...CRAVING_TEAS, ...CALM_TEAS]) };
  return { why, ids: uniq([...favCaf, ...GREEN_TEAS]) };
}

/** Every suggestion respects the cut-off: after it (and at night) only caffeine-free teas. */
export function fitsCaffeine(why: Why, id: string): boolean {
  const t = teaById(id);
  if (!t) return false;
  return why === 'day' ? true : caffeineFree(t);
}

export const CAFFEINE_FREE_COUNT = TEAS.filter(caffeineFree).length;
