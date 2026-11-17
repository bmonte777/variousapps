/**
 * App state. Works offline first: every change is applied on this device straight away and
 * queued in an outbox; the outbox is sent to the website at the next sync. The website is the
 * source of truth, so a sync merges its answer back over the local copy.
 */
import { client, ApiError, type SyncResult } from './api.ts';
import { addDays, today, range } from './dates.ts';
import { notify } from './notify.ts';
import type { Booking, Block, Tour, Business, Connection, OutboxItem, PayMethod, Status, Lang, Extra } from './types.ts';

const KEY = 'sd-data-v1';

interface Persisted {
  conn: Connection | null;
  business: Business | null;
  currency: string;
  bookings: Booking[];
  blocks: Block[];
  tours: Tour[];
  lastSync: string;
  outbox: (OutboxItem & { error?: string; conflict?: boolean })[];
  seen: number[];
  notifications: boolean;
  autoSync: number; // seconds
  nextLocalId: number;
}

function blank(): Persisted {
  return { conn: null, business: null, currency: 'EUR', bookings: [], blocks: [], tours: [], lastSync: '', outbox: [], seen: [], notifications: true, autoSync: 60, nextLocalId: -1 };
}

function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blank(), ...JSON.parse(raw) };
  } catch {
    /* first run */
  }
  return blank();
}

export const app = $state({
  ...loadPersisted(),
  syncing: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  error: '' as string,
  toast: '' as string,
  theme: (typeof localStorage !== 'undefined' && localStorage.getItem('sd-theme') === 'day' ? 'day' : 'night') as 'day' | 'night',
});

export function save() {
  const p: Persisted = {
    conn: app.conn, business: app.business, currency: app.currency, bookings: app.bookings, blocks: app.blocks, tours: app.tours,
    lastSync: app.lastSync, outbox: app.outbox, seen: app.seen.slice(-2000), notifications: app.notifications, autoSync: app.autoSync, nextLocalId: app.nextLocalId,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(p)));
  } catch {
    /* storage full: keep running in memory */
  }
}

export function setTheme(t: 'day' | 'night') {
  app.theme = t;
  document.documentElement.setAttribute('data-theme', t);
  try {
    localStorage.setItem('sd-theme', t);
  } catch {
    /* ignore */
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string) {
  app.toast = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (app.toast = ''), 3200);
}

