// The plan engine: turns the roster into a timeline for every day.
//
// Rules follow common shift-work sleep guidance:
//  • a main sleep every 24 h, with a fixed "anchor" window on days off;
//  • a sleep-in plus a long nap before the first night, a short top-up nap before later nights;
//  • one consistent daytime sleep block between consecutive nights;
//  • after the last night, a short recovery sleep, then stay up to a (slightly early) normal bedtime;
//  • bright light in the first half of a night shift, sunglasses / low light on the way home,
//    morning daylight on day-shift runs;
//  • caffeine stops a set number of hours before the next main sleep;
//  • main meal before a night shift, a planned light snack around 01:00–02:00, nothing heavy 00:00–06:00,
//    a portion check at lunch on day shifts;
//  • a 90–120 min walk on the best days of each week, in daylight when possible.
// Every number comes from PlanSettings.

import type { DayPlan, PlanItem, PlanSettings, RosterDay, ShiftType, Switchover } from './models.ts';
import { addDays, at, fmtDuration, fmtTime, HOUR, hm, MIN, tod, weekStart, ymd } from './time.ts';
import { sunTimes } from './sun.ts';

export type ShiftClass = 'night' | 'late' | 'early' | 'day';

export interface Shift {
  date: string;
  typeId: string;
  code: string;
  name: string;
  color: string;
  kind: 'work' | 'standby';
  s: number;
  e: number;
  cls: ShiftClass;
  extra?: boolean;
}

export interface EngineInput {
  days: Record<string, RosterDay | undefined>;
  types: Record<string, ShiftType | undefined>;
  plan: PlanSettings;
}

interface Episode {
  kind: 'sleep' | 'nap';
  s: number;
  e: number;
  title: string;
  why: string;
  main: boolean; // main sleep (not a nap)
  daytime: boolean; // a day sleep after a night shift
}

const overlap = (a1: number, a2: number, b1: number, b2: number) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

export function typeFor(input: EngineInput, date: string): ShiftType | null {
  const d = input.days[date];
  if (!d || d.deleted) return null;
  return input.types[d.typeId] || null;
}

export function classify(s: number, e: number): ShiftClass {
  const d = ymd(s);
  const night = overlap(s, e, at(d, 0), at(d, 360)) + overlap(s, e, at(d, 1440), at(d, 1440 + 360));
  if (night >= 120 * MIN || tod(s) >= 21 * 60) return 'night';
  if (e > at(d, 21 * 60)) return 'late';
  if (tod(s) < 7 * 60) return 'early';
  return 'day';
}

/** Work and on-call blocks that start on a date. */
export function shiftsOn(input: EngineInput, date: string): Shift[] {
  const d = input.days[date];
  if (!d || d.deleted) return [];
  const t = input.types[d.typeId];
  const out: Shift[] = [];
  if (t && t.kind !== 'off') {
    const sm = hm(d.start ?? t.start);
    let em = hm(d.end ?? t.end);
    if (em <= sm) em += 1440;
    const s = at(date, sm);
    const e = at(date, em);
    out.push({ date, typeId: t.id, code: t.code, name: t.name, color: t.color, kind: t.kind, s, e, cls: classify(s, e) });
  }
  if (d.extra) {
    const sm = hm(d.extra.start);
    let em = hm(d.extra.end);
    if (em <= sm) em += 1440;
    const s = at(date, sm);
    const e = at(date, em);
    out.push({ date, typeId: d.typeId, code: 'OT', name: 'Overtime', color: t?.color || '#888888', kind: 'work', s, e, cls: classify(s, e), extra: true });
  }
  return out;
}

export function shiftLabel(input: EngineInput, date: string): string {
  const d = input.days[date];
  const t = typeFor(input, date);
  if (!d || !t) return 'No roster';
  const flag = d.flag === 'swap' ? ' · swap' : d.flag === 'overtime' ? ' · overtime' : '';
  if (t.kind === 'off') return t.name + flag;
  return `${t.code} · ${t.name} ${d.start ?? t.start}–${d.end ?? t.end}${flag}`;
}

