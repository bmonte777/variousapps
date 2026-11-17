export type View = 'today' | 'calendar' | 'bookings' | 'settings';
export type Sheet =
  | { kind: 'booking'; id: number }
  | { kind: 'new'; date?: string; edit?: number }
  | { kind: 'day'; date: string }
  | { kind: 'block'; date?: string }
  | { kind: 'receipt'; id: number };

export const nav = $state({ view: 'today' as View, sheet: null as Sheet | null, month: '' });

export function go(v: View) {
  nav.view = v;
  nav.sheet = null;
}
export function open(s: Sheet) {
  nav.sheet = s;
}
export function close() {
  nav.sheet = null;
}