function uid(): string {
  try {
    return 'd-' + crypto.randomUUID();
  } catch {
    return 'd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
}

/* ---------- Queries ---------- */

export const ACTIVE: Status[] = ['hold', 'pending', 'paid', 'confirmed'];

export function isActive(b: Booking): boolean {
  if (!ACTIVE.includes(b.status)) return false;
  if (b.status === 'hold') return false; // checkout in progress on the website; it shows once paid
  return true;
}

export function activeBlocks(): Block[] {
  return app.blocks.filter((b) => !b.deleted);
}

export interface DayInfo {
  date: string;
  bookings: Booking[];
  requests: Booking[];
  block: Block | null;
  state: 'free' | 'booked' | 'blocked';
}

export function dayInfo(date: string): DayInfo {
  const bookings = app.bookings.filter((b) => isActive(b) && b.start_date <= date && b.end_date >= date);
  const requests = app.bookings.filter((b) => b.status === 'request' && b.start_date <= date && b.end_date >= date);
  const block = activeBlocks().find((x) => x.start_date <= date && x.end_date >= date) || null;
  return { date, bookings, requests, block, state: bookings.length ? 'booked' : block ? 'blocked' : 'free' };
}

/** Days in [start, start+days) that clash with a booking or block, ignoring booking `exceptId`. */
export function conflicts(start: string, days: number, exceptId = 0): { date: string; why: string }[] {
  const out: { date: string; why: string }[] = [];
  for (const d of range(start, addDays(start, Math.max(1, days) - 1))) {
    const b = app.bookings.find((x) => x.id !== exceptId && isActive(x) && x.start_date <= d && x.end_date >= d);
    if (b) {
      out.push({ date: d, why: `${b.name || b.ref} · ${b.tour_title}` });
      continue;
    }
    const k = activeBlocks().find((x) => x.start_date <= d && x.end_date >= d);
    if (k) out.push({ date: d, why: k.reason || 'Blocked' });
  }
  return out;
}

export function tourById(id: number): Tour | undefined {
  return app.tours.find((t) => t.id === id);
}

export function upcoming(limit = 50): Booking[] {
  const t = today();
  return app.bookings
    .filter((b) => (isActive(b) || b.status === 'request') && b.end_date >= t)
    .sort((a, b) => (a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : 0))
    .slice(0, limit);
}

export function pendingCount(): number {
  return app.outbox.length;
}

/* ---------- Local changes (queued) ---------- */

export interface NewBookingInput {
  tour_id: number;
  tour_title: string;
  start_date: string;
  days: number;
  guests: number;
  extras: Extra[];
  total_cents: number;
  name: string;
  email: string;
  phone: string;
  country: string;
  lang: Lang;
  pickup: string;
  notes: string;
  internal_notes: string;
  status: Status;
  paid_cents: number;
  pay_method: PayMethod;
}

export function createBooking(input: NewBookingInput, opts: { force?: boolean; sendEmail?: boolean } = {}): Booking {
  const client_id = uid();
  const now = new Date().toISOString();
  const extrasCents = input.extras.reduce((s, e) => s + e.cents, 0);
  const b: Booking = {
    id: app.nextLocalId--,
    ref: 'NEW',
    client_id,
    tour_id: input.tour_id,
    tour_title: input.tour_title,
    start_date: input.start_date,
    end_date: addDays(input.start_date, Math.max(1, input.days) - 1),
    days: input.days,
    guests: input.guests,
    extras: input.extras,
    base_cents: Math.max(0, input.total_cents - extrasCents),
    extras_cents: extrasCents,
    total_cents: input.total_cents,
    paid_cents: input.paid_cents,
    currency: app.currency,
    status: input.paid_cents >= input.total_cents && input.paid_cents > 0 ? 'paid' : input.status,
    source: 'app',
    pay_method: input.paid_cents > 0 ? input.pay_method : 'none',
    receipt_no: '',
    paid_at: input.paid_cents > 0 ? now : null,
    name: input.name,
    email: input.email,
    phone: input.phone,
    country: input.country,
    lang: input.lang,
    pickup: input.pickup,
    notes: input.notes,
    internal_notes: input.internal_notes,
    created_at: now,
    updated_at: now,
    local: true,
  };
  app.bookings.push(b);
  app.outbox.push({
    kind: 'createBooking',
    client_id,
    force: opts.force,
    sendEmail: opts.sendEmail,
    body: {
      client_id, tour_id: b.tour_id, tour_title: b.tour_title, start_date: b.start_date, days: b.days, guests: b.guests, extras: b.extras,
      total_cents: b.total_cents, paid_cents: b.paid_cents, pay_method: b.pay_method, status: input.status, name: b.name, email: b.email,
      phone: b.phone, country: b.country, lang: b.lang, pickup: b.pickup, notes: b.notes, internal_notes: b.internal_notes,
    },
  });
  save();
  void sync();
  return b;
}

export function updateBooking(b: Booking, patch: Partial<Booking>, force = false) {
  const i = app.bookings.findIndex((x) => x.id === b.id);
  if (i < 0) return;
  const next = { ...app.bookings[i], ...patch, updated_at: new Date().toISOString(), local: true };
  if (patch.start_date || patch.days) next.end_date = addDays(next.start_date, Math.max(1, next.days) - 1);
  app.bookings[i] = next;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(patch) as (keyof Booking)[]) body[k] = patch[k];
  if (b.id < 0) {
    // still waiting to be created: fold the change into the queued create
    const q = app.outbox.find((o) => o.kind === 'createBooking' && o.client_id === b.client_id);
    if (q && q.kind === 'createBooking') {
      Object.assign(q.body, body);
      if (force) q.force = true;
    }
  } else {
    app.outbox.push({ kind: 'updateBooking', id: b.id, client_id: b.client_id, body, force });
  }
  save();
  void sync();
}

