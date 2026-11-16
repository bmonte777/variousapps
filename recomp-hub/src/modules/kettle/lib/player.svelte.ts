// The workout player: turns a session plan into timed steps, runs the clock, speaks the cues,
// logs every set and builds the session log at the end.

import { L, tx } from '../../../lib/tr.svelte';
import { data } from './data.svelte';
import { loadLabel } from './equipment';
import { suggest } from './progression';
import type { EntryLog, Exercise, Feel, Load, SessionLog, SessionPlan } from './models';
import { beep, speak, stopSpeaking } from './speech';
import { ui, type Draft } from './ui.svelte';
import { keepAwake } from './wake';

export type StepKind = 'ready' | 'work' | 'rest';

export interface Step {
  kind: StepKind;
  block: number;
  item: number;
  round: number;
  set: number;
  exId: string; // work: the exercise · rest/ready: the next exercise ('' at the end)
  secs?: number; // countdown length (timed work, rest)
  reps?: number; // reps-based work
  load?: Load;
  log: boolean; // a main-block set that is logged
  label: string;
  blockName: string;
  lastOfItem: boolean;
  nextIdx: number; // the next work step (-1 = none)
}

const slot = (s: Pick<Step, 'block' | 'item'>) => `${s.block}:${s.item}`;

export function buildSteps(plan: SessionPlan): Step[] {
  const steps: Step[] = [];
  const total = plan.blocks.length;
  plan.blocks.forEach((b, bi) => {
    const main = b.kind !== 'warmup' && b.kind !== 'cooldown';
    const push = (s: Omit<Step, 'nextIdx' | 'blockName'>) => steps.push({ ...s, blockName: b.name, nextIdx: -1 });
    if (b.kind === 'straight') {
      b.items.forEach((it, ii) => {
        for (let s = 0; s < it.sets; s++) {
          push({ kind: 'work', block: bi, item: ii, round: 0, set: s, exId: it.exId, secs: it.secs, reps: it.secs ? undefined : it.reps, load: it.load, log: main, label: `Set ${s + 1} of ${it.sets}`, lastOfItem: s === it.sets - 1 });
          const lastSet = s === it.sets - 1;
          const lastItem = ii === b.items.length - 1;
          if (!(lastSet && lastItem && bi === total - 1)) push({ kind: 'rest', block: bi, item: ii, round: 0, set: s, exId: '', secs: lastSet ? Math.max(it.restSec, 30) : it.restSec, log: false, label: lastSet ? 'Change over' : 'Rest', lastOfItem: false });
        }
      });
    } else {
      for (let r = 0; r < b.rounds; r++) {
        b.items.forEach((it, ii) => {
          for (let s = 0; s < it.sets; s++) {
            push({
              kind: 'work', block: bi, item: ii, round: r, set: s, exId: it.exId, secs: it.secs, reps: it.secs ? undefined : it.reps, load: it.load, log: main,
              label: b.rounds > 1 ? `Round ${r + 1} of ${b.rounds}` : b.items.length > 1 ? `${ii + 1} of ${b.items.length}` : '', lastOfItem: r === b.rounds - 1 && s === it.sets - 1,
            });
            const lastInRound = ii === b.items.length - 1 && s === it.sets - 1;
            const lastRound = r === b.rounds - 1;
            if (lastInRound && lastRound) {
              if (bi < total - 1) push({ kind: 'rest', block: bi, item: ii, round: r, set: s, exId: '', secs: 20, log: false, label: `Next: ${plan.blocks[bi + 1].name}`, lastOfItem: false });
            } else if (lastInRound) push({ kind: 'rest', block: bi, item: ii, round: r, set: s, exId: '', secs: Math.max(10, b.roundRestSec), log: false, label: `Round ${r + 2} next`, lastOfItem: false });
            else if (it.restSec > 0) push({ kind: 'rest', block: bi, item: ii, round: r, set: s, exId: '', secs: it.restSec, log: false, label: 'Rest', lastOfItem: false });
          }
        });
      }
    }
  });
  steps.unshift({ kind: 'ready', block: 0, item: 0, round: 0, set: 0, exId: '', secs: 10, log: false, label: 'Get ready', blockName: plan.blocks[0]?.name || '', lastOfItem: false, nextIdx: -1 });
  relink(steps);
  return steps;
}

function relink(steps: Step[]) {
  let next = -1;
  for (let i = steps.length - 1; i >= 0; i--) {
    steps[i].nextIdx = next; // the next work step after this one
    if (steps[i].kind !== 'work') steps[i].exId = next >= 0 ? steps[next].exId : '';
    else next = i;
  }
}

const LIVE_KEY = 'kettle.live';

