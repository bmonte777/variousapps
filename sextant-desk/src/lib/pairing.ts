import type { Connection } from './types.ts';

/**
 * The website's App connection page shows a QR code / pairing code:
 *   SEXTANT1:<base64 of {"u": site url, "k": key, "n": site name}>
 * People may also paste just the site address and key separately.
 */
export function parsePairing(input: string): Connection | null {
  const s = (input || '').trim();
  const m = /SEXTANT1:([A-Za-z0-9+/=_-]+)/.exec(s);
  if (!m) return null;
  try {
    const json = decodeBase64(m[1]);
    const j = JSON.parse(json) as { u?: string; k?: string; n?: string; a?: string };
    if (!j.u || !j.k) return null;
    const c: Connection = { url: normaliseUrl(j.u), key: j.k, name: j.n || 'SextantTours' };
    if (j.a && j.a !== ':') c.auth = j.a;
    return c;
  } catch {
    return null;
  }
}

export function normaliseUrl(u: string): string {
  let s = (u || '').trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s.replace(/\/+$/, '').replace(/\/wp-json.*$/, '');
}

function decodeBase64(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  if (typeof atob === 'function') {
    const bin = atob(norm);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  // Node (tests)
  return (globalThis as any).Buffer.from(norm, 'base64').toString('utf8');
}

/** Addresses that only work on the computer running the site (Local, a home network). */
export function isPcOnly(url: string): boolean {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return /(^localhost$|\.local$|\.test$|\.localhost$|^127\.|^\[?::1\]?$)/.test(host);
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** "username:password" → value for the Authorization header. */
export function basicAuth(auth: string): string {
  const bytes = new TextEncoder().encode(auth);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const b64 = typeof btoa === 'function' ? btoa(bin) : (globalThis as any).Buffer.from(bytes).toString('base64');
  return 'Basic ' + b64;
}
