import { http, isAndroid } from './platform.ts';
import { basicAuth, isPcOnly, hostOf } from './pairing.ts';
import type { Booking, Block, Tour, Business, Connection } from './types.ts';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface SyncResult {
  now: string;
  today: string;
  bookings: Booking[];
  blocks: Block[];
  tours: Tour[];
}

export interface PingResult {
  ok: boolean;
  site: string;
  url: string;
  currency: string;
  business: Business;
  version: string;
}

/** Talks to the SextantTours Bookings plugin on the website. */
export function client(c: Connection) {
  const base = c.url.replace(/\/+$/, '') + '/wp-json/sextant/v1/app';
  async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
    let res;
    const headers: Record<string, string> = { 'X-Sextant-Key': c.key, 'Content-Type': 'application/json', Accept: 'application/json' };
    if (c.auth) headers.Authorization = basicAuth(c.auth);
    try {
      res = await http(base + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        timeoutMs: 25000,
      });
    } catch (e) {
      throw unreachable(c, e);
    }
    let data: any = null;
    try {
      data = res.json();
    } catch {
      /* not JSON */
    }
    if (!res.ok) {
      if (res.status === 401 && !data?.code) {
        throw new ApiError(401, 'password', c.auth
          ? 'The website asked for a username and password and refused the ones in the app. Check the Live Link username and password and pair again.'
          : 'This address asks for a username and password (a Local Live Link does). Fill them in on the App connection page in WordPress, then scan the new square.');
      }
      if (res.status === 401) throw new ApiError(401, 'forbidden', 'The website refused the app key. Pair the app again.');
      if (res.status === 404 && !data?.code) throw new ApiError(404, 'missing', 'The SextantTours Bookings plugin was not found on this website.');
      throw new ApiError(res.status, data?.code || 'error', data?.message || `Website error ${res.status}`);
    }
    return data as T;
  }
  return {
    ping: () => call<PingResult>('GET', '/ping'),
    sync: (since?: string) => call<SyncResult>('GET', '/sync' + (since ? `?since=${encodeURIComponent(since)}` : '')),
    createBooking: (body: Record<string, unknown>, force = false, sendEmail = false) =>
      call<{ booking: Booking; duplicate?: boolean }>('POST', '/bookings', { ...body, force, send_email: sendEmail }),
    updateBooking: (id: number, body: Record<string, unknown>, force = false) =>
      call<{ booking: Booking }>('POST', `/bookings/${id}`, { ...body, force }),
    sendReceipt: (id: number, email?: string) => call<{ ok: boolean; booking: Booking }>('POST', `/bookings/${id}/receipt`, email ? { email } : {}),
    createBlock: (body: Record<string, unknown>) => call<{ block: Block }>('POST', '/blocks', body),
    deleteBlock: (id: number) => call<{ block: Block }>('DELETE', `/blocks/${id}`),
  };
}

/** Turn a network failure into a sentence that says what to do. */
export function unreachable(c: Connection, e: unknown): ApiError {
  const raw = String((e as Error)?.message || e || '');
  const host = hostOf(c.url);
  if (isPcOnly(c.url) && isAndroid) {
    return new ApiError(0, 'pc-only', `${host} only exists on the computer that runs the site, so this phone cannot reach it. Switch on Live Link for the site in the Local app, copy its address, username and password into WordPress → SextantTours → App connection, then scan the new square.`);
  }
  if (/resolve host|UnknownHost|ENOTFOUND|getaddrinfo|No address associated|dns/i.test(raw)) {
    return new ApiError(0, 'dns', `The address ${host} could not be found. Check that it is typed correctly and that this device is online.`);
  }
  if (/Cleartext|CLEARTEXT/i.test(raw)) {
    return new ApiError(0, 'cleartext', `${host} uses http without the padlock. Use its https address instead.`);
  }
  if (/SSL|certificate|Trust anchor|handshake|CertPath/i.test(raw)) {
    return new ApiError(0, 'ssl', `${host} has a security certificate problem, so the connection was stopped. Open the address in a browser on this device to see the warning.`);
  }
  if (/timed? ?out|timeout/i.test(raw)) {
    return new ApiError(0, 'timeout', `${host} did not answer in time. Check the connection and try again.`);
  }
  if (/refused|ECONNREFUSED|failed to connect/i.test(raw)) {
    return new ApiError(0, 'refused', `${host} refused the connection. If the site runs in Local, check that it is started.`);
  }
  return new ApiError(0, 'offline', `Could not reach ${host}. Check the connection.${raw ? ' (' + raw.slice(0, 140) + ')' : ''}`);
}
