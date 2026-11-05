<script lang="ts">
  import { compassName } from '../lib/geo.ts';

  let { bearing, heading = null, size = 168 }: { bearing: number; heading?: number | null; size?: number } = $props();

  const pt = (deg: number, r: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [100 + r * Math.cos(a), 100 + r * Math.sin(a)] as const;
  };
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  const target = $derived(pt(bearing, 70));
  const wedge = $derived.by(() => {
    const [x1, y1] = pt(bearing - 9, 86);
    const [x2, y2] = pt(bearing + 9, 86);
    return `M100 100 L${x1} ${y1} A86 86 0 0 1 ${x2} ${y2} Z`;
  });
</script>

<svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`Look ${compassName(bearing)}, ${Math.round(bearing)} degrees`}>
  <circle cx="100" cy="100" r="92" fill="var(--surface2)" stroke="var(--line)" stroke-width="2" />
  <path d={wedge} fill="var(--accent)" opacity="0.22" />
  {#each ticks as d (d)}
    {@const [x1, y1] = pt(d, d % 90 === 0 ? 76 : d % 30 === 0 ? 82 : 86)}
    {@const [x2, y2] = pt(d, 92)}
    <line {x1} {y1} {x2} {y2} stroke="var(--muted)" stroke-width={d % 90 === 0 ? 2.4 : 1} opacity={d % 30 === 0 ? 0.9 : 0.5} />
  {/each}
  {#each [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as [l, d] (l)}
    {@const [x, y] = pt(d as number, 60)}
    <text {x} {y} text-anchor="middle" dominant-baseline="central" class="cl" fill={l === 'N' ? 'var(--accent-text)' : 'var(--text)'}>{l}</text>
  {/each}
  <line x1="100" y1="100" x2={target[0]} y2={target[1]} stroke="var(--accent)" stroke-width="5" stroke-linecap="round" />
  <circle cx={target[0]} cy={target[1]} r="8" fill="var(--accent)" />
  <circle cx="100" cy="100" r="5" fill="var(--text)" />
  {#if heading != null}
    {@const [hx, hy] = pt(heading, 90)}
    {@const [lx, ly] = pt(heading - 5, 74)}
    {@const [rx, ry] = pt(heading + 5, 74)}
    <polygon points={`${hx},${hy} ${lx},${ly} ${rx},${ry}`} fill="var(--text)" />
  {/if}
</svg>

<style>
  .cl {
    font-size: 17px;
    font-weight: 700;
    font-family: var(--font-ui);
  }
</style>
