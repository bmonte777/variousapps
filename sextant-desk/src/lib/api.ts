import { http } from './platform.ts';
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
    try {
      res = await http(base + path, {
        method,
        headers: { 'X-Sextant-Key': c.key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        timeoutMs: 25000,
      });
    } catch (e) {
      throw new ApiError(0, 'offline', 'Could not reach the website. Check the connection.');
    }
    let data: any = null;
    try {
      data = res.json();
    } catch {
      /* not JSON */
    }
    if (!res.ok) {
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
