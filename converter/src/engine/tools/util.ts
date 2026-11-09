import { Decimal } from '../decimal';
import { formatDecimal, parseNumber } from '../format';

export interface Opt { value: string; label: string }
export interface Field {
  id: string;
  label: string;
  kind: 'number' | 'text' | 'select' | 'datetime';
  default: string;
  options?: Opt[] | (() => Opt[]);
  hint?: string;
  suffix?: string;
  /** Show the field only when another field has one of these values. */
  when?: { field: string; in: string[] };
}
export interface Out { label: string; value: string; note?: string; group?: string }
export type Result = { outs: Out[] } | { error: string };
export interface Ctx { decimal: 'comma' | 'point'; sig: number }
export type Values = Record<string, string>;

export interface Tool {
  id: string;
  name: string;
  group: string;
  blurb: string;
  fields: Field[];
  run(v: Values, ctx: Ctx): Result;
  /** For tools that need live data (currencies): fetch it and report a status line. */
  refresh?: () => Promise<string>;
  status?: () => string;
}

export class ToolError extends Error {}
export const fail = (m: string): never => { throw new ToolError(m); };

/** Read a numeric field. Throws a friendly error when it is empty or not a number. */
export function num(v: Values, id: string, label: string, ctx: Ctx): number {
  const raw = (v[id] ?? '').trim();
  if (!raw) return fail(`Enter ${label}.`);
  const d = parseNumber(raw, ctx.decimal);
  if (!d) return fail(`"${raw}" is not a number (${label}).`);
  return d.toNumber();
}

export function numOpt(v: Values, id: string, ctx: Ctx): number | null {
  const raw = (v[id] ?? '').trim();
  if (!raw) return null;
  const d = parseNumber(raw, ctx.decimal);
  return d ? d.toNumber() : null;
}

export function fmt(x: number | Decimal | string, ctx: Ctx, sig = ctx.sig): string {
  const d = x instanceof Decimal ? x : new Decimal(x);
  return formatDecimal(d, { sig, decimal: ctx.decimal });
}

/** Wrap a compute function so thrown ToolErrors become { error }. */
export function safe(fn: (v: Values, ctx: Ctx) => Out[]): Tool['run'] {
  return (v, ctx) => {
    try {
      return { outs: fn(v, ctx) };
    } catch (e) {
      if (e instanceof ToolError) return { error: e.message };
      return { error: e instanceof Error ? e.message : String(e) };
    }
  };
}

export const sel = (...pairs: (string | [string, string])[]): Opt[] =>
  pairs.map((p) => (typeof p === 'string' ? { value: p, label: p } : { value: p[0], label: p[1] }));

export const pad = (n: number, w = 2) => String(Math.trunc(n)).padStart(w, '0');
export const TAU = Math.PI * 2;
export const deg = (r: number) => (r * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;
export const log2 = (x: number) => Math.log2(x);

export function hms(totalSeconds: number, decimals = 0): string {
  const neg = totalSeconds < 0 ? '−' : '';
  let s = Math.abs(totalSeconds);
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const sec = decimals ? s.toFixed(decimals).padStart(3 + decimals, '0') : pad(Math.round(s));
  return `${neg}${h}:${pad(m)}:${sec}`;
}
