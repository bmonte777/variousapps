import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from './config';
import { EMPTY_SYSTEM, PauseEngine, type EngineEvent, type SystemSnapshot } from './engine';

const START = Date.UTC(2026, 10, 5, 9, 0, 0);
const MIN = 60_000;
const BASE_SYSTEM: SystemSnapshot = { ...EMPTY_SYSTEM };

function custom(mutate: (settings: Settings) => void): Settings {
  const copy = structuredClone(DEFAULT_SETTINGS);
  for (const key of Object.keys(copy.reminders) as Array<keyof Settings['reminders']>) {
    copy.reminders[key].enabled = false;
  }
  mutate(copy);
  return copy;
}

function make(settings: Settings = DEFAULT_SETTINGS): PauseEngine {
  return new PauseEngine(structuredClone(settings), START);
}

function show(events: EngineEvent[]) {
  return events.filter((event): event is Extract<EngineEvent, { type: 'show' }> => event.type === 'show');
}

function stats(events: EngineEvent[]) {
  return events.filter((event): event is Extract<EngineEvent, { type: 'stats' }> => event.type === 'stats');
}

function advance(
  engine: PauseEngine,
  from: number,
  ms: number,
  system: SystemSnapshot = BASE_SYSTEM,
): { now: number; events: EngineEvent[] } {
  let now = from;
  const events: EngineEvent[] = [];
  for (let elapsed = 1000; elapsed <= ms; elapsed += 1000) {
    now = from + elapsed;
    events.push(...engine.tick(now, system));
  }
  return { now, events };
}

describe('reminder timing', () => {
  it('waits the interval, then raises a reminder with the configured style', () => {
    const engine = make();
    const first = advance(engine, START, 20 * MIN - 1000);
    expect(show(first.events)).toHaveLength(0);

    const second = advance(engine, first.now, 1000);
    const shown = show(second.events);
    expect(shown).toHaveLength(1);
    expect(shown[0].active.kind).toBe('eyes');
    expect(shown[0].active.style).toBe('card');
    expect(engine.snapshot(second.now).active?.kind).toBe('eyes');
  });

  it('passes a full break to the multi-monitor break layer and completes on its own timer', () => {
    const settings = custom((s) => {
      s.reminders.move.enabled = true;
      s.reminders.move.intervalMin = 1;
      s.reminders.move.style = 'break';
    });
    const engine = make(settings);
    const raised = advance(engine, START, MIN);
    const shown = show(raised.events);
    expect(shown).toHaveLength(1);
    expect(shown[0].mode).toBe('break');
    expect(shown[0].active.style).toBe('break');

    const finished = advance(engine, raised.now, 3 * MIN);
    const outcomes = stats(finished.events);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].outcome).toBe('taken');
    expect(engine.snapshot(finished.now).active).toBeNull();
  });
});

describe('snooze, skip and done', () => {
  it('snoozes for exactly five minutes', () => {
    const engine = make();
    const raised = advance(engine, START, 20 * MIN);
    const active = show(raised.events)[0].active;

    const snoozed = engine.act('snooze', raised.now, active.sessionId);
    expect(stats(snoozed)[0].outcome).toBe('snoozed');

    const tooSoon = advance(engine, raised.now, 5 * MIN - 1000);
    expect(show(tooSoon.events)).toHaveLength(0);

    const again = advance(engine, tooSoon.now, 1000);
    expect(show(again.events)).toHaveLength(1);
    expect(show(again.events)[0].active.kind).toBe('eyes');
  });

  it('records a skip and schedules the next interval', () => {
    const engine = make();
    const raised = advance(engine, START, 20 * MIN);
    const active = show(raised.events)[0].active;
    const skipped = engine.act('skip', raised.now, active.sessionId);
    expect(stats(skipped)[0].outcome).toBe('skipped');
    const next = engine.snapshot(raised.now).next;
    expect(next?.remainingSec).toBe(20 * 60);
  });

  it('counts a taken water reminder and emits a glass', () => {
    const settings = custom((s) => {
      s.reminders.water.enabled = true;
      s.reminders.water.intervalMin = 1;
      s.reminders.water.style = 'card';
    });
    const engine = make(settings);
    const raised = advance(engine, START, MIN);
    const active = show(raised.events)[0].active;
    const done = engine.act('done', raised.now, active.sessionId);
    const taken = stats(done);
    expect(taken[0].outcome).toBe('taken');
    expect(taken[0].waterDelta).toBe(1);
  });

  it('ignores an action aimed at an old session', () => {
    const engine = make();
    const raised = advance(engine, START, 20 * MIN);
    const active = show(raised.events)[0].active;
    expect(engine.act('done', raised.now, 'not-the-session')).toHaveLength(0);
    expect(engine.snapshot(raised.now).active?.sessionId).toBe(active.sessionId);
  });
});

