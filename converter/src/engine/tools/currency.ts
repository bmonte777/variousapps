import { Decimal } from '../decimal';
import { fail, fmt, safe, type Tool, type Out } from './util';

const G = 'Money';
const KEY = 'converter.rates.v1';
interface Cache { fiat: Record<string, number> | null; fiatAt: number; crypto: Record<string, number> | null; cryptoAt: number }
let cache: Cache = { fiat: null, fiatAt: 0, crypto: null, cryptoAt: 0 };
try { const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null; if (raw) cache = { ...cache, ...JSON.parse(raw) }; } catch { /* no storage */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* ignore */ } };

export const CRYPTO: Record<string, string> = { BTC: 'bitcoin', ETH: 'ethereum', USDT: 'tether', BNB: 'binancecoin', XRP: 'ripple', SOL: 'solana', USDC: 'usd-coin', ADA: 'cardano', DOGE: 'dogecoin', TRX: 'tron', DOT: 'polkadot', LTC: 'litecoin', XMR: 'monero' };

const NAMES: Record<string, string> = { EUR: 'Euro', USD: 'US dollar', GBP: 'Pound sterling', JPY: 'Yen', CHF: 'Swiss franc', BRL: 'Brazilian real', CAD: 'Canadian dollar', AUD: 'Australian dollar', CNY: 'Yuan', INR: 'Indian rupee', RON: 'Romanian leu', PLN: 'Zloty', SEK: 'Swedish krona', NOK: 'Norwegian krone', DKK: 'Danish krone', CZK: 'Czech koruna', HUF: 'Forint', TRY: 'Turkish lira', MXN: 'Mexican peso', ZAR: 'Rand', KRW: 'Won', AED: 'UAE dirham', ILS: 'Shekel', NZD: 'New Zealand dollar', SGD: 'Singapore dollar', HKD: 'Hong Kong dollar', AOA: 'Kwanza', MZN: 'Metical', CVE: 'Cape Verde escudo', MAD: 'Moroccan dirham', RUB: 'Russian rouble', UAH: 'Hryvnia' };

/** Network access can be swapped by the shell (the desktop app uses its native HTTP client). */
export const net: { fetch: typeof fetch } = { fetch: (...a) => fetch(...a) };
/** For tests only. */
export function __setRates(fiat: Record<string, number>, crypto: Record<string, number>, at = Date.now()) {
  cache = { fiat, fiatAt: at, crypto, cryptoAt: at };
}

export function isStale(at: number) { return Date.now() - at > 26 * 3600 * 1000; }
export const rateStatus = () => {
  if (!cache.fiat) return 'No rates yet. Press Update rates (needs internet).';
  const d = new Date(cache.fiatAt).toISOString().slice(0, 16).replace('T', ' ');
  return `Rates from ${d} UTC${isStale(cache.fiatAt) ? ' — older than a day, update when online' : ''}${cache.crypto ? '' : '. Crypto not loaded.'}`;
};
export async function refreshRates(): Promise<string> {
  const msgs: string[] = [];
  try {
    const r = await net.fetch('https://open.er-api.com/v6/latest/USD');
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    if (j.result !== 'success') throw new Error('bad response');
    cache.fiat = j.rates; cache.fiatAt = Date.now();
  } catch (e) { msgs.push('Fiat rates could not be fetched (' + (e instanceof Error ? e.message : 'error') + ').'); }
  try {
    const r = await net.fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(CRYPTO).join(',')}&vs_currencies=usd`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const out: Record<string, number> = {};
    for (const [sym, id] of Object.entries(CRYPTO)) if (j[id]?.usd) out[sym] = j[id].usd;
    cache.crypto = out; cache.cryptoAt = Date.now();
  } catch (e) { msgs.push('Crypto prices could not be fetched (' + (e instanceof Error ? e.message : 'error') + ').'); }
  save();
  return msgs.length ? msgs.join(' ') + ' Showing the last saved rates.' : 'Rates updated.';
}
/** units of `code` per 1 USD */
function perUsd(code: string): number | null {
  if (CRYPTO[code]) return cache.crypto?.[code] ? 1 / cache.crypto[code] : null;
  return cache.fiat?.[code] ?? null;
}
export function convertMoney(amount: number, from: string, to: string): number | null {
  const a = perUsd(from), b = perUsd(to);
  if (a === null || b === null) return null;
  return (amount / a) * b;
}
export const currencyCodes = () => {
  const fiat = cache.fiat ? Object.keys(cache.fiat).sort() : Object.keys(NAMES);
  return [...fiat, ...Object.keys(CRYPTO)];
};
const label = (c: string) => (NAMES[c] ? `${c} — ${NAMES[c]}` : CRYPTO[c] ? `${c} — ${CRYPTO[c]}` : c);

export const currencyTools: Tool[] = [{
  id: 'currency', name: 'Currencies and crypto', group: G, blurb: 'About 160 currencies and 13 cryptocurrencies. Rates are cached on the device, with their date shown.',
  fields: [
    { id: 'amount', label: 'Amount', kind: 'number', default: '100' },
    { id: 'from', label: 'From', kind: 'select', default: 'EUR', options: () => currencyCodes().map((c) => ({ value: c, label: label(c) })) },
    { id: 'to', label: 'To', kind: 'select', default: 'USD', options: () => currencyCodes().map((c) => ({ value: c, label: label(c) })) },
  ],
  refresh: refreshRates, status: rateStatus,
  run: safe((v, ctx) => {
    if (!cache.fiat) fail('No exchange rates are stored yet. Press Update rates while online.');
    const raw = v.amount.trim().replace(/\s/g, '');
    const x = Number(ctx.decimal === 'comma' ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, ''));
    if (!isFinite(x) || raw === '') fail('Enter an amount.');
    const r = convertMoney(x, v.from, v.to);
    if (r === null) fail(`No rate for ${v.from} or ${v.to}.`);
    const outs: Out[] = [{ label: `${v.from} → ${v.to}`, value: `${fmt(r!, ctx, 8)} ${v.to}` }, { label: `1 ${v.from}`, value: `${fmt(convertMoney(1, v.from, v.to)!, ctx, 6)} ${v.to}` }, { label: `1 ${v.to}`, value: `${fmt(convertMoney(1, v.to, v.from)!, ctx, 6)} ${v.from}` }];
    outs.push({ label: 'Rate date', value: rateStatus(), note: 'Mid-market reference rates, not what a bank or card will charge' });
    return outs;
  }),
}];
export { Decimal };
