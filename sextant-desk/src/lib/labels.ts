import type { Status, PayMethod, Lang } from './types.ts';

export const STATUS_LABEL: Record<Status, string> = {
  hold: 'Checkout',
  pending: 'Pending',
  paid: 'Paid',
  confirmed: 'Confirmed',
  request: 'Request',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const METHOD_LABEL: Record<PayMethod, string> = {
  stripe: 'Card online',
  pos: 'Card (POS)',
  cash: 'Cash',
  transfer: 'Transfer',
  none: 'Not paid',
};

export const LANG_LABEL: Record<Lang, string> = { en: 'EN', ja: '日本語', zh: '中文', pt: 'PT' };

export const BLOCK_REASONS = ['Shift', 'Night shift', 'Holiday', 'Personal', 'Vehicle service'];