describe('strict move breaks', () => {
  it('refuses every dismissal for the first 30 seconds, then accepts Done', () => {
    const settings = custom((s) => {
      s.reminders.move.enabled = true;
      s.reminders.move.intervalMin = 1;
      s.reminders.move.style = 'break';
      s.reminders.move.strict = true;
    });
    const engine = make(settings);
    const raised = advance(engine, START, MIN);
    const active = show(raised.events)[0].active;
    expect(active.strictUntil).toBe(raised.now + 30_000);

    for (const action of ['snooze', 'skip', 'done'] as const) {
      const rejected = engine.act(action, raised.now + 29_000, active.sessionId);
      expect(stats(rejected)).toHaveLength(0);
      expect(rejected.some((event) => event.type === 'notice')).toBe(true);
      expect(engine.snapshot(raised.now + 29_000).active).not.toBeNull();
    }

    const accepted = engine.act('done', raised.now + 30_000, active.sessionId);
    expect(stats(accepted)[0].outcome).toBe('taken');
    expect(engine.snapshot(raised.now + 30_000).active).toBeNull();
  });
});

describe('smart quiet', () => {
  const quietSystems: Array<[string, SystemSnapshot, Partial<Settings>?]> = [
    ['Direct3D full screen', { ...BASE_SYSTEM, notificationState: 'fullscreen_d3d', fullscreen: true }],
    ['presentation mode', { ...BASE_SYSTEM, notificationState: 'presentation', presentationMode: true }],
    ['busy state', { ...BASE_SYSTEM, notificationState: 'busy', busy: true }],
    [
      'quiet app in front',
      { ...BASE_SYSTEM, foregroundExe: 'FlightSimulator2024.exe', foregroundTitle: 'MSFS 2024' },
      { quietApps: ['FlightSimulator2024.exe'] },
    ],
    ['Do Not Disturb', { ...BASE_SYSTEM, notificationState: 'quiet_time', dnd: true }],
  ];

  for (const [name, quietSystem, patch] of quietSystems) {
    it(`holds reminders during ${name} and releases them afterwards`, () => {
      const settings = patch ? { ...structuredClone(DEFAULT_SETTINGS), ...patch } : DEFAULT_SETTINGS;
      const engine = make(structuredClone(settings));
      const held = advance(engine, START, 20 * MIN + 2000, quietSystem);
      expect(show(held.events)).toHaveLength(0);
      expect(engine.snapshot(held.now).quietReason).not.toBeNull();

      const released = advance(engine, held.now, 1000, BASE_SYSTEM);
      expect(show(released.events)).toHaveLength(1);
      expect(show(released.events)[0].active.kind).toBe('eyes');
    });
  }

  it('closes an open reminder when a full-screen app takes over, then reoffers it later', () => {
    const engine = make();
    const raised = advance(engine, START, 20 * MIN);
    expect(show(raised.events)).toHaveLength(1);

    const fullscreen = { ...BASE_SYSTEM, notificationState: 'fullscreen_d3d' as const, fullscreen: true };
    const hidden = advance(engine, raised.now, 1000, fullscreen);
    expect(hidden.events.some((event) => event.type === 'hide')).toBe(true);
    expect(engine.snapshot(hidden.now).active).toBeNull();

    const returned = advance(engine, hidden.now, 1000, BASE_SYSTEM);
    expect(show(returned.events)).toHaveLength(1);
  });

  it('downgrades a gentle app to a toast, never a full-screen break', () => {
    const settings = custom((s) => {
      s.reminders.move.enabled = true;
      s.reminders.move.intervalMin = 1;
      s.reminders.move.style = 'break';
      s.gentleApps = ['Lightroom.exe'];
    });
    const engine = make(settings);
    const gentle = { ...BASE_SYSTEM, foregroundExe: 'Lightroom.exe', foregroundTitle: 'Lightroom' };
    const raised = advance(engine, START, MIN, gentle);
    const shown = show(raised.events);
    expect(shown).toHaveLength(1);
    expect(shown[0].mode).toBe('overlay');
    expect(shown[0].active.style).toBe('toast');
  });
});

