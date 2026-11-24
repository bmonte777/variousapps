// The recording in progress (Recomp › Track) and the saved walks and rides.
//
// The phone records (TrackerService); this keeps the screens up to date by reading the new fixes
// every 2 seconds while the app is open, and does nothing while it is closed. When the app opens
// again it reads everything recorded meanwhile. A recording that was finished but not saved (the
// app was closed on the summary) comes back as the summary.

import { ui as hub } from '../../../lib/ui.svelte';
import { L } from '../../../lib/tr.svelte';
import * as lg from '../../recomp/lib/log';
import { recomp } from '../../recomp/lib/store.svelte';
import { locale } from '../../recomp/lib/text';
import { addToLog, build, removeFromLog, stillLogged, type Activity, type Stored } from './activity';
import { allActs, deleteAct, getRoute, putAct } from './db';
import { getEngine, type Access, type Labels } from './engine';
import { clean, fromPts, partOfDay, stats, thumbPath, type ActType, type Fix, type Pt, type Stats } from './geo';

export type Phase = 'idle' | 'starting' | 'recording' | 'paused' | 'finished';

/** "Morning walk", "Evening ride"… (each phrase written out, so the Portuguese is checked). */
export function defaultName(type: ActType, startedAt: number): string {
  const p = partOfDay(startedAt);
  if (type === 'ride') return p === 'Morning' ? L('Morning ride') : p === 'Afternoon' ? L('Afternoon ride') : p === 'Evening' ? L('Evening ride') : L('Night ride');
  return p === 'Morning' ? L('Morning walk') : p === 'Afternoon' ? L('Afternoon walk') : p === 'Evening' ? L('Evening walk') : L('Night walk');
}

export function labels(): Labels {
  return {
    walk: L('Walk'),
    ride: L('Bike ride'),
    paused: L('Paused'),
    pause: L('Pause'),
    resume: L('Resume'),
    waiting: L('Waiting for GPS…'),
    gpsOff: L('Turn on location (GPS)'),
    channel: L('Walk and ride tracking'),
  };
}

/** Your latest weight from the daily log (for the calories), or null. */
export function latestWeight(): number | null {
  void recomp.version;
  const ks = lg.weightsUpTo(recomp.log, lg.keyOf(new Date()));
  return ks.length ? recomp.log.days[ks[ks.length - 1]].w ?? null : null;
}

