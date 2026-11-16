// Your numbers for the v7 calculator, kept on this device (the plan's page did not keep them).
// Weight follows the 7-day average in your Recomp log and the goal follows its target, until you
// type your own; that is how the targets are "adjusted by the scale" without retyping.

import { avg7, keyOf } from './log';
import { calc, CALC_DEFAULTS, scaleAdvice, type CalcIn } from './plan';
import { recomp } from './store.svelte';

const KEY = 'recomphub.recomp.calc';

interface Saved extends Partial<CalcIn> {
  /** weight and goal typed by hand (otherwise they follow the log) */
  ownWeight?: boolean;
  ownGoal?: boolean;
}

function load(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

class Targets {
  saved: Saved = $state(load());

  /** The latest 7-day average weight (null before the first weigh-in). */
  scaleWeight = $derived.by(() => {
    void recomp.version;
    return avg7(recomp.log, keyOf(new Date()));
  });

  inputs: CalcIn = $derived.by(() => {
    void recomp.version;
    const s = this.saved;
    const weight = s.ownWeight && s.weight ? s.weight : this.scaleWeight != null ? Math.round(this.scaleWeight * 10) / 10 : CALC_DEFAULTS.weight;
    const goal = s.ownGoal && s.goal ? s.goal : recomp.log.settings.target || CALC_DEFAULTS.goal;
    return { ...CALC_DEFAULTS, ...s, weight, goal };
  });

  out = $derived(calc(this.inputs));

  advice = $derived.by(() => {
    void recomp.version;
    return scaleAdvice(recomp.log, keyOf(new Date()));
  });

  /** Today's calorie target: the calculator's, plus the one 150 kcal change the scale asks for. */
  kcal = $derived(this.out.target + this.advice.kcal);

  set(k: keyof CalcIn, v: number) {
    const own = k === 'weight' ? { ownWeight: true } : k === 'goal' ? { ownGoal: true } : {};
    this.saved = { ...this.saved, [k]: v, ...own };
    this.persist();
  }
  /** Weight and goal go back to following the log. */
  follow() {
    this.saved = { ...this.saved, ownWeight: false, ownGoal: false };
    this.persist();
  }
  private persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify($state.snapshot(this.saved)));
    } catch {
      /* ignore */
    }
  }
}

export const targets = new Targets();
