<script lang="ts">
  // One Mode 2 control stick. x, y in −1…1 (right / up positive). The trail shows the last ~2 s.
  let { label, x, y, xName, yName }: { label: string; x: number; y: number; xName: string; yName: string } = $props();

  const R = 46;
  let trail: { x: number; y: number }[] = $state([]);
  let last = 0;
  $effect(() => {
    const now = performance.now();
    if (now - last > 50) {
      last = now;
      trail = [...trail.slice(-40), { x, y }];
    }
  });
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const pct = (v: number) => {
    const p = Math.round(v * 100);
    return (p > 0 ? '+' : p < 0 ? '−' : '±') + Math.abs(p) + '%';
  };
  let kx = $derived(clamp(x) * R);
  let ky = $derived(-clamp(y) * R);
  let path = $derived(trail.map((p, i) => `${i ? 'L' : 'M'}${(clamp(p.x) * R).toFixed(1)},${(-clamp(p.y) * R).toFixed(1)}`).join(' '));
</script>

<figure class="stick">
  <svg viewBox="-56 -56 112 112" role="img" aria-label="{label}: {yName} {pct(y)}, {xName} {pct(x)}">
    <rect x={-R - 6} y={-R - 6} width={2 * R + 12} height={2 * R + 12} rx="26" class="well" />
    <line x1={-R} y1="0" x2={R} y2="0" class="axis" />
    <line x1="0" y1={-R} x2="0" y2={R} class="axis" />
    <circle r={R * 0.5} class="ring" />
    <path d={path} class="trail" />
    <line x1="0" y1="0" x2={kx} y2={ky} class="shaft" />
    <circle cx={kx} cy={ky} r="9" class="knob" />
  </svg>
  <figcaption>
    <span class="name">{label}</span>
    <span><b>{yName}</b> {pct(y)}</span>
    <span><b>{xName}</b> {pct(x)}</span>
  </figcaption>
</figure>

<style>
  .stick { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
  svg { width: var(--stick-size, 92px); height: var(--stick-size, 92px); overflow: visible; display: block; }
  .well { fill: rgba(0, 0, 0, 0.35); stroke: var(--line); stroke-width: 1.5; }
  .axis { stroke: var(--line); stroke-width: 1.5; }
  .ring { fill: none; stroke: var(--line); stroke-width: 1.5; }
  .trail { fill: none; stroke: var(--fg); stroke-opacity: 0.4; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
  .shaft { stroke: var(--fg); stroke-opacity: 0.6; stroke-width: 3; stroke-linecap: round; }
  .knob { fill: var(--fg); stroke: var(--ink); stroke-width: 2; }
  figcaption { display: flex; gap: 8px; font: 500 12px/1.2 var(--ui); color: var(--fg); white-space: nowrap; text-shadow: var(--shade); }
  figcaption b { font-weight: 500; color: var(--fg-3); margin-right: 1px; }
  .name { font-weight: 600; }
  :global(.compact) .name { display: none; }
</style>
