// The session builder: goal, time, place and today's energy → a balanced session with a
// warm-up and a cool-down, using only equipment that is owned (and carried, outdoors).

import { canDo, ladder } from './equipment.ts';
import type { Block, Energy, EquipKind, EquipmentSet, Exercise, Goal, Pattern, Place, PlanItem, SessionPlan } from './models.ts';
import { GOAL_LABEL } from './models.ts';
import { suggest, type HistoryEntry } from './progression.ts';

export interface GenInput {
  goal: Goal;
  minutes: number;
  place: Place;
  energy: Energy;
  eq: EquipmentSet;
  library: Exercise[];
  seed?: string;
  recent?: string[]; // exercise ids from the last sessions (variety)
  history?: Map<string, HistoryEntry[]>;
  notes?: string[];
}

// ---------------------------------------------------------------- seeded random
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function rng(seed: string) {
  let a = hashStr(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- timing
const REP_SEC = 3.5;
const TRANSITION = 15;

export function workSec(ex: Exercise | undefined, it: PlanItem): number {
  if (it.secs) return it.secs;
  const reps = it.reps ?? 10;
  return reps * REP_SEC * (ex?.unilateral ? 2 : 1);
}

/** Estimated duration of a block, in seconds. */
export function blockSec(b: Block, lib: Map<string, Exercise>): number {
  if (b.kind === 'straight') {
    return b.items.reduce((t, it) => t + it.sets * (workSec(lib.get(it.exId), it) + it.restSec) - it.restSec + TRANSITION + it.restSec, 0);
  }
  const round = b.items.reduce((t, it) => t + it.sets * (workSec(lib.get(it.exId), it) + it.restSec), 0);
  return b.rounds * round + Math.max(0, b.rounds - 1) * b.roundRestSec;
}

export function estimateSec(plan: SessionPlan, lib: Map<string, Exercise>): number {
  return plan.blocks.reduce((t, b) => t + blockSec(b, lib), 0);
}

// ---------------------------------------------------------------- choosing exercises
const EQUIP_PREF: Record<Goal, Partial<Record<EquipKind, number>>> = {
  strength: { kettlebell: 3, dumbbell: 3, band: 1.2, trx: 1.6, bodyweight: 0.4, rope: -3 },
  circuit: { kettlebell: 2, dumbbell: 1.6, band: 1.2, trx: 1.4, bodyweight: 1, rope: 1.5 },
  intervals: { kettlebell: 1.8, dumbbell: 1, band: 0.4, trx: 1, bodyweight: 1.2, rope: 2.2 },
  mobility: { bodyweight: 1.5, band: 1, kettlebell: 0.3, trx: 0.3, dumbbell: 0, rope: -2 },
};

interface Picker {
  pick(pattern: Pattern | Pattern[] | null, filter?: (e: Exercise) => boolean): Exercise | undefined;
  used: Set<string>;
}

function picker(pool: Exercise[], goal: Goal, energy: Energy, recent: Set<string>, rand: () => number): Picker {
  const used = new Set<string>();
  const usedEquip = new Map<EquipKind, number>();
  return {
    used,
    pick(pattern, filter) {
      const pats = pattern == null ? null : Array.isArray(pattern) ? pattern : [pattern];
      let best: Exercise | undefined;
      let bestScore = -Infinity;
      for (const e of pool) {
        if (used.has(e.id)) continue;
        if (pats && !pats.includes(e.pattern)) continue;
        if (filter && !filter(e)) continue;
        let s = EQUIP_PREF[goal][e.equipment] ?? 0;
        if (recent.has(e.id)) s -= 1.6;
        s -= (usedEquip.get(e.equipment) || 0) * 0.55; // spread across the kit
        if (goal === 'strength') s += e.intensity === 2 ? 0.6 : e.intensity === 3 ? 0.2 : -0.4;
        if (goal === 'intervals' || goal === 'circuit') s += e.intensity * (energy === 'high' ? 0.5 : energy === 'low' ? -0.4 : 0.2);
        s += rand() * 1.6;
        if (s > bestScore) {
          bestScore = s;
          best = e;
        }
      }
      if (best) {
        used.add(best.id);
        usedEquip.set(best.equipment, (usedEquip.get(best.equipment) || 0) + 1);
      }
      return best;
    },
  };
}

const okForEnergy = (energy: Energy) => (e: Exercise) => energy !== 'low' || (!e.impact && e.intensity < 3);

// ---------------------------------------------------------------- blocks
function warmup(p: Picker, seconds: number, energy: Energy, goal: Goal, mainPatterns: Pattern[]): Block {
  const items: PlanItem[] = [];
  const each = seconds >= 360 ? 40 : 30;
  const n = Math.max(3, Math.min(7, Math.round(seconds / (each + 10))));
  const gentle = goal === 'mobility' || energy === 'low';
  // 1) raise the pulse
  const pulse = p.pick(['conditioning'], (e) => e.roles.includes('warmup') && (!gentle || (!e.impact && e.intensity === 1)));
  if (pulse) items.push({ exId: pulse.id, sets: 1, secs: each, restSec: 10 });
  // 2) open up what the session uses
  const wanted: Pattern[] = [...new Set([...mainPatterns, 'hinge', 'squat', 'core', 'pull', 'lunge', 'push'] as Pattern[])];
  for (const pat of wanted) {
    if (items.length >= n) break;
    const e = p.pick(pat, (x) => x.roles.includes('warmup') && !x.impact);
    if (e) items.push({ exId: e.id, sets: 1, secs: each, restSec: 10 });
  }
  while (items.length < n) {
    const e = p.pick(null, (x) => x.roles.includes('warmup') && !x.impact);
    if (!e) break;
    items.push({ exId: e.id, sets: 1, secs: each, restSec: 10 });
  }
  return { kind: 'warmup', name: 'Warm-up', rounds: 1, roundRestSec: 0, items };
}

function cooldown(p: Picker, seconds: number): Block {
  const each = 40;
  const n = Math.max(2, Math.min(7, Math.round(seconds / (each + 8))));
  const items: PlanItem[] = [];
  for (let i = 0; i < n; i++) {
    const e = p.pick(null, (x) => x.roles.includes('cooldown'));
    if (!e) break;
    items.push({ exId: e.id, sets: 1, secs: each, restSec: 8 });
  }
  return { kind: 'cooldown', name: 'Cool-down', rounds: 1, roundRestSec: 0, items };
}

function loadFor(e: Exercise, input: GenInput, fixedTime: boolean) {
  return suggest(e, input.eq, input.place, input.history?.get(e.id) || [], { fixedTime });
}

// ---------------------------------------------------------------- main
export function generate(input: GenInput): SessionPlan {
  const lib = new Map(input.library.map((e) => [e.id, e]));
  const pool = input.library.filter((e) => canDo(e, input.eq, input.place));
  const rand = rng(input.seed ?? `${input.goal}|${input.minutes}|${input.place}|${input.energy}`);
  const recent = new Set(input.recent || []);
  const { goal, energy } = input;
  const minutes = Math.max(10, Math.min(90, Math.round(input.minutes)));
  const total = minutes * 60;
  const warmSec = goal === 'mobility' ? Math.round(Math.min(300, Math.max(180, total * 0.14))) : Math.round(Math.min(480, Math.max(240, total * 0.15)));
  const coolSec = Math.round(Math.min(360, Math.max(150, total * 0.11)));
  const mainTarget = total - warmSec - coolSec;
  const energyOk = okForEnergy(energy);
  const why: string[] = [...(input.notes || [])];
  if (energy === 'low') why.push('Low energy: no jumping, longer rests, fewer sets.');
  if (energy === 'high') why.push('High energy: more work, shorter rests.');
  if (input.place === 'outdoors') why.push('Outdoors: only the kit you carry.');

  // main exercises are chosen first so the warm-up can prepare for them
  const mainP = picker(
    pool.filter((e) => e.roles.includes('main')),
    goal,
    energy,
    recent,
    rand,
  );
  let main: Block;

  if (goal === 'strength') {
    let sets = energy === 'low' ? 2 : energy === 'high' ? 4 : 3;
    const rest = energy === 'low' ? 100 : energy === 'high' ? 60 : 75;
    const order: Pattern[] = ['squat', 'push', 'hinge', 'pull', 'lunge', 'core', 'carry', 'push', 'pull', 'hinge', 'core', 'squat'];
    const items: PlanItem[] = [];
    const mk = (e: Exercise): PlanItem => {
      const s = loadFor(e, input, false);
      return { exId: e.id, sets, reps: e.mode === 'reps' ? s.reps : undefined, secs: e.mode === 'time' ? s.secs : undefined, restSec: e.pattern === 'core' || e.pattern === 'carry' ? Math.round(rest * 0.7) : rest, load: s.load, note: s.reason };
    };
    main = { kind: 'straight', name: 'Strength', rounds: 1, roundRestSec: 0, items };
    // how many exercises fit: about sets × (40 s work + rest) + changeover each
    const per = (n: number) => n * (40 + rest) + TRANSITION;
    if (mainTarget / per(sets) < 3 && sets > 2) sets = 2;
    const count = Math.max(2, Math.min(9, Math.round(mainTarget / per(sets))));
    for (const pat of order) {
      if (items.length >= count) break;
      const e = mainP.pick(pat, (x) => energyOk(x) && x.pattern !== 'conditioning');
      if (e) items.push(mk(e));
    }
    while (items.length < count) {
      const e = mainP.pick(null, (x) => energyOk(x) && x.pattern !== 'conditioning');
      if (!e) break;
      items.push(mk(e));
    }
    // fine-tune with sets, then with the number of exercises
    let guard = 0;
    while (guard++ < 40) {
      const t = blockSec(main, lib);
      if (t < mainTarget - 120) {
        const it = [...items].sort((a, b) => a.sets - b.sets).find((i) => i.sets < Math.min(5, sets + 1));
        if (it) {
          it.sets++;
          continue;
        }
        const e = mainP.pick(null, energyOk);
        if (!e) break;
        items.push(mk(e));
      } else if (t > mainTarget + 120) {
        const it = [...items].sort((a, b) => b.sets - a.sets).find((i) => i.sets > 2);
        if (it) it.sets--;
        else if (items.length > 2) items.pop();
        else {
          for (const i of items) i.sets = 1;
          break;
        }
      } else break;
    }
  } else if (goal === 'circuit' || goal === 'intervals') {
    const isInt = goal === 'intervals';
    const [work, rest] = isInt ? (energy === 'low' ? [20, 40] : energy === 'high' ? [40, 20] : [30, 30]) : energy === 'low' ? [30, 30] : energy === 'high' ? [45, 15] : [40, 20];
    const roundRest = energy === 'low' ? 90 : energy === 'high' ? 45 : 60;
    const plan: Pattern[][] = isInt
      ? [['conditioning'], ['hinge', 'squat'], ['conditioning'], ['core', 'lunge', 'pull'], ['conditioning'], ['push', 'squat']]
      : [['squat'], ['push'], ['hinge'], ['pull'], ['conditioning'], ['lunge'], ['core'], ['carry', 'conditioning']];
    let stations = isInt ? (minutes >= 40 ? 5 : 4) : energy === 'low' ? 5 : energy === 'high' ? 7 : 6;
    if (minutes <= 20) stations = Math.min(stations, isInt ? 4 : 5);
    const items: PlanItem[] = [];
    for (const pats of plan) {
      if (items.length >= stations) break;
      const e = mainP.pick(pats, (x) => energyOk(x) && (!isInt || x.intensity >= 2 || energy === 'low') && (x.mode === 'time' || (x.reps?.[1] ?? 10) >= 8));
      if (!e) continue;
      const s = loadFor(e, input, true);
      items.push({ exId: e.id, sets: 1, secs: work, restSec: rest, load: s.load, note: s.reason });
    }
    while (items.length < Math.min(3, stations)) {
      const e = mainP.pick(null, energyOk);
      if (!e) break;
      const s = loadFor(e, input, true);
      items.push({ exId: e.id, sets: 1, secs: work, restSec: rest, load: s.load, note: s.reason });
    }
    main = { kind: isInt ? 'interval' : 'circuit', name: isInt ? `Intervals ${work}/${rest}` : 'Circuit', rounds: 1, roundRestSec: roundRest, items };
    const per = blockSec({ ...main, rounds: 1 }, lib);
    main.rounds = Math.max(1, Math.round((mainTarget + roundRest) / (per + roundRest)));
    // trim or pad the rest between rounds so the total lands on time
    const diff = mainTarget - blockSec(main, lib);
    if (main.rounds > 1) main.roundRestSec = Math.max(20, Math.min(150, Math.round(roundRest + diff / (main.rounds - 1))));
  } else {
    // mobility / recovery: warm-up and cool-down are chosen first from the gentle moves,
    // the flow takes the rest and repeats to fill the time
    const each = energy === 'low' ? 60 : 45;
    const gentle = pool.filter((e) => e.intensity === 1 && !e.impact && (e.roles.includes('cooldown') || e.roles.includes('warmup') || e.pattern === 'core' || e.pattern === 'hinge'));
    const gp = picker(gentle, 'mobility', energy, recent, rand);
    const warmM = warmup(gp, warmSec, 'low', 'mobility', ['hinge', 'core']);
    const coolM = cooldown(gp, coolSec);
    const items: PlanItem[] = [];
    main = { kind: 'circuit', name: 'Mobility flow', rounds: 1, roundRestSec: 20, items };
    const want = Math.max(3, Math.min(10, Math.ceil(mainTarget / (each + 10))));
    while (items.length < want) {
      const e = gp.pick(null);
      if (!e) break;
      items.push({ exId: e.id, sets: 1, secs: e.unilateral ? each * 2 : each, restSec: 10, note: e.unilateral ? 'Both sides — switch halfway' : undefined });
    }
    if (items.length < 2) {
      // very small pool: borrow the warm-up's moves for the flow
      for (const it of warmM.items.splice(1)) items.push({ ...it, secs: each });
    }
    // choose the number of rounds and stretch or shorten the holds so the flow lands on time
    const base = items.map((it) => it.secs ?? each);
    let bestErr = Infinity;
    let best: { rounds: number; secs: number[] } = { rounds: 1, secs: base };
    for (let r = 1; r <= 6; r++) {
      main.rounds = r;
      items.forEach((it, k) => (it.secs = base[k]));
      const one = blockSec({ ...main, rounds: 1 }, lib);
      const scale = (mainTarget - (r - 1) * main.roundRestSec) / (r * one);
      items.forEach((it, k) => (it.secs = Math.max(20, Math.min(150, Math.round((base[k] * scale) / 5) * 5))));
      const err = Math.abs(blockSec(main, lib) - mainTarget) + Math.abs(scale - 1) * 60;
      if (err < bestErr) {
        bestErr = err;
        best = { rounds: r, secs: items.map((it) => it.secs as number) };
      }
    }
    main.rounds = best.rounds;
    items.forEach((it, k) => (it.secs = best.secs[k]));
    const title = `${GOAL_LABEL[goal]} · ${minutes} min`;
    const blocksM = [warmM, main, coolM];
    for (const bl of blocksM)
      for (const it of bl.items) {
        const ex = lib.get(it.exId);
        if (ex && ex.load !== 'none' && !it.load) it.load = ladder(input.eq, ex, input.place)[0]?.load;
      }
    return { goal, minutes, place: input.place, energy, title, blocks: blocksM, why: [...why, 'Gentle moves only: nothing heavy, nothing jumping.'] };
  }

  const mainPatterns = [...new Set(main.items.map((i) => lib.get(i.exId)?.pattern).filter(Boolean))] as Pattern[];
  const support = picker(
    pool.filter((e) => !mainP.used.has(e.id)),
    'mobility',
    energy,
    recent,
    rand,
  );
  const warm = warmup(support, warmSec, energy, goal, mainPatterns);
  const cool = cooldown(support, coolSec);
  const title = `${GOAL_LABEL[goal]} · ${minutes} min`;
  const blocks = [warm, main, cool];
  for (const b of blocks)
    for (const it of b.items) {
      const ex = lib.get(it.exId);
      if (!ex || ex.load === 'none' || it.load) continue;
      it.load = ladder(input.eq, ex, input.place)[0]?.load;
    }
  return { goal, minutes, place: input.place, energy, title, blocks, why };
}

/** Exercises that could replace one mid-session: same pattern, can be done here, not already in the plan. */
export function alternatives(exId: string, plan: SessionPlan, library: Exercise[], eq: EquipmentSet): Exercise[] {
  const cur = library.find((e) => e.id === exId);
  if (!cur) return [];
  const inPlan = new Set(plan.blocks.flatMap((b) => b.items.map((i) => i.exId)));
  return library
    .filter((e) => e.id !== exId && !inPlan.has(e.id) && e.pattern === cur.pattern && e.roles.some((r) => cur.roles.includes(r)) && canDo(e, eq, plan.place))
    .sort((a, b) => Math.abs(a.intensity - cur.intensity) - Math.abs(b.intensity - cur.intensity) || (a.equipment === cur.equipment ? -1 : 1))
    .slice(0, 8);
}
