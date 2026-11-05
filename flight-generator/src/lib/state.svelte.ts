// App state: settings, the generator form, the current flight set, history and UI.
import { AIRCRAFT, AIRCRAFT_BY_NAME, ANY, CATEGORIES } from './engine/aircraft.ts';
import type { Airport } from './engine/airports.ts';
import { generateSet, haulWindows, type Flight, type HaulChoice, type HaulId, MAX_FLIGHTS } from './engine/generate.ts';
import { db } from './db.svelte.ts';
import { lsGet, lsGetRaw, lsSet } from './storage.ts';

// ------------------------------------------------------------------ settings
export type Mode = 'auto' | 'day' | 'night';
export interface Settings {
  theme: string;
  mode: Mode;
}
const SKEY = 'fg.settings.v1';
export const settings: Settings = $state(lsGet<Settings>(SKEY, { theme: 'pass', mode: 'auto' }));
export const saveSettings = () => lsSet(SKEY, $state.snapshot(settings));

// ------------------------------------------------------------------ the form
export interface FormState {
  category: string;
  aircraft: string;
  haul: HaulChoice;
  count: number;
  from: string;
  to: string;
  depCountry: string;
  arrCountry: string;
  minNm: number;
  maxNm: number;
  cargo: boolean;
  majorOnly: boolean;
  lock: boolean;
  depCode: string;
  arrCode: string;
}
const FKEY = 'fg.form.v1';
const formDefaults: FormState = {
  category: 'All',
  aircraft: 'Airbus A320-212',
  haul: 'mix',
  count: 4,
  from: 'EU',
  to: ANY,
  depCountry: '',
  arrCountry: '',
  minNm: 0,
  maxNm: 0,
  cargo: false,
  majorOnly: false,
  lock: false,
  depCode: '',
  arrCode: '',
};
const loaded = lsGet<FormState>(FKEY, formDefaults);
if (!AIRCRAFT_BY_NAME[loaded.aircraft]) loaded.aircraft = formDefaults.aircraft;
if (!CATEGORIES[loaded.category]) loaded.category = 'All';
export const form: FormState = $state(loaded);
export const saveForm = () => lsSet(FKEY, $state.snapshot(form));

export const aircraft = () => AIRCRAFT_BY_NAME[form.aircraft] || AIRCRAFT[0];

/** Keep the flight length valid when the aircraft changes. Returns a notice if it had to change. */
export function fixHaul(): string {
  if (form.haul === 'mix') return '';
  const w = haulWindows(aircraft())[form.haul as HaulId];
  if (w.ok) return '';
  const was = form.haul;
  form.haul = 'mix';
  return `${aircraft().name} can't fly ${was} haul — switched to Mix.`;
}

// ------------------------------------------------------------------ current set + history
export interface FlightSet {
  id: string;
  at: number;
  aircraft: string;
  haul: HaulChoice;
  route: string; // e.g. "Europe → Anywhere"
  flights: Flight[];
  note?: string;
}

class Run {
  set = $state.raw<FlightSet | null>(null);
  /** -1 = the list, otherwise the flight shown in detail. */
  selected = $state(-1);
  lockedDep = $state.raw<Airport | null>(null);
  error = $state('');
  busy = $state(false);
  highlight = $state(-1);
}
export const run = new Run();

const HKEY = 'fg.history.v1';
class History {
  sets = $state.raw<FlightSet[]>(lsGetRaw<FlightSet[]>(HKEY, []));
  add(s: FlightSet) {
    this.sets = [s, ...this.sets.filter((x) => x.id !== s.id)].slice(0, 80);
    lsSet(HKEY, this.sets);
  }
  remove(id: string) {
    this.sets = this.sets.filter((x) => x.id !== id);
    lsSet(HKEY, this.sets);
  }
  clear() {
    this.sets = [];
    lsSet(HKEY, []);
  }
}
export const history = new History();

// ------------------------------------------------------------------ UI
export type View = 'plan' | 'flights' | 'history' | 'settings';
class Ui {
  view = $state<View>('plan');
  passport = $state.raw<Flight | null>(null);
  toast = $state('');
  toastKind = $state<'info' | 'warn'>('info');
  wide = $state(true);
  private timer: ReturnType<typeof setTimeout> | null = null;
  say(msg: string, kind: 'info' | 'warn' = 'info', ms = 3200) {
    this.toast = msg;
    this.toastKind = kind;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.toast = ''), ms);
  }
}
export const ui = new Ui();

// ------------------------------------------------------------------ actions
export const countryName = (() => {
  let dn: Intl.DisplayNames | null = null;
  try {
    dn = new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    dn = null;
  }
  return (code: string) => {
    if (!code) return '';
    try {
      return dn?.of(code) || code;
    } catch {
      return code;
    }
  };
})();

export function generate(routeLabel: string) {
  const idx = db.idx;
  if (!idx) return;
  run.busy = true;
  run.error = '';
  try {
    const res = generateSet(idx, {
      aircraft: aircraft(),
      haul: form.haul,
      count: Math.min(Math.max(form.count, 1), MAX_FLIGHTS),
      from: form.from,
      to: form.to,
      depCountry: form.depCountry,
      arrCountry: form.arrCountry,
      minNm: form.minNm || 0,
      maxNm: form.maxNm || 0,
      cargo: form.cargo,
      majorOnly: form.majorOnly,
      lock: form.lock,
      lockedDep: form.lock ? run.lockedDep : null,
      depCode: form.depCode,
      arrCode: form.arrCode,
    });
    run.lockedDep = res.lockedDep;
    if (res.error) {
      run.error = res.error;
      ui.say(res.error, 'warn', 6000);
      return;
    }
    const s: FlightSet = {
      id: Date.now().toString(36),
      at: Date.now(),
      aircraft: form.aircraft,
      haul: form.haul,
      route: routeLabel,
      flights: res.flights,
      note: res.note,
    };
    run.set = s;
    run.selected = res.flights.length === 1 ? 0 : -1;
    history.add(s);
    if (res.note) ui.say(res.note, 'warn', 5000);
    if (!ui.wide) ui.view = 'flights';
  } finally {
    run.busy = false;
  }
}

export function openSet(s: FlightSet) {
  run.set = s;
  run.selected = s.flights.length === 1 ? 0 : -1;
  ui.view = ui.wide ? 'plan' : 'flights';
}
