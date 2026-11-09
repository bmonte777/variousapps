import { CATEGORIES, getCategory, getUnit } from '../engine';

export interface HistoryItem {
  cat: string;
  from: string;
  to: string;
  text: string;
  result: string;
  t: number;
}

export type StyleId = 'sliderule' | 'calibration' | 'tiles' | 'prompt' | 'dial';
export const STYLES: { id: StyleId; name: string; blurb: string }[] = [
  { id: 'sliderule', name: 'Slide Rule', blurb: 'Quiet instrument look with a red cursor and a ruler under the result.' },
  { id: 'calibration', name: 'Calibration Sheet', blurb: 'Lab report on graph paper: serif type, ruled tables, everything shown at once.' },
  { id: 'tiles', name: 'Tile Atlas', blurb: 'Colourful tiles for every category; touch first, big targets.' },
  { id: 'prompt', name: 'Prompt Line', blurb: 'Keyboard first: a terminal-style line where you type and the answer appears.' },
  { id: 'dial', name: 'Dial', blurb: 'One large round readout, with the numbers set around it.' },
];
export interface Pin { kind: 'unit' | 'tool'; cat?: string; from?: string; to?: string; tool?: string }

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
  style: StyleId;
  view: 'cat' | 'tool' | 'batch';
  tool: string;
  toolValues: Record<string, Record<string, string>>;
  pins: Pin[];
  mixed: Record<string, number>;
  batch: string;
  batchTarget: string;
  /** Free-form answer from the quick line (compound units); not persisted. */
  quick: string;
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
  style: STYLES.some((x) => x.id === saved.style) ? (saved.style as StyleId) : 'sliderule',
  view: saved.view === 'tool' || saved.view === 'batch' ? saved.view : 'cat',
  tool: typeof saved.tool === 'string' ? saved.tool : 'currency',
  toolValues: saved.toolValues && typeof saved.toolValues === 'object' ? saved.toolValues : {},
  pins: Array.isArray(saved.pins) ? saved.pins.slice(0, 40) : [],
  mixed: saved.mixed && typeof saved.mixed === 'object' ? saved.mixed : {},
  batch: typeof saved.batch === 'string' ? saved.batch : '5 ft 11 in to cm\n72 °F to °C\n26,2 mi to km\n1 GiB to MB',
  batchTarget: typeof saved.batchTarget === 'string' ? saved.batchTarget : '',
  quick: '',
});

export function persist() {
  try {
    const { quick: _q, ...rest } = app;
    void _q;
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    /* storage can be unavailable; the app still works */
  }
}

export function selectTool(id: string) {
  app.tool = id;
  app.view = 'tool';
  app.quick = '';
}
export function selectCategory(id: string) {
  const c = getCategory(id);
  if (!c) return;
  app.view = 'cat';
  app.cat = c.id;
  app.from = `${c.id}.${c.defaultFrom}`;
  app.to = `${c.id}.${c.defaultTo}`;
}

export function effectiveTheme(): 'light' | 'dark' {
  if (app.theme) return app.theme;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const pinKey = (p: Pin) => (p.kind === 'tool' ? `tool:${p.tool}` : `unit:${p.from}>${p.to}`);
export function isPinned(p: Pin) {
  return app.pins.some((x) => pinKey(x) === pinKey(p));
}
export function togglePin(p: Pin) {
  if (isPinned(p)) app.pins = app.pins.filter((x) => pinKey(x) !== pinKey(p));
  else app.pins = [p, ...app.pins].slice(0, 40);
}
export function openPin(p: Pin) {
  if (p.kind === 'tool' && p.tool) return selectTool(p.tool);
  if (p.cat && p.from && p.to && getUnit(p.from) && getUnit(p.to)) {
    app.view = 'cat';
    app.cat = p.cat;
    app.from = p.from;
    app.to = p.to;
  }
}