export function kmText(m: number, digits = 2): string {
  return (m / 1000).toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function numText(v: number, digits = 1): string {
  return v.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export interface Draft {
  act: Activity;
  pts: Pt[];
  track: Fix[];
}

class Session {
  phase: Phase = $state('idle');
  type: ActType = $state('walk');
  startedAt = $state(0);
  endedAt = $state(0);
  pausedMs = $state(0);
  pauseStart = $state(0);
  raw: Fix[] = $state.raw([]);
  now = $state(Date.now());
  access: Access | null = $state(null);
  gps = $state(true);
  draft: Draft | null = $state.raw(null);
  busy = $state(false);

  acts: Activity[] = $state([]);
  loaded = $state(false);

  private timer: ReturnType<typeof setInterval> | null = null;
  private booted = false;
  private polling = false;

  get recording() {
    return this.phase === 'recording' || this.phase === 'paused';
  }

  track: Fix[] = $derived(clean(this.raw, this.type));
  live: Stats = $derived.by(() => {
    const end = this.phase === 'finished' ? this.endedAt : this.now;
    const paused = this.pausedMs + (this.phase === 'paused' && this.pauseStart ? end - this.pauseStart : 0);
    return stats(this.track, this.type, { startedAt: this.startedAt || end, endedAt: end, pausedMs: paused }, null);
  });
  /** the newest fix, for the "you are here" dot and the accuracy */
  last: Fix | null = $derived(this.raw.length ? this.raw[this.raw.length - 1] : null);

  // ---------------------------------------------------------------- start-up
  async boot() {
    if (this.booted) return;
    this.booted = true;
    const onVis = () => {
      if (document.visibilityState === 'visible') void this.sync();
    };
    document.addEventListener('visibilitychange', onVis);
    await this.sync();
  }

  async loadActs() {
    try {
      this.acts = await allActs();
    } catch {
      this.acts = [];
    }
    this.loaded = true;
  }

  /** Read the phone's state and every fix not seen yet. */
  async sync() {
    const e = getEngine();
    let s;
    try {
      s = await e.status();
    } catch {
      return;
    }
    this.gps = s.gps;
    if (s.active || s.finished) {
      if (s.startedAt !== this.startedAt) this.raw = [];
      this.type = s.type;
      this.startedAt = s.startedAt;
      this.pausedMs = s.pausedMs;
      this.pauseStart = s.pauseStart;
      this.endedAt = s.endedAt;
      await this.pull();
    }
    if (s.active) {
      this.phase = s.paused ? 'paused' : 'recording';
      this.tick();
    } else if (s.finished && s.startedAt) {
      this.stopTick();
      if (!this.draft) this.makeDraft();
      this.phase = 'finished';
    } else {
      this.stopTick();
      if (this.phase !== 'starting') this.phase = 'idle';
    }
  }

  private async pull() {
    if (this.polling) return;
    this.polling = true;
    try {
      const r = await getEngine().points(this.raw.length);
      if (r.fixes.length) this.raw = [...this.raw, ...r.fixes];
      else if (r.total < this.raw.length) this.raw = (await getEngine().points(0)).fixes; // a new recording
    } catch {
      /* try again on the next tick */
    } finally {
      this.polling = false;
    }
  }

  private tick() {
    if (this.timer) return;
    let n = 0;
    this.timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      this.now = Date.now();
      if (++n % 2 === 0) void this.sync();
    }, 1000);
  }
  private stopTick() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // ---------------------------------------------------------------- controls
  async checkAccess(): Promise<Access> {
    const a = await getEngine().access();
    this.access = a;
    this.gps = a.gps;
    return a;
  }

  async start(type: ActType) {
    if (this.recording || this.busy) return;
    this.busy = true;
    const prev = this.phase;
    this.phase = 'starting';
    try {
      let a = await this.checkAccess();
      if (!a.location) a = this.access = await getEngine().requestAccess();
      if (!a.location) {
        hub.say(L('Recomp Hub needs your location to record the route.'), 'error');
        this.phase = prev === 'starting' ? 'idle' : prev;
        return;
      }
      this.raw = [];
      this.draft = null;
      this.type = type;
      await getEngine().start(type, labels());
      this.startedAt = Date.now();
      this.pausedMs = 0;
      this.pauseStart = 0;
      this.endedAt = 0;
      this.now = Date.now();
      this.phase = 'recording';
      this.tick();
      void this.sync();
    } catch {
      hub.say(L('The recording could not start. Check the location permission and try again.'), 'error');
      this.phase = 'idle';
    } finally {
      this.busy = false;
    }
  }

  async pause() {
    if (this.phase !== 'recording') return;
    this.phase = 'paused';
    this.pauseStart = Date.now();
    await getEngine().pause();
    void this.sync();
  }

  async resume() {
    if (this.phase !== 'paused') return;
    this.pausedMs += Date.now() - this.pauseStart;
    this.pauseStart = 0;
    this.phase = 'recording';
    await getEngine().resume();
    void this.sync();
  }

  async finish() {
    if (!this.recording) return;
    this.busy = true;
    try {
      await getEngine().stop();
      this.stopTick();
      const s = await getEngine().status();
      this.endedAt = s.endedAt || Date.now();
      this.pausedMs = s.pausedMs;
      this.pauseStart = 0;
      this.startedAt = s.startedAt || this.startedAt;
      await this.pull();
      this.makeDraft();
      this.phase = 'finished';
    } finally {
      this.busy = false;
    }
  }

  private makeDraft() {
    const times = { startedAt: this.startedAt, endedAt: this.endedAt || Date.now(), pausedMs: this.pausedMs };
    this.draft = build(this.raw, this.type, times, { name: defaultName(this.type, this.startedAt), weightKg: latestWeight(), thumb: (t) => thumbPath(t, 120, 84) });
  }

  /** Save the finished recording; optionally put it into the daily log. Returns the saved id. */
  async save(o: { name: string; walkType: string; toLog: boolean }): Promise<string | null> {
    const d = this.draft;
    if (!d || this.busy) return null;
    this.busy = true;
    try {
      const act: Activity = { ...d.act, name: o.name.trim() || d.act.name, walkType: d.act.type === 'walk' ? o.walkType : null };
      if (o.toLog) this.logInto(act, o.walkType);
      try {
        await putAct(act, d.pts);
      } catch (e) {
        // not saved: take the log entry back out, so trying again never logs it twice
        if (act.logged) {
          removeFromLog(recomp.log, act.logged);
          recomp.saveLog();
        }
        throw e;
      }
      await getEngine().clear();
      this.draft = null;
      this.raw = [];
      this.phase = 'idle';
      this.startedAt = this.endedAt = this.pausedMs = 0;
      await this.loadActs();
      hub.say(o.toLog && act.logged ? L('Saved, and added to the daily log') : L('Saved'), 'ok');
      return act.id;
    } catch (e) {
      console.error('Track: save failed', e);
      hub.say(L('Could not save. Try again.'), 'error');
      return null;
    } finally {
      this.busy = false;
    }
  }

  async discard() {
    await getEngine().clear();
    this.draft = null;
    this.raw = [];
    this.phase = 'idle';
    this.startedAt = this.endedAt = this.pausedMs = 0;
  }

  /** Puts the activity into the Recomp log (and notes where), saving the log. */
  private logInto(act: Activity, walkType: string): boolean {
    const note = L('Bike ride · {0} km', kmText(act.stats.distance, 1));
    const r = addToLog(recomp.log, act, walkType, note);
    if (typeof r === 'string') {
      hub.say(L('This one is too short for the daily log (it needs at least a minute).'), 'error');
      return false;
    }
    act.logged = r;
    recomp.saveLog();
    return true;
  }

  // ---------------------------------------------------------------- saved activities
  async route(id: string): Promise<Stored | null> {
    const a = this.acts.find((x) => x.id === id);
    if (!a) return null;
    return { ...a, pts: await getRoute(id) };
  }
  trackOf(s: Stored): Fix[] {
    return fromPts(s.pts, s.startedAt);
  }
  isLogged(a: Activity): boolean {
    void recomp.version;
    return stillLogged(recomp.log, a.logged);
  }
  async addLog(a: Activity) {
    const copy: Activity = $state.snapshot(a) as Activity;
    if (this.logInto(copy, copy.walkType ?? lg.WALK_TYPES[0])) {
      await putAct(copy);
      await this.loadActs();
      hub.say(L('Added to the daily log'), 'ok');
    }
  }
  async rename(a: Activity, name: string) {
    const copy: Activity = { ...($state.snapshot(a) as Activity), name: name.trim() || a.name };
    await putAct(copy);
    await this.loadActs();
  }
  async remove(a: Activity, alsoLog: boolean) {
    if (alsoLog && a.logged && stillLogged(recomp.log, a.logged)) {
      removeFromLog(recomp.log, a.logged);
      recomp.saveLog();
    }
    await deleteAct(a.id);
    await this.loadActs();
    hub.say(L('Activity deleted'), 'ok');
  }

  async openSettings(target: 'app' | 'gps') {
    await getEngine().openSettings(target);
  }
}

export const session = new Session();