/** Plan every day from..to (inclusive, 'YYYY-MM-DD'). */
export function buildPlan(input: EngineInput, from: string, to: string): DayPlan[] {
  const P = input.plan;
  // Work out a little beyond the range so switch-overs at the edges are right,
  // and to whole weeks so walk days can be chosen per week.
  const lo = addDays(weekStart(from), -3);
  const hi = addDays(addDays(weekStart(to), 6), 3);
  const dates: string[] = [];
  for (let d = lo; d <= hi; d = addDays(d, 1)) dates.push(d);

  const all: Shift[] = dates.flatMap((d) => shiftsOn(input, d)).sort((a, b) => a.s - b.s);
  const work = all.filter((s) => s.kind === 'work');
  const commute = P.commuteMin * MIN;
  const prep = P.prepMin * MIN;
  const wind = P.windDownMin * MIN;

  // ---- nights worked, keyed by the evening they start from ----
  const nightBy = new Map<string, Shift>();
  for (const s of work) {
    if (s.cls !== 'night') continue;
    const key = ymd(s.s - 12 * HOUR);
    if (!nightBy.has(key)) nightBy.set(key, s);
  }
  const runOf = new Map<string, { index: number; length: number; blockTod: number }>();
  {
    const keys = [...nightBy.keys()].sort();
    let i = 0;
    while (i < keys.length) {
      let j = i;
      while (j + 1 < keys.length && keys[j + 1] === addDays(keys[j], 1)) j++;
      const len = j - i + 1;
      // consistent day-sleep start for the run: the most common "home and wound down" time of its nights
      const counts = new Map<number, number>();
      for (let k = i; k <= j; k++) {
        const sh = nightBy.get(keys[k])!;
        const b = tod(sh.e + commute + wind);
        counts.set(b, (counts.get(b) || 0) + 1);
      }
      let blockTod = 0;
      let bestN = 0;
      for (const [b, n] of [...counts].sort((a, b) => a[0] - b[0])) if (n > bestN) {
        bestN = n;
        blockTod = b;
      }
      for (let k = i; k <= j; k++) runOf.set(keys[k], { index: k - i + 1, length: len, blockTod });
      i = j + 1;
    }
  }

  const eps: Episode[] = [];
  const busyByWork = (s: number, e: number) => work.some((w) => overlap(s, e, w.s - commute, w.e + commute) > 0);
  const lastWake = (t: number) => {
    let best = -Infinity;
    for (const ep of eps) if (ep.e <= t && ep.e > best) best = ep.e;
    return best === -Infinity ? t - 16 * HOUR : best;
  };
  const freeSlot = (from: number, to: number, len: number) => {
    for (let t = from; t + len <= to; t += 15 * MIN) {
      if (!busyByWork(t, t + len) && !eps.some((ep) => overlap(t, t + len, ep.s, ep.e) > 0)) return t;
    }
    return null;
  };

  for (let i = 1; i < dates.length - 1; i++) {
    const D = dates[i];
    const S = nightBy.get(D);
    if (S) {
      // ---------- a night shift covers D → D+1 ----------
      const leave = S.s - commute;
      const napEnd = leave - P.napBufferMin * MIN;
      const first = !nightBy.get(addDays(D, -1));
      const run = runOf.get(D)!;
      let napped = false;
      if (first && P.firstNightNap === 'afternoon') {
        let ns = at(D, hm(P.afternoonNapStart));
        const long = P.napLongMin * MIN;
        for (const w of work) if (w !== S && overlap(ns - commute, ns + long + commute, w.s, w.e) > 0) ns = Math.max(ns, w.e + commute + 30 * MIN);
        const pw = lastWake(ns);
        if (ns < pw + 2 * HOUR) ns = pw + 2 * HOUR;
        if (ns + long <= napEnd - HOUR && !busyByWork(ns, ns + long)) {
          eps.push({
            kind: 'nap', s: ns, e: ns + long, main: false, daytime: false,
            title: tod(ns) >= 18 * 60 ? 'Evening nap · 90 min' : 'Afternoon nap · 90 min',
            why: `A full sleep cycle before your first night — you'll be up until ${fmtTime(S.e)}.`,
          });
          napped = true;
          if (napEnd - (ns + long) >= P.topUpIfAwakeH * HOUR) {
            const sn = napEnd - P.napShortMin * MIN;
            eps.push({ kind: 'nap', s: sn, e: napEnd, main: false, daytime: false, title: `Top-up nap · ${P.napShortMin} min`, why: `Short top-up before leaving — too short to wake groggy for the ${fmtTime(S.s)} start.` });
          }
        }
      }
      if (!napped) {
        const awakeH = (napEnd - lastWake(napEnd)) / HOUR;
        const len = awakeH >= P.longNapIfAwakeH ? P.napLongMin : awakeH >= P.shortNapIfAwakeH ? P.napShortMin : 0;
        if (len) {
          const ns = napEnd - len * MIN;
          if (!busyByWork(ns, napEnd) && !eps.some((ep) => overlap(ns, napEnd, ep.s, ep.e) > 0)) {
            eps.push({
              kind: 'nap', s: ns, e: napEnd, main: false, daytime: false,
              title: len === P.napLongMin ? `Pre-night nap · ${len} min` : `Power nap · ${len} min`,
              why: len === P.napLongMin
                ? `A full 90-min cycle — you've been up ${Math.round(awakeH)} h and work until ${fmtTime(S.e)}.`
                : `Short enough to wake clear before the ${fmtTime(S.s)} start.`,
            });
          }
        }
      }
      // day sleep after the shift
      const bedStart = S.e + commute + wind;
      const next = nightBy.get(addDays(D, 1));
      if (next) {
        const blockS = at(ymd(S.e), run.blockTod);
        const s = Math.max(blockS, bedStart);
        let e = Math.max(blockS + P.dayBlockMin * MIN, s + P.dayBlockMin * MIN - HOUR);
        e = Math.min(e, next.s - commute - 3 * HOUR);
        eps.push({
          kind: 'sleep', s, e, main: true, daytime: true, title: 'Day sleep',
          why: run.length > 1
            ? `Same block every day of this ${run.length}-night run — dark, quiet room, phone on silent.`
            : 'Dark, quiet room, phone on silent.',
        });
      } else {
        const nw = work.find((w) => w.s > S.e && w !== S);
        if (nw && nw.s - bedStart < 14 * HOUR) {
          const e = Math.min(bedStart + P.dayBlockMin * MIN, nw.s - commute - prep);
          eps.push({ kind: 'sleep', s: bedStart, e: Math.max(bedStart + HOUR, e), main: true, daytime: true, title: 'Day sleep', why: `Back on shift at ${fmtTime(nw.s)} — sleep as long as the gap allows.` });
        } else {
          eps.push({
            kind: 'sleep', s: bedStart, e: bedStart + P.recoverySleepMin * MIN, main: true, daytime: true, title: 'Recovery sleep',
            why: `Just ${fmtDuration(P.recoverySleepMin * MIN)}, then stay up until a normal bedtime to flip back to days.`,
          });
        }
      }
    } else {
      // ---------- a normal night D → D+1 ----------
      const D1 = addDays(D, 1);
      const recoveryNight = !!nightBy.get(addDays(D, -1));
      const beforeFirstNight = !!nightBy.get(D1);
      let bed = at(D, hm(recoveryNight ? P.recoveryBedtime : P.offBed));
      let wake = at(D1, hm(P.offWake));
      if (beforeFirstNight) wake = at(D1, hm(P.sleepInUntil));
      const endPrev = work.filter((w) => w.e > at(D, 12 * 60) && w.e <= at(D1, 4 * 60)).reduce((m, w) => Math.max(m, w.e), 0);
      const earliestBed = endPrev ? endPrev + commute + wind : 0;
      const nextW = work.find((w) => w.s >= at(D1, 60) && w.s <= at(D1, 14 * 60));
      const wakeLimit = nextW ? nextW.s - commute - prep : 0;
      if (wakeLimit && wake > wakeLimit) wake = wakeLimit;
      if (wake - bed < P.sleepNeedMin * MIN) bed = Math.max(wake - P.sleepNeedMin * MIN, at(D, 21 * 60));
      if (earliestBed && bed < earliestBed) bed = earliestBed;
      if (wake < bed + HOUR) wake = bed + HOUR;
      const offBoth = !all.some((w) => w.date === D || w.date === D1) && !recoveryNight && !beforeFirstNight;
      let title = offBoth ? 'Anchor sleep' : 'Sleep';
      let why: string;
      if (beforeFirstNight) {
        title = 'Sleep in';
        why = wakeLimit && wake === wakeLimit
          ? `Can't sleep in — shift at ${fmtTime(nextW!.s)}. The nap before tomorrow night makes up for it.`
          : `Sleep in until ${fmtTime(wake)} — banks rest before your first night.`;
      } else if (recoveryNight) why = 'First normal night after nights — a slightly early bedtime helps you reset.';
      else if (wakeLimit && wake === wakeLimit) why = `Early start at ${fmtTime(nextW!.s)} — up at ${fmtTime(wake)}, so bed by ${fmtTime(bed)}.`;
      else if (earliestBed && bed === earliestBed) why = `Late finish at ${fmtTime(endPrev)} — wind down first, then sleep.`;
      else if (offBoth) why = 'Same window every day off keeps your body clock anchored.';
      else why = 'Main sleep — keep it at the same time when you can.';
      eps.push({ kind: 'sleep', s: bed, e: wake, main: true, daytime: false, title, why });
      const short = wake - bed < (P.sleepNeedMin - 45) * MIN;
      if (short && !beforeFirstNight) {
        const t = freeSlot(at(D1, 13 * 60 + 30), at(D1, 16 * 60 + 30), P.napShortMin * MIN);
        if (t != null) eps.push({ kind: 'nap', s: t, e: t + P.napShortMin * MIN, main: false, daytime: false, title: `Catch-up nap · ${P.napShortMin} min`, why: `Last night was only ${fmtDuration(wake - bed)} — a short nap tops you up without spoiling tonight.` });
      }
    }
  }

  // Keep sleep clear of shifts (a manual edit can create clashes).
  for (const ep of eps) {
    for (const w of work) {
      if (overlap(ep.s, ep.e, w.s - commute, w.e + commute) <= 0) continue;
      if (ep.s >= w.s - commute) ep.s = Math.max(ep.s, w.e + commute);
      else ep.e = Math.min(ep.e, w.s - commute - (ep.main ? prep : 0));
    }
  }
  const episodes = eps.filter((ep) => ep.e - ep.s >= 10 * MIN).sort((a, b) => a.s - b.s);
  const asleepAt = (t: number) => episodes.some((ep) => t >= ep.s && t < ep.e);
  const busyAt = (t: number, len = 0) => asleepAt(t) || episodes.some((ep) => overlap(t, t + len, ep.s, ep.e) > 0) || work.some((w) => overlap(t, t + Math.max(len, 1), w.s - commute, w.e + commute) > 0);

  // ---------- items per day ----------
  const byDay = new Map<string, PlanItem[]>();
  const add = (it: PlanItem) => {
    const d = ymd(it.start);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(it);
  };
  const id = (k: string, t: number) => `${k}-${t}`;

  for (const s of all) {
    if (s.kind === 'standby') {
      add({ id: id('standby', s.s), kind: 'standby', title: `${s.name} ${fmtTime(s.s)}–${fmtTime(s.e)}`, start: s.s, end: s.e, why: 'On call — the plan stays as a normal day; keep your usual bedtime.' });
      continue;
    }
    const run = s.cls === 'night' ? runOf.get(ymd(s.s - 12 * HOUR)) : undefined;
    const why = s.extra
      ? 'Overtime — the plan shifts sleep and meals around it.'
      : s.cls === 'night'
        ? run && run.length > 1 ? `Night ${run.index} of ${run.length} in this run.` : 'Single night shift.'
        : s.cls === 'late' ? 'Late finish — bedtime moves later.'
          : s.cls === 'early' ? 'Early start — bedtime moves earlier.' : 'Day shift — morning light and a steady lunch keep you on days.';
    add({
      id: id('shift', s.s), kind: 'shift', title: `${s.code} · ${s.name}`, start: s.s, end: s.e, why,
      alerts: [{ kind: 'leave', at: s.s - commute, title: `Leave for ${s.name.toLowerCase()} shift`, body: `${s.code} starts at ${fmtTime(s.s)}.` }],
    });
    if (s.cls === 'night') {
      const le = s.s + (s.e - s.s) * P.brightLightShare;
      add({
        id: id('light', s.s), kind: 'light', title: 'Bright light', start: s.s, end: le,
        why: 'Bright light in the first half of the night keeps you alert and moves your clock later.',
        alerts: [{ kind: 'light', at: s.s, title: 'Bright light now', body: `Keep it bright until ${fmtTime(le)}.` }],
      });
      const dEnd = ymd(s.e);
      const sun = sunTimes(dEnd, P.lat, P.lon);
      const home = s.e + commute;
      const nextSleep = episodes.find((ep) => ep.main && ep.s >= s.e);
      const sunny = sun.sunrise < home;
      add({
        id: id('sun', s.e), kind: 'sunglasses', title: sunny ? 'Sunglasses on the way home' : 'Keep light low on the way home', start: s.e, end: home,
        why: sunny
          ? `Sunrise ${fmtTime(sun.sunrise)} — morning light would tell your body it's daytime before your ${nextSleep ? fmtTime(nextSleep.s) : ''} sleep.`.replace(' before your  sleep', '')
          : `Still dark at ${fmtTime(s.e)} — keep it that way: dim lights at home, no bright screens.`,
        alerts: [{ kind: 'sunglasses', at: s.e - 10 * MIN, title: sunny ? 'Sunglasses for the way home' : 'Keep the light low going home', body: sunny ? `Sunrise was ${fmtTime(sun.sunrise)}.` : 'Dim lights at home.' }],
      });
      // night eating window
      const core = ymd(s.s + 6 * HOUR) === ymd(s.s) && tod(s.s) < 6 * 60 ? ymd(s.s) : ymd(s.s + 12 * HOUR);
      const nh1 = at(core, hm(P.noHeavyStart));
      const nh2 = at(core, hm(P.noHeavyEnd) || 1440);
      if (overlap(nh1, nh2, s.s, s.e) > 0) {
        add({ id: id('nomeal', nh1), kind: 'nomeal', title: 'No heavy meals', start: Math.max(nh1, s.s), end: Math.min(nh2, s.e), why: 'Digestion is slow at night — heavy food now sits badly and feeds cravings.' });
      }
      const sn = (at(core, hm(P.snackStart)) + at(core, hm(P.snackEnd))) / 2;
      if (sn > s.s && sn < s.e) {
        add({
          id: id('snack', sn), kind: 'snack', title: 'Planned light snack', start: sn,
          why: 'Planned ahead so cravings don\'t decide for you — fruit, a boiled egg or a few nuts.',
          alerts: [{ kind: 'snack', at: sn, title: 'Planned snack time', body: 'Something light: fruit, a boiled egg or a few nuts.' }],
        });
      }
      add({ id: id('bfl', home), kind: 'meal', title: 'Light breakfast', start: home + 5 * MIN, why: 'Small, so hunger doesn\'t wake you and a full stomach doesn\'t keep you up.' });
    }
  }

  for (const ep of episodes) {
    if (ep.kind === 'sleep') {
      add({
        id: id('sleep', ep.s), kind: 'sleep', title: ep.title, start: ep.s, end: ep.e, why: ep.why,
        alerts: [
          { kind: 'bed', at: ep.s, title: `${ep.title} — time for bed`, body: `Wake-up at ${fmtTime(ep.e)}.` },
          { kind: 'wake', at: ep.e, title: 'Wake up', body: `${ep.title} ${fmtTime(ep.s)}–${fmtTime(ep.e)} is over.` },
        ],
      });
      // caffeine cut-off before every main sleep
      const cut = ep.s - P.caffeineCutoffH * HOUR;
      const prevEnd = episodes.filter((x) => x.main && x.e <= ep.s).reduce((m, x) => Math.max(m, x.e), 0);
      if (cut > prevEnd) {
        add({
          id: id('caf', cut), kind: 'caffeine', title: 'Last caffeine', start: cut,
          why: `${P.caffeineCutoffH} h before your ${fmtTime(ep.s)} sleep — caffeine lingers for hours.`,
          alerts: [{ kind: 'caffeine', at: cut, title: 'Last caffeine', body: `Next sleep at ${fmtTime(ep.s)}.` }],
        });
      }
    } else {
      add({
        id: id('nap', ep.s), kind: 'nap', title: ep.title, start: ep.s, end: ep.e, why: ep.why,
        alerts: [
          { kind: 'napStart', at: ep.s, title: ep.title, body: `Alarm at ${fmtTime(ep.e)}.` },
          { kind: 'napEnd', at: ep.e, title: 'Nap over — up you get', body: 'Light on, a glass of water, move around.' },
        ],
      });
    }
  }

  // ---------- per-date pieces: daylight, meals, walk ----------
  const plans = new Map<string, DayPlan>();
  for (let i = 1; i < dates.length - 1; i++) {
    const D = dates[i];
    const sun = sunTimes(D, P.lat, P.lon);
    const dayShifts = work.filter((w) => w.date === D && !w.extra);
    const mainShift = dayShifts[0];
    const recovery = !!nightBy.get(addDays(D, -1)) && !nightBy.get(D);
    const items = byDay.get(D) || [];

    // morning daylight on day-shift days
    if (mainShift && (mainShift.cls === 'early' || mainShift.cls === 'day')) {
      const woke = episodes.find((ep) => ep.main && ymd(ep.e) === D && tod(ep.e) < 12 * 60);
      const wakeT = woke ? woke.e : at(D, hm(P.offWake));
      if (sun.sunrise > mainShift.s - commute) {
        items.push({ id: id('ml', sun.sunrise), kind: 'light', title: 'Daylight on your first break', start: Math.max(sun.sunrise, mainShift.s + 30 * MIN), end: Math.max(sun.sunrise, mainShift.s + 30 * MIN) + P.morningLightMin * MIN, why: `Sunrise is ${fmtTime(sun.sunrise)}, after you leave — step outside on a break to keep set for days.`, alerts: [{ kind: 'light', at: Math.max(sun.sunrise, mainShift.s + 30 * MIN), title: 'Daylight break', body: 'A few minutes outside keeps you set for day shifts.' }] });
      } else {
        const t = Math.max(wakeT + 10 * MIN, sun.sunrise);
        items.push({ id: id('ml', t), kind: 'light', title: 'Morning daylight', start: t, end: t + P.morningLightMin * MIN, why: 'Daylight soon after waking keeps your clock set for day shifts — walk or ride part of the way in.', alerts: [{ kind: 'light', at: t, title: 'Morning daylight', body: 'Get outside or by a bright window.' }] });
      }
    }
    if (recovery) {
      const rs = episodes.find((ep) => ep.daytime && ymd(ep.e) === D);
      if (rs) {
        const t = Math.max(rs.e + 30 * MIN, sun.sunrise);
        if (t + HOUR < sun.sunset) items.push({ id: id('rl', t), kind: 'light', title: 'Afternoon daylight', start: t, end: t + HOUR, why: 'Outdoor light after the recovery sleep helps flip your clock back to days.', alerts: [{ kind: 'light', at: t, title: 'Get outside', body: 'Daylight now helps you reset to days.' }] });
      }
    }

    // meals
    const meal = (title: string, t: number, why: string) => {
      if (asleepAt(t)) return;
      items.push({ id: id('meal', t), kind: 'meal', title, start: t, why, alerts: [{ kind: 'meal', at: t, title, body: why }] });
    };
    const morning = episodes.find((ep) => ep.main && !ep.daytime && ymd(ep.e) === D && tod(ep.e) >= 180 && tod(ep.e) <= 690);
    if (morning) {
      let t = morning.e + P.breakfastAfterWakeMin * MIN;
      if (mainShift && t > mainShift.s - commute - 5 * MIN) t = morning.e + 10 * MIN;
      meal('Breakfast', t, 'A proper breakfast soon after waking anchors your day.');
    }
    const lunch = at(D, hm(P.lunchTime));
    const lunchShift = work.find((w) => lunch >= w.s && lunch < w.e && w.cls !== 'night');
    if (!asleepAt(lunch)) {
      if (lunchShift && (lunchShift.cls === 'early' || lunchShift.cls === 'day')) meal('Lunch — portion check', lunch, 'Your big-lunch moment: one plate, protein and veg first, stop before you feel full.');
      else if (!work.some((w) => lunch >= w.s - commute && lunch < w.e)) meal('Lunch', lunch, 'Regular meal times help keep your body clock steady.');
    }
    let dinner = at(D, hm(P.dinnerTime));
    const nightAhead = work.find((w) => w.cls === 'night' && w.s > dinner - P.mealLeadMin * MIN && w.s - dinner <= 8 * HOUR);
    const onShiftAtDinner = work.find((w) => dinner >= w.s && dinner < w.e);
    if (nightAhead) {
      dinner = Math.min(dinner, nightAhead.s - P.mealLeadMin * MIN);
      const napClash = episodes.find((ep) => dinner >= ep.s && dinner < ep.e);
      if (napClash) dinner = napClash.e + 15 * MIN;
      meal('Main meal before the shift', dinner, `Your biggest meal of the day — eat it now so nothing heavy is needed between ${P.noHeavyStart} and ${P.noHeavyEnd}.`);
    } else if (onShiftAtDinner && onShiftAtDinner.cls === 'late') {
      meal('Planned meal on shift', dinner, 'Planned meal break so you\'re not starving at the end of a late shift.');
    } else if (!onShiftAtDinner) {
      meal('Dinner', dinner, 'Last main meal of the day, a few hours before bed.');
    }

    items.sort((a, b) => a.start - b.start || (a.end ? 0 : 1));
    byDay.set(D, items);

    // switch-over
    let switchover: Switchover | null = null;
    if (nightBy.get(D) && !nightBy.get(addDays(D, -1))) switchover = 'day-night';
    else if (recovery) {
      const nextWork = work.find((w) => w.s > at(D, 0) && w.cls !== 'night');
      switchover = nextWork && nextWork.s - at(D, 0) < 48 * HOUR && ymd(nextWork.s) <= addDays(D, 1) ? 'night-day' : 'night-off';
    } else if (mainShift) {
      const prevEnd = work.filter((w) => w.e <= mainShift.s && w !== mainShift).reduce((m, w) => Math.max(m, w.e), 0);
      if (prevEnd && mainShift.s - prevEnd < P.quickReturnH * HOUR) switchover = 'quick-return';
    }
    const run = runOf.get(D) || null;
    plans.set(D, {
      date: D,
      items,
      shiftLabel: shiftLabel(input, D),
      typeId: input.days[D] && !input.days[D]!.deleted ? input.days[D]!.typeId : null,
      switchover,
      nightRun: run ? { index: run.index, length: run.length } : null,
      recovery,
      afterNight: work.some((w) => w.cls === 'night' && ymd(w.e) === D && w.e > at(D, 0)),
      walk: false,
      sunrise: sun.sunrise,
      sunset: sun.sunset,
    });
  }

  // ---------- walk: the best days of each Monday–Sunday week ----------
  const walkLen = P.walkMin * MIN;
  const weeks = new Map<string, { D: string; t: number; score: number; light: number }[]>();
  for (const [D, plan] of plans) {
    const busy = plan.items.filter((it) => it.kind === 'meal').map((it) => [it.start - 15 * MIN, it.start + 30 * MIN] as const);
    let best: { t: number; light: number } | null = null;
    const rec = plan.recovery;
    for (let t = at(D, 7 * 60); t + walkLen <= at(D, 21 * 60 + 30); t += 15 * MIN) {
      if (busyAt(t, walkLen)) continue;
      if (busy.some(([a, b]) => overlap(t, t + walkLen, a, b) > 0)) continue;
      const light = overlap(t, t + walkLen, plan.sunrise, plan.sunset);
      if (!best || light > best.light + 5 * MIN) best = { t, light };
    }
    if (!best) continue;
    const offDay = !work.some((w) => w.date === D);
    const score = (offDay ? 3 : 1) + (rec ? 1.5 : 0) + (best.light / walkLen) * 2 - (plan.afterNight && !rec ? 0.5 : 0);
    const wk = weekStart(D);
    if (!weeks.has(wk)) weeks.set(wk, []);
    weeks.get(wk)!.push({ D, t: best.t, score, light: best.light });
  }
  for (const list of weeks.values()) {
    list.sort((a, b) => b.score - a.score || (a.D < b.D ? -1 : 1));
    for (const c of list.slice(0, Math.max(0, P.walkDaysPerWeek))) {
      const plan = plans.get(c.D)!;
      plan.walk = true;
      const end = c.t + walkLen;
      const why = c.light >= walkLen - MIN
        ? `${P.walkMin} min in daylight — light and movement both help set your clock.`
        : c.light > 0
          ? `Starts in daylight; sunset is ${fmtTime(plan.sunset)}.`
          : 'No daylight free today — an evening walk still counts.';
      plan.items.push({ id: id('walk', c.t), kind: 'walk', title: `Walk · ${P.walkMin} min`, start: c.t, end, why, alerts: [{ kind: 'walk', at: c.t, title: 'Walk time', body: `${fmtTime(c.t)}–${fmtTime(end)}. ${why}` }] });
      plan.items.sort((a, b) => a.start - b.start);
    }
  }

  const out: DayPlan[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const p = plans.get(d);
    if (p) out.push(p);
  }
  return out;
}

/** Items that touch the 24 h of a date (for the ring), including ones that began the day before. */
export function itemsTouching(plans: DayPlan[], date: string): PlanItem[] {
  const s = at(date, 0);
  const e = at(date, 1440);
  const seen = new Set<string>();
  const out: PlanItem[] = [];
  for (const p of plans) for (const it of p.items) {
    const end = it.end ?? it.start;
    if (end >= s && it.start < e && !seen.has(it.id)) {
      seen.add(it.id);
      out.push(it);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function nextUp(plans: DayPlan[], now: number): PlanItem | null {
  let best: PlanItem | null = null;
  for (const p of plans) for (const it of p.items) {
    if (it.kind === 'nomeal') continue;
    if (it.start > now && (!best || it.start < best.start)) best = it;
  }
  return best;
}

export function currentItems(plans: DayPlan[], now: number): PlanItem[] {
  const out: PlanItem[] = [];
  for (const p of plans) for (const it of p.items) if (it.end && it.start <= now && it.end > now) out.push(it);
  return out;
}
