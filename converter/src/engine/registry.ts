import { Decimal } from './decimal';
import { evalExpr } from './expr';
import type { Category, Unit } from './types';
import { PREFIXABLE, PREFIXES, prefixed } from './prefixes';
import { CATEGORY_DEFS, GROUP_ORDER } from './data';

function build(): Category[] {
  const seen = new Set<string>();
  return CATEGORY_DEFS.map((c) => {
    if (seen.has(c.id)) throw new Error(`Duplicate category id ${c.id}`);
    seen.add(c.id);
    const ids = new Set<string>();
    const units: Unit[] = c.units.map((d) => {
      if (ids.has(d.id)) throw new Error(`Duplicate unit id ${c.id}.${d.id}`);
      ids.add(d.id);
      return {
        ...d,
        uid: `${c.id}.${d.id}`,
        category: c.id,
        dim: c.dim,
        f: evalExpr(d.factor),
        o: d.offset ? evalExpr(d.offset) : new Decimal(0),
      };
    });
    return { ...c, units };
  });
}

export const CATEGORIES: Category[] = build();

const byId = new Map(CATEGORIES.map((c) => [c.id, c]));
const unitByUid = new Map<string, Unit>();
CATEGORIES.forEach((c) => c.units.forEach((u) => unitByUid.set(u.uid, u)));

export function getCategory(id: string): Category | undefined {
  return byId.get(id);
}
export function getUnit(uid: string): Unit | undefined {
  const direct = unitByUid.get(uid);
  if (direct) return direct;
  // "category.unit~k" is a unit with an SI prefix that the tables do not list
  const [baseUid, sym] = uid.split('~');
  const base = sym ? unitByUid.get(baseUid) : undefined;
  const p = base ? PREFIXES.find((x) => x.symbol === sym) : undefined;
  return base && p && PREFIXABLE.has(base.uid) ? prefixed(base, p) : undefined;
}

export interface Group { name: string; categories: Category[] }
export function groups(): Group[] {
  const names = [...GROUP_ORDER, ...CATEGORIES.map((c) => c.group).filter((g) => !GROUP_ORDER.includes(g))];
  return [...new Set(names)]
    .map((name) => ({ name, categories: CATEGORIES.filter((c) => c.group === name) }))
    .filter((g) => g.categories.length > 0);
}

// ---------- lookup by what a person types ----------

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

const exact = new Map<string, Unit[]>();     // symbol exactly as written
const loose = new Map<string, Unit[]>();     // lower-cased symbol, name, alias
function add(m: Map<string, Unit[]>, key: string, u: Unit) {
  if (!key) return;
  const list = m.get(key) ?? [];
  if (!list.includes(u)) list.push(u);
  m.set(key, list);
}
CATEGORIES.forEach((c) =>
  c.units.forEach((u) => {
    add(exact, u.symbol.trim(), u);
    add(loose, norm(u.symbol), u);
    add(loose, norm(u.name), u);
    (u.aliases ?? []).forEach((a) => {
      add(exact, a.trim(), u);
      add(loose, norm(a), u);
    });
  }),
);

export interface Match { unit: Unit; others: Unit[] }

/** Find a unit by symbol, name or alias. A category hint breaks ties. */
export function findUnit(text: string, hintCategory?: string, hintDim?: readonly number[]): Match | null {
  const raw = text.trim();
  if (!raw) return null;
  const tries: Unit[][] = [];
  const push = (l?: Unit[]) => l && l.length && tries.push(l);
  push(exact.get(raw));
  const n = norm(raw);
  push(loose.get(n));
  if (n.endsWith('es')) push(loose.get(n.slice(0, -2)));
  if (n.endsWith('s')) push(loose.get(n.slice(0, -1)));
  const fromPrefix = tries.length ? null : findPrefixed(raw);
  if (fromPrefix) return { unit: fromPrefix, others: [] };
  for (const list of tries) {
    let pick = list;
    if (hintCategory) {
      const inCat = list.filter((u) => u.category === hintCategory);
      if (inCat.length) pick = inCat;
    }
    if (hintDim) {
      const same = pick.filter((u) => u.dim.every((x, i) => x === hintDim[i]));
      if (same.length) pick = same;
    }
    return { unit: pick[0], others: pick.slice(1) };
  }
  return null;
}

function findPrefixed(raw: string): Unit | null {
  const low = norm(raw);
  for (const p of PREFIXES) {
    for (const uid of PREFIXABLE) {
      const base = unitByUid.get(uid);
      if (!base) continue;
      const symbols = [base.symbol, ...(base.aliases ?? []).filter((a) => a.length <= 3)];
      const bySymbol = (raw.startsWith(p.symbol) || (p.symbol === 'µ' && raw.startsWith('u'))) &&
        symbols.includes(raw.slice(p.symbol === 'µ' && raw.startsWith('u') ? 1 : p.symbol.length));
      const names = [norm(base.name), ...(base.aliases ?? []).map(norm)].filter((a) => a.length > 3);
      const byName = low.startsWith(p.name) && names.some((n) => n === low.slice(p.name.length) || n + 's' === low.slice(p.name.length));
      if (bySymbol || byName) return prefixed(base, p);
    }
  }
  return null;
}
