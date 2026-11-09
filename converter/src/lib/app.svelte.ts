import { CATEGORIES, getCategory, getUnit } from '../engine';

export interface HistoryItem {
  cat: string;
  from: string;
  to: string;
  text: string;
  result: string;
  t: number;
}

interface State {
  /** null means follow the device setting. */
  theme: 'light' | 'dark' | null;
  decimal: 'comma' | 'point';
  sig: number;
  cat: string;
  from: string;
  to: string;
  text: string;
  history: HistoryItem[];
}

const KEY = 'converter.v1';

function load(): Partial<State> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

const saved = load();
const startCat = getCategory(saved.cat ?? '') ?? CATEGORIES[0];
const startFrom = getUnit(saved.from ?? '')?.category === startCat.id ? saved.from! : `${startCat.id}.${startCat.defaultFrom}`;
const startTo = getUnit(saved.to ?? '')?.category === startCat.id ? saved.to! : `${startCat.id}.${startCat.defaultTo}`;

export const app: State = $state({
  theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : null,
  decimal: saved.decimal === 'point' ? 'point' : 'comma',
  sig: typeof saved.sig === 'number' && saved.sig >= 4 && saved.sig <= 15 ? saved.sig : 10,
  cat: startCat.id,
  from: startFrom,
  to: startTo,
  text: typeof saved.text === 'string' ? saved.text : '26,2',
  history: Array.isArray(saved.history) ? saved.history.slice(0, 30) : [],
});

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(app));
  } catch {
    /* storage can be unavailable; the app still works */
  }
}

export function selectCategory(id: string) {
  const c = getCategory(id);
  if (!c) return;
  app.cat = c.id;
  app.from = `${c.id}.${c.defaultFrom}`;
  app.to = `${c.id}.${c.defaultTo}`;
}

export function effectiveTheme(): 'light' | 'dark' {
  if (app.theme) return app.theme;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
