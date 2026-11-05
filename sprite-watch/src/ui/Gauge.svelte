<script lang="ts">
  import { scoreColor } from '../lib/themes.ts';
  import { live } from '../lib/store.svelte.ts';

  let { value, label, sub }: { value: number; label: string; sub?: string } = $props();

  const R = 78;
  const ARC = Math.PI * R;
  const ramp = $derived(live.palette?.ramp ?? ['#3B3358', '#6C4FA3', '#C94F8A', '#FF5A3C', '#FFC15E']);
  const color = $derived(scoreColor(value, ramp));
</script>

<div class="gauge">
  <svg viewBox="0 0 200 118" role="img" aria-label={`${label}: ${Math.round(value)} out of 100`}>
    <path d="M22 100 A78 78 0 0 1 178 100" fill="none" stroke="var(--line)" stroke-width="14" stroke-linecap="round" />
    <path
      d="M22 100 A78 78 0 0 1 178 100"
      fill="none"
      stroke={color}
      stroke-width="14"
      stroke-linecap="round"
      stroke-dasharray={ARC}
      stroke-dashoffset={ARC * (1 - Math.min(100, Math.max(0, value)) / 100)}
      style="transition: stroke-dashoffset .6s ease, stroke .6s ease"
    />
    <text x="100" y="84" text-anchor="middle" class="big num">{Math.round(value)}</text>
    <text x="100" y="108" text-anchor="middle" class="small">{label}</text>
  </svg>
  {#if sub}<div class="sub muted">{sub}</div>{/if}
</div>

<style>
  .gauge {
    text-align: center;
  }
  svg {
    width: 100%;
    max-width: 280px;
  }
  .big {
    font-size: 52px;
    font-weight: 700;
    fill: var(--text);
  }
  .small {
    font-size: 13px;
    font-weight: 700;
    fill: var(--muted);
    letter-spacing: 0.04em;
  }
  .sub {
    margin-top: 2px;
    font-size: 13px;
  }
</style>