export function recordPayment(b: Booking, method: PayMethod, cents: number) {
  const paid = Math.max(0, cents);
  updateBooking(b, {
    pay_method: method,
    paid_cents: paid,
    status: paid >= b.total_cents ? 'paid' : 'confirmed',
    paid_at: new Date().toISOString(),
  });
}

export function setStatus(b: Booking, status: Status) {
  updateBooking(b, { status });
}

export function emailReceipt(b: Booking, email?: string) {
  app.outbox.push({ kind: 'receipt', id: b.id, client_id: b.client_id, email });
  save();
  void sync();
}

export function blockDays(start: string, end: string, reason: string): Block {
  const client_id = uid();
  const k: Block = { id: app.nextLocalId--, client_id, start_date: start, end_date: end < start ? start : end, reason, deleted: 0, updated_at: new Date().toISOString(), local: true };
  app.blocks.push(k);
  app.outbox.push({ kind: 'createBlock', client_id, body: { client_id, start_date: k.start_date, end_date: k.end_date, reason } });
  save();
  void sync();
  return k;
}

export function unblock(k: Block) {
  const i = app.blocks.findIndex((x) => x.id === k.id);
  if (i >= 0) app.blocks[i] = { ...app.blocks[i], deleted: 1, local: true };
  if (k.id < 0) {
    app.outbox = app.outbox.filter((o) => !(o.kind === 'createBlock' && o.client_id === k.client_id));
    app.blocks = app.blocks.filter((x) => x.id !== k.id);
  } else {
    app.outbox.push({ kind: 'deleteBlock', id: k.id, client_id: k.client_id });
  }
  save();
  void sync();
}

/** The person chose to book over a clash: resend the queued create with force. */
export function forceQueued(clientId: string) {
  for (const o of app.outbox) {
    if ((o.kind === 'createBooking' || o.kind === 'updateBooking') && o.client_id === clientId) {
      o.force = true;
      o.conflict = false;
      o.error = '';
    }
  }
  save();
  void sync();
}

export function discardQueued(clientId: string) {
  app.outbox = app.outbox.filter((o) => o.client_id !== clientId);
  app.bookings = app.bookings.filter((b) => !(b.id < 0 && b.client_id === clientId));
  save();
  void sync();
}

/* ---------- Sync ---------- */

function idFor(clientId: string | undefined, fallback: number): number {
  if (fallback > 0) return fallback;
  const b = app.bookings.find((x) => x.client_id === clientId && x.id > 0);
  return b ? b.id : fallback;
}

function mergeBooking(b: Booking) {
  if (b.client_id) app.bookings = app.bookings.filter((x) => !(x.id < 0 && x.client_id === b.client_id));
  const i = app.bookings.findIndex((x) => x.id === b.id);
  if (i >= 0) app.bookings[i] = { ...b, local: false };
  else app.bookings.push({ ...b, local: false });
}

function mergeBlock(k: Block) {
  const byClient = k.client_id ? app.blocks.findIndex((x) => x.id < 0 && x.client_id === k.client_id) : -1;
  if (byClient >= 0) app.blocks.splice(byClient, 1);
  const i = app.blocks.findIndex((x) => x.id === k.id);
  if (i >= 0) app.blocks[i] = { ...k, local: false };
  else app.blocks.push({ ...k, local: false });
}

