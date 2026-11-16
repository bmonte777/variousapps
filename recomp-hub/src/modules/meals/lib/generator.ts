// The weekly meal generator ("never boring" engine). Pure and seeded: the same inputs and seed
// always give the same week, so the tests reproduce any week the app makes.
//
// A week is 7 days × Plan v7's five slots (Breakfast, Lunch, Snack, Dinner, Late box) at the times
// Shifts (ShiftClock) gives them (plan.ts › mealDayFrom; a slot with no time that day stays empty).
//  - Every day fits today's Recomp targets: kcal within ±5 % of targets.kcal and protein at least
//    the plan's daily protein, by scaling the main dishes in ¼ steps (½× to 2×) and adding the plan's
//    own extras (an egg-white omelette, rye bread and fruit, fruit after lunch). Lunch always starts
//    with a 450 ml bowl of the soup-base (R1), as in v7.
//  - Variety: no dish twice in a week (batch leftovers and the soup aside), lunch and dinner never
//    share a protein, cuisine and cooking method rotate, the week's proteins stay spread, and what
//    you ate in the last 3 weeks is pushed back (a novelty score).
//  - Shifts: a slot inside a shift gets a dish that travels (portable, night-shift box, no-cook or a
//    batch box); the day-shift breakfast before leaving is quick or made ahead; on nights the late
//    box is the light on-shift box (≤ 200 kcal, protein-first) and the snack after the night is a
//    small plate (protein + fruit or veg, no starch); the night's lunch is the main meal (flagged).
//  - Training (Kettle): on a session day the day aims at the top of the band and the meal after
//    the session leans to carbs; rest days aim lower and lighter.
//  - Batch cooking: a batch recipe is cooked once and covers 2–3 slots (fridge: within 3 days;
//    freezer-friendly: any later day), never more portions than it makes.
//  - Your ratings and favourites count (more 4–5 ★, never 1 ★, favourites placed first).
//  - Fun: theme weeks, one 🎲 mystery meal (a dish you have never had), "new dish" badges.
//  - Locks (your picks) are always kept; rerolls change only what was rerolled.

import { BATCH_SERVES, BLOCKS, PORTION, SIDES, SOUP_ID, type Block, type M4, type Slot } from './blocks.ts';
import type { LibRecipe, Tx } from './types.ts';

export type DayKind = 'day' | 'night' | 'off' | 'switch';
export const SLOTS: Slot[] = ['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Late box'];
const MAINS: Slot[] = ['Breakfast', 'Lunch', 'Dinner'];

export interface SlotIn {
  slot: Slot;
  /** epoch ms; null = no such slot today */
  at: number | null;
  /** the time falls inside a work shift */
  onShift: boolean;
}
export interface TrainIn {
  goal: 'strength' | 'circuit' | 'intervals' | 'mobility';
  minutes: number;
  /** when the session starts (epoch ms), null if unknown */
  at: number | null;
}
export interface DayIn {
  date: string;
  kind: DayKind;
  slots: SlotIn[];
  train: TrainIn | null;
}
export interface TargetsIn {
  kcal: number;
  prot: number;
  protMeal: number;
}
export interface HistoryWeek {
  week: string;
  ids: string[];
  theme?: ThemeId | null;
}
export interface Prefs {
  ratings: Record<string, number>;
  favs: string[];
  /** dishes you have eaten in Recomp Hub ("unlocked") */
  tried: string[];
}
export interface PickRef {
  kind: 'recipe' | 'block';
  id: string;
}
export interface GenIn {
  weekStart: string;
  seed: number;
  days: DayIn[];
  targets: TargetsIn;
  recipes: LibRecipe[];
  prefs: Prefs;
  /** the weeks before this one (newest first), kept on the device */
  history: HistoryWeek[];
  theme: ThemeId | null;
  /** slot key → your pick, always kept */
  locks?: Record<string, PickRef>;
  /** slot key → a pick to keep when it still fits (the rest of the week on a reroll) */
  keep?: Record<string, PickRef>;
  /** slot key → dishes not to use there (what a reroll replaces) */
  avoid?: Record<string, string[]>;
  /** slot key or date → how many times it was rerolled (changes the draw there) */
  rerolls?: Record<string, number>;
  /** plan one mystery meal (default true) */
  mystery?: boolean;
}

export interface Dish {
  kind: 'recipe' | 'block';
  id: string;
  /** servings of the recipe (or portions of the plate) eaten here */
  servings: number;
  /** the portion against the dish's normal one (¼ steps, ½–2) */
  f: number;
  m: M4;
}
export type Flag =
  | 'onShift' // inside a shift: takes to work
  | 'nightBox' // a night-shift box on a night
  | 'early' // breakfast before leaving for a day shift: quick or made ahead
  | 'batchCook' // cook the batch here
  | 'leftover' // a portion of a batch cooked earlier
  | 'postWorkout' // the meal after a Kettle session: more carbs
  | 'mainMeal' // the night's lunch: the main meal of the day
  | 'light' // the night's late box: the only food on shift
  | 'smallPlate' // the snack after a night / before the short sleep
  | 'fav'
  | 'fresh' // a dish you have not had yet in Recomp Hub
  | 'mystery'
  | 'theme'
  | 'locked'
  | 'kept'
  | 'optional'; // the late box is skipped today (the plan: optional if not hungry)
export interface SlotOut {
  key: string;
  slot: Slot;
  at: number | null;
  onShift: boolean;
  main: Dish | null;
  soup: Dish | null;
  side: Dish | null;
  /** the plan's extras added to fit the day (egg-white omelette, rye bread and fruit, fruit after lunch) */
  extras: Dish[];
  m: M4;
  flags: Flag[];
  batch?: { id: string; n: number; of: number; cook: string };
}
export interface DayOut {
  date: string;
  kind: DayKind;
  train: TrainIn | null;
  slots: SlotOut[];
  m: M4;
  /** what the day aimed at, and the ±5 % band */
  aim: number;
  lo: number;
  hi: number;
  prot: number;
  ok: boolean;
}
export interface WeekOut {
  v: 1;
  weekStart: string;
  seed: number;
  theme: ThemeId | null;
  days: DayOut[];
  mystery: string | null;
  batches: { id: string; slots: string[] }[];
  /** what the week was made from (day kinds, shifts, targets): a change means it should be updated */
  sig: string;
}

