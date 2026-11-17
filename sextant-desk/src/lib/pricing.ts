import type { Tour, Extra } from './types.ts';

/** Same formula as the website plugin: base price covers base_guests; each extra guest adds extra_guest_cents; extras per booking or per guest. */
export function quote(tour: Tour | undefined, guests: number, extraKeys: string[]) {
  if (!tour) return { base: 0, extras: [] as Extra[], extrasCents: 0, total: 0 };
  const g = Math.max(1, Math.min(tour.max_guests || 10, guests));
  const base = tour.base_cents + Math.max(0, g - tour.base_guests) * tour.extra_guest_cents;
  const chosen: Extra[] = [];
  let extrasCents = 0;
  for (const e of tour.extras) {
    if (!extraKeys.includes(e.key)) continue;
    const c = e.per === 'guest' ? e.cents * g : e.cents;
    extrasCents += c;
    chosen.push({ key: e.key, name: e.name, cents: c });
  }
  return { base, extras: chosen, extrasCents, total: base + extrasCents };
}
