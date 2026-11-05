// GitHub Actions minutes for a personal account, from the enhanced billing platform:
// GET /users/{username}/settings/billing/usage/summary (fine-grained token: "Plan" read).
// Free accounts get 2,000 minutes a month for private repos; Windows minutes count double
// and macOS minutes ten times against that allowance. Public repos are free and not counted.

import { GitHub, GitHubError } from './github.ts';

export interface UsageItem {
  product: string;
  sku: string;
  unitType: string;
  pricePerUnit?: number;
  grossQuantity?: number;
  grossAmount?: number;
  discountQuantity?: number;
  discountAmount?: number;
  netQuantity?: number;
  netAmount?: number;
  quantity?: number; // usage report shape
  date?: string;
  repositoryName?: string;
}

export interface Minutes {
  ok: boolean;
  message: string;
  used: number; // counted against the allowance (Windows ×2, macOS ×10)
  raw: { linux: number; windows: number; macos: number; other: number };
  included: number;
  left: number;
  cost: number; // net amount billed, USD
  resetAt: string; // ISO, first day of next month 00:00 UTC
  source: 'summary' | 'usage' | 'none';
}

export function multiplier(sku: string): number {
  const s = sku.toLowerCase();
  if (s.includes('macos')) return 10;
  if (s.includes('windows')) return 2;
  return 1;
}

export function nextReset(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

export function summarise(items: UsageItem[], included: number, source: Minutes['source']): Minutes {
  const raw = { linux: 0, windows: 0, macos: 0, other: 0 };
  let used = 0;
  let cost = 0;
  for (const it of items) {
    if (!/actions/i.test(it.product || '')) continue;
    if (!/minute/i.test(it.unitType || '')) {
      cost += it.netAmount || 0;
      continue;
    }
    const q = it.grossQuantity ?? it.quantity ?? 0;
    const s = (it.sku || '').toLowerCase();
    if (s.includes('macos')) raw.macos += q;
    else if (s.includes('windows')) raw.windows += q;
    else if (s.includes('linux') || s.includes('ubuntu')) raw.linux += q;
    else raw.other += q;
    used += q * multiplier(it.sku || '');
    cost += it.netAmount || 0;
  }
  return {
    ok: true,
    message: '',
    used,
    raw,
    included,
    left: Math.max(0, included - used),
    cost,
    resetAt: nextReset(),
    source,
  };
}

export async function actionsMinutes(gh: GitHub, login: string, included = 2000, now = new Date()): Promise<Minutes> {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  try {
    const j = await gh.json<{ usageItems?: UsageItem[] }>(`/users/${login}/settings/billing/usage/summary?year=${y}&month=${m}&product=actions`);
    return summarise(j.usageItems || [], included, 'summary');
  } catch (e) {
    if (!(e instanceof GitHubError) || (e.status !== 404 && e.status !== 400 && e.status !== 422)) return failed(e, included);
  }
  try {
    const j = await gh.json<{ usageItems?: UsageItem[] }>(`/users/${login}/settings/billing/usage?year=${y}&month=${m}`);
    return summarise(j.usageItems || [], included, 'usage');
  } catch (e) {
    return failed(e, included);
  }
}

function failed(e: unknown, included: number): Minutes {
  const status = e instanceof GitHubError ? e.status : 0;
  const message =
    status === 403 || status === 401
      ? 'The token cannot read billing. On github.com, edit the token and set Account permissions › Plan to Read-only.'
      : status === 404
        ? 'GitHub has no billing data for this account yet.'
        : `Billing: ${(e as Error).message}`;
  return { ok: false, message, used: 0, raw: { linux: 0, windows: 0, macos: 0, other: 0 }, included, left: included, cost: 0, resetAt: nextReset(), source: 'none' };
}