class Player {
  draft = $state<Draft | null>(null);
  steps = $state<Step[]>([]);
  idx = $state(0);
  remaining = $state(0); // seconds left in a countdown step
  elapsedStep = $state(0); // seconds into a reps step
  paused = $state(false);
  startedAt = 0;
  entries = $state<Record<string, EntryLog>>({});
  feelAsk = $state<string | null>(null); // slot key waiting for a rating
  phase = $state<'off' | 'run' | 'summary'>('off');
  finished = $state<SessionLog | null>(null);
  pausedMs = 0;
  private deadline = 0;
  private stepStart = 0;
  private pauseAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private spoken = new Set<string>();

  step = $derived(this.steps[this.idx]);
  ex = $derived(this.step ? data.libById.get(this.step.exId) : undefined);
  nextWork = $derived(this.step && this.step.nextIdx >= 0 ? this.steps[this.step.nextIdx] : undefined);
  progress = $derived(this.steps.length ? this.idx / (this.steps.length - 1) : 0);
  remainingTotal = $derived.by(() => {
    let t = this.remaining;
    for (let i = this.idx + 1; i < this.steps.length; i++) {
      const s = this.steps[i];
      t += s.secs ?? (s.reps ?? 10) * 3.5 * (data.libById.get(s.exId)?.unilateral ? 2 : 1);
    }
    return t;
  });

