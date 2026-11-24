// Portuguese for the modules moved in from the standalone apps (ShiftClock, Kettle, Recomp, Steep),
// plus the hub's own screens and Recomp › Track.
// The English text is the key: L('Day sleep') shows "Sono de dia" in Portuguese. Placeholders are
// positional, {0} {1}…, or named, {n}. The tests check every L('…') used in the modules has a
// Portuguese line and that no Portuguese line is left over.
//
// tx() translates text the planning engines build (ShiftClock's plan lines, Kettle's advice),
// which keep producing English exactly as in the standalone apps: each English template there has
// a Portuguese template here, with {0} {1}… where the engine puts times, numbers and names.

import { PT_ENGINE } from '../i18n/pt-engine';
import { PT_PHRASES } from '../i18n/pt-phrases';
import { PT_RECOMP } from '../i18n/pt-recomp';
import { PT_TEA } from '../i18n/pt-tea';
import { PT_MEALS } from '../i18n/pt-meals';
import { PT_HUB } from '../i18n/pt-hub';
import { PT_TRACK } from '../i18n/pt-track';
import { settings } from './settings.svelte';
import { makeTx } from './txcore';

type Val = string | number | null | undefined;
type Vars = Val[] | [Record<string, Val>];

function fill(s: string, vars: Vars): string {
  if (!vars.length) return s;
  if (vars.length === 1 && typeof vars[0] === 'object' && vars[0] !== null) {
    for (const [k, v] of Object.entries(vars[0])) s = s.split(`{${k}}`).join(String(v ?? ''));
    return s;
  }
  return s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) >= vars.length ? m : String((vars as Val[])[Number(i)] ?? '')));
}

/** Translate a module phrase (reactive: re-runs in templates when the language changes). */
export function L(en: string, ...vars: Vars): string {
  const s = settings.lang === 'pt' ? (PT_PHRASES[en] ?? PT_RECOMP[en] ?? PT_TEA[en] ?? PT_MEALS[en] ?? PT_HUB[en] ?? PT_TRACK[en] ?? en) : en;
  return fill(s, vars);
}

export function isPt(): boolean {
  return settings.lang === 'pt';
}

// ------------------------------------------------------------------ engine text
let ptTx: ((en: string) => string) | null = null;

/** Translate one engine line; sub-parts that are themselves engine lines are translated too. */
export function tx(en: string | null | undefined): string {
  if (!en) return en ?? '';
  if (settings.lang !== 'pt') return en;
  ptTx ||= makeTx(PT_PHRASES, PT_ENGINE);
  return ptTx(en);
}