// ---------------------------------------------------------------- themes
export type ThemeId = 'portuguese' | 'ocean' | 'world' | 'pulses' | 'omega' | 'quick' | 'spice' | 'med' | 'batch';
export interface Theme {
  id: ThemeId;
  emoji: string;
  name: Tx;
  desc: Tx;
}
export const THEMES: Theme[] = [
  { id: 'portuguese', emoji: '🇵🇹', name: { en: 'Portuguese week', pt: 'Semana portuguesa' }, desc: { en: 'Bacalhau, sardines, caldeirada: the cooking of home.', pt: 'Bacalhau, sardinhas, caldeirada: a cozinha de casa.' } },
  { id: 'ocean', emoji: '🌊', name: { en: 'Ocean week', pt: 'Semana do mar' }, desc: { en: 'Fish and seafood at most lunches and dinners.', pt: 'Peixe e marisco na maioria dos almoços e jantares.' } },
  { id: 'world', emoji: '🌍', name: { en: 'Around the world', pt: 'Volta ao mundo' }, desc: { en: 'A different cuisine at every main meal.', pt: 'Uma cozinha diferente em cada refeição principal.' } },
  { id: 'pulses', emoji: '🫘', name: { en: 'Pulse power', pt: 'Força das leguminosas' }, desc: { en: 'Beans, lentils and chickpeas take the lead.', pt: 'Feijão, lentilhas e grão à frente.' } },
  { id: 'omega', emoji: '🐟', name: { en: 'Oily-fish week', pt: 'Semana do peixe gordo' }, desc: { en: 'Sardines, mackerel and salmon for omega-3.', pt: 'Sardinha, cavala e salmão para o ómega-3.' } },
  { id: 'quick', emoji: '⚡', name: { en: 'Fast week', pt: 'Semana rápida' }, desc: { en: 'Dishes on the table in 25 minutes or less.', pt: 'Pratos na mesa em 25 minutos ou menos.' } },
  { id: 'spice', emoji: '🌶️', name: { en: 'Spice route', pt: 'Rota das especiarias' }, desc: { en: 'Curries, harissa, chilli: India, Thailand, North Africa, Mexico.', pt: 'Caris, harissa, malagueta: Índia, Tailândia, Norte de África, México.' } },
  { id: 'med', emoji: '🫒', name: { en: 'Mediterranean', pt: 'Mediterrâneo' }, desc: { en: 'Portugal, Spain, Greece, Italy, France, the Levant.', pt: 'Portugal, Espanha, Grécia, Itália, França, o Levante.' } },
  { id: 'batch', emoji: '🍲', name: { en: 'Cook once, eat twice', pt: 'Cozinhar uma vez, comer duas' }, desc: { en: 'More batch dishes: fewer evenings at the stove.', pt: 'Mais pratos em lote: menos noites ao fogão.' } },
];
export const themeById = (id: string | null | undefined) => THEMES.find((t) => t.id === id);
const SPICE_CUISINES = new Set(['indian', 'thai', 'north-african', 'middle-eastern', 'mexican', 'caribbean']);
const MED_CUISINES = new Set(['portuguese', 'spanish', 'greek', 'italian', 'french', 'turkish', 'middle-eastern', 'north-african']);

/** Does a main dish fit the week's theme? */
export function fitsTheme(c: Cand, t: ThemeId | null): boolean {
  if (!t || c.cuisine === 'plan') return false;
  switch (t) {
    case 'portuguese':
      return c.cuisine === 'portuguese';
    case 'ocean':
      return c.proteins.includes('fish') || c.proteins.includes('seafood');
    case 'world':
      return c.cuisine !== 'portuguese';
    case 'pulses':
      return c.proteins.includes('pulses');
    case 'omega':
      return c.tags.has('omega-3');
    case 'quick':
      return c.time <= 25;
    case 'spice':
      return c.tags.has('spicy') || c.tags.has('curry') || SPICE_CUISINES.has(c.cuisine);
    case 'med':
      return MED_CUISINES.has(c.cuisine);
    case 'batch':
      return c.batchable;
  }
}

/** This week's theme when you leave it on Auto: one not used in the last 3 weeks, by the week's date. */
export function autoTheme(weekStart: string, history: HistoryWeek[]): ThemeId {
  const recent = new Set(history.slice(0, 3).map((h) => h.theme).filter(Boolean));
  const free = THEMES.filter((t) => !recent.has(t.id));
  const list = free.length ? free : THEMES;
  return list[hash(weekStart) % list.length].id;
}

// ---------------------------------------------------------------- seeded randomness
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- candidates
export interface Cand {
  kind: 'recipe' | 'block';
  id: string;
  role: 'main' | 'snack' | 'late';
  pools: Set<Slot>;
  /** macros of one normal portion (recipes: servings × per serving), side included */
  m: M4;
  /** servings in one normal portion */
  base: number;
  side: Block | null;
  proteins: string[];
  protein: string;
  cuisine: string;
  method: string;
  tags: Set<string>;
  time: number;
  serves: number;
  /** travels to work: portable, night-shift box or no-cook */
  portable: boolean;
  /** fine before leaving for a day shift: 10 min or less, or made ahead */
  quick: boolean;
  batchable: boolean;
  freezes: boolean;
  /** protein plus fruit or veg, no starch (the snack after a night) */
  nostarch: boolean;
  needs?: string;
}
const METHODS = ['grill', 'oven', 'stir-fry', 'curry', 'soup', 'stew', 'salad', 'no-cook', 'one-pot'];
const NOSTARCH_RECIPES = new Set(['v7-s3']);
const add = (a: M4, b: M4, k = 1): M4 => ({ kcal: a.kcal + b.kcal * k, p: a.p + b.p * k, c: a.c + b.c * k, f: a.f + b.f * k });
const ZERO: M4 = { kcal: 0, p: 0, c: 0, f: 0 };
const scale = (m: M4, k: number): M4 => ({ kcal: m.kcal * k, p: m.p * k, c: m.c * k, f: m.f * k });

export function candidates(recipes: LibRecipe[]): Cand[] {
  const out: Cand[] = [];
  for (const r of recipes) {
    if (r.id === SOUP_ID || r.id === 'v7-s1') continue; // the soup goes before lunch; hummus is part of the plates
    const pools = new Set<Slot>();
    if (r.meal.includes('breakfast')) pools.add('Breakfast');
    if (r.meal.includes('lunch')) pools.add('Lunch');
    if (r.meal.includes('dinner')) pools.add('Dinner');
    if (r.meal.includes('snack')) pools.add('Snack');
    if (!pools.size) continue;
    const tags = new Set(r.tags);
    const base = PORTION[r.id] ?? 1;
    const side = SIDES[r.id] ? BLOCKS.find((b) => b.id === SIDES[r.id]) ?? null : null;
    const per = { kcal: r.m.kcal, p: r.m.p, c: r.m.c, f: r.m.f };
    const m = add(scale(per, base), side?.m ?? ZERO);
    const role = pools.has('Snack') && pools.size === 1 ? 'snack' : 'main';
    const serves = BATCH_SERVES[r.id] ?? r.serves;
    out.push({
      kind: 'recipe', id: r.id, role, pools, m, base, side,
      proteins: [...r.protein], protein: r.protein[0] ?? '', cuisine: r.cuisine,
      method: METHODS.find((t) => tags.has(t)) ?? 'pan', tags, time: r.time, serves,
      portable: tags.has('portable') || tags.has('night-shift') || tags.has('no-cook'),
      quick: r.time <= 10 || tags.has('no-cook') || tags.has('portable') || tags.has('night-shift'),
      batchable: role === 'main' && (tags.has('batch') || !!BATCH_SERVES[r.id] || (r.serves >= 4 && (tags.has('freezes') || tags.has('night-shift')))),
      freezes: tags.has('freezes'),
      nostarch: NOSTARCH_RECIPES.has(r.id),
    });
  }
  for (const b of BLOCKS) {
    if (b.role === 'extra' || b.role === 'side') continue;
    const tags = new Set<string>(b.tags);
    out.push({
      kind: 'block', id: b.id, role: b.role, pools: new Set(b.slots), m: { ...b.m }, base: 1, side: null,
      proteins: b.role === 'main' ? ['eggs'] : [], protein: b.role === 'main' ? 'eggs' : '', cuisine: 'plan', method: 'pan', tags,
      time: 10, serves: 1, portable: tags.has('portable') || tags.has('night-shift'), quick: tags.has('quick') || tags.has('portable'),
      batchable: false, freezes: false, nostarch: tags.has('nostarch'), needs: b.needs,
    });
  }
  return out;
}

