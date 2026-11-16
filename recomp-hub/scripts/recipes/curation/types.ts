// One curated TheMealDB recipe: the English and Portuguese text written for the library (name,
// method, notes), its time, servings and tags, and any fixes to TheMealDB's ingredient list.
// The ingredient lines themselves are built from the structured list (food + amount + prep), in
// both languages, by build.ts — so the numbers in English and Portuguese are always the same.

import type { Size } from '../measure.ts';

export interface IngFix {
  /** use this food instead of the one the name maps to */
  food?: string;
  /** amount and unit as the line should read (g, ml, tsp, tbsp, piece, pinch, bunch, handful, sprig, leaf, slice, taste) */
  q?: number | null;
  u?: string;
  size?: Size | null;
  prep?: string[];
  part?: 'juice' | 'zest' | null;
  /** canned pulses: the amount is this many drained cans */
  cans?: number;
  /** leave the line out (with the reason, for the report) */
  drop?: string;
  /** a side to serve with, counted in the nutrition */
  opt?: boolean;
}
export interface Curated {
  id: string; // TheMealDB id
  serves: number;
  /** minutes from start to plate */
  time: number;
  /** marinating, soaking… on top of the time */
  wait?: { en: string; pt: string };
  cuisine: string;
  meal: ('breakfast' | 'lunch' | 'dinner' | 'snack')[];
  tags: string[];
  name: { en: string; pt: string };
  desc: { en: string; pt: string };
  steps: { en: string[]; pt: string[] };
  notes?: { en: string; pt: string };
  /** fixes by the ingredient's position in TheMealDB's list (0-based) */
  fix?: Record<number, IngFix>;
  /** swaps made in the method that no ingredient line shows (e.g. fries → oven wedges) */
  swaps?: { from: string; to: string; rule: 'dairy' | 'white-carbs' | 'potato' | 'protein' | 'time' }[];
  /** extra lines (e.g. the brown rice to serve) */
  add?: ({ food: string; q: number | null; u: string } & Omit<IngFix, 'food' | 'q' | 'u' | 'drop'>)[];
}
