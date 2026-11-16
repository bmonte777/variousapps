// Rotation pattern generator: "2 days, 2 nights, 4 off, starting 10/11", repeated for N months.

import type { RosterDay, ShiftType } from './models.ts';
import { addDays, parseDateText, parseYmd, ymd } from './time.ts';

export interface PatternStep {
  typeId: string;
  count: number;
}

const WORDS: [RegExp, (t: ShiftType) => boolean][] = [
  [/^(night|nights|noite|noites|n)$/i, (t) => t.kind === 'work' && (/night|noite/i.test(t.name) || t.code.toUpperCase() === 'N')],
  [/^(afternoon|afternoons|late|lates|evening|evenings|tarde|tardes|t|a|l|e)$/i, (t) => t.kind === 'work' && (/afternoon|late|evening|tarde/i.test(t.name) || ['T', 'A', 'L', 'E'].includes(t.code.toUpperCase()))],
  [/^(day|days|morning|mornings|early|earlies|manha|manhã|manhas|manhãs|dia|dias|m|d)$/i, (t) => t.kind === 'work' && (/morning|day|early|manh|dia/i.test(t.name) || ['M', 'D'].includes(t.code.toUpperCase()))],
  [/^(off|offs|rest|folga|folgas|free|f|r|o)$/i, (t) => t.kind === 'off' && !/holiday|f[ée]rias|vacation/i.test(t.name)],
  [/^(on-?call|standby|prev|prevenção|prevencao|p)$/i, (t) => t.kind === 'standby'],
];

/** Find the shift type a word refers to (code first, then name, then common words). */
export function typeForWord(word: string, types: ShiftType[]): ShiftType | null {
  const w = word.trim();
  const live = types.filter((t) => !t.deleted);
  const byCode = live.find((t) => t.code.toLowerCase() === w.toLowerCase());
  if (byCode) return byCode;
  const byName = live.find((t) => t.name.toLowerCase() === w.toLowerCase() || t.name.toLowerCase() + 's' === w.toLowerCase());
  if (byName) return byName;
  for (const [re, pick] of WORDS) if (re.test(w)) return live.find(pick) || null;
  return null;
}

/**
 * Parse text like "2 days, 2 nights, 4 off, starting 10/11" or "2M 2N 4F".
 * Returns the steps and the start date if one was given.
 */
export function parsePattern(text: string, types: ShiftType[], refYear = new Date().getFullYear()): { steps: PatternStep[]; start: string | null; errors: string[] } {
  const errors: string[] = [];
  let start: string | null = null;
  let body = text;
  const sm = /(?:start(?:ing)?|from|a partir de|desde)\s*(?:on\s*)?([0-9]{1,4}[/.-][0-9]{1,2}(?:[/.-][0-9]{2,4})?)/i.exec(text);
  if (sm) {
    body = text.slice(0, sm.index);
    let ds = sm[1];
    if (ds.split(/[/.-]/).length === 2) ds = `${ds}/${refYear}`;
    start = parseDateText(ds, 'dmy');
    if (!start) errors.push(`Couldn't read the start date "${sm[1]}" (use dd/mm or dd/mm/yyyy).`);
  }
  const steps: PatternStep[] = [];
  const re = /(\d+)\s*[x×]?\s*([A-Za-zÀ-ÿ-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const n = Number(m[1]);
    const t = typeForWord(m[2], types);
    if (!t) {
      errors.push(`Unknown shift "${m[2]}" — use a code (${types.filter((x) => !x.deleted).map((x) => x.code).join(', ')}) or a word like days, nights, off.`);
      continue;
    }
    if (n > 0 && n <= 60) steps.push({ typeId: t.id, count: n });
  }
  if (!steps.length && !errors.length) errors.push('Write the pattern like "2 days, 2 nights, 4 off".');
  return { steps, start, errors };
}

/** Last date covered by "N months" from a start date (start 10/11, 1 month → 09/12). */
export function endAfterMonths(start: string, months: number): string {
  const d = parseYmd(start);
  const e = new Date(d.getFullYear(), d.getMonth() + months, d.getDate());
  return addDays(ymd(e), -1);
}

export function generatePattern(steps: PatternStep[], start: string, end: string, now = Date.now()): RosterDay[] {
  const seq: string[] = [];
  for (const s of steps) for (let i = 0; i < s.count; i++) seq.push(s.typeId);
  if (!seq.length) return [];
  const out: RosterDay[] = [];
  let i = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    out.push({ date: d, typeId: seq[i % seq.length], src: 'pattern', updatedAt: now });
    i++;
  }
  return out;
}

export function describePattern(steps: PatternStep[], types: ShiftType[]): string {
  return steps
    .map((s) => {
      const t = types.find((x) => x.id === s.typeId);
      return `${s.count} × ${t ? `${t.code} ${t.name}` : '?'}`;
    })
    .join(', ');
}
