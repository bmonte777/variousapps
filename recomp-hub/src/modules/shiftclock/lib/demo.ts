// Demo mode for screenshots: ?demo=1&theme=gnomon&mode=night&view=today&now=2026-11-11T18:20
// Loads a sample November roster (same shape as Bruno's file) without touching saved data.

import { store } from './data.svelte';
import { defaultTypes, type RosterDay } from './models.ts';
import { patchLocal, type Mode } from './settings.svelte';
import { ui, type View } from './ui.svelte';
import { setFixedNow } from './time.ts';

const START = '8;12;8;8;16;D;D;6;0;0;0;0;D;6;16;16;16;16;D;8;8;12;16;16;D;D;0;0;0'.split(';');
const END = '16;18;16;16;24;DC;DS;12;8;8;10;8;DC;12;24;24;24;24;DS;17;17;24;24;24;DS;DC;6;6;8'.split(';');

export function demoActive(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
}

export function startDemo() {
  const q = new URLSearchParams(location.search);
  const types = defaultTypes(1);
  const days: Record<string, RosterDay> = {};
  const put = (n: number, typeId: string, start?: string, end?: string, note?: string) => {
    const date = `2026-11-${String(n).padStart(2, '0')}`;
    days[date] = { date, typeId, updatedAt: 1, ...(start ? { start } : {}), ...(end ? { end } : {}), ...(note ? { note } : {}) };
  };
  put(1, 'f', undefined, undefined, 'DS');
  START.forEach((s, i) => {
    const n = i + 2;
    if (s === 'D') return put(n, 'f', undefined, undefined, END[i]);
    const sh = +s;
    const eh = +END[i];
    const t = sh === 0 ? 'n' : sh >= 16 || (sh === 12 && eh === 24) ? 't' : 'm';
    const def = { m: [8, 16], t: [16, 24], n: [0, 8] }[t as 'm' | 't' | 'n'];
    const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
    if (n === 21 || n === 22) return put(n, 'p', undefined, undefined, 'Prev');
    put(n, t, sh !== def[0] ? hh(sh) : undefined, eh !== def[1] || sh !== def[0] ? hh(eh) : undefined);
  });
  for (let n = 1; n <= 31; n++) {
    const date = `2026-12-${String(n).padStart(2, '0')}`;
    days[date] = { date, typeId: ['m', 'm', 'n', 'n', 'f', 'f', 'f', 'f'][(n - 1) % 8], updatedAt: 1 };
  }
  store.days = days;
  store.types = types;
  store.version++;
  if (q.get('theme')) patchLocal({ theme: q.get('theme')! });
  if (q.get('mode')) patchLocal({ mode: q.get('mode') as Mode });
  const now = q.get('now') ? new Date(q.get('now')!).getTime() : new Date(2026, 10, 11, 18, 20).getTime();
  ui.frozen = true;
  setFixedNow(now);
  ui.now = now;
  const d = new Date(now);
  ui.date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  ui.month = ui.date.slice(0, 7);
  ui.weekOf = ui.date;
  if (q.get('view')) ui.view = q.get('view') as View;
}
