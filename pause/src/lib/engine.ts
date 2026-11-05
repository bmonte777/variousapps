import {
  DEFAULT_SETTINGS,
  REMINDER_META,
  REMINDER_ORDER,
  normalizeExe,
  type ReminderConfig,
  type ReminderId,
  type ReminderStyle,
  type Settings,
} from './config';

export type NotificationState =
  | 'not_present'
  | 'busy'
  | 'fullscreen_d3d'
  | 'presentation'
  | 'accepts'
  | 'quiet_time'
  | 'app'
  | 'unknown';

export interface SystemSnapshot {
  idleSeconds: number;
  locked: boolean;
  notificationState: NotificationState;
  fullscreen: boolean;
  presentationMode: boolean;
  busy: boolean;
  dnd: boolean;
  foregroundExe: string | null;
  foregroundTitle: string | null;
}

export const EMPTY_SYSTEM: SystemSnapshot = {
  idleSeconds: 0,
  locked: false,
  notificationState: 'accepts',
  fullscreen: false,
  presentationMode: false,
  busy: false,
  dnd: false,
  foregroundExe: null,
  foregroundTitle: null,
};

export type QuietReason =
  | 'locked'
  | 'fullscreen'
  | 'presentation'
  | 'busy'
  | 'quiet-app'
  | 'dnd'
  | null;

export type ReminderOutcome = 'taken' | 'skipped' | 'snoozed' | 'ignored';

export interface ActiveReminder {
  sessionId: string;
  kind: ReminderId;
  style: ReminderStyle;
  title: string;
  instruction: string;
  startedAt: number;
  endsAt: number;
  durationSec: number;
  strictUntil: number | null;
  waterGlasses: number;
  waterGoal: number;
  moveMinutes: number;
  auto: boolean;
}

export type EngineEvent =
  | { type: 'show'; mode: 'break' | 'overlay'; active: ActiveReminder }
  | { type: 'hide'; sessionId: string }
  | {
      type: 'stats';
      outcome: ReminderOutcome;
      kind: ReminderId;
      at: number;
      focusSec: number;
      waterDelta: number;
      sessionId: string;
    }
  | { type: 'reset'; reason: 'idle' | 'resume' | 'settings'; at: number }
  | { type: 'notice'; message: string; tone: 'info' | 'warn' };

export interface NextBreak {
  kind: ReminderId;
  at: number;
  intervalMin: number;
  progress: number;
  remainingSec: number;
}

export interface EngineSnapshot {
  active: ActiveReminder | null;
  paused: boolean;
  pausedUntil: number | null;
  pausedIndefinite: boolean;
  pauseRemainingSec: number;
  next: NextBreak | null;
  quietReason: QuietReason;
  quietApp: string | null;
  gentleFront: boolean;
  foregroundExe: string | null;
  away: boolean;
  focusSec: number;
  now: number;
}

interface TimerState {
  nextAt: number;
}

const MINUTE = 60_000;
const OVERLAY_TIMEOUT_MS = 120_000;
const SLEEP_GAP_MS = 5_000;
const OTHER_DUE_DEFER_MS = 30_000;
const SNOOZE_MS = 5 * MINUTE;
const STRICT_MS = 30_000;

function cloneSettings(s: Settings): Settings {
  return JSON.parse(JSON.stringify(s)) as Settings;
}

function isFiniteTime(n: number): boolean {
  return Number.isFinite(n);
}

function breakDurationSec(kind: ReminderId, settings: Settings): number {
  if (kind === 'move') return Math.max(2, Math.min(5, settings.moveMinutes)) * 60;
  if (kind === 'eyes') return 20;
  if (kind === 'water') return 30;
  return 30;
}

export class PauseEngine {
  private settings: Settings;
  private timers: Record<ReminderId, TimerState>;
  private active: ActiveReminder | null = null;
  private lastTick: number;
  private lastSystem: SystemSnapshot = { ...EMPTY_SYSTEM };
  private paused = false;
  private pausedUntil: number | null = null;
  private pausedIndefinite = false;
  private focusSince: number;
  private away = false;
  private quietReason: QuietReason = null;
  private quietApp: string | null = null;
  private sessionCounter = 0;

