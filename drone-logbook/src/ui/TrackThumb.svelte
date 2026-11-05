<script lang="ts">
  import { decodeLine } from '../lib/geo';

  let { preview, w = 96, h = 64 }: { preview: string; w?: number; h?: number } = $props();

  const d = $derived.by(() => {
    const pts = preview ? decodeLine(preview) : [];
    if (pts.length < 2) return '';
    const k = Math.cos((pts[0][1] * Math.PI) / 180);
    const xs = pts.map((p) => p[0] * k);
    const ys = pts.map((p) => -p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY) || 1e-6;
    const pad = 6;
    const sx = (w - 2 * pad) / span;
    const sy = (h - 2 * pad) / span;
    const s = Math.min(sx, sy);
    const ox = (w - (maxX - minX) * s) / 2;
    const oy = (h - (maxY - minY) * s) / 2;
    return xs.map((x, i) => `${i ? 'L' : 'M'}${(ox + (x - minX) * s).toFixed(1)} ${(oy + (ys[i] - minY) * s).toFixed(1)}`).join('');
  });
</script>

<svg viewBox="0 0 {w} {h}" width={w} height={h} class="tt" aria-hidden="true">
  {#if d}
    <path {d} fill="none" stroke="var(--track-mid)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
  {/if}
</svg>

<style>
  .tt {
    display: block;
    max-width: 100%;
  }
</style>
