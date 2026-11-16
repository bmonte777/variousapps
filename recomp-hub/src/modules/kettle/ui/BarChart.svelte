<script lang="ts">
  let { values, labels, unit = '', height = 150, label }: { values: number[]; labels: string[]; unit?: string; height?: number; label: string } = $props();
  const W = 600;
  const max = $derived(Math.max(1, ...values));
  const bw = $derived(W / Math.max(1, values.length));
</script>

<svg class="chart" viewBox={`0 0 ${W} ${height + 26}`} role="img" aria-label={label}>
  <line x1="0" x2={W} y1={height} y2={height} stroke="var(--line-strong)" stroke-width="1.5" />
  {#each values as v, i (i)}
    {@const h = (v / max) * (height - 22)}
    <rect x={i * bw + bw * 0.18} y={height - h} width={bw * 0.64} height={Math.max(h, v ? 2 : 0)} rx="3" fill="var(--accent)" />
    {#if v}<text x={i * bw + bw / 2} y={height - h - 5} text-anchor="middle" style="fill:var(--text);font-weight:700">{Math.round(v)}{unit}</text>{/if}
    {#if labels[i] && (values.length <= 12 || i % 2 === 0)}<text x={i * bw + bw / 2} y={height + 18} text-anchor="middle">{labels[i]}</text>{/if}
  {/each}
</svg>