  constructor(settings: Settings = DEFAULT_SETTINGS, now = Date.now()) {
    this.settings = cloneSettings(settings);
    this.lastTick = now;
    this.focusSince = now;
    this.timers = {} as Record<ReminderId, TimerState>;
    for (const id of REMINDER_ORDER) {
      const cfg = this.settings.reminders[id];
      this.timers[id] = { nextAt: cfg.enabled ? now + cfg.intervalMin * MINUTE : Number.POSITIVE_INFINITY };
    }
  }

  get currentSettings(): Settings {
    return this.settings;
  }

  snapshot(now = Date.now()): EngineSnapshot {
    const activeFocus = this.active
      ? Math.max(0, (this.active.startedAt - this.focusSince) / 1000)
      : Math.max(0, (now - this.focusSince) / 1000);
    const next = this.getNext(now);
    const pauseRemainingSec =
      this.paused && this.pausedUntil !== null ? Math.max(0, Math.ceil((this.pausedUntil - now) / 1000)) : 0;
    return {
      active: this.active ? { ...this.active } : null,
      paused: this.paused,
      pausedUntil: this.pausedUntil,
      pausedIndefinite: this.pausedIndefinite,
      pauseRemainingSec,
      next,
      quietReason: this.quietReason,
      quietApp: this.quietApp,
      gentleFront: this.isGentle(this.lastSystem.foregroundExe),
      foregroundExe: this.lastSystem.foregroundExe,
      away: this.away,
      focusSec: activeFocus,
      now,
    };
  }

  tick(now: number, system: SystemSnapshot): EngineEvent[] {
    const events: EngineEvent[] = [];
    if (!isFiniteTime(now)) return events;
    const gap = Math.max(0, now - this.lastTick);
    if (gap === 0) {
      this.lastSystem = system;
      this.quietReason = this.quietFor(system);
      return events;
    }

    const awayNow = system.idleSeconds >= this.settings.idleResetMin * 60;
    const lockedNow = system.locked || system.notificationState === 'not_present';
    let frozenMs = 0;

    // A gap this large means the machine slept or the webview was suspended. The user was not
    // at the PC, so the reminder clocks pause instead of firing a pile of overdue breaks.
    if (gap > SLEEP_GAP_MS) {
      frozenMs = gap;
      events.push({ type: 'notice', message: 'Welcome back. Timers were paused while the PC slept.', tone: 'info' });
    } else if (this.paused) {
      const end = this.pausedUntil === null ? now : Math.min(now, this.pausedUntil);
      frozenMs = Math.max(0, end - this.lastTick);
    }

    // A locked screen is not a working minute. Hold the clocks until the desktop returns.
    if (lockedNow) frozenMs = Math.max(frozenMs, gap);

    // Idle: freeze all timers while away. On return they start from a clean slate.
    if (awayNow) {
      frozenMs = Math.max(frozenMs, gap);
      if (!this.away) {
        this.away = true;
        if (this.active) {
          this.timers[this.active.kind].nextAt = now;
          events.push({ type: 'hide', sessionId: this.active.sessionId });
          this.active = null;
          events.push({ type: 'notice', message: 'You stepped away. Reminders are waiting for you.', tone: 'info' });
        }
      }
    } else if (this.away) {
      // Returned to the PC: a fresh session, not a burst of missed reminders.
      this.resetAllTimers(now);
      this.focusSince = now;
      this.away = false;
      this.lastTick = now;
      this.lastSystem = system;
      this.quietReason = this.quietFor(system);
      events.push({ type: 'reset', reason: 'idle', at: now });
      events.push({ type: 'notice', message: 'Welcome back. Reminders are reset.', tone: 'info' });
      return events;
    }

    if (frozenMs > 0) {
      this.shiftTimers(frozenMs);
      this.focusSince += frozenMs;
    }

    if (this.paused && this.pausedUntil !== null && now >= this.pausedUntil) {
      this.paused = false;
      this.pausedUntil = null;
      this.pausedIndefinite = false;
      events.push({ type: 'notice', message: 'Pause is over. Reminders will start again.', tone: 'info' });
    }

    this.lastTick = now;
    this.lastSystem = system;
    const quietReason = this.quietFor(system);
    this.quietReason = quietReason;
    this.quietApp = quietReason === 'quiet-app' ? this.matchingApp(system.foregroundExe) : null;

    // Locked, full screen, DND and quiet apps: stay silent and hold whatever is due.
    if (quietReason) {
      if (this.active) {
        this.timers[this.active.kind].nextAt = now;
        events.push({ type: 'hide', sessionId: this.active.sessionId });
        this.active = null;
        events.push({
          type: 'notice',
          message: this.quietMessage(quietReason),
          tone: 'info',
        });
      }
      return events;
    }

    if (this.active) {
      if (now >= this.active.endsAt) {
        if (this.active.style === 'break') {
          events.push(...this.finishActive(this.active, 'taken', now));
        } else {
          events.push(...this.finishActive(this.active, 'skipped', now));
        }
      }
      return events;
    }

    if (this.paused || this.away) return events;

    const due = this.earliestDue(now);
    if (due) {
      events.push(...this.startActive(due, now, false));
    }
    return events;
  }