  start(d: Draft) {
    this.draft = d;
    this.steps = buildSteps(d.plan);
    this.idx = 0;
    this.entries = {};
    this.feelAsk = null;
    this.finished = null;
    this.startedAt = Date.now();
    this.pausedMs = 0;
    this.paused = false;
    this.phase = 'run';
    ui.playing = true;
    keepAwake(true);
    this.enter();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 150);
    this.persist();
  }

  /** Resume a session that was interrupted (app closed mid-workout). */
  resumeSaved(): boolean {
    try {
      const raw = localStorage.getItem(LIVE_KEY);
      if (!raw) return false;
      const j = JSON.parse(raw) as { draft: Draft; idx: number; entries: Record<string, EntryLog>; startedAt: number };
      if (Date.now() - j.startedAt > 6 * 3600000) {
        localStorage.removeItem(LIVE_KEY);
        return false;
      }
      this.start(j.draft);
      this.entries = j.entries;
      this.startedAt = j.startedAt;
      this.idx = Math.min(j.idx, this.steps.length - 1);
      this.enter();
      return true;
    } catch {
      return false;
    }
  }

  savedSession(): { title: string; startedAt: number } | null {
    try {
      const raw = localStorage.getItem(LIVE_KEY);
      if (!raw) return null;
      const j = JSON.parse(raw);
      return { title: j.draft.plan.title, startedAt: j.startedAt };
    } catch {
      return null;
    }
  }

  discardSaved() {
    localStorage.removeItem(LIVE_KEY);
  }

  private persist() {
    try {
      localStorage.setItem(LIVE_KEY, JSON.stringify({ draft: $state.snapshot(this.draft), idx: this.idx, entries: $state.snapshot(this.entries), startedAt: this.startedAt }));
    } catch {
      /* ignore */
    }
  }

  private name(exId: string) {
    return tx(data.libById.get(exId)?.name) || L('exercise');
  }

  private detail(s: Step, withLoad = true) {
    const ex = data.libById.get(s.exId);
    const amount = s.secs ? L('{0} seconds', s.secs) : ex?.unilateral ? L('{0} reps each side', s.reps ?? 0) : L('{0} reps', s.reps ?? 0);
    const load = withLoad && s.load ? tx(loadLabel(data.equipment, s.load, ex).replace(/ kg/, ' kilos').replace(' each', '')) : '';
    return [amount, load].filter(Boolean).join(', ');
  }

  private enter() {
    const s = this.step;
    if (!s) return;
    this.spoken.clear();
    this.stepStart = performance.now();
    this.elapsedStep = 0;
    if (s.secs) {
      this.remaining = s.secs;
      this.deadline = performance.now() + s.secs * 1000;
    } else this.remaining = 0;
    const next = s.kind === 'work' ? undefined : this.nextWork;
    if (s.kind === 'ready') speak(next ? L('Get ready. First: {0}, {1}.', this.name(next.exId), this.detail(next)) : L('Get ready.'));
    else if (s.kind === 'rest') {
      if (next) {
        const same = next.exId === this.steps[this.idx - 1]?.exId;
        speak(L('Rest, {0} seconds. Next: {1}, {2}.', s.secs, same ? L('same again') : this.name(next.exId), this.detail(next)));
      } else speak(L('Rest, {0} seconds.', s.secs));
    } else if (s.kind === 'work' && !s.secs) {
      const prev = this.steps[this.idx - 1];
      if (!prev || prev.kind === 'work') speak(`${this.name(s.exId)}, ${this.detail(s)}.`);
    }
  }

  private once(key: string, fn: () => void) {
    if (this.spoken.has(key)) return;
    this.spoken.add(key);
    fn();
  }

  private tick() {
    if (this.phase !== 'run' || this.paused) return;
    const s = this.step;
    if (!s) return;
    if (!s.secs) {
      this.elapsedStep = (performance.now() - this.stepStart) / 1000;
      return;
    }
    const left = Math.max(0, (this.deadline - performance.now()) / 1000);
    this.remaining = left;
    const r = Math.ceil(left - 0.05);
    if (s.kind === 'work') {
      if (s.secs >= 20 && r === Math.floor(s.secs / 2) && r > 10) this.once('half', () => speak(L('Halfway')));
      if (s.secs >= 25 && r === 10) this.once('ten', () => speak(L('Ten seconds')));
    } else if (s.secs >= 20 && r === 10) this.once('ten', () => speak(L('Ten seconds')));
    if (r <= 3 && r >= 1)
      this.once('c' + r, () => {
        speak(String(r));
        beep(660, 110);
      });
    if (left <= 0) {
      if (s.kind === 'work') {
        beep(990, 260);
        this.completeTimedWork();
      } else {
        beep(990, 260);
        speak(L('Go'));
        this.advance();
      }
    }
  }

  private entryFor(s: Step): EntryLog {
    const key = slot(s);
    let e = this.entries[key];
    const ex = data.libById.get(s.exId);
    if (!e) {
      const it = this.draft!.plan.blocks[s.block].items[s.item];
      const totalSets = this.draft!.plan.blocks[s.block].kind === 'straight' ? it.sets : this.draft!.plan.blocks[s.block].rounds * it.sets;
      e = { exId: s.exId, name: ex?.name || s.exId, pattern: ex?.pattern || 'core', sets: [], target: { sets: totalSets, reps: s.reps, secs: s.secs, load: s.load } };
      this.entries[key] = e;
    }
    return e;
  }

  private completeTimedWork() {
    const s = this.step;
    if (s?.log) {
      const done = Math.round(Math.min(s.secs ?? 0, (performance.now() - this.stepStart) / 1000));
      this.entryFor(s).sets.push({ secs: Math.max(1, done), load: s.load, at: Date.now() });
      if (s.lastOfItem) this.feelAsk = slot(s);
      this.persist();
    }
    this.advance();
  }

  /** One-tap set logging for reps exercises. */
  logSet(v: { reps: number; load?: Load }) {
    const s = this.step;
    if (!s || s.kind !== 'work') return;
    if (s.log) {
      this.entryFor(s).sets.push({ reps: v.reps, load: v.load, at: Date.now() });
      if (s.lastOfItem) this.feelAsk = slot(s);
      // later sets of the same exercise start from what was just done
      for (let i = this.idx + 1; i < this.steps.length; i++) if (slot(this.steps[i]) === slot(s) && this.steps[i].kind === 'work') this.steps[i] = { ...this.steps[i], load: v.load, reps: this.steps[i].reps != null ? v.reps : this.steps[i].reps };
      this.persist();
    }
    beep(990, 180);
    this.advance();
  }

  /** Edit the last logged set (shown during the rest after it). */
  editLast(v: { reps?: number; secs?: number; load?: Load }) {
    const prev = [...this.steps.slice(0, this.idx)].reverse().find((x) => x.kind === 'work' && x.log);
    if (!prev) return;
    const e = this.entries[slot(prev)];
    if (!e?.sets.length) return;
    Object.assign(e.sets[e.sets.length - 1], v);
    this.persist();
  }

  lastLogged(): { entry: EntryLog; set: EntryLog['sets'][number] } | null {
    const prev = [...this.steps.slice(0, this.idx)].reverse().find((x) => x.kind === 'work' && x.log);
    if (!prev) return null;
    const e = this.entries[slot(prev)];
    return e?.sets.length ? { entry: e, set: e.sets[e.sets.length - 1] } : null;
  }

  rate(key: string, feel: Feel) {
    const e = this.entries[key];
    if (e) e.feel = feel;
    if (this.feelAsk === key) this.feelAsk = null;
    this.persist();
  }

  advance() {
    if (this.idx >= this.steps.length - 1) {
      this.finish();
      return;
    }
    this.idx++;
    this.enter();
    this.persist();
  }

  back() {
    if (this.idx <= 0) return;
    this.idx--;
    while (this.idx > 0 && this.steps[this.idx].kind !== 'work') this.idx--;
    this.enter();
  }

  togglePause() {
    if (this.paused) {
      const gap = performance.now() - this.pauseAt;
      this.deadline += gap;
      this.stepStart += gap;
      this.pausedMs += gap;
      this.paused = false;
      speak(L('Go'));
    } else {
      this.pauseAt = performance.now();
      this.paused = true;
      stopSpeaking();
      speak(L('Paused'));
    }
  }

  addTime(sec: number) {
    if (!this.step?.secs) return;
    this.deadline += sec * 1000;
    this.remaining += sec;
    this.spoken.clear();
  }

  /** Skip the rest of the current exercise (remaining sets / rounds). */
  skipExercise() {
    const s = this.step;
    const target = s?.kind === 'work' ? s : this.nextWork;
    if (!target) return;
    const key = slot(target);
    const keep: Step[] = [];
    for (let i = 0; i < this.steps.length; i++) {
      const x = this.steps[i];
      if (i >= this.idx && x.kind === 'work' && slot(x) === key) {
        // drop the work step and the rest straight after it
        const after = this.steps[i + 1];
        if (after && after.kind === 'rest' && slot(after) === key) i++;
        continue;
      }
      keep.push(x);
    }
    if (target.log) {
      const e = this.entryFor(target);
      if (!e.sets.length) e.skipped = true;
    }
    this.steps = keep;
    relink(this.steps);
    if (this.idx >= this.steps.length) this.idx = this.steps.length - 1;
    speak(L('Skipped {0}', this.name(target.exId)));
    this.enter();
    this.persist();
  }

  /** Swap the current (or next) exercise for another one with the same movement pattern. */
  swap(newEx: Exercise) {
    const s = this.step;
    const target = s?.kind === 'work' ? s : this.nextWork;
    if (!target) return;
    const key = slot(target);
    const old = target.exId;
    const sug = suggest(newEx, data.equipment, this.draft!.plan.place, data.history.get(newEx.id) || [], { fixedTime: this.draft!.plan.blocks[target.block].kind !== 'straight' });
    const it = this.draft!.plan.blocks[target.block].items[target.item];
    it.exId = newEx.id;
    it.load = sug.load;
    for (let i = this.idx; i < this.steps.length; i++) {
      const x = this.steps[i];
      if (x.kind === 'work' && slot(x) === key) {
        const timed = x.secs != null && (newEx.mode === 'time' || this.draft!.plan.blocks[x.block].kind !== 'straight');
        this.steps[i] = { ...x, exId: newEx.id, load: sug.load, secs: timed ? x.secs ?? newEx.secs : undefined, reps: timed ? undefined : (sug.reps ?? newEx.reps?.[0] ?? 10) };
      }
    }
    const e = this.entries[key];
    if (e && e.sets.length) {
      // keep what was done; the swapped exercise logs under its own key
      this.entries[key + ':' + old] = e;
      delete this.entries[key];
    }
    if (target.log) {
      const ne = this.entryFor(this.steps.find((x, i) => i >= this.idx && slot(x) === key && x.kind === 'work') || target);
      ne.swappedFrom = old;
    }
    relink(this.steps);
    this.enter();
    speak(L('Swapped for {0}', tx(newEx.name)));
    this.persist();
  }

  finish() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    keepAwake(false);
    const d = this.draft!;
    const entries = Object.values($state.snapshot(this.entries) as Record<string, EntryLog>).filter((e) => e.sets.length || e.skipped);
    const log: SessionLog = {
      id: data.newId('se'),
      kind: 'session',
      createdAt: 0,
      updatedAt: 0,
      startedAt: this.startedAt,
      endedAt: Date.now(),
      title: d.plan.title,
      goal: d.plan.goal,
      place: d.plan.place,
      energy: d.plan.energy,
      plannedMinutes: d.plan.minutes,
      entries,
      templateId: d.templateId,
      programmeId: d.programmeId,
      programmeWeek: d.programmeWeek,
      programmeDay: d.programmeDay,
      planId: d.planId,
    };
    this.finished = log;
    this.phase = 'summary';
    localStorage.removeItem(LIVE_KEY);
    speak(L('Session complete. Well done.'));
    this.saveFinished();
    if (d.planId) {
      const pe = data.get<import('./models').PlanEntry>(d.planId);
      if (pe) data.save({ ...pe, doneId: log.id });
    }
    return log;
  }

  private saveFinished() {
    if (this.finished) data.save($state.snapshot(this.finished) as SessionLog).then((saved) => this.finished && (this.finished.updatedAt = saved.updatedAt));
  }

  /** Rate an exercise on the summary screen (updates the saved session). */
  rateFinished(i: number, feel: Feel) {
    if (!this.finished) return;
    this.finished.entries[i].feel = feel;
    this.saveFinished();
  }

  /** Stop without saving anything. */
  abandon() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    keepAwake(false);
    stopSpeaking();
    localStorage.removeItem(LIVE_KEY);
    this.phase = 'off';
    ui.playing = false;
  }

  close() {
    this.phase = 'off';
    this.finished = null;
    ui.playing = false;
  }
}

export const player = new Player();