const B = (id: string) => BLOCKS.find((b) => b.id === id)!;
/** The extras a meal can take, as the plan's menu adds them (the egg-white omelette goes with bread and fruit too). */
const EXTRAS: Record<Slot, Block[][]> = {
  Breakfast: [[], [B('x-whites')], [B('x-rye-kiwi')], [B('x-rye-orange')], [B('x-berries')], [B('x-whites'), B('x-rye-kiwi')], [B('x-whites'), B('x-rye-orange')], [B('x-whites'), B('x-berries')]],
  Lunch: [[], [B('x-orange')], [B('x-apple')]],
  Snack: [[]],
  Dinner: [[]],
  'Late box': [[]],
};
/** Dishes that already have egg whites in them (no egg-white omelette on top). */
const HAS_WHITES = new Set(['v7-r3', 'v7-r4']);
/** The plan's extras go with dishes that do not already have them (no egg whites on an egg dish, no second bread). */
export function extraFits(x: Block, c: Cand): boolean {
  if (c.kind === 'block') return false; // the plan's plates are complete as they are
  if (x.id === 'x-whites') return !HAS_WHITES.has(c.id);
  return true;
}
const SOUP_M = (recipes: LibRecipe[]): M4 => {
  const r = recipes.find((x) => x.id === SOUP_ID);
  return r ? { kcal: r.m.kcal, p: r.m.p, c: r.m.c, f: r.m.f } : ZERO;
};

/** The day's shape, as Plan v7's menu has it (share of the day's kcal per slot). */
const SHARE: Record<DayKind, Record<Slot, number>> = {
  day: { Breakfast: 0.24, Lunch: 0.31, Snack: 0.11, Dinner: 0.26, 'Late box': 0.08 },
  off: { Breakfast: 0.24, Lunch: 0.31, Snack: 0.11, Dinner: 0.26, 'Late box': 0.08 },
  night: { Breakfast: 0.22, Lunch: 0.36, Snack: 0.08, Dinner: 0.27, 'Late box': 0.07 },
  switch: { Breakfast: 0.25, Lunch: 0.33, Snack: 0.08, Dinner: 0.34, 'Late box': 0 },
};
export const FACTORS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
/** ±5 %, with a little room so the rounded numbers on screen stay inside too */
export const BAND = 0.049;
/** Protein: the full target first; a day may land down to 95 % of it when the food left that week
 *  cannot reach it, as Plan v7's own menu does (Thursday: 176 g against 185 g). */
export const PROT_MIN = 0.95;
export const NIGHT_BOX_MAX = 200;
export const SMALL_PLATE_MAX = 260;

export const slotKey = (date: string, slot: Slot) => `${date}|${slot}`;
const heavy = (t: TrainIn | null) => !!t && t.goal !== 'mobility' && t.minutes >= 15;

/** The kind of slot this is today: what the rules ask of it. */
export interface SlotRole {
  early: boolean;
  light: boolean;
  small: boolean;
  main: boolean;
  post: boolean;
}
export function slotRole(day: DayIn, s: SlotIn): SlotRole {
  const post = (() => {
    if (!heavy(day.train) || s.at == null || !MAINS.includes(s.slot)) return false;
    const end = (day.train!.at ?? -Infinity) + day.train!.minutes * 60_000;
    const after = day.slots.filter((x) => x.at != null && MAINS.includes(x.slot) && x.at >= end).sort((a, b) => a.at! - b.at!)[0];
    if (day.train!.at == null) return s.slot === 'Dinner';
    return !!after && after.slot === s.slot && after.at! - end <= 4 * 3_600_000;
  })();
  return {
    early: day.kind === 'day' && s.slot === 'Breakfast',
    light: day.kind === 'night' && s.slot === 'Late box',
    small: (day.kind === 'night' || day.kind === 'switch') && s.slot === 'Snack',
    main: day.kind === 'night' && s.slot === 'Lunch',
    post,
  };
}

/** The hard rules a dish must meet in a slot (locks aside). */
export function allowed(c: Cand, day: DayIn, s: SlotIn, role = slotRole(day, s), leftover = false): boolean {
  if (s.slot === 'Snack' && role.small) {
    // after a night: a small plate of protein and fruit or veg — the plan's snacks or late-box plates
    if (!(c.pools.has('Snack') || c.role === 'late') || !c.nostarch || c.m.kcal > SMALL_PLATE_MAX) return false;
  } else if (!c.pools.has(s.slot)) return false;
  if (s.onShift && !c.portable && !leftover) return false;
  if (role.early && !c.quick && !leftover) return false;
  if (role.light && (c.m.kcal > NIGHT_BOX_MAX || (c.m.p * 4) / c.m.kcal < 0.3)) return false;
  return true;
}

// ---------------------------------------------------------------- the week
interface Pick {
  c: Cand;
  forced: 'locked' | 'leftover' | 'kept' | null;
  batch?: { id: string; n: number; of: number; cook: string; cap: number };
  mystery?: boolean;
  alts?: Cand[];
}
interface State {
  used: Map<string, string>; // dish → slot key (no repeats)
  mains: { date: string; slot: Slot; c: Cand }[];
  blockDays: Map<string, string[]>;
  batches: Map<string, { cook: string; keys: string[]; cap: number }>;
  reserved: Map<string, { c: Cand; batch: { id: string; n: number; of: number; cook: string; cap: number } }>;
  batchCount: number;
  breakfastBatch: number;
  soup: number;
  soupBox: boolean;
  frittataSlice: boolean;
}

function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}
const floor4 = (x: number) => Math.floor(x * 4 + 1e-9) / 4;

