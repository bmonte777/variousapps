<script lang="ts">
  import type { Flight } from '../lib/engine/generate.ts';
  import { GRATICULE, LAND, geoPath, projectionFor, routeLine } from '../lib/worldmap.ts';

  let { flights, active = -1, fit = false, height = 260, labels = true, onpick }: { flights: Flight[]; active?: number; fit?: boolean; height?: number; labels?: boolean; onpick?: (i: number) => void } = $props();

  let w = $state(640);
  const W = $derived(Math.max(240, w));
  const proj = $derived(projectionFor(flights, W, height, fit));
  const path = $derived(geoPath(proj));
  const land = $derived(path(LAND) || '');
  const grat = $derived(path(GRATICULE) || '');
  const sphere = $derived(path({ type: 'Sphere' }) || '');
  const routes = $derived(flights.map((f) => path(routeLine(f)) || ''));
  const points = $derived.by(() => {
    const seen = new Map<string, { x: number; y: number; code: string; kind: 'dep' | 'arr' }>();
    flights.forEach((f) => {
      for (const [a, kind] of [[f.dep, 'dep'], [f.arr, 'arr']] as const) {
        if (seen.has(a.icao)) continue;
        const p = proj([a.lon, a.lat]);
        if (p) seen.set(a.icao, { x: p[0], y: p[1], code: a.icao, kind });
      }
    });
    return [...seen.values()];
  });
  // Labels only where they don't collide with another label or airport dot
  const labelled = $derived.by(() => {
    if (!labels) return new Map<string, [number, number]>();
    const boxes: [number, number, number, number][] = [];
    const out = new Map<string, [number, number]>();
    const hit = (b: [number, number, number, number]) => boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const dots = points.map((p) => [p.x - 5, p.y - 5, p.x + 5, p.y + 5] as [number, number, number, number]);
    const lw = (c: string) => 4 + c.length * 7.2;
    points.forEach((p, k) => {
      const tries: [number, number, number, number][] = [
        [p.x + 6, p.y - 17, p.x + 6 + lw(p.code), p.y - 3],
        [p.x - 6 - lw(p.code), p.y - 17, p.x - 6, p.y - 3],
        [p.x + 6, p.y + 3, p.x + 6 + lw(p.code), p.y + 17],
        [p.x - 6 - lw(p.code), p.y + 3, p.x - 6, p.y + 17],
      ];
      for (const b of tries) {
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > height - 2) continue;
        if (hit(b) || dots.some((d, j) => j !== k && b[0] < d[2] && b[2] > d[0] && b[1] < d[3] && b[3] > d[1])) continue;
        boxes.push(b);
        out.set(p.code, [b[0] + 2, b[3] - 3]);
        return;
      }
    });
    return out;
  });
</script>

<div class="map" style="height:{height}px" bind:clientWidth={w}>
  <svg viewBox="0 0 {W} {height}" role="img" aria-label="Route map">
    <path class="sphere" d={sphere} />
    <path class="grat" d={grat} />
    <path class="land" d={land} />
    {#each routes as d, i}
      {#if i !== active}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <path class="rt" {d} onclick={() => onpick?.(i)} style:cursor={onpick ? 'pointer' : 'default'} />
      {/if}
    {/each}
    {#if active >= 0 && routes[active]}<path class="rt on" d={routes[active]} />{/if}
    {#if flights.length === 1 && routes[0]}<path class="rt on" d={routes[0]} />{/if}
    {#each points as p (p.code)}
      <circle class="ap {p.kind}" cx={p.x} cy={p.y} r="4.2" />
      {#if labelled.has(p.code)}{@const at = labelled.get(p.code)!}<text class="tag" x={at[0]} y={at[1]}>{p.code}</text>{/if}
    {/each}
  </svg>
</div>