  act(action: 'snooze' | 'skip' | 'done', now: number, sessionId?: string): EngineEvent[] {
    if (!this.active) return [];
    if (sessionId && sessionId !== this.active.sessionId) return [];
    if (this.active.strictUntil !== null && now < this.active.strictUntil) {
      return [
        {
          type: 'notice',
          message: `This strict break unlocks in ${Math.ceil((this.active.strictUntil - now) / 1000)} s.`,
          tone: 'warn',
        },
      ];
    }
    if (action === 'snooze') return this.finishActive(this.active, 'snoozed', now);
    if (action === 'skip') return this.finishActive(this.active, 'skipped', now);
    return this.finishActive(this.active, 'taken', now);
  }

  setSettings(next: Settings, now: number): EngineEvent[] {
    const events: EngineEvent[] = [];
    const old = this.settings;
    this.settings = cloneSettings(next);
    for (const id of REMINDER_ORDER) {
      const prev = old.reminders[id];
      const cfg = this.settings.reminders[id];
      if (!cfg.enabled) {
        this.timers[id].nextAt = Number.POSITIVE_INFINITY;
        if (this.active?.kind === id) {
          events.push({ type: 'hide', sessionId: this.active.sessionId });
          this.active = null;
        }
      } else if (!prev.enabled || prev.intervalMin !== cfg.intervalMin) {
        this.timers[id].nextAt = now + cfg.intervalMin * MINUTE;
        if (this.active?.kind === id) {
          events.push({ type: 'hide', sessionId: this.active.sessionId });
          this.active = null;
        }
      }
    }
    return events;
  }

  pause(now: number, minutes: number | null): EngineEvent[] {
    const events: EngineEvent[] = [];
    if (this.active) {
      this.timers[this.active.kind].nextAt = now;
      events.push({ type: 'hide', sessionId: this.active.sessionId });
      this.active = null;
    }
    this.paused = true;
    this.pausedIndefinite = minutes === null;
    this.pausedUntil = minutes === null ? null : now + minutes * MINUTE;
    this.lastTick = now;
    events.push({
      type: 'notice',
      message: minutes === null ? 'Paused until you resume.' : `Paused for ${minutes === 60 ? '1 hour' : `${minutes} min`}.`,
      tone: 'info',
    });
    return events;
  }

  resume(now: number): EngineEvent[] {
    if (!this.paused) return [];
    // Account for the last paused sliver before stepping back into real time.
    if (this.pausedUntil === null) {
      this.shiftTimers(Math.max(0, now - this.lastTick));
      this.focusSince += Math.max(0, now - this.lastTick);
    } else {
      const end = Math.min(now, this.pausedUntil);
      const ms = Math.max(0, end - this.lastTick);
      this.shiftTimers(ms);
      this.focusSince += ms;
    }
    this.paused = false;
    this.pausedUntil = null;
    this.pausedIndefinite = false;
    this.lastTick = now;
    return [{ type: 'notice', message: 'Reminders are back on.', tone: 'info' }];
  }

