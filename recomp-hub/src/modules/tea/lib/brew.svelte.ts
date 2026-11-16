// The tea timer the whole hub shares: the one on a tea's screen, on the Timer screen and on Today's
// Tea card are the same. It keeps running when you leave the tea's screen (and, on Windows, with the
// window closed to the tray); it is saved on the device so a restart picks it up again.
// The maths is Steep's (lib/timer.ts); the alerts follow Steep's settings: chime, notification,
// keep-awake.

import { settings } from '../../../lib/settings.svelte';
import { L } from '../../../lib/tr.svelte';
import { ui as hub } from '../../../lib/ui.svelte';
import { player } from '../../kettle/lib/player.svelte';
import { fmtTime } from '../../shiftclock/lib/time';
import * as N from './native';
import { tea } from './store.svelte';
import { teaById, teaName, type Tea } from './teas';
import * as T from './timer';

const KEY = 'recomphub.tea.timer';

function load(): T.TimerState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as T.TimerState | null;
    if (!s || !teaById(s.teaId)) return null;
    // a brew that ended while the app was closed is shown as ready (no chime afterwards)
    if (s.running && s.end <= Date.now()) return { ...s, left: 0, running: false, done: true };
    return s;
  } catch {
    return null;
  }
}

class Brew {
  cur: T.TimerState | null = $state(load());
  private iv: ReturnType<typeof setInterval> | 0 = 0;

  constructor() {
    if (this.cur?.running) this.loop();
  }

  tea(): Tea | undefined {
    return this.cur ? teaById(this.cur.teaId) : undefined;
  }
  isFor(id: string) {
    return this.cur?.teaId === id;
  }

  private persist() {
    try {
      if (this.cur) localStorage.setItem(KEY, JSON.stringify($state.snapshot(this.cur)));
      else localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  private set(s: T.TimerState) {
    this.cur = s;
    this.persist();
  }

  private loop() {
    if (this.iv) return;
    this.iv = setInterval(() => this.onTick(), 250);
  }
  private halt() {
    if (this.iv) clearInterval(this.iv);
    this.iv = 0;
  }

  private texts(t: Tea) {
    const name = teaName(t, settings.lang);
    return { title: L('{0} is ready', name), body: L('Time to pour.'), name };
  }

  private async arm() {
    const s = this.cur;
    const t = this.tea();
    if (!s || !t || !s.running || !tea.s.notify) return;
    const x = this.texts(t);
    await N.schedule(s.end, x.title, x.body, `Recomp Hub · ${x.name} · ${fmtTime(s.end)}`);
  }

  /** Show this tea on the timer; a running brew of another tea keeps running. */
  ensure(t: Tea) {
    if (this.cur?.teaId === t.id) return;
    if (this.cur?.running) return;
    this.set(T.newTimer(t));
  }

  /** Start / pause / resume / brew again (app.js startPause). */
  startPause(t?: Tea) {
    if (t && this.cur?.teaId !== t.id) {
      this.stopAll();
      this.set(T.newTimer(t));
    }
    const s = this.cur;
    if (!s) return;
    if (s.running) {
      this.set(T.pause(s, Date.now()));
      this.halt();
      void N.cancel();
      N.wake(false, player.phase !== 'off');
      return;
    }
    N.unlockAudio();
    this.set(T.start(s, Date.now()));
    this.loop();
    void this.arm();
    if (tea.s.awake) N.wake(true, false);
  }

  /** One tap from Today: a fresh timer for this tea, started. */
  startFor(t: Tea) {
    this.stopAll();
    this.set(T.newTimer(t));
    this.startPause();
  }

  adjust(d: number) {
    const s = this.cur;
    if (!s) return;
    this.set(T.adjust(s, d));
    if (s.running) void this.arm();
  }

  /** Reset (app.js setInfusion(T.inf)) and Next infusion. */
  setInfusion(n: number) {
    const s = this.cur;
    if (!s) return;
    this.stopAll();
    this.set(T.setInfusion(s, Math.max(1, Math.min(n, s.max))));
  }

  private stopAll() {
    this.halt();
    if (this.cur?.running) {
      void N.cancel();
      N.wake(false, player.phase !== 'off');
    }
  }

  private onTick() {
    const s = this.cur;
    if (!s || !s.running) return this.halt();
    const next = T.tick(s, Date.now());
    if (next.done) {
      this.set(next);
      this.halt();
      this.finish();
    } else this.cur = next;
  }

  private finish() {
    const t = this.tea();
    N.wake(false, player.phase !== 'off');
    if (!t) return;
    const x = this.texts(t);
    if (tea.s.sound) N.chime();
    void N.finished(x.title, x.body, tea.s.notify);
    hub.say(x.title, 'ok');
  }

  /** The app came back to the front: catch up at once (app.js visibilitychange). */
  wakeUp() {
    if (this.cur?.running) this.onTick();
  }

  /** The language changed while brewing: the alert is scheduled again in the new language. */
  relabel() {
    if (this.cur?.running) void this.arm();
  }
}

export const brew = new Brew();

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => !document.hidden && brew.wakeUp());

let lastLang = settings.lang;
$effect.root(() => {
  $effect(() => {
    const l = settings.lang;
    if (l === lastLang) return;
    lastLang = l;
    brew.relabel();
  });
});

// Windows: a brew that was running when the app closed is armed again on start (the native timer
// lives in the app process). Android keeps its scheduled notification by itself.
export function resumeBrew() {
  brew.relabel();
}
