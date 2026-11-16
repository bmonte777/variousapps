// Turning a request (builder, template, programme or planned entry) into a session draft,
// adjusted for today's shifts, then opening the preview.

import { data } from './data.svelte';
import { dayKey } from './dates';
import { generate } from './generator';
import type { Energy, Goal, PlanEntry, Place, Programme, SessionPlan, Template } from './models';
import { nextProgrammeDay, programmeSession } from './programme';
import { suggest } from './progression';
import { dayInfo, shiftAdvice, type Advice } from './roster';
import { shift } from './shiftclock.svelte';
import { ui } from './ui.svelte';

export function recentIds(n = 2): string[] {
  return data.sessions.slice(0, n).flatMap((s) => s.entries.map((e) => e.exId));
}

export function todayAdvice(req: { goal: Goal; minutes: number; energy: Energy }, date = dayKey()): Advice {
  return shiftAdvice(dayInfo(shift.roster, date), req);
}

export function buildSession(req: { goal: Goal; minutes: number; place: Place; energy: Energy; seed?: string; notes?: string[] }): SessionPlan {
  return generate({
    ...req,
    eq: data.equipment,
    library: data.library,
    seed: req.seed ?? `${Date.now()}`,
    recent: recentIds(),
    history: data.history,
  });
}

export function openDraft(plan: SessionPlan, extra: Partial<import('./ui.svelte').Draft> = {}) {
  ui.draft = { plan, seed: String(Date.now()), ...extra };
  ui.go('preview');
}

/** A template with today's loads and reps from your history. */
export function templatePlan(t: Template, place?: Place): SessionPlan {
  const plan: SessionPlan = JSON.parse(JSON.stringify(t.plan));
  if (place) plan.place = place;
  for (const b of plan.blocks) {
    if (b.kind === 'warmup' || b.kind === 'cooldown') continue;
    for (const it of b.items) {
      const ex = data.libById.get(it.exId);
      if (!ex) continue;
      const s = suggest(ex, data.equipment, plan.place, data.history.get(ex.id) || [], { fixedTime: b.kind !== 'straight' });
      if (s.load) it.load = s.load;
      if (b.kind === 'straight' && ex.mode === 'reps' && s.reps) it.reps = s.reps;
      if (b.kind === 'straight' && ex.mode === 'time' && s.secs) it.secs = s.secs;
      it.note = s.reason;
    }
  }
  plan.title = t.name;
  return plan;
}

export function startTemplate(t: Template, planId?: string) {
  openDraft(templatePlan(t), { templateId: t.id, planId });
}

export function startProgramme(p: Programme, planId?: string) {
  const n = nextProgrammeDay(p, data.sessions, dayKey());
  const plan = programmeSession(p, Math.max(0, n.week), n.day, { eq: data.equipment, library: data.library, history: data.history });
  const info = dayInfo(shift.roster, dayKey());
  if (info.afterNight || info.switchOver) plan.why = [...(plan.why || []), ...shiftAdvice(info, { goal: plan.goal, minutes: plan.minutes, energy: 'normal' }).notes, 'Programme day kept as planned — take it easy, or build a lighter session instead.'];
  openDraft(plan, { programmeId: p.id, programmeWeek: Math.max(0, n.week), programmeDay: n.day, planId });
}

export function startPlanned(p: PlanEntry) {
  if (p.templateId) {
    const t = data.get<Template>(p.templateId);
    if (t) return startTemplate(t, p.id);
  }
  if (p.programmeId) {
    const pr = data.get<Programme>(p.programmeId);
    if (pr) return startProgramme(pr, p.id);
  }
  const adv = todayAdvice({ goal: p.goal || 'circuit', minutes: p.minutes, energy: p.energy || 'normal' }, p.date);
  openDraft(buildSession({ goal: adv.goal, minutes: adv.minutes, place: p.place || 'home', energy: adv.energy, notes: adv.notes }), { planId: p.id });
}