  takeBreakNow(kind: ReminderId, now: number): EngineEvent[] {
    const events: EngineEvent[] = [];
    if (this.paused) {
      this.paused = false;
      this.pausedUntil = null;
      this.pausedIndefinite = false;
      this.lastTick = now;
      events.push({ type: 'notice', message: 'Pause cleared for your break.', tone: 'info' });
    }
    if (this.active) {
      events.push({ type: 'hide', sessionId: this.active.sessionId });
      this.active = null;
    }
    const cfg = this.settings.reminders[kind];
    this.timers[kind].nextAt = now + cfg.intervalMin * MINUTE;
    this.lastTick = now;
    events.push(...this.startActive(kind, now, true, 'break'));
    return events;
  }

  private startActive(
    kind: ReminderId,
    now: number,
    explicit = false,
    forcedStyle?: ReminderStyle,
  ): EngineEvent[] {
    const cfg = this.settings.reminders[kind];
    let style: ReminderStyle = forcedStyle ?? cfg.style;
    // A gentle app never gets a full-screen takeover or a corner card, only a toast.
    if (!explicit && this.isGentle(this.lastSystem.foregroundExe) && style !== 'toast') style = 'toast';
    this.sessionCounter += 1;
    const meta = REMINDER_META[kind];
    const breakSecs = breakDurationSec(kind, this.settings);
    const startedAt = now;
    const active: ActiveReminder = {
      sessionId: `${kind}-${now}-${this.sessionCounter}`,
      kind,
      style,
      title: meta.title,
      instruction: meta.instruction,
      startedAt,
      endsAt: startedAt + (style === 'break' ? breakSecs * 1000 : OVERLAY_TIMEOUT_MS),
      durationSec: style === 'break' ? breakSecs : OVERLAY_TIMEOUT_MS / 1000,
      strictUntil: style === 'break' && kind === 'move' && cfg.strict ? startedAt + STRICT_MS : null,
      waterGlasses: 0,
      waterGoal: this.settings.waterGoal,
      moveMinutes: this.settings.moveMinutes,
      auto: !explicit,
    };
    this.active = active;
    return [{ type: 'show', mode: style === 'break' ? 'break' : 'overlay', active: { ...active } }];
  }

  private finishActive(active: ActiveReminder, outcome: ReminderOutcome, now: number): EngineEvent[] {
    if (!this.active || this.active.sessionId !== active.sessionId) return [];
    const events: EngineEvent[] = [];
    const cfg = this.settings.reminders[active.kind];
    const focusSec = Math.max(0, (active.startedAt - this.focusSince) / 1000);
    this.active = null;

    if (outcome === 'taken') {
      this.focusSince = now;
      this.timers[active.kind].nextAt = now + cfg.intervalMin * MINUTE;
    } else if (outcome === 'skipped') {
      this.timers[active.kind].nextAt = now + cfg.intervalMin * MINUTE;
    } else if (outcome === 'snoozed') {
      this.timers[active.kind].nextAt = now + SNOOZE_MS;
    } else {
      this.timers[active.kind].nextAt = now + cfg.intervalMin * MINUTE;
    }

    // A break answers several reminders at once. Give the user a quiet moment before the next
    // overdue one appears instead of stacking three screens back to back.
    for (const id of REMINDER_ORDER) {
      if (id === active.kind) continue;
      const timer = this.timers[id];
      if (this.settings.reminders[id].enabled && timer.nextAt <= now) {
        timer.nextAt = now + OTHER_DUE_DEFER_MS;
      }
    }

    events.push({ type: 'hide', sessionId: active.sessionId });
    events.push({
      type: 'stats',
      outcome,
      kind: active.kind,
      at: now,
      focusSec,
      waterDelta: outcome === 'taken' && active.kind === 'water' ? 1 : 0,
      sessionId: active.sessionId,
    });
    if (outcome === 'taken') {
      events.push({
        type: 'notice',
        message: active.style === 'break' && !this.active ? 'Break complete. Nicely done.' : 'Marked as taken.',
        tone: 'info',
      });
    }
    return events;
  }

