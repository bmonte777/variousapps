// The Shifts module's screen state (ShiftClock's ui, inside Recomp Hub). The look, Day/Night,
// layout width and messages are the hub's.

import { ui as hub } from '../../../lib/ui.svelte';
import type { Palette as HubPalette } from '../../../lib/themes';
import type { Mode } from './settings.svelte';
import type { Palette } from './themes';
import { today } from './time.ts';

export type View = 'today' | 'week' | 'month' | 'roster' | 'settings';

/** ShiftClock's palette shape, from the hub theme in use. */
function scPalette(p: HubPalette): Palette {
  return {
    bg: p.bg, surface: p.surface, surface2: p.surface2, text: p.text, muted: p.muted, line: p.line, track: p.track,
    accent: p.accent, onAccent: p.onAccent, sleep: p.sleep, nap: p.nap, shift: p.shift, standby: p.standby, light: p.light,
    walk: p.walk, meal: p.meal, caf: p.caf, sun: p.sun, danger: p.danger, ok: p.ok, scrim: p.scrim, shadow: p.shadow,
  };
}

class UI {
  view: View = $state('today');
  date = $state(today()); // the day shown on Today
  month = $state(today().slice(0, 7)); // 'YYYY-MM' shown on Month
  weekOf = $state(today());
  now = $state(Date.now());
  editDate = $state<string | null>(null); // day editor sheet
  importOpen = $state(false);
  frozen = false; // demo / screenshots: keep "now" fixed

  get wide() {
    return hub.wide;
  }
  get night() {
    return hub.night;
  }
  get theme() {
    return hub.theme;
  }
  palette = $derived(scPalette(hub.night ? hub.theme.night : hub.theme.day));

  constructor() {
    if (typeof window !== 'undefined')
      setInterval(() => {
        if (!this.frozen) this.now = Date.now();
      }, 20_000);
  }

  go(v: View) {
    this.view = v;
    if (typeof window !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }

  openDay(date: string) {
    this.date = date;
    this.view = 'today';
  }

  /** Android back inside Shifts: close a sheet, else go to the module's first screen. */
  back(): boolean {
    if (this.importOpen) {
      this.importOpen = false;
      return true;
    }
    if (this.editDate) {
      this.editDate = null;
      return true;
    }
    if (this.view !== 'today') {
      this.view = 'today';
      return true;
    }
    return false;
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    hub.say(text, kind);
  }

  setMode(m: Mode) {
    hub.setMode(m);
  }
}

export const ui = new UI();