export function generateWeek(inp: GenIn): WeekOut {
  const cands = candidates(inp.recipes);
  const byId = new Map(cands.map((c) => [c.id, c]));
  const soupM = SOUP_M(inp.recipes);
  const T = inp.targets;
  const ratings = inp.prefs.ratings;
  const favs = new Set(inp.prefs.favs);
  const tried = new Set(inp.prefs.tried);
  const weeksAgo = new Map<string, number>();
  inp.history.slice(0, 3).forEach((h, i) => h.ids.forEach((id) => { if (!weeksAgo.has(id)) weeksAgo.set(id, i + 1); }));
  const locks = inp.locks ?? {};
  const keep = inp.keep ?? {};
  const avoid = inp.avoid ?? {};
  const rerolls = inp.rerolls ?? {};
  const theme = inp.theme;
  const workDays = inp.days.filter((d) => d.kind === 'day' || d.kind === 'night').length;
  // lunches and dinners eaten at work: batch boxes are what travels best, so long-shift weeks batch more
  const shiftMains = inp.days.reduce((n, d) => n + d.slots.filter((s) => s.at != null && s.onShift && (s.slot === 'Lunch' || s.slot === 'Dinner')).length, 0);
  const batchTarget = 1 + (workDays >= 3 ? 1 : 0) + (theme === 'batch' ? 1 : 0) + Math.floor(shiftMains / 3);
  const never = (id: string) => !tried.has(id) && !weeksAgo.has(id) && !ratings[id];

  const st: State = { used: new Map(), mains: [], blockDays: new Map(), batches: new Map(), reserved: new Map(), batchCount: 0, breakfastBatch: 0, soup: 0, soupBox: false, frittataSlice: false };

  // the mystery slot: a lunch or dinner off shift, preferably a dinner on a day off (time to cook something new)
  let mystery: string | null = null;
  if (inp.mystery !== false) {
    const opts: { key: string; w: number }[] = [];
    for (const d of inp.days) for (const s of d.slots) {
      const k = slotKey(d.date, s.slot);
      if ((s.slot === 'Lunch' || s.slot === 'Dinner') && s.at != null && !s.onShift && !locks[k] && !keep[k]) opts.push({ key: k, w: (d.kind === 'off' ? 3 : 1) * (s.slot === 'Dinner' ? 2 : 1) });
    }
    if (opts.length) {
      const r = rng(hash(`${inp.seed}|mystery|${rerolls['week'] ?? 0}`))();
      const tot = opts.reduce((a, o) => a + o.w, 0);
      let x = r * tot;
      mystery = opts.find((o) => (x -= o.w) < 0)?.key ?? opts[opts.length - 1].key;
    }
  }

  // favourites first: up to two favourite mains (and a breakfast) placed before anything else
  const pre: Record<string, PickRef> = {};
  {
    const r = rng(hash(`${inp.seed}|favs|${rerolls['week'] ?? 0}`));
    // only favourites that can carry their share of the day's protein are placed up front (the rest still come often)
    const dayNeed = (T.prot * 4) / Math.max(1, T.kcal);
    const favMains = cands.filter((c) => favs.has(c.id) && c.role === 'main' && ratings[c.id] !== 1 && weeksAgo.get(c.id) !== 1 && (c.m.p * 4) / c.m.kcal >= dayNeed - 0.06);
    const order = favMains.map((c) => ({ c, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.c);
    let placedMain = 0;
    let placedBreakfast = 0;
    for (const c of order) {
      const isB = c.pools.has('Breakfast') && !c.pools.has('Lunch') && !c.pools.has('Dinner');
      if (isB ? placedBreakfast >= 1 : placedMain >= 2) continue;
      const spots: string[] = [];
      for (const d of inp.days) for (const s of d.slots) {
        const k = slotKey(d.date, s.slot);
        if (s.at == null || !MAINS.includes(s.slot) || locks[k] || keep[k] || pre[k] || k === mystery || (avoid[k] ?? []).includes(c.id)) continue;
        if (Object.values(pre).some((p) => p.id === c.id)) continue;
        if (allowed(c, d, s)) spots.push(k);
      }
      if (!spots.length) continue;
      pre[spots[Math.floor(r() * spots.length)]] = { kind: c.kind, id: c.id };
      if (isB) placedBreakfast++;
      else placedMain++;
    }
  }

  // the slots with the fewest choices (inside a shift, the breakfast before a day shift) get their
  // dishes first, spread over the week, so the dense dishes that travel are not all used up by Wednesday
  const soft = new Set<string>();
  {
    const r = rng(hash(`${inp.seed}|tight|${rerolls['week'] ?? 0}`));
    const tight: { k: string; day: DayIn; s: SlotIn; opts: Cand[] }[] = [];
    for (const d of inp.days) for (const s of d.slots) {
      const k = slotKey(d.date, s.slot);
      if (s.at == null || !MAINS.includes(s.slot) || locks[k] || keep[k] || pre[k] || k === mystery) continue;
      const role = slotRole(d, s);
      if (!(s.onShift || role.early)) continue;
      const opts = cands.filter((c) => c.role === 'main' && ratings[c.id] !== 1 && !(avoid[k] ?? []).includes(c.id) && allowed(c, d, s, role));
      tight.push({ k, day: d, s, opts });
    }
    tight.sort((a, b) => a.opts.length - b.opts.length || (a.k < b.k ? -1 : 1));
    const taken = new Set(Object.values(pre).map((p) => p.id));
    const dayNeed = (T.prot * 4) / Math.max(1, T.kcal);
    for (const t of tight) {
      const sameDay = Object.entries(pre).filter(([k]) => k.startsWith(t.day.date + '|')).map(([, p]) => byId.get(p.id)!);
      const ranked = t.opts
        .filter((c) => !taken.has(c.id) && !sameDay.some((x) => x.protein && x.protein === c.protein && t.s.slot !== 'Breakfast'))
        .map((c) => {
          const d = (c.m.p * 4) / c.m.kcal;
          const rating = ratings[c.id] ?? 0;
          const ago = weeksAgo.get(c.id);
          let w = Math.exp(-8 * Math.max(0, dayNeed - 0.03 - d)) * (rating === 5 ? 2.2 : rating === 4 ? 1.6 : rating === 2 ? 0.4 : 1) * (ago === 1 ? 0.3 : ago === 2 ? 0.65 : 1);
          if (favs.has(c.id)) w *= 1.5;
          if (fitsTheme(c, theme) && t.s.slot !== 'Breakfast') w *= 1.6;
          return { c, w };
        })
        .sort((a, b) => b.w - a.w || (a.c.id < b.c.id ? -1 : 1))
        .slice(0, 3);
      if (!ranked.length) continue;
      const tot = ranked.reduce((a, x) => a + x.w, 0);
      let x = r() * tot;
      const c = ranked.find((y) => (x -= y.w) < 0)?.c ?? ranked[0].c;
      pre[t.k] = { kind: c.kind, id: c.id };
      soft.add(t.k);
      taken.add(c.id);
    }
  }

  const outDays: DayOut[] = [];
  for (const day of inp.days) {
    const res = planDay(day);
    outDays.push(res);
  }

  function score(c: Cand, day: DayIn, s: SlotIn, role: SlotRole, dayPicks: Map<Slot, Pick>, need: number, strict: number): number {
    const k = slotKey(day.date, s.slot);
    const rating = ratings[c.id] ?? 0;
    if (rating === 1) return 0;
    if ((avoid[k] ?? []).includes(c.id)) return 0;
    if (c.role === 'main' && st.used.has(c.id) && !(strict >= 7 && lateBatch(c, day, s))) return 0;
    if ([...dayPicks.values()].some((p) => p.c.id === c.id)) return 0;
    if (!allowed(c, day, s, role)) return 0;
    if (c.needs === SOUP_ID && (st.soupBox || st.soup >= 7)) return 0; // the 8th bowl of the week's soup, once
    if (c.needs === 'v7-r4') {
      const fb = st.batches.get('v7-r4');
      if (!fb || st.frittataSlice || daysBetween(fb.cook, day.date) < 0 || daysBetween(fb.cook, day.date) > 3) return 0;
    }
    let w = 1;
    w *= rating === 5 ? 2.2 : rating === 4 ? 1.6 : rating === 2 ? 0.4 : 1;
    if (favs.has(c.id)) w *= 1.8;
    if (c.role === 'main') {
      const ago = weeksAgo.get(c.id);
      let nov = ago === 1 ? 0.3 : ago === 2 ? 0.65 : ago === 3 ? 0.9 : 1.25;
      if (favs.has(c.id)) nov = 1 - (1 - nov) / 2;
      if (!tried.has(c.id) && !ratings[c.id] && c.kind === 'recipe') nov *= 1.15;
      w *= nov;
      if (fitsTheme(c, theme) && s.slot !== 'Breakfast') w *= 2.6;
      // within the day: lunch and dinner never share a protein; cuisine and method differ
      for (const [ps, p] of dayPicks) {
        if (p.c.role !== 'main' || p.c.id === c.id) continue;
        const pair = (s.slot === 'Lunch' && ps === 'Dinner') || (s.slot === 'Dinner' && ps === 'Lunch');
        // (only a day that cannot fit any other way, on its last tries, may repeat a protein)
        if (pair && p.c.protein && p.c.protein === c.protein) {
          if (strict < 7) return 0;
          w *= 0.2;
        }
        if (c.cuisine !== 'plan' && p.c.cuisine === c.cuisine) w *= pair ? 0.3 : 0.6;
        if (p.c.method === c.method && c.method !== 'pan') w *= 0.5;
      }
      // across the week: spread the proteins and cuisines
      const lunchDinner = st.mains.filter((x) => x.slot !== 'Breakfast');
      if (s.slot !== 'Breakfast') {
        const n = lunchDinner.filter((x) => x.c.protein === c.protein).length;
        w *= n <= 1 ? 1 : Math.pow(0.72, n - 1);
        const fish = lunchDinner.filter((x) => x.c.protein === 'fish' || x.c.protein === 'seafood').length;
        if ((c.protein === 'fish' || c.protein === 'seafood') && fish < 3) w *= 1.3;
        if (c.cuisine !== 'plan') {
          const nc = lunchDinner.filter((x) => x.c.cuisine === c.cuisine).length;
          const themed = theme && theme !== 'world' && fitsTheme(c, theme);
          w *= theme === 'world' ? (nc ? 0.08 : 1.2) : themed ? 1 : nc === 0 ? 1.15 : nc === 1 ? 0.9 : nc === 2 ? 0.45 : 0.12;
        }
        const prev = st.mains.filter((x) => x.slot === s.slot && daysBetween(x.date, day.date) === 1)[0];
        if (prev && prev.c.protein === c.protein) w *= 0.6;
        if (prev && prev.c.method === c.method && c.method !== 'pan') w *= 0.75;
      } else {
        const prev = st.mains.filter((x) => x.slot === 'Breakfast' && daysBetween(x.date, day.date) === 1)[0];
        if (prev && prev.c.protein === c.protein) w *= 0.8;
      }
      // how protein-dense the rest of the day needs to be
      const d = (c.m.p * 4) / Math.max(1, c.m.kcal);
      // (each try that fell short on protein asks a little more of every dish)
      const floor = need - 0.03 + 0.03 * strict;
      if (d < floor) w *= Math.exp(-(8 + 4 * strict) * (floor - d));
      // training: carbs after the session, lighter dinner on rest days
      const cs = (c.m.c * 4) / Math.max(1, c.m.kcal);
      if (role.post) w *= Math.max(0.3, 1 + 1.4 * (cs - 0.3));
      else if (!heavy(day.train) && s.slot === 'Dinner') w *= Math.max(0.4, 1 - 0.8 * (cs - 0.3));
      if (s.onShift && c.tags.has('night-shift') && day.kind === 'night') w *= 1.6;
      // cooking time: quick on work days, the longer and batch dishes on days off
      if (day.kind !== 'off' && !s.onShift && c.time > 35) w *= 0.7;
      if (c.batchable && st.batchCount < batchTarget && !s.onShift && s.slot !== 'Breakfast') w *= day.kind === 'off' ? 1.4 : 1;
      // weeks with meals at work: cook a batch at home that travels to those shifts
      if (c.batchable && shiftMains >= 2 && st.batchCount < batchTarget && !s.onShift && s.slot !== 'Breakfast' && d >= need - 0.05) w *= 1.8;
    } else {
      // snacks and late boxes: not on two days running, at most twice a week
      const ds = st.blockDays.get(c.id) ?? [];
      if (ds.includes(day.date) || ds.length >= 3 || (ds.length >= 2 && strict < 7)) return 0;
      if (ds.some((x) => Math.abs(daysBetween(x, day.date)) <= 1)) w *= 0.05;
      if (ds.length) w *= 0.5;
      const d = (c.m.p * 4) / Math.max(1, c.m.kcal);
      const floor = need - 0.05 + 0.04 * strict;
      if (d < floor) w *= Math.exp(-(6 + 4 * strict) * (floor - d));
      if (role.light && c.tags.has('night-shift')) w *= 1.3;
    }
    return w;
  }

  function draw(list: { c: Cand; w: number }[], r: () => number, top = 6): Cand | null {
    const ok = list.filter((x) => x.w > 0).sort((a, b) => b.w - a.w || (a.c.id < b.c.id ? -1 : 1)).slice(0, top);
    if (!ok.length) return null;
    const ws = ok.map((x) => Math.pow(x.w, 1.5));
    let t = r() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ok.length; i++) if ((t -= ws[i]) < 0) return ok[i].c;
    return ok[ok.length - 1].c;
  }

  function planDay(day: DayIn): DayOut {
    const T_ = T.kcal;
    const bias = heavy(day.train) ? 0.025 : -0.02;
    const live = day.slots.filter((s) => s.at != null);
    let best: { fit: Fit; picks: Map<Slot, Pick>; tentative: Map<string, { c: Cand; batch: { id: string; n: number; of: number; cook: string; cap: number } }> } | null = null;
    const bannedPerSlot = new Map<Slot, Set<string>>();
    let strict = 0;
    let release = false;
    for (let attempt = 0; attempt < 12; attempt++) {
      // a day that cannot fit around its batch leftovers lets them go (the batch just makes fewer portions)
      if (attempt >= 4 && best && !best.fit.full) release = true;
      const picks = new Map<Slot, Pick>();
      const tentative = new Map<string, { c: Cand; batch: { id: string; n: number; of: number; cook: string; cap: number } }>();
      let restKcal = T_ * (1 + bias);
      let restP = T.prot;
      if (live.some((s) => s.slot === 'Lunch')) {
        restKcal -= soupM.kcal;
        restP -= soupM.p;
      }
      // forced picks first (locks, batch leftovers, kept dishes), then snacks and boxes, then the mains (on-shift first)
      const order = [...live].sort((a, b) => rank(day, a) - rank(day, b));
      for (const s of order) {
        const k = slotKey(day.date, s.slot);
        const role = slotRole(day, s);
        const r = rng(hash(`${inp.seed}|${k}|${rerolls[k] ?? 0}|${rerolls[day.date] ?? 0}|${attempt}`));
        let pick: Pick | null = null;
        const lk = locks[k];
        if (lk && byId.get(lk.id)) pick = { c: byId.get(lk.id)!, forced: 'locked' };
        else if (st.reserved.has(k) && !release) {
          const rv = st.reserved.get(k)!;
          pick = { c: rv.c, forced: 'leftover', batch: rv.batch };
        } else {
          const kp = keep[k] ?? pre[k];
          const kc = kp ? byId.get(kp.id) : undefined;
          if (kc && !(bannedPerSlot.get(s.slot)?.has(kc.id)) && score(kc, day, s, role, picks, 0, 0) > 0) pick = { c: kc, forced: keep[k] ? 'kept' : null };
          if (pick && !keep[k] && attempt > 0 && strict > 0) pick = null; // a dish placed up front makes way when the day needs more protein
        }
        if (!pick) {
          const need = Math.max(0.1, Math.min(0.6, (restP * 4) / Math.max(150, restKcal)));
          const banned = bannedPerSlot.get(s.slot) ?? new Set();
          let pool = cands.filter((c) => !banned.has(c.id));
          let isMystery = false;
          if (k === mystery) {
            const fresh = pool.filter((c) => c.kind === 'recipe' && c.role === 'main' && never(c.id));
            if (fresh.some((c) => score(c, day, s, role, picks, need, strict) > 0)) {
              pool = fresh;
              isMystery = true;
            }
          }
          const scored = pool.map((c) => ({ c, w: score(c, day, s, role, picks, need, strict) }));
          // the last tries take the densest dish that still meets every rule
          let c = strict >= 4 && MAINS.includes(s.slot) ? scored.filter((x) => x.w > 0).sort((a, b) => b.c.m.p / b.c.m.kcal - a.c.m.p / a.c.m.kcal || b.w - a.w)[Math.min(attempt % 2, 1)]?.c ?? draw(scored, r) : draw(scored, r);
          if (!c && banned.size) {
            // the dishes set aside on earlier tries come back before anything repeats
            c = draw(cands.map((x) => ({ c: x, w: score(x, day, s, role, picks, need, strict) })), r);
          }
          if (!c) {
            // nothing new fits: allow a dish from earlier this week (never twice the same day), keeping the hard rules
            const relaxed = cands.filter((x) => allowed(x, day, s, role) && ratings[x.id] !== 1 && ![...picks.values()].some((p) => p.c.id === x.id) && !(avoid[k] ?? []).includes(x.id));
            c = draw(relaxed.map((x) => ({ c: x, w: 1 })), r, 99);
          }
          if (!c) continue;
          pick = { c, forced: null, mystery: isMystery };
          if (c.role === 'main' && st.used.has(c.id)) {
            const cap = lateBatch(c, day, s);
            const b = st.batches.get(c.id);
            const n = (b?.keys.length ?? 1) + 1;
            if (cap) pick.batch = { id: c.id, n, of: n, cook: b?.cook ?? st.used.get(c.id)!.split('|')[0], cap };
          }
          if (c.role !== 'main') {
            const ok2 = scored.filter((x) => x.w > 0 && x.c.id !== c!.id);
            const alts = ok2.sort((a, b) => b.w - a.w).slice(0, 2).map((x) => x.c);
            for (const dense of ok2.sort((a, b) => b.c.m.p / b.c.m.kcal - a.c.m.p / a.c.m.kcal).slice(0, strict >= 4 ? 2 : 1).map((x) => x.c)) if (!alts.includes(dense)) alts.push(dense);
            pick.alts = alts;
          }
        }
        if (pick.forced !== 'leftover' && !pick.mystery && !pick.batch) planBatch(pick, day, s, tentative);
        picks.set(s.slot, pick);
        restKcal -= pick.c.m.kcal;
        restP -= pick.c.m.p;
      }
      const fit = fitDay(day, picks, bias);
      if (!best || better(fit, best.fit)) best = { fit, picks, tentative };
      if (fit.full) break;
      // not met: try again with a denser (or lighter) dish where the fit was weakest
      // too many kcal for the protein is a density problem too
      const dense = fit.short === 'prot' || (fit.short === 'kcal-high' && fit.protShort);
      if (dense) strict++;
      const free = [...picks.entries()].filter(([, p]) => !p.forced && p.c.role === 'main');
      if (dense) {
        // the snack and the box can carry more protein too
        for (const [sl, p] of picks) if (!p.forced && p.c.role !== 'main' && attempt % 2 === 1) {
          const set = bannedPerSlot.get(sl) ?? new Set<string>();
          set.add(p.c.id);
          bannedPerSlot.set(sl, set);
        }
      }
      if (!free.length) {
        if (attempt < 11 && dense && !fit.ok) continue;
        break;
      }
      const weakest = fit.short === 'kcal-high' && !dense
        ? free.sort((a, b) => b[1].c.m.kcal - a[1].c.m.kcal)[0]
        : fit.short === 'kcal-low'
          ? free.sort((a, b) => a[1].c.m.kcal - b[1].c.m.kcal)[0]
          : free.sort((a, b) => a[1].c.m.p / a[1].c.m.kcal - b[1].c.m.p / b[1].c.m.kcal)[0];
      const set = bannedPerSlot.get(weakest[0]) ?? new Set<string>();
      set.add(weakest[1].c.id);
      bannedPerSlot.set(weakest[0], set);
    }
    const { fit, picks, tentative } = best!;
    // commit: leftovers this day did not use are given back
    for (const s2 of day.slots) {
      const k2 = slotKey(day.date, s2.slot);
      if (st.reserved.has(k2) && picks.get(s2.slot)?.forced !== 'leftover') st.reserved.delete(k2);
    }
    for (const [k2, v] of tentative) {
      // keep only the portions the batch actually needs (a pick replaced on a later attempt drops its plan)
      const cookPick = [...picks.values()].find((p) => p.batch && p.batch.n === 1 && p.c.id === v.c.id);
      if (cookPick) st.reserved.set(k2, v);
    }
    for (const [slot, p] of picks) {
      const k = slotKey(day.date, slot);
      if (p.c.role === 'main' && p.batch && p.batch.n >= 2 && p.forced !== 'leftover') {
        // a late batch: the earlier meal is now where the batch is cooked (or the batch makes one portion more)
        const k0 = st.used.get(p.c.id)!;
        const prev = st.batches.get(p.c.id);
        if (!prev) {
          const first = outDays.find((x) => x.date === p.batch!.cook)?.slots.find((x) => x.key === k0);
          if (first) {
            first.batch = { id: p.c.id, n: 1, of: 2, cook: p.batch.cook };
            first.flags = [...first.flags, 'batchCook'];
          }
        }
        st.batches.set(p.c.id, { cook: p.batch.cook, keys: [...(prev?.keys ?? [k0]), k], cap: p.batch.cap });
        st.mains.push({ date: day.date, slot, c: p.c });
        if (slot === 'Lunch') st.soup++;
        continue;
      }
      if (p.c.role === 'main') {
        if (!p.batch || p.batch.n === 1) st.used.set(p.c.id, k);
        st.mains.push({ date: day.date, slot, c: p.c });
        if (p.batch && p.batch.n === 1) {
          const keys = [k, ...[...st.reserved.entries()].filter(([, v]) => v.batch.id === p.c.id && v.batch.cook === day.date).map(([kk]) => kk)];
          st.batches.set(p.c.id, { cook: day.date, keys, cap: p.batch.cap });
          if (slot === 'Breakfast') st.breakfastBatch++;
          else st.batchCount++;
        }
      } else {
        const c = fit.plates.has(slot) ? fit.plates.get(slot) : p.c;
        if (c) {
          st.blockDays.set(c.id, [...(st.blockDays.get(c.id) ?? []), day.date]);
          if (c.needs === 'v7-r4') st.frittataSlice = true;
          if (c.needs === SOUP_ID) {
            st.soup++;
            st.soupBox = true;
          }
        }
      }
      if (slot === 'Lunch') st.soup++;
    }
    return fit.out(day);
  }

  /**
   * The last resort of a day that cannot fit otherwise: a dish cooked 1–3 days earlier becomes a batch
   * (cook once, eat twice), when it makes enough portions. Returns the portion cap, or 0.
   */
  function lateBatch(c: Cand, day: DayIn, s: SlotIn): number {
    const k0 = st.used.get(c.id);
    if (!k0 || c.serves < 2 || c.kind !== 'recipe') return 0;
    const [d0, s0] = k0.split('|') as [string, Slot];
    const gap = daysBetween(d0, day.date);
    if (gap < 1 || (!c.freezes && gap > 3) || (s0 === 'Breakfast') !== (s.slot === 'Breakfast')) return 0;
    // the portions already eaten (a batch still waiting for a reserved portion is left alone)
    const b = st.batches.get(c.id);
    if (b && (b.keys.length >= 3 || [...st.reserved.values()].some((v) => v.batch.id === c.id))) return 0;
    const keys = b ? b.keys : [k0];
    let eaten = 0;
    for (const k of keys) {
      const x = outDays.find((d) => d.date === k.split('|')[0])?.slots.find((y) => y.key === k);
      if (!x?.main || x.main.id !== c.id) return 0;
      if (outDays.some((d) => d.date === day.date) || keys.some((kk) => kk.startsWith(day.date))) return 0;
      eaten += x.main.servings;
    }
    const cap = floor4(Math.min(2, (c.serves - eaten) / c.base));
    return cap >= 0.5 ? cap : 0;
  }

  /** A batch dish: cook it here and keep 1–2 portions for later slots (kept leftovers first). */
  function planBatch(pick: Pick, day: DayIn, s: SlotIn, tentative: Map<string, { c: Cand; batch: { id: string; n: number; of: number; cook: string; cap: number } }>) {
    const c = pick.c;
    if (!c.batchable || !MAINS.includes(s.slot)) return;
    const isB = s.slot === 'Breakfast';
    if (isB ? st.breakfastBatch >= 2 : st.batchCount >= batchTarget) return;
    const want = isB ? (c.serves >= 3 ? 2 : 1) : c.serves >= 6 || theme === 'batch' || (c.serves >= 4 && shiftMains >= 2) ? 2 : 1;
    const opts: { k: string; date: string; pref: number }[] = [];
    for (const d2 of inp.days) {
      const gap = daysBetween(day.date, d2.date);
      if (gap < 1 || (!c.freezes && gap > 3)) continue;
      for (const s2 of d2.slots) {
        const k2 = slotKey(d2.date, s2.slot);
        if (s2.at == null || !c.pools.has(s2.slot) || (isB ? s2.slot !== 'Breakfast' : s2.slot === 'Breakfast')) continue;
        const keptHere = (keep[k2] ?? pre[k2])?.id === c.id;
        // (a slot only given its dish by the spread above can take a batch box instead)
        if ((keep[k2] || (pre[k2] && !soft.has(k2))) && !keptHere) continue;
        if (locks[k2] || st.reserved.has(k2) || tentative.has(k2) || k2 === mystery || (avoid[k2] ?? []).includes(c.id)) continue;
        if (!allowed(c, d2, s2, slotRole(d2, s2), true)) continue;
        // at most one leftover a day among lunch and dinner, so the other meal is fresh
        if (!isB && [...st.reserved.keys(), ...tentative.keys()].some((x) => x.startsWith(d2.date + '|') && !x.endsWith('|Breakfast'))) continue;
        // a leftover is welcome on a work day, and most of all inside a shift
        // (not the very next day if it can wait: the same dish two days running is the boring kind of batch)
        opts.push({ k: k2, date: d2.date, pref: (keptHere ? 100 : 0) + (s2.onShift ? 10 : 0) + (d2.kind !== 'off' ? 5 : 0) + (gap === 2 ? 2 : gap === 1 ? -2 : -gap / 2) + (s2.slot !== s.slot ? 1 : 0) });
      }
    }
    opts.sort((a, b) => b.pref - a.pref || (a.k < b.k ? -1 : 1));
    const spots: string[] = [];
    for (const o of opts) {
      if (spots.length >= want) break;
      if (spots.some((x) => x.startsWith(o.date))) continue;
      spots.push(o.k);
    }
    if (!spots.length) return;
    const of = spots.length + 1;
    const fixed = c.id === 'v7-r4' ? 1 : 0; // a frittata slice may go in a late box
    const cap = Math.max(0.5, Math.min(2, floor4((c.serves - fixed) / (of * c.base))));
    pick.batch = { id: c.id, n: 1, of, cook: day.date, cap };
    spots.forEach((k2, i) => tentative.set(k2, { c, batch: { id: c.id, n: i + 2, of, cook: day.date, cap } }));
  }

  function rank(day: DayIn, s: SlotIn): number {
    const k = slotKey(day.date, s.slot);
    if (locks[k]) return 0;
    if (st.reserved.has(k)) return 1;
    if (keep[k] || pre[k]) return 2;
    if (s.slot === 'Snack' || s.slot === 'Late box') return 3;
    return s.onShift ? 4 : 5 + MAINS.indexOf(s.slot);
  }

  interface Fit {
    ok: boolean;
    /** protein at the full target (not just within 95 %) */
    full: boolean;
    cost: number;
    viol: number;
    short: 'prot' | 'kcal-high' | 'kcal-low' | null;
    /** the closest combination still lacked protein */
    protShort: boolean;
    /** the snack and box the fit settled on (an alternative may have replaced the draw; null = skipped) */
    plates: Map<Slot, Cand | null>;
    out: (day: DayIn) => DayOut;
  }
  function better(a: Fit, b: Fit) {
    if (a.full !== b.full) return a.full;
    if (a.ok !== b.ok) return a.ok;
    return a.ok ? a.cost < b.cost : a.viol < b.viol;
  }

  function fitDay(day: DayIn, picks: Map<Slot, Pick>, bias: number): Fit {
    const Tk = T.kcal;
    const live = day.slots.filter((s) => s.at != null && picks.has(s.slot));
    const share = SHARE[day.kind];
    const shareSum = live.reduce((a, s) => a + share[s.slot], 0) || 1;
    const mains = live.filter((s) => picks.get(s.slot)!.c.role === 'main');
    const others = live.filter((s) => picks.get(s.slot)!.c.role !== 'main');
    const hasLunch = live.some((s) => s.slot === 'Lunch');
    const factorsOf = (s: SlotIn) => {
      const p = picks.get(s.slot)!;
      const cap = p.batch ? p.batch.cap : 2;
      return FACTORS.filter((f) => f <= cap + 1e-9);
    };
    const fsets = mains.map(factorsOf);
    const extraSets = mains.map((s) => EXTRAS[s.slot].filter((xs) => xs.every((x) => extraFits(x, picks.get(s.slot)!.c) && !(slotRole(day, s).early && !x.tags.includes('quick') && !x.tags.includes('portable')))));
    const altSets: (Cand | null)[][] = others.map((s) => {
      const p = picks.get(s.slot)!;
      const list: (Cand | null)[] = [p.c, ...(p.forced ? [] : p.alts ?? [])];
      if (s.slot === 'Late box' && (day.kind === 'day' || day.kind === 'off') && !p.forced) list.push(null);
      return list;
    });

    type Best = { cost: number; fs: number[]; ex: Block[][]; alt: (Cand | null)[] };
    type Any = Best & { viol: number; short: Fit['short']; protShort: boolean };
    let bestFull = null as Best | null;
    let bestOk = null as Best | null;
    let bestAny = null as Any | null;

    const evalCombo = (fs: number[], ex: Block[][], alt: (Cand | null)[], altIdx: number) => {
      let K = hasLunch ? soupM.kcal : 0;
      let P = hasLunch ? soupM.p : 0;
      const slotK: number[] = [];
      let portion = 0;
      let mealShort = 0;
      for (let i = 0; i < mains.length; i++) {
        const c = picks.get(mains[i].slot)!.c;
        const sideK = c.side ? c.side.m.kcal : 0;
        const sideP = c.side ? c.side.m.p : 0;
        let exK = 0;
        let exP = 0;
        for (const x of ex[i]) {
          exK += x.m.kcal;
          exP += x.m.p;
        }
        const kk = (c.m.kcal - sideK) * fs[i] + sideK + exK + (mains[i].slot === 'Lunch' ? soupM.kcal : 0);
        const pp = (c.m.p - sideP) * fs[i] + sideP + exP;
        K += kk - (mains[i].slot === 'Lunch' ? soupM.kcal : 0);
        P += pp;
        slotK.push(kk);
        portion += Math.abs(fs[i] - 1);
        mealShort += Math.max(0, 0.7 * T.protMeal - pp - (mains[i].slot === 'Lunch' ? soupM.p : 0)) / Math.max(1, T.protMeal);
      }
      for (let j = 0; j < others.length; j++) {
        const a = alt[j];
        K += a ? a.m.kcal : 0;
        P += a ? a.m.p : 0;
        slotK.push(a ? a.m.kcal : 0);
        if (!a) altIdx += 4; // skipping the late box only when nothing else fits
      }
      const lo = Tk * (1 - BAND);
      const hi = Tk * (1 + BAND);
      const viol = Math.max(0, lo - K) / Tk + Math.max(0, K - hi) / Tk + Math.max(0, PROT_MIN * T.prot - P) / T.prot * 1.5;
      const kc = K / Tk - (1 + bias);
      let cost = 400 * kc * kc + 0.12 * portion + 0.6 * mealShort;
      cost += Math.max(0, P - 1.3 * T.prot) / T.prot * 3;
      const all = [...mains, ...others];
      for (let i = 0; i < all.length; i++) {
        const want = share[all[i].slot] / shareSum;
        cost += 40 * Math.pow(slotK[i] / K - want, 2);
      }
      cost += 0.08 * altIdx;
      for (const e of ex) cost += 0.04 * e.length;
      if (viol === 0) {
        if (P >= T.prot) {
          if (!bestFull || cost < bestFull.cost) bestFull = { cost, fs: [...fs], ex: [...ex], alt: [...alt] };
        } else {
          cost += ((T.prot - P) / T.prot) * 20;
          if (!bestOk || cost < bestOk.cost) bestOk = { cost, fs: [...fs], ex: [...ex], alt: [...alt] };
        }
      } else if (!bestAny || viol < bestAny.viol || (viol === bestAny.viol && cost < bestAny.cost)) {
        const short: Fit['short'] = P < PROT_MIN * T.prot && K <= hi ? 'prot' : K > hi ? 'kcal-high' : 'kcal-low';
        bestAny = { viol, cost, fs: [...fs], ex: [...ex], alt: [...alt], short, protShort: P < T.prot };
      }
    };

    const walkFactors = (ex: Block[][], alt: (Cand | null)[], altIdx: number) => {
      const fs = new Array(mains.length).fill(1);
      const rec = (i: number) => {
        if (i === mains.length) return evalCombo(fs, ex, alt, altIdx);
        for (const f of fsets[i]) {
          fs[i] = f;
          rec(i + 1);
        }
      };
      rec(0);
    };
    const walkExtras = (alt: (Cand | null)[], altIdx: number) => {
      const ex: Block[][] = new Array(mains.length).fill([]);
      const rec = (i: number) => {
        if (i === mains.length) return walkFactors(ex, alt, altIdx);
        for (const e of extraSets[i]) {
          ex[i] = e;
          rec(i + 1);
        }
      };
      rec(0);
    };
    // stage 1: the snack and box as drawn; stage 2: their alternatives too
    walkExtras(altSets.map((a) => a[0]), 0);
    if (!bestFull && altSets.some((a) => a.length > 1)) {
      const alt: (Cand | null)[] = altSets.map((a) => a[0]);
      const rec = (j: number, idx: number) => {
        if (j === altSets.length) return idx ? walkExtras(alt, idx) : undefined;
        for (let q = 0; q < altSets[j].length; q++) {
          const a = altSets[j][q];
          // the snack and the box are never the same plate
          if (a && alt.slice(0, j).some((x) => x && x.id === a.id)) continue;
          alt[j] = a;
          rec(j + 1, idx + q);
        }
      };
      rec(0, 0);
    }
    const good = bestFull ?? bestOk;
    const chosen = (good ?? bestAny)!;
    const ok = !!good;
    const full = !!bestFull;
    // a day within 95 % still tries again for the full target
    const short = full ? null : good ? 'prot' : bestAny?.short ?? null;
    const cost = good ? good.cost : Infinity;
    const viol = good ? 0 : bestAny!.viol;

    return {
      ok,
      full,
      cost,
      viol,
      short,
      protShort: !full && (good ? true : !!bestAny?.protShort),
      plates: new Map(others.map((o, i) => [o.slot, chosen.alt[i] ?? null])),
      out: (d: DayIn): DayOut => {
        const slots: SlotOut[] = [];
        let tot = { ...ZERO };
        for (const s of d.slots) {
          const k = slotKey(d.date, s.slot);
          const role = slotRole(d, s);
          const base: SlotOut = { key: k, slot: s.slot, at: s.at, onShift: s.onShift, main: null, soup: null, side: null, extras: [], m: { ...ZERO }, flags: [] };
          const p = picks.get(s.slot);
          if (s.at == null || !p) {
            slots.push(base);
            continue;
          }
          let c = p.c;
          let f = 1;
          let ex: Block[] = [];
          const mi = mains.findIndex((x) => x.slot === s.slot);
          if (mi >= 0) {
            f = chosen.fs[mi];
            ex = chosen.ex[mi];
          } else {
            const oi = others.findIndex((x) => x.slot === s.slot);
            const a = chosen.alt[oi];
            if (a === null) {
              base.flags = ['optional'];
              slots.push(base);
              continue;
            }
            c = a ?? c;
          }
          const sideM = c.side?.m ?? ZERO;
          const mainM = c.role === 'main' ? scale({ kcal: c.m.kcal - sideM.kcal, p: c.m.p - sideM.p, c: c.m.c - sideM.c, f: c.m.f - sideM.f }, f) : { ...c.m };
          base.main = { kind: c.kind, id: c.id, servings: round4(c.base * f), f, m: mainM };
          let m = { ...mainM };
          if (c.side) {
            base.side = { kind: 'block', id: c.side.id, servings: 1, f: 1, m: { ...c.side.m } };
            m = add(m, c.side.m);
          }
          for (const x of ex) {
            base.extras.push({ kind: 'block', id: x.id, servings: 1, f: 1, m: { ...x.m } });
            m = add(m, x.m);
          }
          if (s.slot === 'Lunch') {
            base.soup = { kind: 'recipe', id: SOUP_ID, servings: 1, f: 1, m: { ...soupM } };
            m = add(m, soupM);
          }
          base.m = m;
          tot = add(tot, m);
          const fl: Flag[] = [];
          if (p.forced === 'locked') fl.push('locked');
          if (p.forced === 'kept') fl.push('kept');
          if (s.onShift) fl.push('onShift');
          if (s.onShift && d.kind === 'night' && c.tags.has('night-shift')) fl.push('nightBox');
          if (role.early) fl.push('early');
          if (role.post) fl.push('postWorkout');
          if (role.main) fl.push('mainMeal');
          if (role.light) fl.push('light');
          if (role.small) fl.push('smallPlate');
          if (favs.has(c.id)) fl.push('fav');
          if (c.kind === 'recipe' && c.role === 'main' && !tried.has(c.id)) fl.push('fresh');
          if (p.mystery) fl.push('mystery');
          if (c.role === 'main' && fitsTheme(c, theme) && s.slot !== 'Breakfast') fl.push('theme');
          if (p.batch) {
            fl.push(p.batch.n === 1 ? 'batchCook' : 'leftover');
            base.batch = { id: p.batch.id, n: p.batch.n, of: p.batch.of, cook: p.batch.cook };
          }
          base.flags = fl;
          slots.push(base);
        }
        return { date: d.date, kind: d.kind, train: d.train, slots, m: tot, aim: Math.round(Tk * (1 + bias)), lo: Math.round(Tk * (1 - BAND)), hi: Math.round(Tk * (1 + BAND)), prot: T.prot, ok };
      },
    };
  }

  // batches as they ended up (a leftover whose cook slot was later replaced is dropped above)
  const batches: { id: string; slots: string[] }[] = [];
  for (const d of outDays) for (const s of d.slots) {
    if (!s.batch) continue;
    const b = batches.find((x) => x.id === s.batch!.id && x.slots[0].startsWith(s.batch!.cook));
    if (b) b.slots.push(s.key);
    else batches.push({ id: s.batch.id, slots: [s.key] });
  }
  // a batch left with one slot is just a meal
  for (const b of batches.filter((x) => x.slots.length < 2)) {
    for (const d of outDays) for (const s of d.slots) if (s.batch && s.batch.id === b.id && b.slots.includes(s.key)) {
      delete s.batch;
      s.flags = s.flags.filter((f) => f !== 'batchCook' && f !== 'leftover');
    }
  }
  const realBatches = batches.filter((x) => x.slots.length >= 2);
  for (const b of realBatches) {
    let n = 0;
    for (const d of outDays) for (const s of d.slots) if (s.batch && s.batch.id === b.id && b.slots.includes(s.key)) {
      s.batch.n = ++n;
      s.batch.of = b.slots.length;
    }
  }
  const mysteryOut = outDays.flatMap((d) => d.slots).find((s) => s.flags.includes('mystery'))?.key ?? null;
  return { v: 1, weekStart: inp.weekStart, seed: inp.seed, theme, days: outDays, mystery: mysteryOut, batches: realBatches, sig: signature(inp.days, T) };
}

const round4 = (x: number) => Math.round(x * 4) / 4;

/** What a week is made from: day kinds, which slots exist and which are on shift, sessions, the targets. */
export function signature(days: DayIn[], t: TargetsIn): string {
  const d = days.map((x) => `${x.date}:${x.kind}:${x.slots.map((s) => (s.at == null ? '-' : s.onShift ? 'S' : 'o')).join('')}:${heavy(x.train) ? 'T' : ''}`).join(',');
  return `${d}|${Math.round(t.kcal / 50) * 50}|${Math.round(t.prot / 5) * 5}`;
}

/** The dish ids a week uses (for the variety memory). */
export function weekIds(w: WeekOut): string[] {
  const ids = new Set<string>();
  for (const d of w.days) for (const s of d.slots) if (s.main && MAINS.includes(s.slot)) ids.add(s.main.id);
  return [...ids];
}