  private resetAllTimers(now: number) {
    for (const id of REMINDER_ORDER) {
      const cfg = this.settings.reminders[id];
      this.timers[id].nextAt = cfg.enabled ? now + cfg.intervalMin * MINUTE : Number.POSITIVE_INFINITY;
    }
  }

  private shiftTimers(ms: number) {
    if (ms <= 0) return;
    for (const id of REMINDER_ORDER) {
      const timer = this.timers[id];
      if (Number.isFinite(timer.nextAt)) timer.nextAt += ms;
    }
  }

  private earliestDue(now: number): ReminderId | null {
    let best: ReminderId | null = null;
    let at = Number.POSITIVE_INFINITY;
    for (const id of REMINDER_ORDER) {
      const cfg = this.settings.reminders[id];
      if (!cfg.enabled) continue;
      const nextAt = this.timers[id].nextAt;
      if (nextAt <= now && nextAt < at) {
        at = nextAt;
        best = id;
      }
    }
    return best;
  }

  private getNext(now: number): NextBreak | null {
    if (this.paused) return null;
    let kind: ReminderId | null = null;
    let at = Number.POSITIVE_INFINITY;
    for (const id of REMINDER_ORDER) {
      const cfg = this.settings.reminders[id];
      if (!cfg.enabled) continue;
      const nextAt = this.timers[id].nextAt;
      if (nextAt < at) {
        at = nextAt;
        kind = id;
      }
    }
    if (!kind || !Number.isFinite(at)) return null;
    const cfg = this.settings.reminders[kind];
    const remainingSec = Math.max(0, Math.round((at - now) / 1000));
    const progress = Math.max(0, Math.min(1, 1 - (at - now) / (cfg.intervalMin * MINUTE)));
    return { kind, at, intervalMin: cfg.intervalMin, progress, remainingSec };
  }

  private quietFor(sys: SystemSnapshot): QuietReason {
    if (sys.locked || sys.notificationState === 'not_present') return 'locked';
    if (sys.notificationState === 'fullscreen_d3d' || sys.fullscreen) return 'fullscreen';
    if (sys.notificationState === 'presentation' || sys.presentationMode) return 'presentation';
    if (sys.notificationState === 'busy' || sys.busy) return 'busy';
    if (this.matchingApp(sys.foregroundExe)) return 'quiet-app';
    if (this.settings.respectDnd && (sys.dnd || sys.notificationState === 'quiet_time')) return 'dnd';
    return null;
  }

  private matchingApp(exe: string | null): string | null {
    if (!exe) return null;
    const clean = normalizeExe(exe);
    for (const item of this.settings.quietApps) {
      if (normalizeExe(item) === clean) return item;
    }
    return null;
  }

  private isGentle(exe: string | null): boolean {
    if (!exe) return false;
    const clean = normalizeExe(exe);
    return this.settings.gentleApps.some((item) => normalizeExe(item) === clean);
  }

  private quietMessage(reason: QuietReason): string {
    if (reason === 'quiet-app') return 'A quiet app is in front. Reminders are waiting.';
    if (reason === 'dnd') return 'Do Not Disturb is on. Reminders are waiting.';
    if (reason === 'fullscreen') return 'Full screen detected. Reminders are waiting.';
    if (reason === 'presentation') return 'Presentation mode. Reminders are waiting.';
    if (reason === 'busy') return 'Windows is busy. Reminders are waiting.';
    return 'The screen is locked. Reminders are paused.';
  }
}

export function reminderStatus(cfg: ReminderConfig): string {
  if (!cfg.enabled) return 'Off';
  return `Every ${cfg.intervalMin} min`;
}