async function flushOutbox(api: ReturnType<typeof client>) {
  const keep: typeof app.outbox = [];
  const items = [...app.outbox];
  for (let n = 0; n < items.length; n++) {
    const o = items[n];
    if (o.conflict && !('force' in o && o.force)) {
      keep.push(o);
      continue;
    }
    try {
      if (o.kind === 'createBooking') {
        const r = await api.createBooking(o.body, !!o.force, !!o.sendEmail);
        mergeBooking(r.booking);
      } else if (o.kind === 'updateBooking') {
        const id = idFor(o.client_id, o.id);
        if (id < 0) {
          keep.push(o);
          continue;
        }
        const r = await api.updateBooking(id, o.body, !!o.force);
        mergeBooking(r.booking);
      } else if (o.kind === 'createBlock') {
        const r = await api.createBlock(o.body);
        mergeBlock(r.block);
      } else if (o.kind === 'deleteBlock') {
        const r = await api.deleteBlock(o.id);
        mergeBlock(r.block);
      } else if (o.kind === 'receipt') {
        const id = idFor(o.client_id, o.id);
        if (id < 0) {
          keep.push(o);
          continue;
        }
        const r = await api.sendReceipt(id, o.email);
        mergeBooking(r.booking);
        toast(r.ok ? 'Receipt emailed' : 'The website could not send the email');
      }
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 0) {
        // offline: keep this and everything after it, in order
        keep.push(o, ...items.slice(n + 1));
        throw err;
      }
      if (err.status === 409) {
        keep.push({ ...o, conflict: true, error: err.message });
        continue;
      }
      if (err.status === 401) {
        keep.push(o, ...items.slice(n + 1));
        throw err;
      }
      // other errors: keep with a message so the person can see it
      keep.push({ ...o, error: err.message });
    }
  }
  app.outbox = keep;
}

let running: Promise<void> | null = null;

export function sync(full = false): Promise<void> {
  if (running) return running;
  running = (async () => {
    if (!app.conn) return;
    app.syncing = true;
    app.error = '';
    const api = client(app.conn);
    try {
      await flushOutbox(api);
      const r: SyncResult = await api.sync(full ? '' : app.lastSync);
      const firstSync = !app.lastSync;
      const fresh: Booking[] = [];
      for (const b of r.bookings) {
        if (!firstSync && b.source === 'web' && !app.seen.includes(b.id) && ['paid', 'confirmed', 'request', 'pending'].includes(b.status)) fresh.push(b);
        if (['paid', 'confirmed', 'request', 'pending'].includes(b.status) && !app.seen.includes(b.id)) app.seen.push(b.id);
        mergeBooking(b);
      }
      for (const k of r.blocks) mergeBlock(k);
      app.blocks = app.blocks.filter((k) => !(k.deleted && !k.local));
      if (r.tours?.length) app.tours = r.tours;
      app.lastSync = r.now;
      app.online = true;
      if (fresh.length && app.notifications) {
        for (const b of fresh.slice(0, 5)) {
          const what = b.status === 'request' ? 'New request' : 'New website booking';
          void notify(what, `${b.name} · ${b.tour_title} · ${b.start_date} · ${b.guests} guests`);
        }
      }
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 0) {
        app.online = false;
        app.error = '';
      } else {
        app.error = err.message || 'Sync failed';
      }
    } finally {
      app.syncing = false;
      save();
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

export async function connect(conn: Connection): Promise<string | null> {
  try {
    const api = client(conn);
    const p = await api.ping();
    app.conn = conn;
    app.business = p.business;
    app.currency = p.currency || 'EUR';
    app.conn.name = p.site || conn.name;
    app.lastSync = '';
    app.bookings = app.bookings.filter((b) => b.id < 0);
    app.blocks = app.blocks.filter((b) => b.id < 0);
    app.seen = [];
    save();
    await sync(true);
    return null;
  } catch (e) {
    return (e as Error).message || 'Could not connect';
  }
}

export function disconnect() {
  const keepTheme = app.theme;
  Object.assign(app, blank(), { theme: keepTheme });
  save();
}

export async function refreshBusiness() {
  if (!app.conn) return;
  try {
    const p = await client(app.conn).ping();
    app.business = p.business;
    app.currency = p.currency || app.currency;
    save();
  } catch {
    /* offline */
  }
}

/* Auto sync while the app is open. */
let timer: ReturnType<typeof setInterval> | undefined;
export function startAutoSync() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') void sync();
  }, Math.max(20, app.autoSync) * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync();
  });
  window.addEventListener('online', () => {
    app.online = true;
    void sync();
  });
  window.addEventListener('offline', () => (app.online = false));
}
