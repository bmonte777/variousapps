<script lang="ts">
  // One Mode 2 control stick. x, y in −1…1 (right / up positive). The trail shows the last ~2 s.
  let { label, x, y, xName, yName, xNeg, xPos, yNeg, yPos }: {
    label: string; x: number; y: number; xName: string; yName: string; xNeg: string; xPos: string; yNeg: string; yPos: string;
  } = $props();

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
  <figcaption>{label}</figcaption>
  <svg viewBox="-64 -64 128 128" role="img" aria-label="{label}: {yName} {pct(y)}, {xName} {pct(x)}">
    <rect x={-R - 8} y={-R - 8} width={2 * R + 16} height={2 * R + 16} rx="22" class="well" />
    <line x1={-R} y1="0" x2={R} y2="0" class="axis" />
    <line x1="0" y1={-R} x2="0" y2={R} class="axis" />
    <circle r={R * 0.5} class="ring" />
    <circle r={R} class="ring" />
    <text x="0" y={-R - 12} class="dir">{yPos}</text>
    <text x="0" y={R + 19} class="dir">{yNeg}</text>
    <text x={-R - 12} y="3" class="dir" text-anchor="end">{xNeg}</text>
    <text x={R + 12} y="3" class="dir" text-anchor="start">{xPos}</text>
    <path d={path} class="trail" />
    <line x1="0" y1="0" x2={kx} y2={ky} class="shaft" />
    <circle cx={kx} cy={ky} r="9" class="knob" />
  </svg>
  <div class="vals">
    <span><b>{yName}</b> {pct(y)}</span>
    <span><b>{xName}</b> {pct(x)}</span>
  </div>
</figure>

<style>
  .stick { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; }
  figcaption { font: 600 10px/1 var(--ui); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
  svg { width: var(--stick-size, 132px); height: var(--stick-size, 132px); overflow: visible; }
  .well { fill: var(--well); stroke: var(--line); stroke-width: 1; }
  .axis { stroke: var(--line); stroke-width: 1; }
  .ring { fill: none; stroke: var(--line); stroke-width: 0.8; stroke-dasharray: 2 3; }
  .dir { font: 600 8.5px var(--ui); fill: var(--muted); text-anchor: middle; text-transform: uppercase; letter-spacing: 0.06em; }
  .trail { fill: none; stroke: var(--accent); stroke-opacity: 0.45; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .shaft { stroke: var(--fg); stroke-opacity: 0.5; stroke-width: 3; stroke-linecap: round; }
  .knob { fill: var(--accent); stroke: var(--panel-solid); stroke-width: 2; }
  .vals { display: flex; gap: 10px; font: 500 11px/1.2 var(--mono); color: var(--fg); white-space: nowrap; }
  .vals b { font: 600 9.5px var(--ui); color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; margin-right: 2px; }
</style>