describe('idle, pause and sleep', () => {
  it('freezes while away and resets when the user returns', () => {
    const engine = make();
    const before = advance(engine, START, 10 * MIN);
    const away = { ...BASE_SYSTEM, idleSeconds: 300 };
    const held = advance(engine, before.now, 8 * MIN, away);
    expect(show(held.events)).toHaveLength(0);
    expect(engine.snapshot(held.now).away).toBe(true);

    const returned = advance(engine, held.now, 1000, BASE_SYSTEM);
    expect(returned.events.some((event) => event.type === 'reset')).toBe(true);
    expect(engine.snapshot(returned.now).away).toBe(false);
    expect(engine.snapshot(returned.now).next?.remainingSec).toBeGreaterThan(19 * 60);

    const next = advance(engine, returned.now, 20 * MIN);
    expect(show(next.events)).toHaveLength(1);
  });

  it('freezes the clocks for a timed pause and resumes afterwards', () => {
    const engine = make();
    const before = advance(engine, START, 5 * MIN);
    engine.pause(before.now, 30);

    const paused = advance(engine, before.now, 29 * MIN);
    expect(show(paused.events)).toHaveLength(0);
    expect(engine.snapshot(paused.now).paused).toBe(true);

    const after = advance(engine, paused.now, 16 * MIN);
    const shown = show(after.events);
    expect(shown).toHaveLength(1);
    expect(shown[0].active.kind).toBe('eyes');
  });

  it('can pause indefinitely and resume manually', () => {
    const engine = make();
    const before = advance(engine, START, 2 * MIN);
    engine.pause(before.now, null);
    const paused = advance(engine, before.now, 30 * MIN);
    expect(show(paused.events)).toHaveLength(0);
    expect(engine.snapshot(paused.now).pausedIndefinite).toBe(true);

    engine.resume(paused.now);
    expect(engine.snapshot(paused.now).paused).toBe(false);
    const later = advance(engine, paused.now, 20 * MIN);
    expect(show(later.events)).toHaveLength(1);
  });

  it('freezes the reminders while the Windows desktop is locked and resumes after unlock', () => {
    const settings = custom((s) => {
      s.reminders.eyes.enabled = true;
      s.reminders.eyes.intervalMin = 1;
    });
    const engine = make(settings);
    const before = advance(engine, START, 20_000);
    const locked = { ...BASE_SYSTEM, locked: true, notificationState: 'not_present' as const };
    const held = advance(engine, before.now, 10 * MIN, locked);
    expect(show(held.events)).toHaveLength(0);
    expect(engine.snapshot(held.now).quietReason).toBe('locked');

    const waiting = advance(engine, held.now, 30_000, locked);
    expect(show(waiting.events)).toHaveLength(0);
    const unlocked = advance(engine, waiting.now, 45_000, BASE_SYSTEM);
    expect(show(unlocked.events)).toHaveLength(1);
  });

  it('does not fire a pile of reminders after a long system sleep', () => {
    const settings = custom((s) => {
      s.reminders.eyes.enabled = true;
      s.reminders.eyes.intervalMin = 1;
    });
    const engine = make(settings);
    const awake = advance(engine, START, 10_000);
    expect(show(awake.events)).toHaveLength(0);

    const resumedAt = awake.now + 10 * MIN;
    const events = engine.tick(resumedAt, BASE_SYSTEM);
    expect(show(events)).toHaveLength(0);
    expect(events.some((event) => event.type === 'notice')).toBe(true);
    expect(engine.snapshot(resumedAt).next?.remainingSec).toBeGreaterThan(30);

    const later = advance(engine, resumedAt, MIN);
    expect(show(later.events)).toHaveLength(1);
  });

  it('allows Take a break now even when the environment is quiet', () => {
    const engine = make();
    const fullscreen = { ...BASE_SYSTEM, notificationState: 'fullscreen_d3d' as const, fullscreen: true };
    engine.tick(START + 1000, fullscreen);

    const events = engine.takeBreakNow('move', START + 1000);
    expect(show(events)).toHaveLength(1);
    expect(show(events)[0].mode).toBe('break');
  });
});

describe('overlay lifecycle', () => {
  it('auto-skips a toast that is ignored', () => {
    const engine = make();
    const raised = advance(engine, START, 20 * MIN);
    const finished = advance(engine, raised.now, 2 * MIN);
    expect(stats(finished.events)[0]?.outcome).toBe('skipped');
    expect(engine.snapshot(finished.now).active).toBeNull();
  });

  it('defers another overdue reminder instead of stacking screens', () => {
    const settings = custom((s) => {
      s.reminders.eyes.enabled = true;
      s.reminders.eyes.intervalMin = 1;
      s.reminders.eyes.style = 'card';
      s.reminders.water.enabled = true;
      s.reminders.water.intervalMin = 1;
      s.reminders.water.style = 'card';
    });
    const engine = make(settings);
    const raised = advance(engine, START, MIN);
    const first = show(raised.events)[0].active;
    expect(first).toBeTruthy();

    const cleared = engine.act('done', raised.now, first.sessionId);
    expect(stats(cleared)[0].outcome).toBe('taken');
    const quietMoment = advance(engine, raised.now, 29_000);
    expect(show(quietMoment.events)).toHaveLength(0);
    const next = advance(engine, quietMoment.now, 2000);
    expect(show(next.events)).toHaveLength(1);
  });
});
