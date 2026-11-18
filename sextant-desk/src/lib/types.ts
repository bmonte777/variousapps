/** Shapes shared with the SextantTours Bookings plugin (wp-json/sextant/v1/app/*). */

export type Status = 'hold' | 'pending' | 'paid' | 'confirmed' | 'request' | 'cancelled' | 'expired';
export type PayMethod = 'stripe' | 'pos' | 'cash' | 'transfer' | 'none';
export type Lang = 'en' | 'ja' | 'zh' | 'pt';

export interface Extra {
  key: string;
  name: string;
  cents: number;
  per?: 'booking' | 'guest';
}

export interface Booking {
  id: number; // negative while only on this device
  ref: string;
  client_id: string;
  tour_id: number;
  tour_title: string;
  start_date: string;
  end_date: string;
  days: number;
  guests: number;
  extras: Extra[];
  base_cents: number;
  extras_cents: number;
  total_cents: number;
  paid_cents: number;
  balance_cents?: number;
  currency: string;
  status: Status;
  source: 'web' | 'app';
  pay_method: PayMethod;
  receipt_no: string;
  paid_at: string | null;
  name: string;
  email: string;
  phone: string;
  country: string;
  lang: Lang;
  pickup: string;
  notes: string | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
  local?: boolean; // waiting to be sent
}

export interface Block {
  id: number;
  client_id: string;
  start_date: string;
  end_date: string;
  reason: string;
  deleted: number;
  updated_at: string;
  local?: boolean;
}

export interface Tour {
  id: number;
  title: string;
  status: string;
  days: number;
  base_cents: number;
  base_guests: number;
  extra_guest_cents: number;
  max_guests: number;
  pickup_time: string;
  extras: Extra[];
  url: string;
}

export interface Business {
  name: string;
  owner: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  tax_id: string;
  footer: string;
}

export interface Connection {
  url: string; // site root, no trailing slash
  key: string;
  name: string;
  /** "username:password" for sites behind a password, such as a Local Live Link. */
  auth?: string;
}

/** A change made on this device that still has to reach the website. */
export type OutboxItem =
  | { kind: 'createBooking'; client_id: string; body: Record<string, unknown>; force?: boolean; sendEmail?: boolean }
  | { kind: 'updateBooking'; id: number; client_id?: string; body: Record<string, unknown>; force?: boolean }
  | { kind: 'createBlock'; client_id: string; body: Record<string, unknown> }
  | { kind: 'deleteBlock'; id: number; client_id?: string }
  | { kind: 'receipt'; id: number; client_id?: string; email?: string };
